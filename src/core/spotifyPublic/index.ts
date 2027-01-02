/**
 * Lecture d'une playlist, d'un album ou d'une piste Spotify publique depuis
 * la page embed publique open.spotify.com (données publiques de la page
 * partagée, sans compte Spotify, sans identifiant client et sans clé API).
 * Aucun contournement de DRM : seuls le titre, les artistes, la durée et la
 * pochette publique sont lus. Les erreurs sont explicites (lien invalide,
 * contenu privé ou introuvable, réseau, réponse illisible).
 */
import type { SpotifyTrackRef } from '@/core/importPlaylists';

export const SPOTIFY_EMBED_BASE = 'https://open.spotify.com/embed';

const SPOTIFY_USER_AGENT =
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';

export type SpotifyPublicLinkType = 'playlist' | 'album' | 'track';

export interface SpotifyPublicLink {
    readonly type: SpotifyPublicLinkType;
    readonly id: string;
}

/** Contenu public lu : nom, pochette et morceaux réels de la page Spotify. */
export interface SpotifyPublicCollection {
    readonly type: SpotifyPublicLinkType;
    readonly id: string;
    readonly name: string;
    readonly description?: string;
    readonly ownerName?: string;
    readonly coverUrl?: string;
    readonly total: number;
    readonly tracks: readonly SpotifyTrackRef[];
}

export type SpotifyPublicErrorCode =
    | 'invalid_link'
    | 'not_found'
    | 'private'
    | 'network'
    | 'unavailable';

/** Erreur typée : l'interface traduit `code`, le message reste lisible tel quel. */
export class SpotifyPublicError extends Error {
    readonly code: SpotifyPublicErrorCode;

    constructor(code: SpotifyPublicErrorCode, message: string) {
        super(message);
        this.name = 'SpotifyPublicError';
        this.code = code;
    }
}

const ID_RE = /^[A-Za-z0-9]{10,32}$/;
const NEXT_DATA_RE = /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

function num(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value)
        ? value
        : undefined;
}

function isLinkType(value: string): value is SpotifyPublicLinkType {
    return value === 'playlist' || value === 'album' || value === 'track';
}

/**
 * Extrait le type et l'identifiant d'un lien partagé Spotify :
 * - https://open.spotify.com/playlist/ID (avec ?si=, /intl-fr/, /embed/)
 * - https://open.spotify.com/album/ID, https://open.spotify.com/track/ID
 * - spotify:playlist:ID (URI Spotify)
 * Retourne null si le lien n'est pas un lien Spotify valide.
 */
export function parseSpotifyShareLink(input: string): SpotifyPublicLink | null {
    const raw = input.trim();
    if (!raw) {
        return null;
    }
    if (/^spotify:/i.test(raw)) {
        const parts = raw.split(':').filter(Boolean);
        const type = parts[1]?.toLowerCase();
        const id = parts[2];
        if (type && id && isLinkType(type) && ID_RE.test(id)) {
            return { type, id };
        }
        return null;
    }
    const withoutQuery = raw.split(/[?#]/)[0] ?? '';
    const match = withoutQuery.match(
        /^(?:https?:\/\/)?(?:www\.)?(?:open|play)\.spotify\.com\/(.+)$/i,
    );
    const rest = match?.[1];
    if (!rest) {
        return null;
    }
    const segments = rest.split('/').filter(Boolean);
    for (let index = 0; index < segments.length - 1; index += 1) {
        const type = segments[index]?.toLowerCase() ?? '';
        const id = segments[index + 1] ?? '';
        if (isLinkType(type) && ID_RE.test(id)) {
            return { type, id };
        }
    }
    return null;
}

/** Choisit la plus grande image disponible (coverArt ou visualIdentity). */
function coverFromEntity(entity: Record<string, unknown>): string | undefined {
    const coverArt = isRecord(entity.coverArt) ? entity.coverArt : undefined;
    const sources =
        coverArt && Array.isArray(coverArt.sources) ? coverArt.sources : [];
    let cover = '';
    let coverArea = -1;
    for (const source of sources) {
        if (!isRecord(source)) {
            continue;
        }
        const url = str(source.url);
        const width = num(source.width) ?? 0;
        const height = num(source.height) ?? 0;
        const area = width * height;
        if (url && area >= coverArea) {
            cover = url;
            coverArea = area;
        }
    }
    if (cover) {
        return cover;
    }
    const visual = isRecord(entity.visualIdentity)
        ? entity.visualIdentity
        : undefined;
    const images = visual && Array.isArray(visual.image) ? visual.image : [];
    let visualCover = '';
    let visualArea = -1;
    for (const image of images) {
        if (!isRecord(image)) {
            continue;
        }
        const url = str(image.url);
        const area = (num(image.maxWidth) ?? 0) * (num(image.maxHeight) ?? 0);
        if (url && area > visualArea) {
            visualCover = url;
            visualArea = area;
        }
    }
    return visualCover || undefined;
}

function extractArtists(raw: Record<string, unknown>): string[] {
    const artists: string[] = [];
    if (Array.isArray(raw.artists)) {
        for (const artist of raw.artists) {
            const name = isRecord(artist)
                ? str(artist.name)
                : typeof artist === 'string'
                ? artist
                : '';
            const trimmed = name.trim();
            if (trimmed) {
                artists.push(trimmed);
            }
        }
    }
    if (artists.length === 0) {
        const subtitle = str(raw.subtitle);
        for (const part of subtitle.split(',')) {
            const trimmed = part.trim();
            if (trimmed) {
                artists.push(trimmed);
            }
        }
    }
    return artists;
}

function extractTrackId(raw: Record<string, unknown>): string | undefined {
    const uri = str(raw.uri);
    const match = /^spotify:track:([A-Za-z0-9]+)$/.exec(uri);
    if (match?.[1]) {
        return match[1];
    }
    const direct = str(raw.id);
    return ID_RE.test(direct) ? direct : undefined;
}

function parseTrack(
    raw: unknown,
    artwork: string | undefined,
    album: string | undefined,
): SpotifyTrackRef | null {
    if (!isRecord(raw)) {
        return null;
    }
    const name = (str(raw.title) || str(raw.name)).trim();
    if (!name) {
        return null;
    }
    const id = extractTrackId(raw);
    const artists = extractArtists(raw);
    const durationMs =
        num(raw.duration) ?? num(raw.durationMs) ?? num(raw.duration_ms);
    return {
        ...(id ? { id } : {}),
        name,
        artists,
        ...(album ? { album } : {}),
        ...(durationMs !== undefined ? { durationMs } : {}),
        ...(artwork ? { artwork } : {}),
    };
}

/**
 * Analyse le HTML de la page embed publique (`__NEXT_DATA__`) et retourne
 * les morceaux réels. Lève une SpotifyPublicError honnête si la page ne
 * contient pas de contenu lisible (privé, introuvable, format changé).
 */
export function parseSpotifyEmbedHtml(
    html: string,
    link: SpotifyPublicLink,
): SpotifyPublicCollection {
    const match = NEXT_DATA_RE.exec(html);
    const json = match?.[1];
    if (!json) {
        throw new SpotifyPublicError(
            'unavailable',
            'Réponse Spotify illisible : la page publique a changé de format.',
        );
    }
    let data: unknown;
    try {
        data = JSON.parse(json) as unknown;
    } catch {
        throw new SpotifyPublicError(
            'unavailable',
            'Réponse Spotify illisible : la page publique a changé de format.',
        );
    }
    const props =
        isRecord(data) && isRecord(data.props) ? data.props : undefined;
    const pageProps =
        props && isRecord(props.pageProps) ? props.pageProps : undefined;
    if (!pageProps) {
        throw new SpotifyPublicError(
            'unavailable',
            'Réponse Spotify illisible : la page publique a changé de format.',
        );
    }
    const state = isRecord(pageProps.state) ? pageProps.state : undefined;
    const stateData = state && isRecord(state.data) ? state.data : undefined;
    const entity =
        stateData && isRecord(stateData.entity) ? stateData.entity : undefined;

    if (!entity) {
        const status = num(pageProps.status);
        const title = str(pageProps.title).toLowerCase();
        const description = str(pageProps.description).toLowerCase();
        const haystack = `${title} ${description}`;
        if (
            status === 403 ||
            /private|privée|privado|log ?in|sign ?in|connexion/.test(haystack)
        ) {
            throw new SpotifyPublicError(
                'private',
                'Cette playlist est privée : impossible à lire sans connexion Spotify.',
            );
        }
        if (status === 404 || status === 400 || status === 410) {
            throw new SpotifyPublicError(
                'not_found',
                'Playlist, album ou piste introuvable sur Spotify (lien supprimé ou incorrect).',
            );
        }
        throw new SpotifyPublicError(
            'not_found',
            'Contenu introuvable ou privé : Spotify ne fournit pas ses morceaux sans connexion.',
        );
    }

    const name = (str(entity.name) || str(entity.title)).trim();
    const coverUrl = coverFromEntity(entity);
    const rawTracks = Array.isArray(entity.trackList)
        ? entity.trackList
        : link.type === 'track'
        ? [entity]
        : [];
    const album = link.type === 'album' && name ? name : undefined;
    const tracks: SpotifyTrackRef[] = [];
    for (const raw of rawTracks) {
        const track = parseTrack(raw, coverUrl, album);
        if (track) {
            tracks.push(track);
        }
    }
    if (tracks.length === 0) {
        throw new SpotifyPublicError(
            'not_found',
            'Aucun morceau lisible dans ce contenu Spotify (vide ou indisponible).',
        );
    }
    const ownerName =
        str(entity.subtitle).trim() ||
        (Array.isArray(entity.authors)
            ? entity.authors
                  .map(author => (isRecord(author) ? str(author.name) : ''))
                  .filter(Boolean)
                  .join(', ')
            : '');
    return {
        type: link.type,
        id: link.id,
        name: name || 'Spotify',
        ...(ownerName && ownerName !== name ? { ownerName } : {}),
        ...(coverUrl ? { coverUrl } : {}),
        total: tracks.length,
        tracks,
    };
}

export interface SpotifyPublicClientDeps {
    fetchImpl?: typeof fetch;
}

/** Client de lecture publique Spotify (injecté avec le fetch XHR natif). */
export class SpotifyPublicClient {
    readonly #fetch: typeof fetch;

    constructor(deps: SpotifyPublicClientDeps = {}) {
        this.#fetch = deps.fetchImpl ?? ((input, init) => fetch(input, init));
    }

    async fetchCollection(
        link: string,
        signal?: AbortSignal,
    ): Promise<SpotifyPublicCollection> {
        const parsed = parseSpotifyShareLink(link);
        if (!parsed) {
            throw new SpotifyPublicError(
                'invalid_link',
                'Lien Spotify invalide. Collez un lien open.spotify.com de playlist, d’album ou de piste.',
            );
        }
        let response: Response;
        try {
            response = await this.#fetch(
                `${SPOTIFY_EMBED_BASE}/${parsed.type}/${parsed.id}`,
                {
                    headers: {
                        Accept: 'text/html,application/xhtml+xml',
                        'User-Agent': SPOTIFY_USER_AGENT,
                    },
                    ...(signal ? { signal } : {}),
                },
            );
        } catch (error) {
            if ((error as { name?: string }).name === 'AbortError') {
                throw error;
            }
            throw new SpotifyPublicError(
                'network',
                'Impossible de joindre Spotify : vérifiez la connexion Internet.',
            );
        }
        if (response.status === 404) {
            throw new SpotifyPublicError(
                'not_found',
                'Playlist, album ou piste introuvable sur Spotify (lien supprimé ou incorrect).',
            );
        }
        if (!response.ok) {
            throw new SpotifyPublicError(
                'unavailable',
                `Spotify n’a pas répondu correctement (HTTP ${response.status}).`,
            );
        }
        let html: string;
        try {
            html = await response.text();
        } catch {
            throw new SpotifyPublicError(
                'unavailable',
                'Réponse Spotify illisible : la page publique a changé de format.',
            );
        }
        return parseSpotifyEmbedHtml(html, parsed);
    }
}

/** Liaison live fournie par app/container (même schéma que catalogSearch). */
let spotifyPublic: SpotifyPublicClient;

function provideSpotifyPublic(instance: SpotifyPublicClient): void {
    spotifyPublic = instance;
}

export { spotifyPublic, provideSpotifyPublic };
export type { SpotifyTrackRef };
