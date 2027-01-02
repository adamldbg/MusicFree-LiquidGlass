/**
 * Fusion de données locale / distante (synchronisation multi-appareils).
 * Fonctions pures, déterministes et testées. Elles seront branchées sur les
 * playlists, favoris et l'historique à l'étape suivante ; elles servent déjà
 * de contrat de fusion.
 *
 * Règles :
 * - playlists : la version la plus récente (updatedAt) gagne ; une pierre
 *   tombale (deletedAt) plus récente supprime l'élément ; égalité → local.
 * - historique / favoris : union dédupliquée par platform+id, local d'abord.
 * - préférences : dernier écrivain gagne (updatedAt), égalité → local.
 */
import { mediaKey } from '@/utils/media';

export interface SyncablePlaylist {
    readonly id: string;
    readonly updatedAt: number;
    readonly deletedAt?: number | null;
    readonly position: number;
}

export interface MediaIdentity {
    readonly platform: string;
    readonly id: string;
}

/** La version la plus récente gagne ; égalité → local */
export function pickNewest<T>(
    local: T | undefined,
    remote: T | undefined,
    localUpdatedAt: number,
    remoteUpdatedAt: number,
): T | undefined {
    if (local === undefined) {
        return remote;
    }
    if (remote === undefined) {
        return local;
    }
    return remoteUpdatedAt > localUpdatedAt ? remote : local;
}

/**
 * Fusionne deux listes de playlists par identifiant.
 * Une playlist supprimée reste présente avec deletedAt (pierre tombale) pour
 * être propagée aux autres appareils ; le résultat est trié par position.
 */
export function mergePlaylists<T extends SyncablePlaylist>(
    local: readonly T[],
    remote: readonly T[],
): T[] {
    const byId = new Map<string, T>();
    for (const item of local) {
        byId.set(item.id, item);
    }
    for (const item of remote) {
        const existing = byId.get(item.id);
        if (!existing) {
            byId.set(item.id, item);
            continue;
        }
        const localTime = Math.max(
            existing.updatedAt,
            existing.deletedAt ?? 0,
        );
        const remoteTime = Math.max(item.updatedAt, item.deletedAt ?? 0);
        if (remoteTime > localTime) {
            byId.set(item.id, item);
        }
    }
    return [...byId.values()].sort(
        (a, b) => a.position - b.position || a.id.localeCompare(b.id),
    );
}

/** Union dédupliquée par platform+id : les éléments locaux restent en tête */
export function mergeMediaList<T extends MediaIdentity>(
    local: readonly T[],
    remote: readonly T[],
    maxItems?: number,
): T[] {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const item of [...local, ...remote]) {
        if (
            typeof item.platform !== 'string' ||
            typeof item.id !== 'string' ||
            item.platform.length === 0 ||
            item.id.length === 0
        ) {
            continue;
        }
        const key = mediaKey(item);
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        out.push(item);
        if (maxItems !== undefined && out.length >= maxItems) {
            break;
        }
    }
    return out;
}

/** Historique : local d'abord (plus récent), puis les titres distants absents */
export function mergeHistory<T extends MediaIdentity>(
    local: readonly T[],
    remote: readonly T[],
    maxItems: number,
): T[] {
    if (maxItems <= 0) {
        return [];
    }
    return mergeMediaList(local, remote, maxItems);
}

/** Favoris : union sans limite */
export function mergeFavorites<T extends MediaIdentity>(
    local: readonly T[],
    remote: readonly T[],
): T[] {
    return mergeMediaList(local, remote);
}

/** Fusion LWW d'objets de préférences (champs plats) */
export function mergePreferences<T extends Record<string, unknown>>(
    local: T,
    remote: T,
    localUpdatedAt: number,
    remoteUpdatedAt: number,
): T {
    if (remoteUpdatedAt > localUpdatedAt) {
        return { ...local, ...remote };
    }
    return { ...remote, ...local };
}

/** Retire les pierres tombales expirées (facultatif côté client) */
export function pruneTombstones<T extends SyncablePlaylist>(
    items: readonly T[],
    now: number,
    maxAgeMs: number,
): T[] {
    return items.filter(
        item =>
            item.deletedAt === undefined ||
            item.deletedAt === null ||
            now - item.deletedAt <= maxAgeMs,
    );
}
