import {
    Accounts,
    buildSpotifyAuthorizeUrl,
    createCodeChallenge,
    createPkcePair,
    DEEZER_STATUS,
    exchangeSpotifyCode,
    fetchSpotifyPlaylistTracks,
    fetchSpotifyPlaylists,
    refreshSpotifyAccessToken,
    SpotifyConfigError,
    SPOTIFY_SCOPES,
} from '.';

import type { AccountsDeps, TokenStore } from './types';

function createHarness(options: {
    prefs?: Record<string, string>;
    tokens?: Record<string, string>;
    platform?: string;
    webOrigin?: string;
    fetchImpl?: typeof fetch;
    now?: () => number;
}) {
    const prefs = new Map(Object.entries(options.prefs ?? {}));
    const tokens = new Map(Object.entries(options.tokens ?? {}));
    const opened: string[] = [];
    let listener: ((url: string) => void) | undefined;
    const tokenStore: TokenStore = {
        get: async key => tokens.get(key) ?? null,
        set: async (key, value) => {
            tokens.set(key, value);
        },
        remove: async key => {
            tokens.delete(key);
        },
    };
    const deps: AccountsDeps = {
        prefs: {
            get: key => prefs.get(key),
            set: (key, value) => {
                prefs.set(key, value);
            },
        },
        tokens: tokenStore,
        openUrl: async url => {
            opened.push(url);
        },
        addUrlListener: handler => {
            listener = handler;
            return () => {
                listener = undefined;
            };
        },
        getInitialUrl: async () => null,
        platform: options.platform ?? 'android',
        ...(options.webOrigin !== undefined
            ? { webOrigin: () => options.webOrigin }
            : {}),
        ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
        ...(options.now ? { now: options.now } : {}),
    };
    return {
        accounts: new Accounts(deps),
        prefs,
        tokens,
        opened,
        emitUrl: (url: string) => listener?.(url),
    };
}

function jsonResponse(body: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    } as Response;
}

describe('PKCE et URL d’autorisation Spotify', () => {
    it('calcule le défi S256 conforme au vecteur RFC 7636', () => {
        expect(
            createCodeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
        ).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    });

    it('produit un couple verifier/challenge/state non vide et unique', () => {
        const first = createPkcePair();
        const second = createPkcePair();
        expect(first.verifier.length).toBeGreaterThanOrEqual(43);
        expect(first.challenge).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(first.state.length).toBeGreaterThanOrEqual(16);
        expect(first.verifier).not.toBe(second.verifier);
        expect(first.state).not.toBe(second.state);
    });

    it('construit l’URL d’autorisation avec PKCE, sans secret client', () => {
        const url = new URL(
            buildSpotifyAuthorizeUrl({
                clientId: 'client 123',
                redirectUri: 'musicfree://auth/spotify',
                codeChallenge: 'challenge',
                state: 'state-value',
            }),
        );
        expect(url.origin + url.pathname).toBe(
            'https://accounts.spotify.com/authorize',
        );
        expect(url.searchParams.get('client_id')).toBe('client 123');
        expect(url.searchParams.get('response_type')).toBe('code');
        expect(url.searchParams.get('redirect_uri')).toBe(
            'musicfree://auth/spotify',
        );
        expect(url.searchParams.get('code_challenge_method')).toBe('S256');
        expect(url.searchParams.get('code_challenge')).toBe('challenge');
        expect(url.searchParams.get('state')).toBe('state-value');
        expect(url.searchParams.get('scope')).toBe(SPOTIFY_SCOPES.join(' '));
        expect(url.searchParams.has('client_secret')).toBe(false);
    });
});

describe('API Spotify', () => {
    it('échange le code sans envoyer de secret client', async () => {
        let capturedInit: RequestInit | undefined;
        const fetchImpl = (async (_url: string, init?: RequestInit) => {
            capturedInit = init;
            return jsonResponse({
                access_token: 'access-1',
                refresh_token: 'refresh-1',
                expires_in: 3600,
                scope: SPOTIFY_SCOPES.join(' '),
                token_type: 'Bearer',
            });
        }) as unknown as typeof fetch;
        const tokens = await exchangeSpotifyCode({
            clientId: 'cid',
            redirectUri: 'musicfree://auth/spotify',
            code: 'code-1',
            verifier: 'verifier-1',
            fetchImpl,
            now: () => 1000,
        });
        const body = String(capturedInit?.body);
        expect(body).toContain('grant_type=authorization_code');
        expect(body).toContain('code=code-1');
        expect(body).toContain('code_verifier=verifier-1');
        expect(body).not.toContain('client_secret');
        expect(tokens.accessToken).toBe('access-1');
        expect(tokens.refreshToken).toBe('refresh-1');
        expect(tokens.expiresAt).toBe(1000 + 3600 * 1000);
    });

    it('rafraîchit le jeton et conserve l’ancien refresh_token si absent', async () => {
        let body = '';
        const fetchImpl = (async (_url: string, init?: RequestInit) => {
            body = String(init?.body);
            return jsonResponse({ access_token: 'access-2', expires_in: 60 });
        }) as unknown as typeof fetch;
        const tokens = await refreshSpotifyAccessToken({
            clientId: 'cid',
            refreshToken: 'refresh-1',
            fetchImpl,
            now: () => 5000,
        });
        expect(body).toContain('grant_type=refresh_token');
        expect(body).toContain('refresh_token=refresh-1');
        expect(body).not.toContain('client_secret');
        expect(tokens.accessToken).toBe('access-2');
        expect(tokens.refreshToken).toBe('refresh-1');
        expect(tokens.expiresAt).toBe(5000 + 60 * 1000);
    });

    it('lit les playlists et les morceaux au format /items et /track', async () => {
        const fetchImpl = (async (url: string) => {
            if (url.includes('/me/playlists')) {
                return jsonResponse({
                    items: [
                        {
                            id: 'pl1',
                            name: 'Rivière',
                            description: 'calme',
                            tracks: { total: 2 },
                            owner: { display_name: 'Adam' },
                            collaborative: false,
                            public: true,
                            images: [{ url: 'https://img/pl.jpg' }],
                        },
                    ],
                    next: null,
                    total: 1,
                });
            }
            return jsonResponse({
                items: [
                    {
                        item: {
                            id: 't1',
                            type: 'track',
                            name: 'Titre 1',
                            artists: [{ name: 'Artiste 1' }],
                            album: {
                                name: 'Album',
                                images: [{ url: 'https://img/a.jpg' }],
                            },
                            external_ids: { isrc: 'ISRC1' },
                            duration_ms: 123000,
                        },
                    },
                    {
                        track: {
                            type: 'track',
                            name: 'Titre 2',
                            artists: [],
                        },
                    },
                    { item: { type: 'episode', name: 'Podcast' } },
                ],
                next: undefined,
            });
        }) as unknown as typeof fetch;
        const page = await fetchSpotifyPlaylists('token', undefined, fetchImpl);
        expect(page.items).toHaveLength(1);
        expect(page.items[0]).toMatchObject({
            id: 'pl1',
            name: 'Rivière',
            trackCount: 2,
            ownerName: 'Adam',
            imageUrl: 'https://img/pl.jpg',
        });
        const tracks = await fetchSpotifyPlaylistTracks(
            'token',
            'pl1',
            undefined,
            fetchImpl,
        );
        expect(tracks.tracks).toHaveLength(3);
        expect(tracks.tracks[0]).toMatchObject({
            id: 't1',
            name: 'Titre 1',
            artists: ['Artiste 1'],
            isrc: 'ISRC1',
            durationMs: 123000,
        });
        expect(tracks.tracks[1]).toMatchObject({ name: 'Titre 2' });
        expect(tracks.tracks[2]).toBeNull();
    });

    it('expose l’erreur HTTP Spotify', async () => {
        const fetchImpl = (async () =>
            jsonResponse(
                { error: 'invalid_grant', error_description: 'expired' },
                400,
            )) as unknown as typeof fetch;
        await expect(
            refreshSpotifyAccessToken({
                clientId: 'cid',
                refreshToken: 'bad',
                fetchImpl,
            }),
        ).rejects.toMatchObject({
            name: 'SpotifyApiError',
            status: 400,
            code: 'invalid_grant',
        });
    });
});

describe('Accounts : configuration et accueil', () => {
    it('expose honnêtement l’absence de configuration Spotify et Deezer', async () => {
        const { accounts } = createHarness({});
        const state = accounts.getState();
        expect(state.spotifyConfigured).toBe(false);
        expect(state.spotifyConnected).toBe(false);
        expect(state.onboardingSeen).toBe(false);
        expect(state.deezer).toMatchObject({
            available: false,
            registrationsPaused: true,
            reason: 'registrations_paused',
        });
        expect(DEEZER_STATUS.available).toBe(false);
        await expect(accounts.startSpotifyLogin()).rejects.toBeInstanceOf(
            SpotifyConfigError,
        );
        expect(accounts.getSpotifyConfigStatus()).toMatchObject({
            configured: false,
            hasClientId: false,
            redirectUri: 'musicfree://auth/spotify',
        });
    });

    it('mémorise « Continuer sans compte » et notifie l’interface', () => {
        const { accounts, prefs } = createHarness({});
        let notifications = 0;
        const unsubscribe = accounts.subscribe(() => {
            notifications += 1;
        });
        accounts.completeOnboarding();
        accounts.completeOnboarding();
        expect(accounts.getState().onboardingSeen).toBe(true);
        expect(prefs.get('onboardingSeen')).toBe('1');
        expect(notifications).toBe(1);
        unsubscribe();
    });

    it('refuse un identifiant client avec espaces', async () => {
        const { accounts } = createHarness({});
        await expect(accounts.setSpotifyClientId('a b')).rejects.toThrow(
            /invalide/,
        );
        await accounts.setSpotifyClientId('  mon-client  ');
        expect(accounts.getState().spotifyClientId).toBe('mon-client');
        expect(accounts.getState().spotifyConfigured).toBe(true);
    });

    it('calcule l’URL de redirection web (localhost → 127.0.0.1)', () => {
        const web = createHarness({
            platform: 'web',
            webOrigin: 'http://localhost:8081',
        });
        expect(web.accounts.getState().spotifyRedirectUri).toBe(
            'http://127.0.0.1:8081/auth/spotify',
        );
        const https = createHarness({
            platform: 'web',
            webOrigin: 'https://adtify.example/',
        });
        expect(https.accounts.getState().spotifyRedirectUri).toBe(
            'https://adtify.example/auth/spotify',
        );
    });
});

describe('Accounts : OAuth Spotify complet et rafraîchissement', () => {
    it('démarre OAuth, rejette un state invalide, échange le code et rafraîchit', async () => {
        let now = 1_000_000;
        const calls: { url: string; init?: RequestInit }[] = [];
        const fetchImpl = (async (url: string, init?: RequestInit) => {
            calls.push({ url, init });
            if (url.includes('/api/token')) {
                const body = String(init?.body);
                if (body.includes('grant_type=refresh_token')) {
                    return jsonResponse({
                        access_token: 'access-refreshed',
                        expires_in: 3600,
                    });
                }
                return jsonResponse({
                    access_token: 'access-1',
                    refresh_token: 'refresh-1',
                    expires_in: 3600,
                });
            }
            return jsonResponse({
                id: 'u1',
                display_name: 'Adam',
                product: 'premium',
            });
        }) as unknown as typeof fetch;
        const { accounts, tokens, opened } = createHarness({
            fetchImpl,
            now: () => now,
        });
        await accounts.setSpotifyClientId('cid');
        await accounts.startSpotifyLogin();
        expect(opened).toHaveLength(1);
        const authUrl = new URL(opened[0] as string);
        expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
        expect(authUrl.searchParams.get('client_id')).toBe('cid');
        const state = authUrl.searchParams.get('state') as string;
        expect(tokens.get('spotify.pending')).toBeDefined();

        // Mauvais state : refusé, aucune requête réseau.
        const bad = await accounts.handleRedirectUrl(
            'musicfree://auth/spotify?code=abc&state=wrong',
        );
        expect(bad).toMatchObject({ handled: true, ok: false });
        expect(accounts.getState().spotifyConnected).toBe(false);
        expect(calls).toHaveLength(0);

        // Nouvelle tentative puis retour valide.
        await accounts.startSpotifyLogin();
        const state2 = new URL(opened[1] as string).searchParams.get(
            'state',
        ) as string;
        expect(state2).not.toBe(state);
        const outcome = await accounts.handleRedirectUrl(
            `musicfree://auth/spotify?code=code-1&state=${encodeURIComponent(
                state2,
            )}`,
        );
        expect(outcome).toMatchObject({ handled: true, ok: true });
        expect(accounts.getState()).toMatchObject({
            spotifyConnected: true,
            spotifyNeedsReauth: false,
            spotifyProfile: { id: 'u1', displayName: 'Adam' },
        });
        expect(tokens.get('spotify.pending')).toBeUndefined();
        const stored = JSON.parse(tokens.get('spotify.tokens') as string);
        expect(stored).toMatchObject({
            accessToken: 'access-1',
            refreshToken: 'refresh-1',
        });
        const exchangeCall = calls[0];
        expect(exchangeCall?.url).toContain('/api/token');
        expect(String(exchangeCall?.init?.body)).toContain('code=code-1');

        // Jeton valide : pas de nouvel appel.
        await expect(accounts.getSpotifyAccessToken()).resolves.toBe(
            'access-1',
        );
        expect(calls).toHaveLength(2);

        // Jeton expiré : rafraîchissement automatique.
        now += 3600 * 1000;
        await expect(accounts.getSpotifyAccessToken()).resolves.toBe(
            'access-refreshed',
        );
        expect(calls).toHaveLength(3);
        expect(String(calls[2]?.init?.body)).toContain(
            'grant_type=refresh_token',
        );
        const refreshed = JSON.parse(tokens.get('spotify.tokens') as string);
        expect(refreshed).toMatchObject({
            accessToken: 'access-refreshed',
            refreshToken: 'refresh-1',
        });

        // Déconnexion : jetons et profil effacés.
        await accounts.disconnectSpotify();
        expect(accounts.getState().spotifyConnected).toBe(false);
        expect(accounts.getState().spotifyProfile).toBeUndefined();
        expect(tokens.has('spotify.tokens')).toBe(false);
    });

    it('signale une révocation (401) au rafraîchissement et demande une reconnexion', async () => {
        let now = 1000;
        const fetchImpl = (async () =>
            jsonResponse(
                { error: 'invalid_grant', error_description: 'revoked' },
                400,
            )) as unknown as typeof fetch;
        const { accounts, tokens } = createHarness({
            prefs: {
                spotifyClientId: 'cid',
                spotifyProfile: JSON.stringify({
                    id: 'u1',
                    displayName: 'Adam',
                }),
            },
            tokens: {
                'spotify.tokens': JSON.stringify({
                    accessToken: 'old',
                    refreshToken: 'r1',
                    expiresAt: 2000,
                }),
            },
            fetchImpl,
            now: () => now,
        });
        await accounts.setup();
        expect(accounts.getState()).toMatchObject({
            spotifyConnected: false,
            spotifyNeedsReauth: true,
        });
        expect(accounts.getState().spotifyLastError).toMatch(
            /rafraîchissement/i,
        );
        expect(tokens.has('spotify.tokens')).toBe(false);
    });

    it('déconnecte si l’identifiant client change', async () => {
        const { accounts, tokens } = createHarness({
            prefs: {
                spotifyClientId: 'cid',
                spotifyProfile: JSON.stringify({
                    id: 'u1',
                    displayName: 'Adam',
                }),
            },
            tokens: {
                'spotify.tokens': JSON.stringify({
                    accessToken: 'a',
                    refreshToken: 'r',
                    expiresAt: Date.now() + 3600 * 1000,
                }),
            },
            fetchImpl: (async () =>
                jsonResponse({
                    id: 'u1',
                    display_name: 'Adam',
                })) as unknown as typeof fetch,
        });
        await accounts.setup();
        expect(accounts.getState().spotifyConnected).toBe(true);
        await accounts.setSpotifyClientId('other');
        expect(accounts.getState().spotifyConnected).toBe(false);
        expect(tokens.has('spotify.tokens')).toBe(false);
    });

    it('gère le refus d’autorisation Spotify', async () => {
        const { accounts } = createHarness({
            prefs: { spotifyClientId: 'cid' },
        });
        const outcome = await accounts.handleRedirectUrl(
            'musicfree://auth/spotify?error=access_denied',
        );
        expect(outcome).toMatchObject({ handled: true, ok: false });
        expect(accounts.getState().spotifyLastError).toMatch(/refusée/);
        expect(accounts.getState().spotifyBusy).toBe(false);
    });

    it('expose une erreur claire si la configuration manque au retour OAuth', async () => {
        const { accounts, tokens } = createHarness({});
        await tokens.set(
            'spotify.pending',
            JSON.stringify({
                verifier: 'v',
                state: 's',
                redirectUri: 'musicfree://auth/spotify',
                createdAt: Date.now(),
            }),
        );
        const outcome = await accounts.handleRedirectUrl(
            'musicfree://auth/spotify?code=c&state=s',
        );
        expect(outcome).toMatchObject({ handled: true, ok: false });
        expect(accounts.getState().spotifyLastError).toMatch(/configuré/);
    });
});
