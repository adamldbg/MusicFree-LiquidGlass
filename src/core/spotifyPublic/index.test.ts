import {
    parseSpotifyEmbedHtml,
    parseSpotifyShareLink,
    SpotifyPublicClient,
    SpotifyPublicError,
} from '.';

import type { SpotifyPublicErrorCode } from '.';

interface EmbedFixture {
    pageProps: Record<string, unknown>;
}

function embedHtml(pageProps: Record<string, unknown>): string {
    const fixture: EmbedFixture = { pageProps };
    const json = JSON.stringify({ props: fixture }).replace(/</g, '\\u003c');
    return `<!DOCTYPE html><html><head><title>Spotify</title></head><body><script id="__NEXT_DATA__" type="application/json">${json}</script></body></html>`;
}

function playlistHtml(trackList: unknown[]): string {
    return embedHtml({
        state: {
            data: {
                entity: {
                    type: 'playlist',
                    id: '37i9dQZF1DXcBWIGoYBM5M',
                    name: 'Ma playlist publique',
                    subtitle: 'Adam',
                    coverArt: {
                        sources: [
                            {
                                width: 640,
                                height: 640,
                                url: 'https://i.scdn.co/image/cover.jpg',
                            },
                        ],
                    },
                    trackList,
                },
            },
        },
    });
}

function client(
    handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
) {
    return new SpotifyPublicClient({
        fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) =>
            handler(String(input), init)) as typeof fetch,
    });
}

function response(body: string, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        text: async () => body,
    } as Response;
}

async function expectCode(
    promise: Promise<unknown>,
    code: SpotifyPublicErrorCode,
): Promise<void> {
    await expect(promise).rejects.toMatchObject({ code });
}

describe('parseSpotifyShareLink', () => {
    it('accepte les liens de playlist, album et piste avec paramètres', () => {
        expect(
            parseSpotifyShareLink(
                'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc123',
            ),
        ).toEqual({ type: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' });
        expect(
            parseSpotifyShareLink(
                'https://open.spotify.com/intl-fr/album/3RQQmkQEvNCY4prGKE6oc5',
            ),
        ).toEqual({ type: 'album', id: '3RQQmkQEvNCY4prGKE6oc5' });
        expect(
            parseSpotifyShareLink(
                'open.spotify.com/track/5TD9DWILo3k2FG7GmxyXML',
            ),
        ).toEqual({ type: 'track', id: '5TD9DWILo3k2FG7GmxyXML' });
        expect(
            parseSpotifyShareLink(
                'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M?utm_source=generator',
            ),
        ).toEqual({ type: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' });
        expect(
            parseSpotifyShareLink('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M'),
        ).toEqual({ type: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' });
    });

    it('refuse les liens invalides ou non Spotify', () => {
        expect(parseSpotifyShareLink('')).toBeNull();
        expect(parseSpotifyShareLink('bonjour')).toBeNull();
        expect(
            parseSpotifyShareLink('https://example.com/playlist/abc'),
        ).toBeNull();
        expect(
            parseSpotifyShareLink('https://open.spotify.com/playlist/'),
        ).toBeNull();
        expect(
            parseSpotifyShareLink('https://open.spotify.com/artist/abc'),
        ).toBeNull();
        expect(
            parseSpotifyShareLink('https://open.spotify.com/playlist/123'),
        ).toBeNull();
    });
});

describe('parseSpotifyEmbedHtml', () => {
    it('lit le nom, la pochette et les morceaux réels de la playlist', () => {
        const html = playlistHtml([
            {
                uri: 'spotify:track:5TD9DWILo3k2FG7GmxyXML',
                title: 'The End Of The World',
                subtitle: 'SIENNA SPIRO',
                duration: 170718,
                audioPreview: {
                    url: 'https://p.scdn.co/mp3-preview/abc',
                },
            },
            {
                uri: 'spotify:track:3zOYmiNOuyDL0ClxJcEJ0T',
                title: 'Stop The Wedding!',
                subtitle: 'Ashe, Guest',
                duration: 198840,
            },
        ]);
        const collection = parseSpotifyEmbedHtml(html, {
            type: 'playlist',
            id: '37i9dQZF1DXcBWIGoYBM5M',
        });
        expect(collection.name).toBe('Ma playlist publique');
        expect(collection.ownerName).toBe('Adam');
        expect(collection.coverUrl).toBe('https://i.scdn.co/image/cover.jpg');
        expect(collection.total).toBe(2);
        expect(collection.tracks[0]).toEqual({
            id: '5TD9DWILo3k2FG7GmxyXML',
            name: 'The End Of The World',
            artists: ['SIENNA SPIRO'],
            durationMs: 170718,
            artwork: 'https://i.scdn.co/image/cover.jpg',
        });
        expect(collection.tracks[1]?.artists).toEqual(['Ashe', 'Guest']);
    });

    it('lit un album avec visualIdentity.image et une piste seule', () => {
        const albumHtml = embedHtml({
            state: {
                data: {
                    entity: {
                        type: 'album',
                        name: 'Un Verano Sin Ti',
                        subtitle: 'Bad Bunny',
                        visualIdentity: {
                            image: [
                                {
                                    url: 'https://image.example/small.jpg',
                                    maxWidth: 64,
                                    maxHeight: 64,
                                },
                                {
                                    url: 'https://image.example/large.jpg',
                                    maxWidth: 640,
                                    maxHeight: 640,
                                },
                            ],
                        },
                        trackList: [
                            {
                                uri: 'spotify:track:6Xom58OOXk2SoU711L2IXO',
                                title: 'Moscow Mule',
                                subtitle: 'Bad Bunny',
                                duration: 245939,
                            },
                        ],
                    },
                },
            },
        });
        const album = parseSpotifyEmbedHtml(albumHtml, {
            type: 'album',
            id: '3RQQmkQEvNCY4prGKE6oc5',
        });
        expect(album.name).toBe('Un Verano Sin Ti');
        expect(album.coverUrl).toBe('https://image.example/large.jpg');
        expect(album.tracks[0]).toMatchObject({
            id: '6Xom58OOXk2SoU711L2IXO',
            name: 'Moscow Mule',
            album: 'Un Verano Sin Ti',
        });

        const trackHtml = embedHtml({
            state: {
                data: {
                    entity: {
                        type: 'track',
                        name: 'Titre seul',
                        artists: [{ name: 'Artiste A' }],
                        duration: 123000,
                        visualIdentity: {
                            image: [
                                {
                                    url: 'https://image.example/track.jpg',
                                    maxWidth: 300,
                                    maxHeight: 300,
                                },
                            ],
                        },
                    },
                },
            },
        });
        const track = parseSpotifyEmbedHtml(trackHtml, {
            type: 'track',
            id: '5TD9DWILo3k2FG7GmxyXML',
        });
        expect(track.total).toBe(1);
        expect(track.tracks[0]).toMatchObject({
            name: 'Titre seul',
            artists: ['Artiste A'],
            artwork: 'https://image.example/track.jpg',
        });
    });

    it('signale une playlist privée, introuvable ou une réponse illisible', () => {
        const notFound = embedHtml({
            status: 404,
            title: 'Page not found',
            description: 'We can’t find this page.',
        });
        try {
            parseSpotifyEmbedHtml(notFound, {
                type: 'playlist',
                id: '0000000000000000000000',
            });
            throw new Error('devrait échouer');
        } catch (error) {
            expect(error).toBeInstanceOf(SpotifyPublicError);
            expect((error as SpotifyPublicError).code).toBe('not_found');
        }

        const priv = embedHtml({
            status: 403,
            title: 'Private playlist',
            description: 'This playlist is private.',
        });
        try {
            parseSpotifyEmbedHtml(priv, {
                type: 'playlist',
                id: '37i9dQZF1DXcBWIGoYBM5M',
            });
            throw new Error('devrait échouer');
        } catch (error) {
            expect((error as SpotifyPublicError).code).toBe('private');
        }

        try {
            parseSpotifyEmbedHtml('<html></html>', {
                type: 'playlist',
                id: '37i9dQZF1DXcBWIGoYBM5M',
            });
            throw new Error('devrait échouer');
        } catch (error) {
            expect((error as SpotifyPublicError).code).toBe('unavailable');
        }
    });
});

describe('SpotifyPublicClient.fetchCollection', () => {
    it('appelle la page embed publique sans clé ni compte et retourne les morceaux', async () => {
        const calls: string[] = [];
        const svc = client((url, init) => {
            calls.push(url);
            expect(init?.headers).toMatchObject({
                Accept: expect.stringContaining('text/html'),
            });
            return response(
                playlistHtml([
                    {
                        uri: 'spotify:track:5TD9DWILo3k2FG7GmxyXML',
                        title: 'Titre',
                        subtitle: 'Artiste',
                        duration: 1000,
                    },
                ]),
            );
        });
        const collection = await svc.fetchCollection(
            'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=x',
        );
        expect(calls).toEqual([
            'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M',
        ]);
        expect(collection.total).toBe(1);
    });

    it('retourne des erreurs honnêtes (lien invalide, 404, 500, réseau)', async () => {
        const unreachable = client(() => {
            throw new Error('offline');
        });
        await expectCode(
            unreachable.fetchCollection('pas un lien'),
            'invalid_link',
        );
        await expectCode(
            unreachable.fetchCollection(
                'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
            ),
            'network',
        );
        await expectCode(
            client(() => response('', 404)).fetchCollection(
                'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
            ),
            'not_found',
        );
        await expectCode(
            client(() => response('erreur', 500)).fetchCollection(
                'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
            ),
            'unavailable',
        );
    });
});
