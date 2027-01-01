import type { MusicItem } from '@/types';

/** Référence de morceau Spotify telle que fournie par l'API Web (playlist items). */
export interface SpotifyTrackRef {
    /** Identifiant Spotify du morceau (optionnel : les morceaux locaux n'en ont pas). */
    readonly id?: string;
    readonly name: string;
    readonly artists: readonly string[];
    readonly album?: string;
    /** Code ISRC (external_ids.isrc) quand Spotify le fournit. */
    readonly isrc?: string;
    /** Durée en millisecondes. */
    readonly durationMs?: number;
    readonly artwork?: string;
}

/** Méthode de correspondance retenue pour un morceau. */
export type MatchMethod = 'isrc' | 'title-artist' | 'none';

/** Statut d'un morceau source dans le résultat d'import. */
export type ImportTrackStatus = 'matched' | 'not-found' | 'duplicate';

/** Issue détaillée pour un morceau source. */
export interface ImportTrackOutcome {
    readonly source: SpotifyTrackRef;
    readonly status: ImportTrackStatus;
    readonly method: MatchMethod;
    /** Morceau du catalogue du plugin retenu (absent si introuvable). */
    readonly music?: MusicItem;
    /** Nombre de candidats examinés pour ce morceau. */
    readonly candidatesCount: number;
    /** Message d'erreur si la recherche du morceau a échoué (statut not-found). */
    readonly error?: string;
}

/** Progression en temps réel de l'import. */
export interface ImportProgress {
    /** Morceaux source traités (recherche + correspondance). */
    readonly processed: number;
    /** Nombre total de morceaux source valides à traiter. */
    readonly total: number;
    /** Titre du morceau en cours de traitement. */
    readonly currentTitle?: string;
    /** Morceaux réellement ajoutés à la playlist locale. */
    readonly imported: number;
    /** Doublons détectés (source ou playlist). */
    readonly duplicates: number;
    /** Morceaux introuvables (échec de recherche inclus). */
    readonly notFound: number;
}

/** Dépendances injectées : recherche catalogue + création/remplissage de playlist locale. */
export interface ImportPlaylistDeps {
    /**
     * Recherche un morceau dans tous les plugins source disponibles.
     * Les erreurs d'un plugin doivent être isolées par l'appelant ; une erreur
     * globale est enregistrée comme morceau introuvable pour ne pas interrompre l'import.
     */
    searchMusic(query: string): Promise<readonly MusicItem[]>;
    /** Crée la playlist locale et retourne son identifiant. */
    createPlaylist(input: {
        title: string;
        description?: string;
    }): Promise<string>;
    /** Ajoute des morceaux à la playlist locale (déduplication gérée par le stockage). */
    addMusic(
        playlistId: string,
        items: readonly MusicItem[],
    ): Promise<{ added: number; duplicates: number; invalid?: number }>;
    /**
     * Extrait l'ISRC d'un candidat. Par défaut lit `isrc` / `ISRC` /
     * `external_ids.isrc` sur le MusicItem (champ d'extension plugin toléré).
     */
    getIsrc?: (candidate: MusicItem) => string | undefined;
}

/** Options d'import d'une playlist Spotify. */
export interface ImportPlaylistOptions {
    readonly title: string;
    readonly description?: string;
    /** Morceaux source ; les entrées nulles / sans titre sont ignorées et comptées indisponibles. */
    readonly tracks: readonly (SpotifyTrackRef | null | undefined)[];
    readonly deps: ImportPlaylistDeps;
    readonly onProgress?: (progress: ImportProgress) => void;
    readonly signal?: AbortSignal;
    /** Taille des lots envoyés à addMusic (défaut 25). */
    readonly batchSize?: number;
    /** Seuil minimal de correspondance titre + artiste (défaut 0.72). */
    readonly minScore?: number;
}

/** Résultat final vérifiable d'un import. */
export interface ImportPlaylistResult {
    /** Identifiant de la playlist locale créée ; absent si aucun morceau n'a été trouvé. */
    readonly playlistId?: string;
    /** Nombre de morceaux source valides (hors entrées indisponibles). */
    readonly total: number;
    /** Entrées source nulles ou sans titre ignorées. */
    readonly unavailable: number;
    /** Morceaux réellement ajoutés à la playlist locale. */
    readonly imported: number;
    /** Doublons internes ou déjà présents dans la playlist. */
    readonly duplicates: number;
    /** Nombre de recherches en erreur (comptées aussi dans notFound). */
    readonly searchErrors: number;
    /** Liste des morceaux introuvables (avec méthode et cause éventuelle). */
    readonly notFound: readonly ImportTrackOutcome[];
    /** Issue de chaque morceau source valide, dans l'ordre source. */
    readonly outcomes: readonly ImportTrackOutcome[];
    /** Vrai si l'import a été interrompu par AbortSignal (les lots déjà ajoutés restent). */
    readonly aborted: boolean;
}
