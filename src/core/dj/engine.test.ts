import { mediaKey } from '@/utils/media';

import { generateDjRecommendations, readItemGenres } from './engine';

import type { DjLibraryInput } from './types';
import type { MusicItem } from '@/types';

function makeItem(
    id: string,
    overrides: Partial<MusicItem> & { genre?: unknown; genres?: unknown } = {},
): MusicItem {
    return {
        platform: 'test',
        id,
        title: `Titre ${id}`,
        artist: `Artiste ${id}`,
        album: 'Album test',
        artwork: '',
        duration: 180,
        ...overrides,
    } as MusicItem;
}

function emptyLibrary(overrides: Partial<DjLibraryInput> = {}): DjLibraryInput {
    return {
        liked: [],
        history: [],
        playlists: [],
        local: [],
        downloaded: [],
        ...overrides,
    };
}

const keys = (items: readonly MusicItem[]): string[] =>
    items.map(item => item.id);

const ALL_MOODS = [
    'mix',
    'favorites',
    'discover',
    'throwback',
    'artists',
    'long',
    'short',
    'offline',
] as const;

describe('moteur Votre DJ — recommandations locales', () => {
    it('mélange les sources réelles sans doublon et reste déterministe', () => {
        const a = makeItem('a', { title: 'Alpha', artist: 'A' });
        const b = makeItem('b', { title: 'Beta', artist: 'B' });
        const c = makeItem('c', { title: 'Gamma', artist: 'C' });
        const d = makeItem('d', { title: 'Delta', artist: 'D' });
        const e = makeItem('e', { title: 'Epsilon', artist: 'E' });
        const recent = makeItem('recent', {
            title: 'Récent',
            artist: 'Récent artiste',
        });
        const library = emptyLibrary({
            liked: [a],
            history: [recent, b, a],
            playlists: [{ id: 'pl1', title: 'Playlist', items: [c, a] }],
            local: [d],
            downloaded: [e],
        });

        const first = generateDjRecommendations(library, {
            mood: 'mix',
            seed: 42,
            limit: 10,
            recentWindow: 1,
        });
        const second = generateDjRecommendations(library, {
            mood: 'mix',
            seed: 42,
            limit: 10,
            recentWindow: 1,
        });

        expect(keys(first.items).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
        expect(keys(first.items)).not.toContain('recent');
        expect(keys(second.items)).toEqual(keys(first.items));
        expect(first.stats).toMatchObject({
            uniqueTracks: 6,
            likedTracks: 1,
            historyEntries: 3,
            playlistTracks: 2,
            localTracks: 1,
            downloadedTracks: 1,
        });
    });

    it('ne remet jamais un titre écouté récemment', () => {
        const recent = makeItem('a', { artist: 'A' });
        const older = makeItem('b', { artist: 'B' });
        const liked = makeItem('c', { artist: 'C' });
        const library = emptyLibrary({
            liked: [recent, older, liked],
            history: [recent, older],
        });

        const result = generateDjRecommendations(library, {
            mood: 'favorites',
            seed: 1,
            limit: 10,
        });
        expect(keys(result.items)).toEqual(['c']);
    });

    it('respecte la fenêtre récente personnalisée', () => {
        const recent = makeItem('a');
        const older = makeItem('b');
        const library = emptyLibrary({
            liked: [recent, older],
            history: [recent, older],
        });

        const result = generateDjRecommendations(library, {
            mood: 'favorites',
            recentWindow: 1,
            limit: 10,
        });
        expect(keys(result.items)).toEqual(['b']);
    });

    it('ne répète pas le même artiste tout de suite et évite celui du dernier morceau', () => {
        const lastPlayed = makeItem('h0', {
            title: 'Dernier',
            artist: 'Artiste X',
        });
        const x1 = makeItem('x1', {
            title: 'X un',
            artist: 'Artiste X',
        });
        const x2 = makeItem('x2', {
            title: 'X deux',
            artist: 'Artiste X',
        });
        const y1 = makeItem('y1', {
            title: 'Y un',
            artist: 'Artiste Y',
        });
        const z1 = makeItem('z1', {
            title: 'Z un',
            artist: 'Artiste Z',
        });
        const library = emptyLibrary({
            liked: [x1, x2, y1, z1],
            history: [lastPlayed],
        });

        const result = generateDjRecommendations(library, {
            mood: 'favorites',
            seed: 3,
            limit: 10,
        });
        expect(result.items).toHaveLength(4);
        expect(result.items[0]?.artist).not.toBe('Artiste X');
        for (let i = 1; i < result.items.length; i += 1) {
            expect(result.items[i]?.artist).not.toBe(
                result.items[i - 1]?.artist,
            );
        }
    });

    it('signale une limite quand seul le même artiste est disponible', () => {
        const x1 = makeItem('x1', { artist: 'Artiste X' });
        const x2 = makeItem('x2', { artist: 'Artiste X' });
        const library = emptyLibrary({ liked: [x1, x2] });

        const result = generateDjRecommendations(library, {
            mood: 'favorites',
            limit: 10,
        });
        expect(result.items).toHaveLength(2);
        expect(result.limited).toBe(true);
    });

    it('déduplique le même titre et le même artiste venant de deux plugins', () => {
        const p1 = makeItem('same', {
            platform: 'plugin-a',
            title: 'Même chanson',
            artist: 'Même artiste',
        });
        const p2 = makeItem('same', {
            platform: 'plugin-b',
            title: 'Même chanson',
            artist: 'Même artiste',
        });
        const library = emptyLibrary({ liked: [p1, p2] });

        const result = generateDjRecommendations(library, {
            mood: 'favorites',
            limit: 10,
        });
        expect(result.items).toHaveLength(1);
    });

    it('reste utilisable avec des données manquantes et le dit honnêtement', () => {
        const only = makeItem('a', { artist: 'A' });
        const library = emptyLibrary({ liked: [only] });

        const result = generateDjRecommendations(library, {
            mood: 'favorites',
            limit: 10,
        });
        expect(keys(result.items)).toEqual(['a']);
        expect(result.limited).toBe(true);
        expect(result.missing).toEqual(
            expect.arrayContaining([
                'history',
                'playlists',
                'local',
                'downloaded',
                'genres',
            ]),
        );
    });

    it('lit les genres fournis par les sources quand ils existent', () => {
        const rock = makeItem('a', { genre: 'Rock, Indie' });
        const pop = makeItem('b', { genres: ['Pop'] });
        const jazz = makeItem('c');
        const library = emptyLibrary({
            liked: [rock, pop, jazz],
            genresByKey: { [mediaKey(jazz)]: ['Jazz'] },
        });

        expect(readItemGenres(rock)).toEqual(['rock', 'indie']);
        expect(readItemGenres(pop)).toEqual(['pop']);
        const result = generateDjRecommendations(library, {
            mood: 'favorites',
            limit: 10,
        });
        expect(result.stats.genres).toBe(4);
        expect(result.missing).not.toContain('genres');
    });

    it('ne marque pas limité quand assez de titres et genres sont disponibles', () => {
        const liked = Array.from({ length: 8 }, (_, index) =>
            makeItem(`t${index}`, {
                artist: `Artiste ${index}`,
                genre: index % 2 === 0 ? 'Rock' : 'Pop',
            }),
        );
        const result = generateDjRecommendations(emptyLibrary({ liked }), {
            mood: 'favorites',
            limit: 8,
        });
        expect(result.items).toHaveLength(8);
        expect(result.limited).toBe(false);
    });

    it('renvoie une ambiance vide avec une raison claire', () => {
        const track = makeItem('a', { artist: 'A' });
        const cases: Array<{
            mood: (typeof ALL_MOODS)[number];
            library: DjLibraryInput;
            reason: string;
        }> = [
            {
                mood: 'favorites',
                library: emptyLibrary({ history: [track] }),
                reason: 'no-liked',
            },
            {
                mood: 'discover',
                library: emptyLibrary({ liked: [track], history: [track] }),
                reason: 'no-discover',
            },
            {
                mood: 'throwback',
                library: emptyLibrary({ liked: [track], history: [track] }),
                reason: 'no-throwback',
            },
            {
                mood: 'artists',
                library: emptyLibrary({ history: [track] }),
                reason: 'no-artists',
            },
            {
                mood: 'long',
                library: emptyLibrary({
                    liked: [makeItem('d', { duration: 0 })],
                }),
                reason: 'no-duration',
            },
            {
                mood: 'short',
                library: emptyLibrary({
                    liked: [makeItem('d', { duration: 0 })],
                }),
                reason: 'no-duration',
            },
            {
                mood: 'offline',
                library: emptyLibrary({ liked: [track] }),
                reason: 'no-offline',
            },
            {
                mood: 'favorites',
                library: emptyLibrary({
                    liked: [track],
                    history: [track],
                }),
                reason: 'recent-only',
            },
        ];

        for (const testCase of cases) {
            const result = generateDjRecommendations(testCase.library, {
                mood: testCase.mood,
                limit: 10,
            });
            expect(result.items).toEqual([]);
            expect(result.emptyReason).toBe(testCase.reason);
            expect(result.limited).toBe(true);
        }
    });

    it('renvoie no-data pour une bibliothèque totalement vide, pour les 8 ambiances', () => {
        for (const mood of ALL_MOODS) {
            const result = generateDjRecommendations(emptyLibrary(), { mood });
            expect(result.items).toEqual([]);
            expect(result.emptyReason).toBe('no-data');
            expect(result.limited).toBe(true);
            expect(result.missing).toEqual([
                'liked',
                'history',
                'playlists',
                'local',
                'downloaded',
                'genres',
            ]);
        }
    });

    it('choisit les morceaux les plus longs ou les plus courts selon la durée réelle', () => {
        const short = makeItem('short', { duration: 20 });
        const medium = makeItem('medium', { duration: 100 });
        const long = makeItem('long', { duration: 500 });
        const library = emptyLibrary({
            liked: [short, medium, long],
        });

        const longest = generateDjRecommendations(library, {
            mood: 'long',
            seed: 7,
            limit: 3,
        });
        const shortest = generateDjRecommendations(library, {
            mood: 'short',
            seed: 7,
            limit: 3,
        });
        expect(longest.items[0]?.id).toBe('long');
        expect(shortest.items[0]?.id).toBe('short');
    });

    it('utilise l’historique ancien pour les retrouvailles et exclut le récent', () => {
        const history = Array.from({ length: 10 }, (_, index) =>
            makeItem(`h${index}`, {
                artist: `Artiste ${index}`,
                title: `Titre ${index}`,
            }),
        );
        const result = generateDjRecommendations(emptyLibrary({ history }), {
            mood: 'throwback',
            limit: 10,
            recentWindow: 8,
        });
        expect(keys(result.items).sort()).toEqual(['h8', 'h9']);
    });

    it('reste utilisable avec un petit historique grâce à la fenêtre récente par défaut', () => {
        const history = Array.from({ length: 5 }, (_, index) =>
            makeItem(`h${index}`, {
                artist: `Artiste ${index}`,
                title: `Titre ${index}`,
            }),
        );
        const result = generateDjRecommendations(emptyLibrary({ history }), {
            mood: 'mix',
            limit: 10,
        });
        expect(keys(result.items).sort()).toEqual(['h3', 'h4']);
        expect(result.limited).toBe(true);
    });

    it('ne propose en découverte que des titres jamais écoutés', () => {
        const played = makeItem('played', { artist: 'A' });
        const freshLiked = makeItem('freshLiked', { artist: 'B' });
        const freshPlaylist = makeItem('freshPlaylist', { artist: 'C' });
        const result = generateDjRecommendations(
            emptyLibrary({
                liked: [played, freshLiked],
                history: [played],
                playlists: [
                    {
                        id: 'pl',
                        title: 'Playlist',
                        items: [freshPlaylist, played],
                    },
                ],
            }),
            { mood: 'discover', limit: 10 },
        );
        expect(keys(result.items).sort()).toEqual([
            'freshLiked',
            'freshPlaylist',
        ]);
        expect(keys(result.items)).not.toContain('played');
    });

    it('artistes fidèles : uniquement les artistes appuyés par les favoris ou playlists', () => {
        const likedA = makeItem('a', { artist: 'Artiste A' });
        const playlistB = makeItem('b', { artist: 'Artiste B' });
        const historyOnlyC = makeItem('c', { artist: 'Artiste C' });
        const result = generateDjRecommendations(
            emptyLibrary({
                liked: [likedA],
                playlists: [
                    {
                        id: 'pl',
                        title: 'Playlist',
                        items: [playlistB],
                    },
                ],
                history: [historyOnlyC],
            }),
            { mood: 'artists', limit: 10 },
        );
        expect(keys(result.items).sort()).toEqual(['a', 'b']);
    });

    it('hors ligne : uniquement les morceaux locaux ou téléchargés', () => {
        const likedOnline = makeItem('online', { artist: 'A' });
        const local = makeItem('local', {
            artist: 'B',
            platform: 'local',
        });
        const downloaded = makeItem('downloaded', { artist: 'C' });
        const result = generateDjRecommendations(
            emptyLibrary({
                liked: [likedOnline],
                local: [local],
                downloaded: [downloaded],
            }),
            { mood: 'offline', limit: 10 },
        );
        expect(keys(result.items).sort()).toEqual(['downloaded', 'local']);
    });

    it('rafraîchit les suggestions sans remettre d’abord les titres déjà proposés', () => {
        const liked = ['a', 'b', 'c', 'd'].map(id =>
            makeItem(id, { title: `Titre ${id}`, artist: `Artiste ${id}` }),
        );
        const library = emptyLibrary({ liked });

        const first = generateDjRecommendations(library, {
            mood: 'favorites',
            seed: 1,
            limit: 2,
        });
        expect(first.items).toHaveLength(2);
        const second = generateDjRecommendations(library, {
            mood: 'favorites',
            seed: 2,
            limit: 2,
            excludeKeys: first.items.map(item => mediaKey(item)),
        });
        expect(second.items).toHaveLength(2);
        for (const item of second.items) {
            expect(keys(first.items)).not.toContain(item.id);
        }
    });

    it('change l’ordre avec la graine quand assez de titres existent', () => {
        const liked = ['a', 'b', 'c', 'd', 'e', 'f'].map(id =>
            makeItem(id, { title: `Titre ${id}`, artist: `Artiste ${id}` }),
        );
        const library = emptyLibrary({ liked });
        const orders = new Set(
            [1, 2, 3, 4, 5].map(seed =>
                keys(
                    generateDjRecommendations(library, {
                        mood: 'favorites',
                        seed,
                        limit: 6,
                    }).items,
                ).join(','),
            ),
        );
        expect(orders.size).toBeGreaterThan(1);
    });
});
