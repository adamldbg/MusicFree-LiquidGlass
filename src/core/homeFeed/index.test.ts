import { HomeFeedService } from '.';

import type { MusicItem } from '@/types';

function jsonResponse(body: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    } as Response;
}

function service(
    handler: (url: string) => Response | Promise<Response>,
): HomeFeedService {
    return new HomeFeedService({
        fetchImpl: (async (input: RequestInfo | URL) =>
            handler(String(input))) as typeof fetch,
    });
}

function appleTrackRaw(id: string, overrides: Record<string, unknown> = {}) {
    return {
        wrapperType: 'track',
        kind: 'song',
        trackId: Number(id),
        trackName: `Titre ${id}`,
        artistName: `Artiste ${id}`,
        collectionName: `Album ${id}`,
        artworkUrl100: `https://is1.mzstatic.com/image/${id}/100x100bb.jpg`,
        trackTimeMillis: 200000,
        previewUrl: `https://audio.example/${id}.m4a`,
        trackViewUrl: `https://music.apple.com/fr/album/${id}`,
        ...overrides,
    };
}

function appleAlbumRaw(id: string) {
    return {
        wrapperType: 'collection',
        collectionType: 'Album',
        collectionId: Number(id),
        collectionName: `Album ${id}`,
        artistName: `Artiste ${id}`,
        artworkUrl100: `https://is1.mzstatic.com/image/${id}/100x100bb.jpg`,
        trackCount: 10,
        releaseDate: '2026-12-01T00:00:00Z',
    };
}

function deezerTrackRaw(id: string) {
    return {
        id: Number(id),
        title: `Morceau Deezer ${id}`,
        duration: 180,
        preview: `https://cdnt-preview.example/${id}.mp3`,
        link: `https://www.deezer.com/track/${id}`,
        artist: { name: `Artiste Deezer ${id}` },
        album: {
            title: `Album Deezer ${id}`,
            cover_big: `https://cdn-images.example/${id}-big.jpg`,
            cover_medium: `https://cdn-images.example/${id}-med.jpg`,
        },
    };
}

function deezerAlbumRaw(id: string) {
    return {
        id: Number(id),
        title: `Album Deezer ${id}`,
        artist: { name: `Artiste Deezer ${id}` },
        cover_big: `https://cdn-images.example/album-${id}.jpg`,
        cover_medium: `https://cdn-images.example/album-${id}-med.jpg`,
    };
}

const APPLE_RSS_IDS = ['101', '102', '103'];
const APPLE_MARKETING_IDS = ['201', '202', '203'];

function appleHandler(options: {
    failMarketing?: boolean;
    failRss?: boolean;
    failLookup?: boolean;
    failSearch?: boolean;
} = {}) {
    return (url: string): Response => {
        if (url.includes('rss.marketingtools.apple.com')) {
            if (options.failMarketing) {
                return jsonResponse({}, 503);
            }
            return jsonResponse({
                feed: {
                    results: APPLE_MARKETING_IDS.map(id => ({ id })),
                },
            });
        }
        if (url.includes('/fr/rss/')) {
            if (options.failRss) {
                return jsonResponse({}, 500);
            }
            return jsonResponse({
                feed: {
                    entry: APPLE_RSS_IDS.map(id => ({
                        'im:name': { label: `Titre ${id}` },
                        id: { attributes: { 'im:id': id } },
                    })),
                },
            });
        }
        if (url.includes('/lookup?')) {
            if (options.failLookup) {
                return jsonResponse({}, 500);
            }
            const idParam = new URL(url).searchParams.get('id') ?? '';
            const ids = idParam.split(',').filter(Boolean);
            if (url.includes('entity=album')) {
                return jsonResponse({
                    resultCount: ids.length,
                    results: ids.map(appleAlbumRaw),
                });
            }
            return jsonResponse({
                resultCount: ids.length,
                results: ids.map(id => appleTrackRaw(id)),
            });
        }
        if (url.includes('/search?')) {
            if (options.failSearch) {
                return jsonResponse({}, 500);
            }
            return jsonResponse({
                resultCount: 2,
                results: [
                    appleTrackRaw('301', {
                        trackName: 'Découverte A',
                        artistName: 'Artiste Aimé',
                    }),
                    appleTrackRaw('302', {
                        trackName: 'Découverte B',
                        artistName: 'Artiste Aimé',
                    }),
                ],
            });
        }
        throw new Error(`URL inattendue : ${url}`);
    };
}

describe('HomeFeedService — sections réelles', () => {
    it('Tendances : Apple classement public + lookup des extraits 30 s, pochettes haute résolution', async () => {
        const calls: string[] = [];
        const base = appleHandler();
        const svc = service(url => {
            calls.push(url);
            return base(url);
        });
        const result = await svc.getSection('trending');
        expect(calls[0]).toContain(
            'rss.marketingtools.apple.com/api/v2/fr/music/most-played/25/songs.json',
        );
        expect(calls[1]).toContain(
            'itunes.apple.com/lookup?id=201,202,203&entity=song&country=fr',
        );
        expect(result.personalized).toBeUndefined();
        expect(result.items).toHaveLength(3);
        expect(result.items[0]).toMatchObject({
            provider: 'apple',
            mediaType: 'music',
            title: 'Titre 201',
            artist: 'Artiste 201',
            artwork: 'https://is1.mzstatic.com/image/201/600x600bb.jpg',
        });
        expect(result.items[0]?.item).toMatchObject({
            platform: 'Apple Music',
            id: '201',
            url: 'https://audio.example/201.m4a',
            preview: true,
            duration: 200,
        });
    });

    it('Tendances : si Apple tombe, repli sur le classement réel Deezer', async () => {
        const base = appleHandler({ failMarketing: true });
        const svc = service(url => {
            if (url.includes('api.deezer.com/chart/0/tracks')) {
                return jsonResponse({
                    data: [deezerTrackRaw('11'), deezerTrackRaw('12')],
                });
            }
            return base(url);
        });
        const result = await svc.getSection('trending');
        expect(result.items).toHaveLength(2);
        expect(result.items[0]).toMatchObject({
            provider: 'deezer',
            mediaType: 'music',
            title: 'Morceau Deezer 11',
            artist: 'Artiste Deezer 11',
        });
        expect(result.items[0]?.item).toMatchObject({
            platform: 'Deezer',
            url: 'https://cdnt-preview.example/11.mp3',
            preview: true,
        });
    });

    it('Tendances : Apple sans extrait et Deezer en panne → rejet honnête (section en erreur)', async () => {
        const svc = service(url => {
            if (url.includes('rss.marketingtools.apple.com')) {
                return jsonResponse({}, 503);
            }
            if (url.includes('api.deezer.com')) {
                return jsonResponse({ error: 'quota' }, 403);
            }
            return jsonResponse({}, 500);
        });
        await expect(svc.getSection('trending')).rejects.toThrow();
    });

    it('Sélection de la semaine : albums réels Deezer (sélection éditoriale)', async () => {
        const calls: string[] = [];
        const svc = service(url => {
            calls.push(url);
            return jsonResponse({
                data: [deezerAlbumRaw('21'), deezerAlbumRaw('22')],
            });
        });
        const result = await svc.getSection('weekly');
        expect(calls[0]).toContain(
            'api.deezer.com/editorial/0/selection?limit=20',
        );
        expect(result.items).toHaveLength(2);
        expect(result.items[0]).toMatchObject({
            provider: 'deezer',
            mediaType: 'album',
            title: 'Album Deezer 21',
            artist: 'Artiste Deezer 21',
            artwork: 'https://cdn-images.example/album-21.jpg',
        });
    });

    it('Sélection de la semaine : Deezer disparu → albums réels Apple (classement public + lookup)', async () => {
        const base = appleHandler();
        const svc = service(url => {
            if (url.includes('api.deezer.com')) {
                return jsonResponse({ error: 'discontinued' }, 410);
            }
            return base(url);
        });
        const result = await svc.getSection('weekly');
        expect(result.items).toHaveLength(3);
        expect(result.items[0]).toMatchObject({
            provider: 'apple',
            mediaType: 'album',
            title: 'Album 201',
            artist: 'Artiste 201',
            artwork: 'https://is1.mzstatic.com/image/201/600x600bb.jpg',
        });
        expect(result.items[0]?.item).toMatchObject({
            platform: 'Apple Music',
            id: '201',
            worksNum: 10,
        });
    });

    it('Pour découvrir : morceaux réels Deezer éditoriaux', async () => {
        const svc = service(url => {
            expect(url).toContain('api.deezer.com/editorial/0/charts');
            return jsonResponse({
                tracks: { data: [deezerTrackRaw('31')] },
            });
        });
        const result = await svc.getSection('discover');
        expect(result.items).toHaveLength(1);
        expect(result.items[0]).toMatchObject({
            provider: 'deezer',
            title: 'Morceau Deezer 31',
        });
    });

    it('Pour découvrir : Deezer coupé → classement Apple par genre (Alternatif)', async () => {
        const base = appleHandler();
        const calls: string[] = [];
        const svc = service(url => {
            calls.push(url);
            if (url.includes('api.deezer.com')) {
                return jsonResponse({ error: 'discontinued' }, 410);
            }
            return base(url);
        });
        const result = await svc.getSection('discover');
        expect(
            calls.some(url => url.includes('topsongs/limit=20/genre=20/json')),
        ).toBe(true);
        expect(result.items).toHaveLength(3);
        expect(result.items[0]).toMatchObject({
            provider: 'apple',
            mediaType: 'music',
            title: 'Titre 101',
        });
    });

    it('Genres : Pop / Rap / Électro viennent des classements Apple par genre', async () => {
        const calls: string[] = [];
        const base = appleHandler();
        const svc = service(url => {
            calls.push(url);
            return base(url);
        });
        await svc.getSection('pop');
        await svc.getSection('rap');
        await svc.getSection('electro');
        expect(
            calls.some(url => url.includes('topsongs/limit=20/genre=14/json')),
        ).toBe(true);
        expect(
            calls.some(url => url.includes('topsongs/limit=20/genre=18/json')),
        ).toBe(true);
        expect(
            calls.some(url => url.includes('topsongs/limit=20/genre=17/json')),
        ).toBe(true);
    });

    it('Genres : source en panne → rejet (état vide par section, pas de fausses données)', async () => {
        const svc = service(() => jsonResponse({}, 503));
        await expect(svc.getSection('pop')).rejects.toThrow();
    });

    it('Deezer entièrement coupé : Tendances, Sélection et Pour découvrir restent remplis avec Apple seul', async () => {
        const base = appleHandler();
        const svc = service(url => {
            if (url.includes('api.deezer.com')) {
                throw new Error('Deezer indisponible');
            }
            return base(url);
        });
        const [trending, weekly, discover] = await Promise.all([
            svc.getSection('trending'),
            svc.getSection('weekly'),
            svc.getSection('discover'),
        ]);
        for (const result of [trending, weekly, discover]) {
            expect(result.items.length).toBeGreaterThan(0);
            expect(result.items.every(entry => entry.provider === 'apple')).toBe(
                true,
            );
        }
    });
});

describe('HomeFeedService — Recommandé pour toi (personnalisation réelle)', () => {
    const liked: MusicItem = {
        platform: 'Deezer',
        id: '11',
        title: 'Morceau Deezer 11',
        artist: 'Artiste Aimé',
        album: 'Album Deezer 11',
        artwork: 'https://cdn-images.example/11-big.jpg',
        duration: 180,
        url: 'https://cdnt-preview.example/11.mp3',
        preview: true,
    };

    it('sans historique ni favoris : sélection générale explicitement neutre', async () => {
        const base = appleHandler();
        const calls: string[] = [];
        const svc = service(url => {
            calls.push(url);
            return base(url);
        });
        const result = await svc.getSection('recommended', {
            history: [],
            favorites: [],
        });
        expect(result.personalized).toBe(false);
        expect(result.items.length).toBeGreaterThan(0);
        expect(
            calls.some(url => url.includes('topsongs/limit=20/genre=20/json')),
        ).toBe(true);
        expect(calls.some(url => url.includes('/search?'))).toBe(false);
    });

    it('avec historique/favoris : recherche réelle par artiste aimé, déjà connus exclus', async () => {
        const calls: string[] = [];
        const base = appleHandler();
        const svc = service(url => {
            calls.push(url);
            if (url.includes('/search?')) {
                return jsonResponse({
                    resultCount: 3,
                    results: [
                        // Même titre que le favori : doit être exclu
                        appleTrackRaw('999', {
                            trackName: 'Morceau Deezer 11',
                            artistName: 'Artiste Aimé',
                            previewUrl: 'https://audio.example/999.m4a',
                        }),
                        appleTrackRaw('301', {
                            trackName: 'Découverte A',
                            artistName: 'Artiste Aimé',
                        }),
                        appleTrackRaw('302', {
                            trackName: 'Découverte B',
                            artistName: 'Artiste Aimé',
                        }),
                    ],
                });
            }
            return base(url);
        });
        const result = await svc.getSection('recommended', {
            history: [],
            favorites: [liked],
        });
        expect(result.personalized).toBe(true);
        const searchCall = calls.find(url => url.includes('/search?'));
        expect(searchCall).toContain(
            'term=Artiste%20Aim%C3%A9&entity=song&limit=8&country=fr',
        );
        expect(result.items.map(entry => entry.title)).toEqual([
            'Découverte A',
            'Découverte B',
        ]);
        expect(result.items[0]?.provider).toBe('apple');
    });

    it('recherche personnalisée en échec : repli neutre marqué non personnalisé', async () => {
        const base = appleHandler({ failSearch: true });
        const svc = service(url => {
            if (url.includes('/search?')) {
                return jsonResponse({}, 500);
            }
            return base(url);
        });
        const result = await svc.getSection('recommended', {
            history: [liked],
            favorites: [],
        });
        expect(result.personalized).toBe(false);
        expect(result.items.length).toBeGreaterThan(0);
    });
});
