import type { AlbumItemBase, MusicItem } from '@/types';

/** Identifiants des sections réelles de l’accueil. */
export type HomeFeedSectionId =
    | 'trending'
    | 'weekly'
    | 'discover'
    | 'pop'
    | 'rap'
    | 'electro'
    | 'recommended';

/** Catalogue public d’origine de l’entrée (sert aussi de destination de détail). */
export type HomeFeedProvider = 'deezer' | 'apple';

export type HomeFeedMediaType = 'music' | 'album';

/** Entrée réelle : piste (extrait 30 s) ou album (page de détail catalogue). */
export interface HomeFeedEntry {
    key: string;
    provider: HomeFeedProvider;
    mediaType: HomeFeedMediaType;
    item: MusicItem | AlbumItemBase;
    title: string;
    artist: string;
    artwork: string;
}

/** Graines de personnalisation : historique et favoris locaux de l’utilisateur. */
export interface HomeFeedSeeds {
    history: readonly MusicItem[];
    favorites: readonly MusicItem[];
}

export interface HomeFeedSection {
    id: HomeFeedSectionId;
    items: HomeFeedEntry[];
    /** Vrai uniquement quand la section est bâtie à partir de l’historique / des favoris. */
    personalized?: boolean;
}

export interface HomeFeedServiceDeps {
    fetchImpl?: typeof fetch;
}
