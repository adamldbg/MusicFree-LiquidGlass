import type {
    AlbumItemBase,
    ArtistItem,
    MusicItem,
    PlaylistItemBase,
} from '@/types';

/** Identifiants des catalogues intégrés (hors plugins source installés). */
export type CatalogProviderId =
    | 'spotify'
    | 'deezer'
    | 'apple'
    | 'youtube'
    | 'tidal'
    | 'soundcloud';

export type CatalogSearchType = 'music' | 'album' | 'artist' | 'playlist';

export type CatalogSearchItem =
    | MusicItem
    | AlbumItemBase
    | ArtistItem
    | PlaylistItemBase;

export interface CatalogSearchResult {
    readonly data: CatalogSearchItem[];
    readonly isEnd: boolean;
}

/** État honnête d'un catalogue : prêt, compte requis, non pris en charge, clé API requise. */
export type CatalogProviderStatus =
    | 'ready'
    | 'needs_account'
    | 'unsupported'
    | 'api_key_required';

export interface CatalogProviderInfo {
    readonly id: CatalogProviderId;
    readonly label: string;
    readonly status: CatalogProviderStatus;
    /** Types réellement pris en charge par ce connecteur. */
    readonly types: readonly CatalogSearchType[];
    /** Précision affichée à l'utilisateur (français). */
    readonly detail: string;
}

/** Contenu d'une collection (album, artiste, playlist) ouvert depuis la recherche. */
export interface CatalogCollection {
    readonly title: string;
    readonly subtitle?: string;
    readonly artwork?: string;
    readonly tracks: readonly MusicItem[];
}

export interface CatalogSearchServiceDeps {
    /** Jeton Spotify valide, ou erreur si le compte n'est pas connecté. */
    getSpotifyToken: () => Promise<string>;
    fetchImpl?: typeof fetch;
}

export type { AlbumItemBase, ArtistItem, MusicItem, PlaylistItemBase };
