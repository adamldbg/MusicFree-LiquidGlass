/**
 * Flux réel de la page d’accueil, sans backend Adtify :
 * - Apple Music / iTunes : classements publics (RSS marketing + iTunes RSS par genre,
 *   extraits 30 s obtenus par lookup batch) ;
 * - Deezer : API publique (sélection éditoriale, classements, extraits 30 s).
 *
 * Chaque section est chargée indépendamment et bascule vers une source de repli
 * quand sa source principale échoue. Si aucune source ne répond, la section
 * rejette : l’UI affiche un état vide honnête sans bloquer le reste de l’accueil.
 * Aucune donnée n’est inventée ni simulée.
 */
import type {
    HomeFeedEntry,
    HomeFeedMediaType,
    HomeFeedProvider,
    HomeFeedSection,
    HomeFeedSectionId,
    HomeFeedSeeds,
    HomeFeedServiceDeps,
} from './types';
import type { AlbumItemBase, MusicItem } from '@/types';

export type {
    HomeFeedEntry,
    HomeFeedMediaType,
    HomeFeedProvider,
    HomeFeedSection,
    HomeFeedSectionId,
    HomeFeedSeeds,
    HomeFeedServiceDeps,
} from './types';

const DEEZER_API = 'https://api.deezer.com';
const ITUNES_API = 'https://itunes.apple.com';
const APPLE_RSS = 'https://itunes.apple.com/fr/rss';
const APPLE_MARKETING = 'https://rss.marketingtools.apple.com/api/v2/fr/music';

/** Genres Apple Music utilisés pour les rails « ambiances ». */
const GENRE_POP = 14;
const GENRE_RAP = 18;
const GENRE_ELECTRO = 17;
/** Genre de repli neutre (Alternatif) pour « Pour découvrir » / sélection générale. */
const GENRE_ALTERNATIVE = 20;

const SECTION_LIMIT = 20;
const MAX_SEED_TERMS = 4;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

function list(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

async function requestJson(
    url: string,
    fetchImpl: typeof fetch,
): Promise<unknown> {
    const response = await fetchImpl(url);
    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }
    return response.json();
}

/** Identifiants d’entrées du flux RSS iTunes (`feed.entry[].id.attributes['im:id']`). */
function rssEntryIds(body: unknown): string[] {
    const feed = isRecord(body) && isRecord(body.feed) ? body.feed : undefined;
    if (!feed) {
        return [];
    }
    const rawEntries = feed.entry;
    const entries = Array.isArray(rawEntries)
        ? rawEntries
        : rawEntries
        ? [rawEntries]
        : [];
    const ids: string[] = [];
    for (const entry of entries) {
        if (
            !isRecord(entry) ||
            !isRecord(entry.id) ||
            !isRecord(entry.id.attributes)
        ) {
            continue;
        }
        const id = str(entry.id.attributes['im:id']);
        if (id) {
            ids.push(id);
        }
    }
    return ids;
}

/** Identifiants du flux Apple Marketing Tools (`feed.results[].id`). */
function marketingIds(body: unknown): string[] {
    const feed = isRecord(body) && isRecord(body.feed) ? body.feed : undefined;
    if (!feed) {
        return [];
    }
    const ids: string[] = [];
    for (const entry of list(feed.results)) {
        if (!isRecord(entry)) {
            continue;
        }
        const id = entry.id != null ? String(entry.id) : '';
        if (id) {
            ids.push(id);
        }
    }
    return ids;
}

// ——— Mapping catalogue (mêmes règles que la recherche intégrée) ———

function appleArtwork(raw: unknown): string {
    const url = str(raw);
    return url ? url.replace(/\/\d+x\d+bb\./, '/600x600bb.') : '';
}

function mapDeezerTrack(raw: unknown): MusicItem | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.id != null ? String(raw.id) : '';
    const title = str(raw.title);
    if (!id || !title) {
        return null;
    }
    const album = isRecord(raw.album) ? raw.album : undefined;
    const preview = str(raw.preview);
    return {
        platform: 'Deezer',
        id,
        title,
        artist: isRecord(raw.artist) ? str(raw.artist.name) : '',
        album: album ? str(album.title) : '',
        artwork: album ? str(album.cover_big) || str(album.cover_medium) : '',
        duration:
            typeof raw.duration === 'number' && Number.isFinite(raw.duration)
                ? raw.duration
                : 0,
        ...(preview ? { url: preview } : {}),
        ...(str(raw.isrc) ? { isrc: str(raw.isrc) } : {}),
        ...(str(raw.link) ? { sourceUrl: str(raw.link) } : {}),
        preview: Boolean(preview),
    };
}

function mapDeezerAlbum(raw: unknown): AlbumItemBase | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.id != null ? String(raw.id) : '';
    const title = str(raw.title);
    if (!id || !title) {
        return null;
    }
    return {
        platform: 'Deezer',
        id,
        title,
        artist: isRecord(raw.artist) ? str(raw.artist.name) : '',
        artwork: str(raw.cover_big) || str(raw.cover_medium),
        ...(typeof raw.nb_tracks === 'number' &&
        Number.isFinite(raw.nb_tracks)
            ? { worksNum: raw.nb_tracks }
            : {}),
    };
}

function mapAppleTrack(raw: unknown): MusicItem | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.trackId != null ? String(raw.trackId) : '';
    const title = str(raw.trackName);
    if (!id || !title) {
        return null;
    }
    const preview = str(raw.previewUrl);
    const ms =
        typeof raw.trackTimeMillis === 'number' &&
        Number.isFinite(raw.trackTimeMillis)
            ? raw.trackTimeMillis
            : undefined;
    return {
        platform: 'Apple Music',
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

function mapAppleAlbum(raw: unknown): AlbumItemBase | null {
    if (!isRecord(raw)) {
        return null;
    }
    const id = raw.collectionId != null ? String(raw.collectionId) : '';
    const title = str(raw.collectionName);
    if (!id || !title) {
        return null;
    }
    return {
        platform: 'Apple Music',
        id,
        title,
        artist: str(raw.artistName),
        artwork: appleArtwork(raw.artworkUrl100),
        ...(typeof raw.trackCount === 'number' &&
        Number.isFinite(raw.trackCount)
            ? { worksNum: raw.trackCount }
            : {}),
        ...(str(raw.releaseDate) ? { date: str(raw.releaseDate) } : {}),
    };
}

function normalizeText(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function toEntries(
    items: readonly (MusicItem | AlbumItemBase)[],
    provider: HomeFeedProvider,
    mediaType: HomeFeedMediaType,
): HomeFeedEntry[] {
    return items.map(item => {
        const artist = 'artist' in item ? item.artist ?? '' : '';
        const artwork = 'artwork' in item ? item.artwork ?? '' : '';
        return {
            key: `${provider}:${mediaType}:${item.id}`,
            provider,
            mediaType,
            item,
            title: item.title,
            artist,
            artwork,
        };
    });
}

function dedupeTracks(items: readonly MusicItem[]): MusicItem[] {
    const seen = new Set<string>();
    const out: MusicItem[] = [];
    for (const item of items) {
        const key = `${item.platform}:${item.id}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        out.push(item);
    }
    return out;
}

/** Terms de recherche réels déduits des favoris puis de l’historique (artiste, sinon titre). */
function pickSeedTerms(seeds: readonly MusicItem[]): string[] {
    const terms: string[] = [];
    const seen = new Set<string>();
    for (const item of seeds) {
        const raw = (item.artist || '').trim() || (item.title || '').trim();
        const key = normalizeText(raw);
        if (!key || seen.has(key)) {
            continue;
        }
        seen.add(key);
        terms.push(raw);
        if (terms.length >= MAX_SEED_TERMS) {
            break;
        }
    }
    return terms;
}

function section(
    id: HomeFeedSectionId,
    items: HomeFeedEntry[],
    personalized?: boolean,
): HomeFeedSection {
    return personalized === undefined ? { id, items } : { id, items, personalized };
}

export class HomeFeedService {
    readonly #fetch: typeof fetch;

    constructor(deps: HomeFeedServiceDeps = {}) {
        this.#fetch = deps.fetchImpl ?? ((input, init) => fetch(input, init));
    }

    /** Charge une section réelle. Rejette si aucune source ne répond ou si le flux est vide. */
    async getSection(
        id: HomeFeedSectionId,
        seeds?: HomeFeedSeeds,
    ): Promise<HomeFeedSection> {
        switch (id) {
            case 'trending':
                return this.#trending();
            case 'weekly':
                return this.#weekly();
            case 'discover':
                return this.#discover();
            case 'pop':
                return this.#genre(id, GENRE_POP);
            case 'rap':
                return this.#genre(id, GENRE_RAP);
            case 'electro':
                return this.#genre(id, GENRE_ELECTRO);
            case 'recommended':
                return this.#recommended(seeds);
        }
    }

    // ——— Apple Music / iTunes ———

    async #appleTracksFromIds(ids: readonly string[]): Promise<MusicItem[]> {
        const unique = [...new Set(ids)].slice(0, 25);
        if (unique.length === 0) {
            return [];
        }
        const body = await requestJson(
            `${ITUNES_API}/lookup?id=${unique.join(
                ',',
            )}&entity=song&country=fr`,
            this.#fetch,
        );
        const rawResults = isRecord(body) ? list(body.results) : [];
        const byId = new Map<string, unknown>();
        for (const raw of rawResults) {
            if (isRecord(raw) && raw.trackId != null) {
                byId.set(String(raw.trackId), raw);
            }
        }
        const out: MusicItem[] = [];
        for (const id of unique) {
            const raw = byId.get(id);
            if (!raw) {
                continue;
            }
            const item = mapAppleTrack(raw);
            // Seules les pistes avec extrait réel sont gardées : le tap lance toujours l’extrait.
            if (item && item.url) {
                out.push(item);
            }
        }
        return out.slice(0, SECTION_LIMIT);
    }

    async #appleTracksFromRss(path: string): Promise<MusicItem[]> {
        const body = await requestJson(`${APPLE_RSS}/${path}`, this.#fetch);
        return this.#appleTracksFromIds(rssEntryIds(body));
    }

    async #appleMarketTracks(path: string): Promise<MusicItem[]> {
        const body = await requestJson(
            `${APPLE_MARKETING}/${path}`,
            this.#fetch,
        );
        return this.#appleTracksFromIds(marketingIds(body));
    }

    async #appleAlbumsFromIds(
        ids: readonly string[],
    ): Promise<AlbumItemBase[]> {
        const unique = [...new Set(ids)].slice(0, 25);
        if (unique.length === 0) {
            return [];
        }
        const body = await requestJson(
            `${ITUNES_API}/lookup?id=${unique.join(
                ',',
            )}&entity=album&country=fr`,
            this.#fetch,
        );
        const rawResults = isRecord(body) ? list(body.results) : [];
        const byId = new Map<string, unknown>();
        for (const raw of rawResults) {
            if (isRecord(raw) && raw.collectionId != null) {
                byId.set(String(raw.collectionId), raw);
            }
        }
        const out: AlbumItemBase[] = [];
        for (const id of unique) {
            const raw = byId.get(id);
            if (!raw) {
                continue;
            }
            const item = mapAppleAlbum(raw);
            if (item) {
                out.push(item);
            }
        }
        return out.slice(0, SECTION_LIMIT);
    }

    async #appleSearchTracks(
        term: string,
        limit: number,
    ): Promise<MusicItem[]> {
        const body = await requestJson(
            `${ITUNES_API}/search?term=${encodeURIComponent(
                term,
            )}&entity=song&limit=${limit}&country=fr`,
            this.#fetch,
        );
        const rawResults = isRecord(body) ? list(body.results) : [];
        const out: MusicItem[] = [];
        for (const raw of rawResults) {
            const item = mapAppleTrack(raw);
            if (item && item.url) {
                out.push(item);
            }
        }
        return out;
    }

    // ——— Deezer public ———

    async #deezerEditorialTracks(): Promise<MusicItem[]> {
        const body = await requestJson(
            `${DEEZER_API}/editorial/0/charts`,
            this.#fetch,
        );
        const tracksNode =
            isRecord(body) && isRecord(body.tracks) ? body.tracks : undefined;
        const rawTracks = tracksNode ? list(tracksNode.data) : [];
        return rawTracks
            .map(raw => mapDeezerTrack(raw))
            .filter((item): item is MusicItem => item !== null && Boolean(item.url))
            .slice(0, SECTION_LIMIT);
    }

    async #deezerChartTracks(): Promise<MusicItem[]> {
        const body = await requestJson(
            `${DEEZER_API}/chart/0/tracks?limit=${SECTION_LIMIT}`,
            this.#fetch,
        );
        const rawTracks = isRecord(body) ? list(body.data) : [];
        return rawTracks
            .map(raw => mapDeezerTrack(raw))
            .filter((item): item is MusicItem => item !== null && Boolean(item.url))
            .slice(0, SECTION_LIMIT);
    }

    async #deezerEditorialAlbums(): Promise<AlbumItemBase[]> {
        const body = await requestJson(
            `${DEEZER_API}/editorial/0/selection?limit=${SECTION_LIMIT}`,
            this.#fetch,
        );
        const rawAlbums = isRecord(body) ? list(body.data) : [];
        return rawAlbums
            .map(raw => mapDeezerAlbum(raw))
            .filter((item): item is AlbumItemBase => item !== null)
            .slice(0, SECTION_LIMIT);
    }

    // ——— Sections ———

    async #trending(): Promise<HomeFeedSection> {
        try {
            const items = await this.#appleMarketTracks(
                'most-played/25/songs.json',
            );
            if (items.length > 0) {
                return section(
                    'trending',
                    toEntries(items, 'apple', 'music'),
                );
            }
        } catch {
            // Apple indisponible : repli Deezer ci-dessous.
        }
        const fallback = await this.#deezerChartTracks();
        if (fallback.length === 0) {
            throw new Error('Aucune tendance réelle disponible');
        }
        return section('trending', toEntries(fallback, 'deezer', 'music'));
    }

    async #weekly(): Promise<HomeFeedSection> {
        try {
            const albums = await this.#deezerEditorialAlbums();
            if (albums.length > 0) {
                return section('weekly', toEntries(albums, 'deezer', 'album'));
            }
        } catch {
            // Deezer indisponible : repli Apple ci-dessous.
        }
        const body = await requestJson(
            `${APPLE_MARKETING}/most-played/25/albums.json`,
            this.#fetch,
        );
        const albums = await this.#appleAlbumsFromIds(marketingIds(body));
        if (albums.length === 0) {
            throw new Error('Aucune sélection d’albums disponible');
        }
        return section('weekly', toEntries(albums, 'apple', 'album'));
    }

    async #discover(): Promise<HomeFeedSection> {
        try {
            const tracks = await this.#deezerEditorialTracks();
            if (tracks.length > 0) {
                return section('discover', toEntries(tracks, 'deezer', 'music'));
            }
        } catch {
            // Deezer indisponible : repli Apple ci-dessous.
        }
        const tracks = await this.#appleTracksFromRss(
            `topsongs/limit=${SECTION_LIMIT}/genre=${GENRE_ALTERNATIVE}/json`,
        );
        if (tracks.length === 0) {
            throw new Error('Aucune découverte réelle disponible');
        }
        return section('discover', toEntries(tracks, 'apple', 'music'));
    }

    async #genre(
        id: HomeFeedSectionId,
        genreId: number,
    ): Promise<HomeFeedSection> {
        const tracks = await this.#appleTracksFromRss(
            `topsongs/limit=${SECTION_LIMIT}/genre=${genreId}/json`,
        );
        if (tracks.length === 0) {
            throw new Error('Aucun classement de genre disponible');
        }
        return section(id, toEntries(tracks, 'apple', 'music'));
    }

    async #recommended(seeds?: HomeFeedSeeds): Promise<HomeFeedSection> {
        const profile = dedupeTracks([
            ...(seeds?.favorites ?? []),
            ...(seeds?.history ?? []),
        ]);
        if (profile.length === 0) {
            return this.#generalRecommendation();
        }
        try {
            const terms = pickSeedTerms(profile);
            const knownKeys = new Set(
                profile.map(item => `${item.platform}:${item.id}`),
            );
            const knownTitles = new Set(
                profile.map(
                    item =>
                        `${normalizeText(item.title)}|${normalizeText(
                            item.artist || '',
                        )}`,
                ),
            );
            const results = await Promise.all(
                terms.map(term => this.#appleSearchTracks(term, 8)),
            );
            const collected: MusicItem[] = [];
            for (const batch of results) {
                for (const item of batch) {
                    if (knownKeys.has(`${item.platform}:${item.id}`)) {
                        continue;
                    }
                    if (
                        knownTitles.has(
                            `${normalizeText(item.title)}|${normalizeText(
                                item.artist || '',
                            )}`,
                        )
                    ) {
                        continue;
                    }
                    collected.push(item);
                }
            }
            const items = dedupeTracks(collected).slice(0, SECTION_LIMIT);
            if (items.length > 0) {
                return section(
                    'recommended',
                    toEntries(items, 'apple', 'music'),
                    true,
                );
            }
        } catch {
            // Recherche personnalisée indisponible : repli neutre explicite ci-dessous.
        }
        return this.#generalRecommendation();
    }

    /** Sélection générale neutre : jamais présentée comme personnalisée. */
    async #generalRecommendation(): Promise<HomeFeedSection> {
        try {
            const tracks = await this.#appleTracksFromRss(
                `topsongs/limit=${SECTION_LIMIT}/genre=${GENRE_ALTERNATIVE}/json`,
            );
            if (tracks.length > 0) {
                return section(
                    'recommended',
                    toEntries(tracks, 'apple', 'music'),
                    false,
                );
            }
        } catch {
            // Apple indisponible : repli Deezer ci-dessous.
        }
        const fallback = await this.#deezerChartTracks();
        if (fallback.length === 0) {
            throw new Error('Aucune sélection réelle disponible');
        }
        return section(
            'recommended',
            toEntries(fallback, 'deezer', 'music'),
            false,
        );
    }
}

export let homeFeed: HomeFeedService;
export function provideHomeFeed(instance: HomeFeedService): void {
    homeFeed = instance;
}
