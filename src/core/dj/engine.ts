/**
 * Moteur de recommandations local « Votre DJ ».
 *
 * Pur, sans réseau ni horloge : toutes les entrées viennent des données déjà
 * présentes dans l'application (favoris, historique, playlists, musique locale,
 * téléchargements) et des genres éventuellement fournis par les sources.
 * Le moteur évite les écoutes récentes, ne répète jamais un titre et évite
 * deux fois de suite le même artiste (y compris l'artiste du dernier morceau
 * écouté), sauf s'il n'existe aucune alternative : le résultat est alors marqué
 * `limited` et l'interface le dit.
 */
import { mediaKey } from '@/utils/media';

import type {
    DjEmptyReason,
    DjGenerateOptions,
    DjLibraryInput,
    DjMissingData,
    DjMoodId,
    DjResult,
} from './types';
import type { MusicItem } from '@/types';

const DEFAULT_LIMIT = 12;
const DEFAULT_RECENT_WINDOW = 3;
/** En dessous de ce nombre de titres, les suggestions sont dites limitées */
const MIN_COMFORTABLE = 8;
const JITTER_AMPLITUDE = 3;

interface PoolEntry {
    item: MusicItem;
    key: string;
    artistKey: string;
    titleArtistKey: string;
    liked: boolean;
    inHistory: boolean;
    historyIndex: number | null;
    playlistIds: Set<string>;
    local: boolean;
    downloaded: boolean;
    genres: Set<string>;
}

interface BaseSelection {
    base: PoolEntry[];
    emptyReason?: DjEmptyReason;
}

function normalizeText(value: unknown): string {
    return typeof value === 'string'
        ? value.trim().toLowerCase().replace(/\s+/g, ' ')
        : '';
}

function artistKeyOf(item: MusicItem): string {
    return normalizeText(item.artist);
}

function titleArtistKeyOf(item: MusicItem, key: string): string {
    const title = normalizeText(item.title);
    if (!title) {
        return `key:${key}`;
    }
    return `${title}|${normalizeText(item.artist)}`;
}

/** Lit les genres éventuellement fournis par un plugin (champ `genre` ou `genres`) */
export function readItemGenres(item: MusicItem): string[] {
    const raw = item as unknown as { genre?: unknown; genres?: unknown };
    const out: string[] = [];
    const push = (value: unknown): void => {
        if (typeof value === 'string') {
            for (const part of value.split(/[,;/]/)) {
                const clean = normalizeText(part);
                if (clean) {
                    out.push(clean);
                }
            }
        } else if (Array.isArray(value)) {
            for (const part of value) {
                if (typeof part === 'string') {
                    const clean = normalizeText(part);
                    if (clean) {
                        out.push(clean);
                    }
                }
            }
        }
    };
    push(raw.genre);
    push(raw.genres);
    return out;
}

function hashString(input: string): number {
    let hash = 5381;
    for (let i = 0; i < input.length; i += 1) {
        hash = (hash * 33 + input.charCodeAt(i)) % 4294967296;
    }
    return hash;
}

function seededUnit(seed: number, key: string): number {
    const value =
        Math.sin(seed * 12.9898 + hashString(key) * 0.0001) * 43758.5453123;
    return value - Math.floor(value);
}

function emptyResult(
    mood: DjMoodId,
    reason: DjEmptyReason,
    missing: readonly DjMissingData[],
    stats: DjResult['stats'],
): DjResult {
    return {
        mood,
        items: [],
        limited: true,
        missing,
        emptyReason: reason,
        stats,
    };
}

function baseForMood(
    mood: DjMoodId,
    entries: readonly PoolEntry[],
    recentWindow: number,
    artistAffinity: ReadonlyMap<string, number>,
): BaseSelection {
    switch (mood) {
        case 'mix':
            return { base: [...entries] };
        case 'favorites': {
            const liked = entries.filter(entry => entry.liked);
            if (liked.length === 0) {
                return { base: [], emptyReason: 'no-liked' };
            }
            return { base: liked };
        }
        case 'discover': {
            const unplayed = entries.filter(entry => !entry.inHistory);
            if (unplayed.length === 0) {
                return { base: [], emptyReason: 'no-discover' };
            }
            return { base: unplayed };
        }
        case 'throwback': {
            const older = entries.filter(
                entry =>
                    entry.historyIndex !== null &&
                    entry.historyIndex >= recentWindow,
            );
            if (older.length === 0) {
                return { base: [], emptyReason: 'no-throwback' };
            }
            return { base: older };
        }
        case 'artists': {
            const qualifying = new Set<string>();
            for (const [artist, score] of artistAffinity) {
                if (score >= 2) {
                    qualifying.add(artist);
                }
            }
            const base = entries.filter(
                entry => entry.artistKey && qualifying.has(entry.artistKey),
            );
            if (base.length === 0) {
                return { base: [], emptyReason: 'no-artists' };
            }
            return { base };
        }
        case 'long':
        case 'short': {
            const withDuration = entries.filter(
                entry => entry.item.duration > 0,
            );
            if (withDuration.length === 0) {
                return { base: [], emptyReason: 'no-duration' };
            }
            return { base: withDuration };
        }
        case 'offline': {
            const offline = entries.filter(
                entry => entry.local || entry.downloaded,
            );
            if (offline.length === 0) {
                return { base: [], emptyReason: 'no-offline' };
            }
            return { base: offline };
        }
        default:
            return { base: [...entries] };
    }
}

function scoreForMood(
    entry: PoolEntry,
    mood: DjMoodId,
    artistAffinity: ReadonlyMap<string, number>,
    tasteGenres: ReadonlySet<string>,
): number {
    let score = 0;
    if (entry.liked) {
        score += 3;
    }
    if (entry.playlistIds.size > 0) {
        score += 2 + Math.min(entry.playlistIds.size - 1, 2);
    }
    if (entry.inHistory) {
        score += 1;
    }
    if (entry.local || entry.downloaded) {
        score += 1;
    }
    if (entry.genres.size > 0 && tasteGenres.size > 0) {
        let common = 0;
        for (const genre of entry.genres) {
            if (tasteGenres.has(genre)) {
                common += 1;
            }
        }
        score += Math.min(common, 2) * 0.75;
    }
    switch (mood) {
        case 'mix':
            break;
        case 'favorites':
            score += entry.liked ? 4 : 0;
            break;
        case 'discover':
            score += entry.playlistIds.size > 0 ? 2.5 : 0;
            score += entry.local || entry.downloaded ? 1.5 : 0;
            break;
        case 'throwback':
            score += Math.min(entry.historyIndex ?? 0, 60) * 0.25;
            break;
        case 'artists':
            score += (artistAffinity.get(entry.artistKey) ?? 0) * 1.2;
            break;
        case 'long':
            score += Math.min(entry.item.duration, 900) / 120;
            break;
        case 'short':
            score += (1 - Math.min(entry.item.duration, 600) / 600) * 4;
            break;
        case 'offline':
            score += entry.local ? 2.5 : 0;
            score += entry.downloaded ? 2.5 : 0;
            score += entry.liked ? 1 : 0;
            break;
        default:
            break;
    }
    return score;
}

/**
 * Génère les recommandations d'une ambiance à partir des données locales.
 * Fonction pure : mêmes entrées + même graine = même résultat.
 */
export function generateDjRecommendations(
    input: DjLibraryInput,
    options: DjGenerateOptions,
): DjResult {
    const mood = options.mood;
    const limit = Math.max(1, Math.floor(options.limit ?? DEFAULT_LIMIT));
    const recentWindow = Math.max(
        0,
        Math.floor(options.recentWindow ?? DEFAULT_RECENT_WINDOW),
    );
    const seed = Math.floor(options.seed ?? 1);
    const excludeSet = new Set(options.excludeKeys ?? []);

    const pool = new Map<string, PoolEntry>();
    const entryFor = (item: MusicItem): PoolEntry | null => {
        if (
            !item ||
            typeof item.platform !== 'string' ||
            item.platform.length === 0 ||
            typeof item.id !== 'string' ||
            item.id.length === 0
        ) {
            return null;
        }
        const key = mediaKey(item);
        let entry = pool.get(key);
        if (!entry) {
            entry = {
                item,
                key,
                artistKey: artistKeyOf(item),
                titleArtistKey: titleArtistKeyOf(item, key),
                liked: false,
                inHistory: false,
                historyIndex: null,
                playlistIds: new Set<string>(),
                local: false,
                downloaded: false,
                genres: new Set<string>(readItemGenres(item)),
            };
            pool.set(key, entry);
        } else {
            for (const genre of readItemGenres(item)) {
                entry.genres.add(genre);
            }
        }
        return entry;
    };

    for (const item of input.liked) {
        const entry = entryFor(item);
        if (entry) {
            entry.liked = true;
        }
    }
    input.history.forEach((item, index) => {
        const entry = entryFor(item);
        if (entry) {
            entry.inHistory = true;
            if (entry.historyIndex === null) {
                entry.historyIndex = index;
            }
        }
    });
    for (const playlist of input.playlists) {
        for (const item of playlist.items) {
            const entry = entryFor(item);
            if (entry) {
                entry.playlistIds.add(playlist.id);
            }
        }
    }
    for (const item of input.local ?? []) {
        const entry = entryFor(item);
        if (entry) {
            entry.local = true;
        }
    }
    for (const item of input.downloaded ?? []) {
        const entry = entryFor(item);
        if (entry) {
            entry.downloaded = true;
        }
    }
    if (input.genresByKey) {
        for (const [key, genres] of Object.entries(input.genresByKey)) {
            const entry = pool.get(key);
            if (!entry) {
                continue;
            }
            for (const genre of genres) {
                const clean = normalizeText(genre);
                if (clean) {
                    entry.genres.add(clean);
                }
            }
        }
    }

    const entries = [...pool.values()];
    const artistKeys = new Set<string>();
    const genreKeys = new Set<string>();
    for (const entry of entries) {
        if (entry.artistKey) {
            artistKeys.add(entry.artistKey);
        }
        for (const genre of entry.genres) {
            genreKeys.add(genre);
        }
    }

    const stats: DjResult['stats'] = {
        uniqueTracks: entries.length,
        likedTracks: entries.filter(entry => entry.liked).length,
        historyEntries: input.history.length,
        playlists: input.playlists.filter(playlist => playlist.items.length > 0)
            .length,
        playlistTracks: entries.filter(entry => entry.playlistIds.size > 0)
            .length,
        localTracks: entries.filter(entry => entry.local).length,
        downloadedTracks: entries.filter(entry => entry.downloaded).length,
        artists: artistKeys.size,
        genres: genreKeys.size,
    };

    const missing: DjMissingData[] = [];
    if (stats.likedTracks === 0) {
        missing.push('liked');
    }
    if (stats.historyEntries === 0) {
        missing.push('history');
    }
    if (stats.playlists === 0) {
        missing.push('playlists');
    }
    if (stats.localTracks === 0) {
        missing.push('local');
    }
    if (stats.downloadedTracks === 0) {
        missing.push('downloaded');
    }
    if (stats.genres === 0) {
        missing.push('genres');
    }

    if (entries.length === 0) {
        return emptyResult(mood, 'no-data', missing, stats);
    }

    const artistAffinity = new Map<string, number>();
    for (const entry of entries) {
        if (!entry.artistKey) {
            continue;
        }
        let weight = 0;
        if (entry.liked) {
            weight += 3;
        }
        if (entry.playlistIds.size > 0) {
            weight += 2;
        }
        if (entry.inHistory) {
            weight += 1;
        }
        if (weight > 0) {
            artistAffinity.set(
                entry.artistKey,
                (artistAffinity.get(entry.artistKey) ?? 0) + weight,
            );
        }
    }

    const tasteGenres = new Set<string>();
    for (const entry of entries) {
        if (entry.liked || entry.inHistory) {
            for (const genre of entry.genres) {
                tasteGenres.add(genre);
            }
        }
    }

    const recentKeys = new Set(
        input.history.slice(0, recentWindow).map(item => mediaKey(item)),
    );
    const lastHistory = input.history[0];
    const blockedFirstArtist = lastHistory ? artistKeyOf(lastHistory) : '';

    const selection = baseForMood(mood, entries, recentWindow, artistAffinity);
    if (selection.emptyReason) {
        return emptyResult(mood, selection.emptyReason, missing, stats);
    }
    const nonRecent = selection.base.filter(
        entry => !recentKeys.has(entry.key),
    );
    if (nonRecent.length === 0) {
        return emptyResult(mood, 'recent-only', missing, stats);
    }

    const ranked = nonRecent
        .map(entry => ({
            entry,
            excluded: excludeSet.has(entry.key),
            rank:
                scoreForMood(entry, mood, artistAffinity, tasteGenres) +
                seededUnit(seed, entry.key) * JITTER_AMPLITUDE,
        }))
        .sort(
            (a, b) =>
                Number(a.excluded) - Number(b.excluded) ||
                b.rank - a.rank ||
                a.entry.key.localeCompare(b.entry.key),
        );

    const used = new Set<string>();
    const seenTitleArtist = new Set<string>();
    const selected: PoolEntry[] = [];
    let previousArtist = blockedFirstArtist;
    let forcedArtistRepeat = false;

    while (selected.length < limit) {
        let chosenIndex = -1;
        let fallbackIndex = -1;
        for (let i = 0; i < ranked.length; i += 1) {
            const candidate = ranked[i];
            if (!candidate) {
                continue;
            }
            const entry = candidate.entry;
            if (
                used.has(entry.key) ||
                seenTitleArtist.has(entry.titleArtistKey)
            ) {
                continue;
            }
            if (fallbackIndex === -1) {
                fallbackIndex = i;
            }
            const sameArtist =
                entry.artistKey !== '' &&
                previousArtist !== '' &&
                entry.artistKey === previousArtist;
            if (!sameArtist) {
                chosenIndex = i;
                break;
            }
        }
        if (chosenIndex === -1) {
            chosenIndex = fallbackIndex;
            if (chosenIndex !== -1) {
                const fallbackEntry = ranked[chosenIndex]?.entry;
                const sameArtist =
                    fallbackEntry !== undefined &&
                    fallbackEntry.artistKey !== '' &&
                    previousArtist !== '' &&
                    fallbackEntry.artistKey === previousArtist;
                if (sameArtist) {
                    forcedArtistRepeat = true;
                }
            }
        }
        if (chosenIndex === -1) {
            break;
        }
        const entry = ranked[chosenIndex]?.entry;
        if (!entry) {
            break;
        }
        used.add(entry.key);
        seenTitleArtist.add(entry.titleArtistKey);
        selected.push(entry);
        previousArtist = entry.artistKey;
    }

    const items = selected.map(entry => entry.item);
    const limited =
        items.length === 0 ||
        items.length < Math.min(limit, MIN_COMFORTABLE) ||
        missing.includes('genres') ||
        forcedArtistRepeat ||
        selection.base.length < Math.min(limit, MIN_COMFORTABLE);

    return { mood, items, limited, missing, stats };
}
