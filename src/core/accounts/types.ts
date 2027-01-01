import type { SpotifyTrackRef } from '@/core/importPlaylists';

/** État de connexion Deezer : aucune simulation, l'accès dépend du portail développeur. */
export interface DeezerStatus {
    readonly available: boolean;
    readonly registrationsPaused: boolean;
    readonly pausedSince: string;
    readonly reason: 'registrations_paused';
    readonly dashboardUrl: string;
}

/** Jetons OAuth Spotify tels que stockés (jamais dans les logs ni la sauvegarde). */
export interface SpotifyTokens {
    readonly accessToken: string;
    readonly refreshToken?: string;
    readonly expiresAt: number;
    readonly scope?: string;
    readonly tokenType?: string;
}

export interface SpotifyProfile {
    readonly id: string;
    readonly displayName: string;
    readonly email?: string;
    readonly imageUrl?: string;
    readonly product?: string;
}

export interface SpotifyPlaylistSummary {
    readonly id: string;
    readonly name: string;
    readonly description?: string;
    readonly trackCount: number;
    readonly imageUrl?: string;
    readonly ownerName?: string;
    readonly collaborative: boolean;
    readonly isPublic: boolean;
}

export interface SpotifyPlaylistPage {
    readonly items: readonly SpotifyPlaylistSummary[];
    readonly next?: string;
    readonly total?: number;
}

export interface SpotifyTracksPage {
    readonly tracks: readonly (SpotifyTrackRef | null)[];
    readonly next?: string;
    readonly total?: number;
}

/** Adaptateur de stockage des jetons : SecureStore sur mobile, stockage web sur navigateur. */
export interface TokenStore {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    remove(key: string): Promise<void>;
}

/** Instantané immuable consommé par l'interface (useSyncExternalStore). */
export interface AccountsSnapshot {
    readonly onboardingSeen: boolean;
    readonly spotifyClientId: string;
    readonly spotifyConfigured: boolean;
    readonly spotifyRedirectUri: string;
    readonly spotifyConnected: boolean;
    readonly spotifyProfile?: SpotifyProfile;
    readonly spotifyNeedsReauth: boolean;
    readonly spotifyLastError?: string;
    readonly spotifyBusy: boolean;
    readonly deezer: DeezerStatus;
}

/** Configuration développeur manquante pour lancer OAuth Spotify. */
export interface SpotifyConfigStatus {
    readonly configured: boolean;
    readonly hasClientId: boolean;
    readonly redirectUri: string;
    readonly dashboardUrl: string;
}

export interface AccountsDeps {
    /** Stockage des préférences non sensibles (onboarding, identifiant client). */
    prefs: {
        get(key: string): string | undefined;
        set(key: string, value: string): void;
    };
    tokens: TokenStore;
    openUrl(url: string): Promise<void>;
    addUrlListener(handler: (url: string) => void): () => void;
    getInitialUrl(): Promise<string | null>;
    platform: string;
    webOrigin?: () => string | undefined;
    fetchImpl?: typeof fetch;
    now?: () => number;
}

export type SpotifyRedirectOutcome =
    | { handled: false }
    | { handled: true; ok: true; profile?: SpotifyProfile }
    | { handled: true; ok: false; error: string };

export type { SpotifyTrackRef };
