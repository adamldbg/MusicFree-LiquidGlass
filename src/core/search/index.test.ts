import { CatalogSearchService } from '.';

function jsonResponse(body: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    } as Response;
}

function service(
    handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
    token = 'spotify-token',
): CatalogSearchService {
    return new CatalogSearchService({
        getSpotifyToken: async () => token,
        fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) =>
            handler(String(input), init)) as typeof fetch,
    });
}

describe('CatalogSearchService — Deezer public', () => {
    it('mappe les morceaux avec pochette, artiste, album, ISRC et extrait 30 s', async () => {
        const calls: string[] = [];
        const svc = service(url => {
            calls.push(url);
            return jsonResponse({
                data: [
                    {
                        id: 3135556,
                        title: 'Harder, Better, Faster, Stronger',
                        artist: { name: 'Daft Punk' },
                        album: {
                            title: 'Discovery',
                            cover_big: 'https://cdn.example/big.jpg',
                            cover_medium: 'https://cdn.example/med.jpg',
                        },
                        duration: 224,
                        preview: 'https://cdn.example/preview.mp3',
                        isrc: 'GBDUW0000059',
                        link: 'https://deezer.com/track/3135556',
                    },
                ],
                next: 'https://api.deezer.com/search?index=25',
            });
        });
        const result = await svc.search('deezer', 'music', 'daft punk');
        expect(calls[0]).toContain('api.deezer.com/search?q=daft%20punk');
        expect(result.isEnd).toBe(false);
        expect(result.data[0]).toMatchObject({
            platform: 'Deezer',
            id: '3135556',
            title: 'Harder, Better, Faster, Stronger',
            artist: 'Daft Punk',
            album: 'Discovery',
            artwork: 'https://cdn.example/big.jpg',
            duration: 224,
            url: 'https://cdn.example/preview.mp3',
            isrc: 'GBDUW0000059',
        });
    });

    it('mappe artistes, albums et playlists sans inventer de champs', async () => {
        const svc = service(url => {
            if (url.includes('/search/artist')) {
                return jsonResponse({
                    data: [
                        {
                            id: 27,
                            name: 'Daft Punk',
                            picture_big: 'https://cdn.example/artist.jpg',
                            nb_fan: 123,
                            nb_album: 8,
                        },
                    ],
                });
            }
            if (url.includes('/search/album')) {
                return jsonResponse({
                    data: [
                        {
                            id: 302127,
                            title: 'Discovery',
                            artist: { name: 'Daft Punk' },
                            cover_big: 'https://cdn.example/album.jpg',
                            nb_tracks: 14,
                        },
                    ],
                });
            }
            return jsonResponse({
                data: [
                    {
                        id: 908622995,
                        title: 'Top Daft Punk',
                        user: { name: 'Deezer' },
                        nb_tracks: 20,
                        picture_big: 'https://cdn.example/pl.jpg',
                    },
                ],
            });
        });
        const artist = await svc.search('deezer', 'artist', 'daft punk');
        expect(artist.data[0]).toMatchObject({
            platform: 'Deezer',
            id: '27',
            name: 'Daft Punk',
            avatar: 'https://cdn.example/artist.jpg',
            fans: 123,
            worksNum: 8,
        });
        const album = await svc.search('deezer', 'album', 'discovery');
        expect(album.data[0]).toMatchObject({
            title: 'Discovery',
            artist: 'Daft Punk',
            artwork: 'https://cdn.example/album.jpg',
            worksNum: 14,
        });
        const playlist = await svc.search('deezer', 'playlist', 'top');
        expect(playlist.data[0]).toMatchObject({
            title: 'Top Daft Punk',
            artist: 'Deezer',
            worksNum: 20,
        });
    });

    it('ouvre une collection réelle (album et artiste)', async () => {
        const svc = service(url => {
            if (url.includes('/album/302127')) {
                return jsonResponse({
                    title: 'Discovery',
                    artist: { name: 'Daft Punk' },
                    cover_big: 'https://cdn.example/album.jpg',
                    tracks: {
                        data: [
                            {
                                id: 1,
                                title: 'One More Time',
                                artist: { name: 'Daft Punk' },
                                album: { title: 'Discovery' },
                                duration: 320,
                                preview: 'https://cdn.example/omt.mp3',
                            },
                        ],
                    },
                });
            }
            if (url.includes('/artist/27/top')) {
                return jsonResponse({
                    data: [
                        {
                            id: 2,
                            title: 'Get Lucky',
                            artist: { name: 'Daft Punk' },
                            album: { title: 'Random Access Memories' },
                            duration: 369,
                            preview: 'https://cdn.example/gl.mp3',
                        },
                    ],
                });
            }
            return jsonResponse({
                id: 27,
                name: 'Daft Punk',
                picture_big: 'https://cdn.example/artist.jpg',
            });
        });
        const album = await svc.getCollection('deezer', 'album', '302127');
        expect(album.title).toBe('Discovery');
        expect(album.tracks[0]).toMatchObject({
            title: 'One More Time',
            url: 'https://cdn.example/omt.mp3',
        });
        const artist = await svc.getCollection('deezer', 'artist', '27');
        expect(artist.title).toBe('Daft Punk');
        expect(artist.tracks[0]?.title).toBe('Get Lucky');
    });
});

describe('CatalogSearchService — Apple Music/iTunes public', () => {
    it('mappe les morceaux avec previewUrl et artwork 600px', async () => {
        const svc = service(url => {
            expect(url).toContain('itunes.apple.com/search');
            expect(url).toContain('entity=song');
            return jsonResponse({
                resultCount: 1,
                results: [
                    {
                        trackId: 12,
                        trackName: 'One More Time',
                        artistName: 'Daft Punk',
                        collectionName: 'Discovery',
                        artworkUrl100: 'https://is1.example/100x100bb.jpg',
                        trackTimeMillis: 320000,
                        previewUrl: 'https://audio.example/preview.m4a',
                        isrc: 'GBDUW0000059',
                    },
                ],
            });
        });
        const result = await svc.search('apple', 'music', 'one more time');
        expect(result.data[0]).toMatchObject({
            platform: 'Apple Music',
            id: '12',
            title: 'One More Time',
            artist: 'Daft Punk',
            album: 'Discovery',
            artwork: 'https://is1.example/600x600bb.jpg',
            duration: 320,
            url: 'https://audio.example/preview.m4a',
            isrc: 'GBDUW0000059',
        });
    });

    it('signale explicitement que les playlists Apple ne sont pas prises en charge', async () => {
        const svc = service(() => jsonResponse({}));
        await expect(svc.search('apple', 'playlist', 'chill')).rejects.toThrow(
            /playlists/i,
        );
    });

    it('mappe artistes et albums', async () => {
        const svc = service(url => {
            if (url.includes('entity=album')) {
                return jsonResponse({
                    resultCount: 1,
                    results: [
                        {
                            collectionId: 100,
                            collectionName: 'Discovery',
                            artistName: 'Daft Punk',
                            artworkUrl100: 'https://is1.example/100x100bb.jpg',
                            trackCount: 14,
                        },
                    ],
                });
            }
            return jsonResponse({
                resultCount: 1,
                results: [
                    {
                        artistId: 5468295,
                        artistName: 'Daft Punk',
                        primaryGenreName: 'Electronic',
                    },
                ],
            });
        });
        const album = await svc.search('apple', 'album', 'discovery');
        expect(album.data[0]).toMatchObject({
            id: '100',
            title: 'Discovery',
            worksNum: 14,
        });
        const artist = await svc.search('apple', 'artist', 'daft punk');
        expect(artist.data[0]).toMatchObject({
            id: '5468295',
            name: 'Daft Punk',
        });
    });
});

describe('CatalogSearchService — Spotify connecté', () => {
    it('envoie le jeton Bearer et mappe les morceaux réels', async () => {
        let authHeader: string | undefined;
        const svc = service((url, init) => {
            expect(url).toContain('api.spotify.com/v1/search');
            expect(url).toContain('type=track');
            authHeader = (init?.headers as Record<string, string>)
                ?.Authorization;
            return jsonResponse({
                tracks: {
                    items: [
                        {
                            id: 'sp1',
                            name: 'One More Time',
                            artists: [{ name: 'Daft Punk' }],
                            album: {
                                name: 'Discovery',
                                images: [
                                    { url: 'https://img.example/cover.jpg' },
                                ],
                            },
                            duration_ms: 320000,
                            preview_url: null,
                            external_urls: {
                                spotify: 'https://open.spotify.com/track/sp1',
                            },
                        },
                    ],
                    next: null,
                },
            });
        });
        const result = await svc.search('spotify', 'music', 'one more time');
        expect(authHeader).toBe('Bearer spotify-token');
        expect(result.isEnd).toBe(true);
        const item = result.data[0];
        expect(item).toMatchObject({
            platform: 'Spotify',
            id: 'sp1',
            title: 'One More Time',
            artist: 'Daft Punk',
            album: 'Discovery',
            artwork: 'https://img.example/cover.jpg',
            duration: 320,
            preview: false,
        });
        expect(item).toBeDefined();
        expect('url' in (item as object)).toBe(false);
    });

    it('mappe playlists et artistes Spotify', async () => {
        const svc = service(url => {
            if (url.includes('type=playlist')) {
                return jsonResponse({
                    playlists: {
                        items: [
                            {
                                id: 'pl1',
                                name: 'Mes favoris',
                                owner: { display_name: 'Adam' },
                                images: [{ url: 'https://img.example/pl.jpg' }],
                                tracks: { total: 42 },
                            },
                        ],
                        next: null,
                    },
                });
            }
            return jsonResponse({
                artists: {
                    items: [
                        {
                            id: 'ar1',
                            name: 'Daft Punk',
                            images: [{ url: 'https://img.example/ar.jpg' }],
                            followers: { total: 999 },
                        },
                    ],
                    next: null,
                },
            });
        });
        const playlist = await svc.search('spotify', 'playlist', 'favoris');
        expect(playlist.data[0]).toMatchObject({
            id: 'pl1',
            title: 'Mes favoris',
            artist: 'Adam',
            artwork: 'https://img.example/pl.jpg',
            worksNum: 42,
        });
        const artist = await svc.search('spotify', 'artist', 'daft punk');
        expect(artist.data[0]).toMatchObject({
            id: 'ar1',
            name: 'Daft Punk',
            fans: 999,
        });
    });

    it('refuse proprement si aucun compte Spotify n’est connecté', async () => {
        const svc = new CatalogSearchService({
            getSpotifyToken: async () => {
                throw new Error('not connected');
            },
            fetchImpl: (async () => jsonResponse({})) as typeof fetch,
        });
        await expect(svc.search('spotify', 'music', 'test')).rejects.toThrow(
            /Paramètres → Comptes/,
        );
    });

    it('propage une erreur API Spotify 401 explicite', async () => {
        const svc = service(() =>
            jsonResponse(
                { error: { status: 401, message: 'Invalid access token' } },
                401,
            ),
        );
        await expect(svc.search('spotify', 'music', 'test')).rejects.toThrow(
            /Invalid access token/,
        );
    });

    it('lit les morceaux de playlist via /items avec tolérance track', async () => {
        const svc = service(url => {
            expect(url).toContain('/playlists/pl1/items');
            return jsonResponse({
                name: 'Mes favoris',
                images: [{ url: 'https://img.example/pl.jpg' }],
                items: [
                    {
                        item: {
                            id: 't1',
                            name: 'Titre 1',
                            artists: [{ name: 'A' }],
                            album: {
                                name: 'Alb',
                                images: [{ url: 'https://img.example/a.jpg' }],
                            },
                            duration_ms: 1000,
                        },
                    },
                    {
                        track: {
                            id: 't2',
                            name: 'Titre 2',
                            artists: [{ name: 'B' }],
                            album: { name: 'Alb2', images: [] },
                            duration_ms: 2000,
                        },
                    },
                ],
            });
        });
        const collection = await svc.getCollection(
            'spotify',
            'playlist',
            'pl1',
        );
        expect(collection.title).toBe('Mes favoris');
        expect(collection.tracks.map(t => t.title)).toEqual([
            'Titre 1',
            'Titre 2',
        ]);
    });
});

describe('CatalogSearchService — états honnêtes', () => {
    it('déclare prêtes les sources publiques et indisponibles celles sans clé/OAuth', () => {
        const svc = service(() => jsonResponse({}));
        const infos = svc.getProviderInfos(false);
        const byId = new Map(infos.map(info => [info.id, info]));
        expect(byId.get('deezer')?.status).toBe('ready');
        expect(byId.get('apple')?.status).toBe('ready');
        expect(byId.get('spotify')?.status).toBe('needs_account');
        expect(byId.get('youtube')?.status).toBe('api_key_required');
        expect(byId.get('tidal')?.status).toBe('api_key_required');
        expect(byId.get('soundcloud')?.status).toBe('api_key_required');
        const connected = svc.getProviderInfos(true);
        expect(connected.find(i => i.id === 'spotify')?.status).toBe('ready');
    });

    it('refuse de rechercher sur une plateforme sans clé API (aucun faux résultat)', async () => {
        const svc = service(() => jsonResponse({}));
        for (const provider of ['youtube', 'tidal', 'soundcloud'] as const) {
            expect(svc.supports(provider, 'music')).toBe(false);
            await expect(svc.search(provider, 'music', 'test')).rejects.toThrow(
                /non configuré/,
            );
        }
    });

    it('renvoie vide sans requête réseau pour une recherche vide', async () => {
        let called = false;
        const svc = service(() => {
            called = true;
            return jsonResponse({});
        });
        const result = await svc.search('deezer', 'music', '   ');
        expect(result).toEqual({ data: [], isEnd: true });
        expect(called).toBe(false);
    });
});
