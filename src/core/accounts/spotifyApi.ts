import type {
    SpotifyProfile,
    SpotifyPlaylistPage,
    SpotifyPlaylistSummary,
    SpotifyTokens,
    SpotifyTrackRef,
    SpotifyTracksPage,
} from './types';

export const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
export const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
export const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';
export const SPOTIFY_DASHBOARD_URL = 'https://developer.spotify.com/dashboard';

/** Scopes nécessaires : playlists privées/collaboratives et profil. */
export const SPOTIFY_SCOPES = [
    'playlist-read-private',
    'playlist-read-collaborative',
    'user-read-private',
] as const;

export type FetchLike = typeof fetch;

export class SpotifyApiError extends Error {
    readonly status?: number;
    readonly code?: string;

    constructor(message: string, status?: number, code?: string) {
        super(message);
        this.name = 'SpotifyApiError';
        this.status = status;
        this.code = code;
    }
}

function formEncode(params: Record<string, string>): string {
    return Object.entries(params)
        .map(
            ([key, value]) =>
                `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
        )
        .join('&');
}

export interface AuthorizeUrlOptions {
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    state: string;
    scopes?: readonly string[];
}

/** Construit l'URL d'autorisation OAuth 2.0 avec PKCE (aucun secret client). */
export function buildSpotifyAuthorizeUrl({
    clientId,
    redirectUri,
    codeChallenge,
    state,
    scopes = SPOTIFY_SCOPES,
}: AuthorizeUrlOptions): string {
    const query = formEncode({
        client_id: clientId,
        response_type: 'code',
        redirect_uri: redirectUri,
        code_challenge_method: 'S256',
        code_challenge: codeChallenge,
        state,
        scope: scopes.join(' '),
    });
    return `${SPOTIFY_AUTHORIZE_URL}?${query}`;
}

async function readError(
    response: Response,
): Promise<{ message: string; code?: string }> {
    let message = `HTTP ${response.status}`;
    let code: string | undefined;
    try {
        const data = (await response.json()) as {
            error?: unknown;
            error_description?: unknown;
        };
        if (typeof data.error === 'string') {
            code = data.error;
            message =
                typeof data.error_description === 'string' &&
                data.error_description.length > 0
                    ? `${data.error}: ${data.error_description}`
                    : data.error;
        }
    } catch {
        // réponse non JSON : garder le statut HTTP
    }
    return { message, ...(code !== undefined ? { code } : {}) };
}

function parseTokenPayload(
    data: unknown,
    previousRefreshToken?: string,
    now = Date.now(),
): SpotifyTokens {
    if (typeof data !== 'object' || data === null) {
        throw new SpotifyApiError('Réponse de jeton Spotify invalide');
    }
    const record = data as Record<string, unknown>;
    if (typeof record.access_token !== 'string' || record.access_token === '') {
        throw new SpotifyApiError('Jeton d’accès Spotify absent de la réponse');
    }
    const expiresIn =
        typeof record.expires_in === 'number' &&
        Number.isFinite(record.expires_in)
            ? record.expires_in
            : 3600;
    const refreshToken =
        typeof record.refresh_token === 'string' &&
        record.refresh_token.length > 0
            ? record.refresh_token
            : previousRefreshToken;
    return {
        accessToken: record.access_token,
        ...(refreshToken !== undefined ? { refreshToken } : {}),
        expiresAt: now + Math.max(0, expiresIn) * 1000,
        ...(typeof record.scope === 'string' ? { scope: record.scope } : {}),
        ...(typeof record.token_type === 'string'
            ? { tokenType: record.token_type }
            : {}),
    };
}

export interface ExchangeCodeOptions {
    clientId: string;
    redirectUri: string;
    code: string;
    verifier: string;
    fetchImpl?: FetchLike;
    now?: () => number;
}

/** Échange le code d'autorisation contre des jetons (grant_type=authorization_code). */
export async function exchangeSpotifyCode({
    clientId,
    redirectUri,
    code,
    verifier,
    fetchImpl = fetch,
    now = Date.now,
}: ExchangeCodeOptions): Promise<SpotifyTokens> {
    const response = await fetchImpl(SPOTIFY_TOKEN_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formEncode({
            grant_type: 'authorization_code',
            code,
            redirect_uri: redirectUri,
            client_id: clientId,
            code_verifier: verifier,
        }),
    });
    if (!response.ok) {
        const error = await readError(response);
        throw new SpotifyApiError(
            `Échange du code Spotify impossible : ${error.message}`,
            response.status,
            error.code,
        );
    }
    return parseTokenPayload(await response.json(), undefined, now());
}

export interface RefreshOptions {
    clientId: string;
    refreshToken: string;
    fetchImpl?: FetchLike;
    now?: () => number;
}

/** Rafraîchit le jeton d'accès avec le refresh_token (sans secret client). */
export async function refreshSpotifyAccessToken({
    clientId,
    refreshToken,
    fetchImpl = fetch,
    now = Date.now,
}: RefreshOptions): Promise<SpotifyTokens> {
    const response = await fetchImpl(SPOTIFY_TOKEN_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formEncode({
            grant_type: 'refresh_token',
            refresh_token: refreshToken,
            client_id: clientId,
        }),
    });
    if (!response.ok) {
        const error = await readError(response);
        throw new SpotifyApiError(
            `Rafraîchissement du jeton Spotify impossible : ${error.message}`,
            response.status,
            error.code,
        );
    }
    return parseTokenPayload(await response.json(), refreshToken, now());
}

async function spotifyGet(
    url: string,
    accessToken: string,
    fetchImpl: FetchLike,
): Promise<unknown> {
    const response = await fetchImpl(url, {
        headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
        },
    });
    if (!response.ok) {
        const error = await readError(response);
        throw new SpotifyApiError(
            `Requête Spotify impossible : ${error.message}`,
            response.status,
            error.code,
        );
    }
    return response.json();
}

/** Profil de l'utilisateur connecté (GET /me). */
export async function fetchSpotifyProfile(
    accessToken: string,
    fetchImpl: FetchLike = fetch,
): Promise<SpotifyProfile> {
    const data = (await spotifyGet(
        `${SPOTIFY_API_BASE}/me`,
        accessToken,
        fetchImpl,
    )) as Record<string, unknown>;
    const images = Array.isArray(data.images) ? data.images : [];
    const firstImage = images.find(
        (image): image is { url: string } =>
            typeof image === 'object' &&
            image !== null &&
            typeof (image as { url?: unknown }).url === 'string',
    );
    const id = typeof data.id === 'string' ? data.id : '';
    const displayName =
        typeof data.display_name === 'string' && data.display_name.length > 0
            ? data.display_name
            : id || 'Utilisateur Spotify';
    if (id === '') {
        throw new SpotifyApiError('Profil Spotify sans identifiant');
    }
    return {
        id,
        displayName,
        ...(typeof data.email === 'string' ? { email: data.email } : {}),
        ...(firstImage ? { imageUrl: firstImage.url } : {}),
        ...(typeof data.product === 'string' ? { product: data.product } : {}),
    };
}

/** Page de playlists de l'utilisateur (GET /me/playlists). */
export async function fetchSpotifyPlaylists(
    accessToken: string,
    url = `${SPOTIFY_API_BASE}/me/playlists?limit=50`,
    fetchImpl: FetchLike = fetch,
): Promise<SpotifyPlaylistPage> {
    const data = (await spotifyGet(url, accessToken, fetchImpl)) as Record<
        string,
        unknown
    >;
    const rawItems = Array.isArray(data.items) ? data.items : [];
    const items: SpotifyPlaylistSummary[] = [];
    for (const raw of rawItems) {
        if (typeof raw !== 'object' || raw === null) {
            continue;
        }
        const item = raw as Record<string, unknown>;
        if (typeof item.id !== 'string' || item.id === '') {
            continue;
        }
        const images = Array.isArray(item.images) ? item.images : [];
        const firstImage = images.find(
            (image): image is { url: string } =>
                typeof image === 'object' &&
                image !== null &&
                typeof (image as { url?: unknown }).url === 'string',
        );
        const owner =
            typeof item.owner === 'object' && item.owner !== null
                ? (item.owner as { display_name?: unknown; id?: unknown })
                : undefined;
        const ownerName =
            typeof owner?.display_name === 'string'
                ? owner.display_name
                : typeof owner?.id === 'string'
                ? owner.id
                : undefined;
        const tracks =
            typeof item.tracks === 'object' && item.tracks !== null
                ? (item.tracks as { total?: unknown })
                : undefined;
        items.push({
            id: item.id,
            name:
                typeof item.name === 'string' && item.name.trim().length > 0
                    ? item.name
                    : item.id,
            ...(typeof item.description === 'string' &&
            item.description.length > 0
                ? { description: item.description }
                : {}),
            trackCount:
                typeof tracks?.total === 'number' &&
                Number.isFinite(tracks.total)
                    ? tracks.total
                    : 0,
            ...(firstImage ? { imageUrl: firstImage.url } : {}),
            ...(ownerName !== undefined ? { ownerName } : {}),
            collaborative: item.collaborative === true,
            isPublic: item.public !== false,
        });
    }
    return {
        items,
        ...(typeof data.next === 'string' && data.next.length > 0
            ? { next: data.next }
            : {}),
        ...(typeof data.total === 'number' && Number.isFinite(data.total)
            ? { total: data.total }
            : {}),
    };
}

/** Page de morceaux d'une playlist (GET /playlists/{id}/items — endpoint 2026). */
export async function fetchSpotifyPlaylistTracks(
    accessToken: string,
    playlistId: string,
    url = `${SPOTIFY_API_BASE}/playlists/${encodeURIComponent(
        playlistId,
    )}/items?limit=100`,
    fetchImpl: FetchLike = fetch,
): Promise<SpotifyTracksPage> {
    const data = (await spotifyGet(url, accessToken, fetchImpl)) as Record<
        string,
        unknown
    >;
    const rawItems = Array.isArray(data.items) ? data.items : [];
    const tracks: (SpotifyTrackRef | null)[] = [];
    for (const raw of rawItems) {
        if (typeof raw !== 'object' || raw === null) {
            tracks.push(null);
            continue;
        }
        const entry = raw as Record<string, unknown>;
        // Nouvel endpoint : `item`; ancien : `track`. Les deux sont tolérés.
        const trackRaw = entry.item ?? entry.track;
        if (typeof trackRaw !== 'object' || trackRaw === null) {
            tracks.push(null);
            continue;
        }
        const track = trackRaw as Record<string, unknown>;
        if (track.type !== undefined && track.type !== 'track') {
            tracks.push(null);
            continue;
        }
        if (typeof track.name !== 'string' || track.name.trim().length === 0) {
            tracks.push(null);
            continue;
        }
        const artistsRaw = Array.isArray(track.artists) ? track.artists : [];
        const artists = artistsRaw
            .map(artist =>
                typeof artist === 'object' &&
                artist !== null &&
                typeof (artist as { name?: unknown }).name === 'string'
                    ? (artist as { name: string }).name
                    : '',
            )
            .filter(name => name.length > 0);
        const album =
            typeof track.album === 'object' && track.album !== null
                ? (track.album as Record<string, unknown>)
                : undefined;
        const images = Array.isArray(album?.images) ? album.images : [];
        const firstImage = images.find(
            (image): image is { url: string } =>
                typeof image === 'object' &&
                image !== null &&
                typeof (image as { url?: unknown }).url === 'string',
        );
        const externalIds =
            typeof track.external_ids === 'object' &&
            track.external_ids !== null
                ? (track.external_ids as Record<string, unknown>)
                : undefined;
        const isrc =
            typeof externalIds?.isrc === 'string' && externalIds.isrc.length > 0
                ? externalIds.isrc
                : undefined;
        tracks.push({
            ...(typeof track.id === 'string' ? { id: track.id } : {}),
            name: track.name,
            artists,
            ...(typeof album?.name === 'string' ? { album: album.name } : {}),
            ...(isrc !== undefined ? { isrc } : {}),
            ...(typeof track.duration_ms === 'number' &&
            Number.isFinite(track.duration_ms)
                ? { durationMs: track.duration_ms }
                : {}),
            ...(firstImage ? { artwork: firstImage.url } : {}),
        });
    }
    return {
        tracks,
        ...(typeof data.next === 'string' && data.next.length > 0
            ? { next: data.next }
            : {}),
        ...(typeof data.total === 'number' && Number.isFinite(data.total)
            ? { total: data.total }
            : {}),
    };
}
