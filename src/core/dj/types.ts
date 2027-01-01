import type { MusicItem } from '@/types';

/** Identifiants des 8 ambiances réelles de Votre DJ */
export type DjMoodId =
    | 'mix'
    | 'favorites'
    | 'discover'
    | 'throwback'
    | 'artists'
    | 'long'
    | 'short'
    | 'offline';

/** Données absentes ou non fournies par les sources */
export type DjMissingData =
    | 'liked'
    | 'history'
    | 'playlists'
    | 'local'
    | 'downloaded'
    | 'genres';

/** Raison honnête d'une ambiance vide */
export type DjEmptyReason =
    | 'no-data'
    | 'no-liked'
    | 'recent-only'
    | 'no-discover'
    | 'no-throwback'
    | 'no-artists'
    | 'no-duration'
    | 'no-offline';

/** Playlist locale fournie au moteur (identité + morceaux déjà chargés) */
export interface DjPlaylistInput {
    id: string;
    title: string;
    items: readonly MusicItem[];
}

/**
 * Données locales lues depuis l'application. Aucun backend, aucun service externe.
 * `genresByKey` et les champs éventuels `genre`/`genres` d'un MusicItem ne sont
 * utilisés que s'ils existent réellement ; sinon le moteur le signale via `missing`.
 */
export interface DjLibraryInput {
    liked: readonly MusicItem[];
    history: readonly MusicItem[];
    playlists: readonly DjPlaylistInput[];
    local?: readonly MusicItem[];
    downloaded?: readonly MusicItem[];
    genresByKey?: Readonly<Record<string, readonly string[]>>;
}

export interface DjGenerateOptions {
    mood: DjMoodId;
    /** Graine de rafraîchissement : même graine = même résultat */
    seed?: number;
    /** Nombre maximum de titres proposés (défaut 12) */
    limit?: number;
    /** Fenêtre d'écoutes récentes à ne pas répéter (défaut 8) */
    recentWindow?: number;
    /** Clés du résultat précédent, placées après les titres non encore proposés */
    excludeKeys?: readonly string[];
}

export interface DjStats {
    uniqueTracks: number;
    likedTracks: number;
    historyEntries: number;
    playlists: number;
    playlistTracks: number;
    localTracks: number;
    downloadedTracks: number;
    artists: number;
    genres: number;
}

export interface DjResult {
    mood: DjMoodId;
    items: readonly MusicItem[];
    /** Vrai si les données sont incomplètes ou peu nombreuses */
    limited: boolean;
    missing: readonly DjMissingData[];
    /** Renseigné uniquement quand l'ambiance ne peut pas être remplie */
    emptyReason?: DjEmptyReason;
    stats: DjStats;
}
