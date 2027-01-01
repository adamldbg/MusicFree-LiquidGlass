/**
 * Activité des playlists : date de dernière ouverture (epoch ms) par id de playlist locale.
 * Stockage dédié (MMKV) pour ne jamais toucher aux stores existants des playlists.
 * Sert au tri « Dernière écoute » de la bibliothèque ; lecture réactive via un atom
 * (aucun import direct de react-native-mmkv : compatible tests jest).
 */
import { atom, useAtomValue } from 'jotai';
import { useEffect } from 'react';

import { getObject, getOrCreateMMKV, setObject } from '@/infra/storage';
import { atomStore } from '@/utils/atomStore';

import type { LocalPlaylist } from './types';

/** Store dédié (id neuf, aucune migration nécessaire) */
const ACTIVITY_STORE_ID = 'App.playlistActivity';
const ACTIVITY_KEY = 'lastOpenedAt';

type ActivityMap = Readonly<Record<string, number>>;

const EMPTY_ACTIVITY: ActivityMap = Object.freeze({});
const activityAtom = atom<ActivityMap>(EMPTY_ACTIVITY);
let loaded = false;

/** Normalise la valeur persistée : seules les entrées nombre fini positif sont gardées */
function normalizeActivity(raw: unknown): ActivityMap {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        return {};
    }
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw)) {
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
            out[key] = value;
        }
    }
    return out;
}

/** Charge le store MMKV au premier usage réel (pas à l'import) */
function ensureLoaded(): ActivityMap {
    if (loaded) {
        return atomStore.get(activityAtom);
    }
    loaded = true;
    try {
        const store = getOrCreateMMKV(ACTIVITY_STORE_ID);
        const stored = normalizeActivity(
            getObject<unknown>(store, ACTIVITY_KEY),
        );
        atomStore.set(activityAtom, stored);
    } catch {
        // stockage indisponible : on garde une table vide, le tri reste fonctionnel
    }
    return atomStore.get(activityAtom);
}

/** Enregistre l'ouverture d'une playlist (échec d'écriture ignoré : tri secondaire) */
export function markPlaylistOpened(id: string): void {
    try {
        const current = ensureLoaded();
        const next: Record<string, number> = {
            ...current,
            [id]: Date.now(),
        };
        // borne la table : on ne garde que les 200 entrées les plus récentes
        const entries = Object.entries(next).sort((a, b) => b[1] - a[1]);
        const bounded = normalizeActivity(
            Object.fromEntries(entries.slice(0, 200)),
        );
        const store = getOrCreateMMKV(ACTIVITY_STORE_ID);
        setObject(store, ACTIVITY_KEY, bounded);
        atomStore.set(activityAtom, bounded);
    } catch {
        // activité = confort de tri, jamais bloquant
    }
}

/** Dernière ouverture par playlist (réactif) */
export function usePlaylistActivity(): ActivityMap {
    const value = useAtomValue(activityAtom);
    useEffect(() => {
        ensureLoaded();
    }, []);
    return value;
}

/** Map id → timestamp pour un ensemble de playlists (utilitaire pur pour le tri) */
export function activityFor(
    activity: ActivityMap,
    playlists: readonly Pick<LocalPlaylist, 'id'>[],
): Map<string, number> {
    const map = new Map<string, number>();
    for (const item of playlists) {
        const value = activity[item.id];
        if (value !== undefined) {
            map.set(item.id, value);
        }
    }
    return map;
}
