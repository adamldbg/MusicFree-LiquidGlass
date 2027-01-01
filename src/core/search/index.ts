/**
 * Recherche multi-catalogues réelle, sans backend Adtify :
 * - Deezer : API publique officielle (catalogue + extraits 30 s, sans compte)
 * - Apple Music : API publique iTunes Search (catalogue + extraits 30 s, sans compte)
 * - Spotify : Web API avec le jeton OAuth du compte connecté (aucun secret dans l'app)
 * - YouTube Music, TIDAL, SoundCloud : aucun accès public sans clé/OAuth → état explicite
 * Les plugins source installés par l'utilisateur restent une source séparée, affichée à côté.
 */
import type {
    CatalogCollection,
    CatalogProviderId,
    CatalogProviderInfo,
    CatalogSearchItem,
    CatalogSearchResult,
    CatalogSearchServiceDeps,
    CatalogSearchType,
} from './types';
import type {
    AlbumItemBase,
    ArtistItem,
    MusicItem,
    PlaylistItemBase,
} from '@/types';

export const DEEZER_API = 'https://api.deezer.com';
export const ITUNES_API = 'https://itunes.apple.com';
export const SPOTIFY_SEARCH_API = 'https://api.spotify.com/v1';

export const PROVIDER_LABEL: Record<CatalogProviderId, string> = {
    spotify: 'Spotify',
    deezer: 'Deezer',
    apple: 'Apple Music',
    youtube: 'YouTube Music',
    tidal: 'TIDAL',
    soundcloud: 'SoundCloud',
};

/** Plateforme stockée dans les items : sert de Tag d'origine et de clé de lecture. */
export const PROVIDER_PLATFORM: Record<CatalogProviderId, string> = {
    spotify: 'Spotify',
    deezer: 'Deezer',
    apple: 'Apple Music',
    youtube: 'YouTube Music',
    tidal: 'TIDAL',
    soundcloud: 'SoundCloud',
};

const PAGE_SIZE = 25;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown, fallback = ''): string {
    return typeof value === 'string' ? value : fallback;
}

function num(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value)
        ? value
        : undefined;
}

function list(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

async function requestJson(
    url: string,
    fetchImpl: typeof fetch,
    init?: RequestInit,
): Promise<unknown> {
    const response = await fetchImpl(url, init);
    if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try {
            const body = (await response.json()) as unknown;
            if (isRecord(body)) {
                const err = body.error;
                if (typeof err === 'string') {
                    detail = err;
                } else if (isRecord(err) && typeof err.message === 'string') {
                    detail = err.message;
                }
            }
        } catch {
            // corps non JSON : garder le statut
        }
        throw new Error(`${detail} (${response.status})`);
    }
    return response.json();
}

function qs(params: Record<string, string | number | undefined>): string {
    return Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== '')
        .map(
            ([key, value]) =>
                `${encodeURIComponent(key)}=${encodeURIComponent(
                    String(value),
                )}`,
        )
        .join('&');
}

// ——— Mapping Deezer ———

function deezerTrack(raw: unknown): MusicItem | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.id != null ? String(raw.id) : '';
    const title = str(raw.title);
    if (!id || !title) {
        return null;
    }
    const artist = isRecord(raw.artist) ? str(raw.artist.name) : '';
    const album = isRecord(raw.album) ? raw.album : undefined;
    const artwork = album
        ? str(album.cover_big) || str(album.cover_medium)
        : '';
    const preview = str(raw.preview);
    return {
        platform: PROVIDER_PLATFORM.deezer,
        id,
        title,
        artist,
        album: album ? str(album.title) : '',
        artwork,
        duration: num(raw.duration) ?? 0,
        ...(preview ? { url: preview } : {}),
        ...(str(raw.isrc) ? { isrc: str(raw.isrc) } : {}),
        ...(str(raw.link) ? { sourceUrl: str(raw.link) } : {}),
        preview: Boolean(preview),
    };
}

function deezerAlbum(raw: unknown): AlbumItemBase | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.id != null ? String(raw.id) : '';
    const title = str(raw.title);
    if (!id || !title) {
        return null;
    }
    return {
        platform: PROVIDER_PLATFORM.deezer,
        id,
        title,
        artist: isRecord(raw.artist) ? str(raw.artist.name) : '',
        artwork: str(raw.cover_big) || str(raw.cover_medium),
        ...(num(raw.nb_tracks) !== undefined
            ? { worksNum: num(raw.nb_tracks) }
            : {}),
    };
}

function deezerArtist(raw: unknown): ArtistItem | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.id != null ? String(raw.id) : '';
    const name = str(raw.name);
    if (!id || !name) {
        return null;
    }
    return {
        platform: PROVIDER_PLATFORM.deezer,
        id,
        name,
        avatar: str(raw.picture_big) || str(raw.picture_medium),
        ...(num(raw.nb_fan) !== undefined ? { fans: num(raw.nb_fan) } : {}),
        ...(num(raw.nb_album) !== undefined
            ? { worksNum: num(raw.nb_album) }
            : {}),
    };
}

function deezerPlaylist(raw: unknown): PlaylistItemBase | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.id != null ? String(raw.id) : '';
    const title = str(raw.title);
    if (!id || !title) {
        return null;
    }
    const owner = isRecord(raw.user) ? str(raw.user.name) : '';
    return {
        platform: PROVIDER_PLATFORM.deezer,
        id,
        title,
        artist: owner,
        artwork: str(raw.picture_big) || str(raw.picture_medium),
        ...(num(raw.nb_tracks) !== undefined
            ? { worksNum: num(raw.nb_tracks) }
            : {}),
    };
}

// ——— Mapping Apple Music / iTunes ———

function appleArtwork(raw: unknown): string {
    const url = str(raw);
    return url ? url.replace(/\/\d+x\d+bb\./, '/600x600bb.') : '';
}

function appleTrack(raw: unknown): MusicItem | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.trackId != null ? String(raw.trackId) : '';
    const title = str(raw.trackName);
    if (!id || !title) {
        return null;
    }
    const preview = str(raw.previewUrl);
    const ms = num(raw.trackTimeMillis);
    return {
        platform: PROVIDER_PLATFORM.apple,
        id,
        title,
        artist: str(raw.artistName),
        album: str(raw.collectionName),
        artwork: appleArtwork(raw.artworkUrl100),
        duration: ms !== undefined ? Math.round(ms / 1000) : 0,
        ...(preview ? { url: preview } : {}),
        ...(str(raw.isrc) ? { isrc: str(raw.isrc) } : {}),
        ...(str(raw.trackViewUrl) ? { sourceUrl: str(raw.trackViewUrl) } : {}),
        preview: Boolean(preview),
    };
}

function appleAlbum(raw: unknown): AlbumItemBase | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.collectionId != null ? String(raw.collectionId) : '';
    const title = str(raw.collectionName);
    if (!id || !title) {
        return null;
    }
    return {
        platform: PROVIDER_PLATFORM.apple,
        id,
        title,
        artist: str(raw.artistName),
        artwork: appleArtwork(raw.artworkUrl100),
        ...(num(raw.trackCount) !== undefined
            ? { worksNum: num(raw.trackCount) }
            : {}),
        ...(str(raw.releaseDate) ? { date: str(raw.releaseDate) } : {}),
    };
}

function appleArtist(raw: unknown): ArtistItem | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.artistId != null ? String(raw.artistId) : '';
    const name = str(raw.artistName);
    if (!id || !name) {
        return null;
    }
    return {
        platform: PROVIDER_PLATFORM.apple,
        id,
        name,
        ...(str(raw.primaryGenreName)
            ? { description: str(raw.primaryGenreName) }
            : {}),
    };
}

// ——— Mapping Spotify ———

function spotifyImages(raw: unknown): string {
    const images = list(raw);
    for (const image of images) {
        if (isRecord(image) && str(image.url)) {
            return str(image.url);
        }
    }
    return '';
}

function spotifyArtists(raw: unknown): string {
    return list(raw)
        .map(artist => (isRecord(artist) ? str(artist.name) : ''))
        .filter(Boolean)
        .join(', ');
}

function spotifyTrack(raw: unknown, albumOverride?: unknown): MusicItem | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = str(raw.id);
    const title = str(raw.name);
    if (!id || !title) {
        return null;
    }
    const album = isRecord(raw.album) ? raw.album : albumOverride;
    const albumRec = isRecord(album) ? album : undefined;
    const ms = num(raw.duration_ms);
    // Les aperçus Spotify ne sont pas garantis ; on ne les invente jamais.
    const preview = str(raw.preview_url);
    return {
        platform: PROVIDER_PLATFORM.spotify,
        id,
        title,
        artist: spotifyArtists(raw.artists),
        album: albumRec ? str(albumRec.name) : '',
        artwork: albumRec ? spotifyImages(albumRec.images) : '',
        duration: ms !== undefined ? Math.round(ms / 1000) : 0,
        ...(preview ? { url: preview } : {}),
        ...(isRecord(raw.external_urls) && str(raw.external_urls.spotify)
            ? { sourceUrl: str(raw.external_urls.spotify) }
            : {}),
        preview: Boolean(preview),
    };
}

function spotifyAlbum(raw: unknown): AlbumItemBase | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = str(raw.id);
    const title = str(raw.name);
    if (!id || !title) {
        return null;
    }
    return {
        platform: PROVIDER_PLATFORM.spotify,
        id,
        title,
        artist: spotifyArtists(raw.artists),
        artwork: spotifyImages(raw.images),
        ...(num(raw.total_tracks) !== undefined
            ? { worksNum: num(raw.total_tracks) }
            : {}),
        ...(str(raw.release_date) ? { date: str(raw.release_date) } : {}),
    };
}

function spotifyArtist(raw: unknown): ArtistItem | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = str(raw.id);
    const name = str(raw.name);
    if (!id || !name) {
        return null;
    }
    const followers = isRecord(raw.followers)
        ? num(raw.followers.total)
        : undefined;
    return {
        platform: PROVIDER_PLATFORM.spotify,
        id,
        name,
        avatar: spotifyImages(raw.images),
        ...(followers !== undefined ? { fans: followers } : {}),
    };
}

function spotifyPlaylist(raw: unknown): PlaylistItemBase | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = str(raw.id);
    const title = str(raw.name);
    if (!id || !title) {
        return null;
    }
    const owner = isRecord(raw.owner) ? raw.owner : undefined;
    const tracks = isRecord(raw.tracks) ? raw.tracks : undefined;
    return {
        platform: PROVIDER_PLATFORM.spotify,
        id,
        title,
        artist: owner ? str(owner.display_name) || str(owner.id) : undefined,
        artwork: spotifyImages(raw.images),
        ...(tracks && num(tracks.total) !== undefined
            ? { worksNum: num(tracks.total) }
            : {}),
        ...(str(raw.description) ? { description: str(raw.description) } : {}),
    };
}

export class CatalogSearchService {
    readonly #deps: CatalogSearchServiceDeps;
    readonly #fetch: typeof fetch;

    constructor(deps: CatalogSearchServiceDeps) {
        this.#deps = deps;
        this.#fetch = deps.fetchImpl ?? ((input, init) => fetch(input, init));
    }

    /** États réels des catalogues, à afficher tels quels. */
    getProviderInfos(hasSpotify: boolean): CatalogProviderInfo[] {
        return [
            {
                id: 'spotify',
                label: PROVIDER_LABEL.spotify,
                status: hasSpotify ? 'ready' : 'needs_account',
                types: ['music', 'album', 'artist', 'playlist'],
                detail: hasSpotify
                    ? 'Recherche via votre compte Spotify connecté. Lecture complète avec un plugin source.'
                    : 'Connectez votre compte Spotify dans Paramètres → Comptes pour rechercher dans Spotify.',
            },
            {
                id: 'deezer',
                label: PROVIDER_LABEL.deezer,
                status: 'ready',
                types: ['music', 'album', 'artist', 'playlist'],
                detail: 'Catalogue public Deezer (extraits 30 s). Connexion au compte et import de playlists indisponibles (inscriptions API suspendues).',
            },
            {
                id: 'apple',
                label: PROVIDER_LABEL.apple,
                status: 'ready',
                types: ['music', 'album', 'artist'],
                detail: 'Catalogue public Apple Music via iTunes Search (extraits 30 s). Recherche de playlists non prise en charge par cette API.',
            },
            {
                id: 'youtube',
                label: PROVIDER_LABEL.youtube,
                status: 'api_key_required',
                types: [],
                detail: 'Clé API YouTube Data v3 requise : non configurée dans cette app.',
            },
            {
                id: 'tidal',
                label: PROVIDER_LABEL.tidal,
                status: 'api_key_required',
                types: [],
                detail: 'Identifiant client TIDAL et OAuth requis : non configurés dans cette app.',
            },
            {
                id: 'soundcloud',
                label: PROVIDER_LABEL.soundcloud,
                status: 'api_key_required',
                types: [],
                detail: 'Client ID SoundCloud requis : non configuré dans cette app.',
            },
        ];
    }

    supports(provider: CatalogProviderId, type: CatalogSearchType): boolean {
        if (provider === 'deezer' || provider === 'spotify') {
            return true;
        }
        if (provider === 'apple') {
            return type !== 'playlist';
        }
        return false;
    }

    async search(
        provider: CatalogProviderId,
        type: CatalogSearchType,
        query: string,
        page = 1,
    ): Promise<CatalogSearchResult> {
        const trimmed = query.trim();
        if (!trimmed) {
            return { data: [], isEnd: true };
        }
        if (provider === 'deezer') {
            return this.#searchDeezer(type, trimmed, page);
        }
        if (provider === 'apple') {
            return this.#searchApple(type, trimmed, page);
        }
        if (provider === 'spotify') {
            return this.#searchSpotify(type, trimmed, page);
        }
        throw new Error(
            `${PROVIDER_LABEL[provider]} : accès API non configuré (clé ou OAuth requis).`,
        );
    }

    async getCollection(
        provider: CatalogProviderId,
        type: Exclude<CatalogSearchType, 'music'>,
        id: string,
    ): Promise<CatalogCollection> {
        if (provider === 'deezer') {
            return this.#deezerCollection(type, id);
        }
        if (provider === 'apple') {
            if (type === 'playlist') {
                throw new Error(
                    'Apple Music : les playlists ne sont pas prises en charge par l’API iTunes Search.',
                );
            }
            return this.#appleCollection(type, id);
        }
        if (provider === 'spotify') {
            return this.#spotifyCollection(type, id);
        }
        throw new Error(
            `${PROVIDER_LABEL[provider]} : accès API non configuré.`,
        );
    }

    // ——— Deezer ———

    async #searchDeezer(
        type: CatalogSearchType,
        query: string,
        page: number,
    ): Promise<CatalogSearchResult> {
        const endpoint =
            type === 'music'
                ? 'search'
                : type === 'album'
                ? 'search/album'
                : type === 'artist'
                ? 'search/artist'
                : 'search/playlist';
        const url = `${DEEZER_API}/${endpoint}?${qs({
            q: query,
            limit: PAGE_SIZE,
            index: (page - 1) * PAGE_SIZE,
            output: 'json',
        })}`;
        const body = await requestJson(url, this.#fetch);
        const rawItems = isRecord(body) ? list(body.data) : [];
        const data = rawItems
            .map(item => {
                if (type === 'music') {
                    return deezerTrack(item);
                }
                if (type === 'album') {
                    return deezerAlbum(item);
                }
                if (type === 'artist') {
                    return deezerArtist(item);
                }
                return deezerPlaylist(item);
            })
            .filter((item): item is CatalogSearchItem => item !== null);
        const hasNext =
            isRecord(body) &&
            typeof body.next === 'string' &&
            body.next.length > 0;
        return { data, isEnd: !hasNext };
    }

    async #deezerCollection(
        type: Exclude<CatalogSearchType, 'music'>,
        id: string,
    ): Promise<CatalogCollection> {
        const safeId = encodeURIComponent(id);
        if (type === 'album') {
            const body = await requestJson(
                `${DEEZER_API}/album/${safeId}`,
                this.#fetch,
            );
            if (!isRecord(body)) {
                throw new Error('Réponse Deezer album invalide');
            }
            const tracksRoot = isRecord(body.tracks) ? body.tracks : undefined;
            const tracks = list(tracksRoot?.data)
                .map(item => deezerTrack(item))
                .filter((item): item is MusicItem => item !== null);
            return {
                title: str(body.title, id),
                subtitle: isRecord(body.artist) ? str(body.artist.name) : '',
                artwork: str(body.cover_big) || str(body.cover_medium),
                tracks,
            };
        }
        if (type === 'artist') {
            const [artistBody, topBody] = await Promise.all([
                requestJson(`${DEEZER_API}/artist/${safeId}`, this.#fetch),
                requestJson(
                    `${DEEZER_API}/artist/${safeId}/top?limit=25`,
                    this.#fetch,
                ),
            ]);
            const artist = isRecord(artistBody) ? artistBody : {};
            const rawTracks = isRecord(topBody) ? list(topBody.data) : [];
            return {
                title: str(artist.name, id),
                subtitle: 'Deezer',
                artwork: str(artist.picture_big) || str(artist.picture_medium),
                tracks: rawTracks
                    .map(item => deezerTrack(item))
                    .filter((item): item is MusicItem => item !== null),
            };
        }
        const body = await requestJson(
            `${DEEZER_API}/playlist/${safeId}`,
            this.#fetch,
        );
        if (!isRecord(body)) {
            throw new Error('Réponse Deezer playlist invalide');
        }
        const tracksRoot = isRecord(body.tracks) ? body.tracks : undefined;
        return {
            title: str(body.title, id),
            subtitle: isRecord(body.user) ? str(body.user.name) : '',
            artwork: str(body.picture_big) || str(body.picture_medium),
            tracks: list(tracksRoot?.data)
                .map(item => deezerTrack(item))
                .filter((item): item is MusicItem => item !== null),
        };
    }

    // ——— Apple Music / iTunes ———

    async #searchApple(
        type: CatalogSearchType,
        query: string,
        page: number,
    ): Promise<CatalogSearchResult> {
        if (type === 'playlist') {
            throw new Error(
                'Apple Music : la recherche de playlists n’est pas prise en charge par l’API iTunes Search.',
            );
        }
        const entity =
            type === 'music'
                ? 'song'
                : type === 'album'
                ? 'album'
                : 'musicArtist';
        const url = `${ITUNES_API}/search?${qs({
            term: query,
            media: 'music',
            entity,
            limit: PAGE_SIZE,
            offset: (page - 1) * PAGE_SIZE,
            country: 'FR',
        })}`;
        const body = await requestJson(url, this.#fetch);
        const rawItems = isRecord(body) ? list(body.results) : [];
        const data = rawItems
            .map(item => {
                if (type === 'music') {
                    return appleTrack(item);
                }
                if (type === 'album') {
                    return appleAlbum(item);
                }
                return appleArtist(item);
            })
            .filter(
                (item): item is MusicItem | AlbumItemBase | ArtistItem =>
                    item !== null,
            );
        const count = isRecord(body) ? num(body.resultCount) ?? data.length : 0;
        return { data, isEnd: page * PAGE_SIZE >= count };
    }

    async #appleCollection(
        type: Exclude<CatalogSearchType, 'music'>,
        id: string,
    ): Promise<CatalogCollection> {
        const url = `${ITUNES_API}/lookup?${qs({
            id,
            entity: 'song',
            limit: 200,
            country: 'FR',
        })}`;
        const body = await requestJson(url, this.#fetch);
        const results = isRecord(body) ? list(body.results) : [];
        const first = results.find(isRecord);
        const header = results.find(item => {
            if (!isRecord(item)) {
                return false;
            }
            return type === 'album'
                ? item.wrapperType === 'collection'
                : item.wrapperType === 'artist';
        });
        const tracks = results
            .filter(item => isRecord(item) && item.wrapperType === 'track')
            .map(item => appleTrack(item))
            .filter((item): item is MusicItem => item !== null);
        const headerRec = isRecord(header) ? header : first;
        const rec = headerRec && isRecord(headerRec) ? headerRec : {};
        return {
            title:
                type === 'album'
                    ? str(rec.collectionName, id)
                    : str(rec.artistName, id),
            subtitle:
                type === 'album'
                    ? str(rec.artistName)
                    : str(rec.primaryGenreName) || 'Apple Music',
            artwork:
                type === 'album' ? appleArtwork(rec.artworkUrl100) : undefined,
            tracks,
        };
    }

    // ——— Spotify ———

    async #spotifyGet(
        path: string,
        query?: Record<string, string | number | undefined>,
    ): Promise<unknown> {
        let token: string;
        try {
            token = await this.#deps.getSpotifyToken();
        } catch {
            throw new Error(
                'Spotify : connectez votre compte dans Paramètres → Comptes.',
            );
        }
        const url = `${SPOTIFY_SEARCH_API}${path}${
            query ? `?${qs(query)}` : ''
        }`;
        return requestJson(url, this.#fetch, {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
            },
        });
    }

    async #searchSpotify(
        type: CatalogSearchType,
        query: string,
        page: number,
    ): Promise<CatalogSearchResult> {
        const spotifyType = type === 'music' ? 'track' : type; // album | artist | playlist
        const body = await this.#spotifyGet('/search', {
            q: query,
            type: spotifyType,
            limit: PAGE_SIZE,
            offset: (page - 1) * PAGE_SIZE,
        });
        if (!isRecord(body)) {
            return { data: [], isEnd: true };
        }
        const key = `${spotifyType}s`;
        const root = isRecord(body[key])
            ? (body[key] as Record<string, unknown>)
            : {};
        const rawItems = list(root.items);
        const data = rawItems
            .map(item => {
                if (type === 'music') {
                    return spotifyTrack(item);
                }
                if (type === 'album') {
                    return spotifyAlbum(item);
                }
                if (type === 'artist') {
                    return spotifyArtist(item);
                }
                return spotifyPlaylist(item);
            })
            .filter((item): item is CatalogSearchItem => item !== null);
        const next = str(root.next);
        return { data, isEnd: !next };
    }

    async #spotifyCollection(
        type: Exclude<CatalogSearchType, 'music'>,
        id: string,
    ): Promise<CatalogCollection> {
        const safeId = encodeURIComponent(id);
        if (type === 'album') {
            const body = await this.#spotifyGet(`/albums/${safeId}`);
            if (!isRecord(body)) {
                throw new Error('Réponse Spotify album invalide');
            }
            const tracksRoot = isRecord(body.tracks) ? body.tracks : undefined;
            const tracks = list(tracksRoot?.items)
                .map(item => spotifyTrack(item, body))
                .filter((item): item is MusicItem => item !== null);
            return {
                title: str(body.name, id),
                subtitle: spotifyArtists(body.artists),
                artwork: spotifyImages(body.images),
                tracks,
            };
        }
        if (type === 'artist') {
            const [artistBody, topBody] = await Promise.all([
                this.#spotifyGet(`/artists/${safeId}`),
                this.#spotifyGet(`/artists/${safeId}/top-tracks`, {
                    market: 'FR',
                }),
            ]);
            const artist = isRecord(artistBody) ? artistBody : {};
            const tracks = (isRecord(topBody) ? list(topBody.tracks) : [])
                .map(item => spotifyTrack(item))
                .filter((item): item is MusicItem => item !== null);
            return {
                title: str(artist.name, id),
                subtitle: 'Spotify',
                artwork: spotifyImages(artist.images),
                tracks,
            };
        }
        // Playlist : nouvel endpoint 2026 `/items`, tolérance ancien champ `track`.
        const body = await this.#spotifyGet(`/playlists/${safeId}/items`, {
            limit: 100,
        });
        const rawItems = isRecord(body) ? list(body.items) : [];
        const tracks: MusicItem[] = [];
        for (const entry of rawItems) {
            if (!isRecord(entry)) {
                continue;
            }
            const trackRaw =
                entry.item ??
                entry.track ??
                (isRecord(entry.item) ? entry.item : undefined);
            const item = spotifyTrack(trackRaw);
            if (item) {
                tracks.push(item);
            }
        }
        return {
            title: str(body && isRecord(body) ? body.name : '', id),
            subtitle: 'Spotify',
            artwork:
                body && isRecord(body) ? spotifyImages(body.images) : undefined,
            tracks,
        };
    }
}

/** Liaison live fournie par app/container (même schéma que accounts/player). */
let catalogSearch: CatalogSearchService;

function provideCatalogSearch(instance: CatalogSearchService): void {
    catalogSearch = instance;
}

export { catalogSearch, provideCatalogSearch };
export type {
    CatalogCollection,
    CatalogProviderId,
    CatalogProviderInfo,
    CatalogProviderStatus,
    CatalogSearchItem,
    CatalogSearchResult,
    CatalogSearchServiceDeps,
    CatalogSearchType,
} from './types';
