import { useSyncExternalStore } from 'react';

import {
    disconnectDeezer as disconnectDeezerAccount,
    getDeezerStatus,
    startDeezerLogin as startDeezerLoginRequest,
} from './deezer';
import { createPkcePair } from './pkce';
import {
    buildSpotifyAuthorizeUrl,
    exchangeSpotifyCode,
    fetchSpotifyPlaylistTracks,
    fetchSpotifyPlaylists,
    fetchSpotifyProfile,
    refreshSpotifyAccessToken,
    SpotifyApiError,
    SPOTIFY_DASHBOARD_URL,
} from './spotifyApi';

import type { FetchLike } from './spotifyApi';
import type {
    AccountsDeps,
    AccountsSnapshot,
    SpotifyConfigStatus,
    SpotifyPlaylistSummary,
    SpotifyProfile,
    SpotifyRedirectOutcome,
    SpotifyTokens,
    SpotifyTrackRef,
} from './types';

const PREF_ONBOARDING = 'onboardingSeen';
const PREF_CLIENT_ID = 'spotifyClientId';
const PREF_PROFILE = 'spotifyProfile';
const TOKEN_KEY = 'spotify.tokens';
const PENDING_KEY = 'spotify.pending';
const PENDING_MAX_AGE_MS = 15 * 60 * 1000;
const REFRESH_MARGIN_MS = 60 * 1000;

/** L'identifiant client Spotify n'est pas encore renseigné par le développeur. */
export class SpotifyConfigError extends Error {
    readonly missing = 'clientId' as const;

    constructor() {
        super("L'identifiant client Spotify n'est pas configuré");
        this.name = 'SpotifyConfigError';
    }
}

interface PendingAuth {
    verifier: string;
    state: string;
    redirectUri: string;
    createdAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseQueryParams(url: string): Record<string, string> {
    const queryStart = url.indexOf('?');
    if (queryStart < 0) {
        return {};
    }
    const hashStart = url.indexOf('#', queryStart);
    const query =
        hashStart >= 0
            ? url.slice(queryStart + 1, hashStart)
            : url.slice(queryStart + 1);
    const params: Record<string, string> = {};
    for (const pair of query.split('&')) {
        if (pair.length === 0) {
            continue;
        }
        const [rawKey, ...rest] = pair.split('=');
        if (rawKey === undefined) {
            continue;
        }
        const value = rest.join('=');
        try {
            params[decodeURIComponent(rawKey)] = decodeURIComponent(
                value.replace(/\+/g, ' '),
            );
        } catch {
            params[rawKey] = value;
        }
    }
    return params;
}

function parseStoredTokens(raw: string | null): SpotifyTokens | null {
    if (!raw) {
        return null;
    }
    try {
        const data: unknown = JSON.parse(raw);
        if (!isRecord(data)) {
            return null;
        }
        if (
            typeof data.accessToken !== 'string' ||
            data.accessToken === '' ||
            typeof data.expiresAt !== 'number' ||
            !Number.isFinite(data.expiresAt)
        ) {
            return null;
        }
        return {
            accessToken: data.accessToken,
            ...(typeof data.refreshToken === 'string' &&
            data.refreshToken.length > 0
                ? { refreshToken: data.refreshToken }
                : {}),
            expiresAt: data.expiresAt,
            ...(typeof data.scope === 'string' ? { scope: data.scope } : {}),
            ...(typeof data.tokenType === 'string'
                ? { tokenType: data.tokenType }
                : {}),
        };
    } catch {
        return null;
    }
}

function parseProfile(raw: string | undefined): SpotifyProfile | undefined {
    if (!raw) {
        return undefined;
    }
    try {
        const data: unknown = JSON.parse(raw);
        if (
            isRecord(data) &&
            typeof data.id === 'string' &&
            typeof data.displayName === 'string'
        ) {
            return {
                id: data.id,
                displayName: data.displayName,
                ...(typeof data.email === 'string'
                    ? { email: data.email }
                    : {}),
                ...(typeof data.imageUrl === 'string'
                    ? { imageUrl: data.imageUrl }
                    : {}),
                ...(typeof data.product === 'string'
                    ? { product: data.product }
                    : {}),
            };
        }
    } catch {
        // profil en cache illisible : ignoré
    }
    return undefined;
}

function defaultFetch(): FetchLike {
    return (input, init) => fetch(input, init);
}

/**
 * Comptes locaux : aucune inscription Adtify, aucun serveur.
 * - Spotify : OAuth 2.0 Authorization Code + PKCE, navigateur système, jetons
 *   dans le stockage sécurisé de l'appareil, rafraîchissement automatique.
 * - Deezer : accès développeur suspendu, aucun appel réseau et aucune simulation.
 */
export class Accounts {
    readonly #deps: AccountsDeps;
    readonly #listeners = new Set<() => void>();
    #snapshot: AccountsSnapshot;
    #tokens: SpotifyTokens | null = null;
    #tokensLoaded = false;
    #setupPromise: Promise<void> | null = null;
    #refreshPromise: Promise<string> | null = null;
    #redirectListenerActive = false;

    constructor(deps: AccountsDeps) {
        this.#deps = deps;
        const onboardingSeen = deps.prefs.get(PREF_ONBOARDING) === '1';
        const spotifyClientId = deps.prefs.get(PREF_CLIENT_ID) ?? '';
        const spotifyProfile = parseProfile(deps.prefs.get(PREF_PROFILE));
        this.#snapshot = this.#buildSnapshot({
            onboardingSeen,
            spotifyClientId,
            spotifyConnected: false,
            ...(spotifyProfile ? { spotifyProfile } : {}),
        });
    }

    getState(): AccountsSnapshot {
        return this.#snapshot;
    }

    subscribe(listener: () => void): () => void {
        this.#listeners.add(listener);
        return () => {
            this.#listeners.delete(listener);
        };
    }

    /** Charge les jetons sécurisés, le profil et écoute le retour OAuth. */
    async setup(): Promise<void> {
        if (this.#setupPromise) {
            return this.#setupPromise;
        }
        this.#setupPromise = this.#setupInternal();
        return this.#setupPromise;
    }

    async #setupInternal(): Promise<void> {
        if (!this.#redirectListenerActive) {
            this.#redirectListenerActive = true;
            this.#deps.addUrlListener(url => {
                void this.handleRedirectUrl(url);
            });
        }
        let initialUrl: string | null = null;
        try {
            initialUrl = await this.#deps.getInitialUrl();
        } catch {
            initialUrl = null;
        }
        if (initialUrl) {
            await this.handleRedirectUrl(initialUrl);
        }
        await this.#loadTokensAndProfile();
    }

    async #loadTokensAndProfile(): Promise<void> {
        this.#tokensLoaded = true;
        let stored: string | null = null;
        try {
            stored = await this.#deps.tokens.get(TOKEN_KEY);
        } catch {
            stored = null;
        }
        const tokens = parseStoredTokens(stored);
        this.#tokens = tokens;
        if (!tokens) {
            this.#update({
                spotifyConnected: false,
                spotifyNeedsReauth: false,
            });
            return;
        }
        // Jetons présents : on restaure l'état connecté puis on rafraîchit si besoin.
        this.#update({ spotifyConnected: true });
        try {
            await this.getSpotifyAccessToken();
            const profile = await this.#fetchAndCacheProfile();
            this.#update({
                spotifyConnected: true,
                spotifyNeedsReauth: false,
                spotifyLastError: undefined,
                ...(profile ? { spotifyProfile: profile } : {}),
            });
        } catch (error) {
            // Hors ligne : les jetons restent valides ; erreur d'auth : reconnexion demandée.
            if (
                error instanceof SpotifyApiError &&
                (error.status === 400 || error.status === 401)
            ) {
                await this.#clearTokens();
                this.#update({
                    spotifyConnected: false,
                    spotifyNeedsReauth: true,
                    spotifyLastError: error.message,
                });
            } else {
                this.#update({
                    spotifyLastError:
                        error instanceof Error ? error.message : String(error),
                });
            }
        }
    }

    /** Retour OAuth (deep link mobile ou URL web). */
    async handleRedirectUrl(url: string): Promise<SpotifyRedirectOutcome> {
        const redirectUri = this.#snapshot.spotifyRedirectUri;
        if (!url.startsWith(redirectUri)) {
            return { handled: false };
        }
        const params = parseQueryParams(url);
        if (params.code === undefined && params.error === undefined) {
            return { handled: false };
        }
        const pendingRaw = await this.#deps.tokens
            .get(PENDING_KEY)
            .catch(() => null);
        await this.#deps.tokens.remove(PENDING_KEY).catch(() => undefined);
        const pending = this.#parsePending(pendingRaw);
        if (params.error !== undefined) {
            const detail =
                params.error_description && params.error_description.length > 0
                    ? params.error_description
                    : params.error;
            const error = `Autorisation Spotify refusée : ${detail}`;
            this.#update({
                spotifyLastError: error,
                spotifyBusy: false,
                ...(params.error === 'access_denied'
                    ? { spotifyNeedsReauth: false }
                    : {}),
            });
            return { handled: true, ok: false, error };
        }
        if (!pending) {
            const error =
                'Session OAuth Spotify expirée. Relancez la connexion.';
            this.#update({ spotifyLastError: error, spotifyBusy: false });
            return { handled: true, ok: false, error };
        }
        if (
            pending.state !== params.state ||
            pending.redirectUri !== redirectUri ||
            this.#now() - pending.createdAt > PENDING_MAX_AGE_MS ||
            params.code === undefined
        ) {
            const error = 'Retour OAuth Spotify invalide (state ou délai).';
            this.#update({ spotifyLastError: error, spotifyBusy: false });
            return { handled: true, ok: false, error };
        }
        const clientId = this.#snapshot.spotifyClientId;
        if (!clientId) {
            const error = "L'identifiant client Spotify n'est pas configuré.";
            this.#update({ spotifyLastError: error, spotifyBusy: false });
            return { handled: true, ok: false, error };
        }
        this.#update({ spotifyBusy: true, spotifyLastError: undefined });
        try {
            const tokens = await exchangeSpotifyCode({
                clientId,
                redirectUri,
                code: params.code,
                verifier: pending.verifier,
                fetchImpl: this.#fetch(),
                now: this.#now,
            });
            await this.#saveTokens(tokens);
            const profile = await this.#fetchAndCacheProfile();
            this.#update({
                spotifyConnected: true,
                spotifyNeedsReauth: false,
                spotifyBusy: false,
                spotifyLastError: undefined,
                ...(profile ? { spotifyProfile: profile } : {}),
            });
            return {
                handled: true,
                ok: true,
                ...(profile ? { profile } : {}),
            };
        } catch (error) {
            const message =
                error instanceof Error ? error.message : String(error);
            this.#update({ spotifyBusy: false, spotifyLastError: message });
            return { handled: true, ok: false, error: message };
        }
    }

    #parsePending(raw: string | null): PendingAuth | null {
        if (!raw) {
            return null;
        }
        try {
            const data: unknown = JSON.parse(raw);
            if (
                isRecord(data) &&
                typeof data.verifier === 'string' &&
                typeof data.state === 'string' &&
                typeof data.redirectUri === 'string' &&
                typeof data.createdAt === 'number'
            ) {
                return {
                    verifier: data.verifier,
                    state: data.state,
                    redirectUri: data.redirectUri,
                    createdAt: data.createdAt,
                };
            }
        } catch {
            // pending illisible
        }
        return null;
    }

    /** Démarre la connexion Spotify dans le navigateur système. */
    async startSpotifyLogin(): Promise<void> {
        if (!this.#snapshot.spotifyClientId) {
            throw new SpotifyConfigError();
        }
        if (this.#snapshot.spotifyBusy) {
            return;
        }
        this.#update({ spotifyBusy: true, spotifyLastError: undefined });
        try {
            const redirectUri = this.#snapshot.spotifyRedirectUri;
            const { verifier, challenge, state } = createPkcePair();
            const pending: PendingAuth = {
                verifier,
                state,
                redirectUri,
                createdAt: this.#now(),
            };
            await this.#deps.tokens.set(PENDING_KEY, JSON.stringify(pending));
            const url = buildSpotifyAuthorizeUrl({
                clientId: this.#snapshot.spotifyClientId,
                redirectUri,
                codeChallenge: challenge,
                state,
            });
            await this.#deps.openUrl(url);
            this.#update({ spotifyBusy: false });
        } catch (error) {
            const message =
                error instanceof Error ? error.message : String(error);
            this.#update({ spotifyBusy: false, spotifyLastError: message });
            throw error;
        }
    }

    /**
     * Connexion Deezer : pas encore disponible (portail fermé). Lève une
     * erreur honnête sans jamais simuler de connexion ni demander de mot de
     * passe. Prête à fonctionner dès qu'un connecteur réel est enregistré.
     */
    async startDeezerLogin(): Promise<void> {
        await startDeezerLoginRequest();
    }

    /** Déconnexion Deezer : délègue au connecteur s'il existe, sinon no-op. */
    async disconnectDeezer(): Promise<void> {
        await disconnectDeezerAccount();
    }

    /** Déconnexion locale : jetons et profil effacés du stockage sécurisé. */
    async disconnectSpotify(): Promise<void> {
        await this.#clearTokens();
        this.#deps.prefs.set(PREF_PROFILE, '');
        this.#update({
            spotifyConnected: false,
            spotifyProfile: undefined,
            spotifyNeedsReauth: false,
            spotifyLastError: undefined,
        });
    }

    /** Enregistre l'identifiant client (non secret) ; un changement déconnecte Spotify. */
    async setSpotifyClientId(clientId: string): Promise<void> {
        const trimmed = clientId.trim();
        if (trimmed.length > 128 || /\s/.test(trimmed)) {
            throw new Error(
                'Identifiant client Spotify invalide (sans espaces, 128 caractères maximum)',
            );
        }
        if (trimmed === this.#snapshot.spotifyClientId) {
            return;
        }
        this.#deps.prefs.set(PREF_CLIENT_ID, trimmed);
        if (this.#snapshot.spotifyConnected) {
            await this.disconnectSpotify();
        }
        this.#update({ spotifyClientId: trimmed });
    }

    getSpotifyConfigStatus(): SpotifyConfigStatus {
        return {
            configured: this.#snapshot.spotifyClientId.length > 0,
            hasClientId: this.#snapshot.spotifyClientId.length > 0,
            redirectUri: this.#snapshot.spotifyRedirectUri,
            dashboardUrl: SPOTIFY_DASHBOARD_URL,
        };
    }

    /** Jeton d'accès valide, rafraîchi automatiquement si nécessaire. */
    async getSpotifyAccessToken(): Promise<string> {
        const tokens = await this.#ensureTokens();
        if (!tokens) {
            throw new SpotifyApiError('Compte Spotify non connecté', 401);
        }
        if (tokens.expiresAt - REFRESH_MARGIN_MS > this.#now()) {
            return tokens.accessToken;
        }
        if (!tokens.refreshToken) {
            throw new SpotifyApiError(
                'Jeton Spotify expiré sans refresh_token',
                401,
            );
        }
        if (this.#refreshPromise) {
            return this.#refreshPromise;
        }
        const task = this.#refresh(tokens.refreshToken);
        this.#refreshPromise = task;
        try {
            return await task;
        } finally {
            this.#refreshPromise = null;
        }
    }

    async #refresh(refreshToken: string): Promise<string> {
        const clientId = this.#snapshot.spotifyClientId;
        if (!clientId) {
            throw new SpotifyConfigError();
        }
        try {
            const next = await refreshSpotifyAccessToken({
                clientId,
                refreshToken,
                fetchImpl: this.#fetch(),
                now: this.#now,
            });
            await this.#saveTokens(next);
            this.#update({
                spotifyNeedsReauth: false,
                spotifyLastError: undefined,
            });
            return next.accessToken;
        } catch (error) {
            const message =
                error instanceof Error ? error.message : String(error);
            await this.#clearTokens();
            this.#update({
                spotifyConnected: false,
                spotifyNeedsReauth: true,
                spotifyLastError: message,
            });
            throw error;
        }
    }

    async #ensureTokens(): Promise<SpotifyTokens | null> {
        if (this.#tokensLoaded) {
            return this.#tokens;
        }
        this.#tokensLoaded = true;
        let stored: string | null = null;
        try {
            stored = await this.#deps.tokens.get(TOKEN_KEY);
        } catch {
            stored = null;
        }
        this.#tokens = parseStoredTokens(stored);
        return this.#tokens;
    }

    /** Toutes les playlists du compte connecté (pagination complète). */
    async listSpotifyPlaylists(): Promise<SpotifyPlaylistSummary[]> {
        const token = await this.getSpotifyAccessToken();
        const all: SpotifyPlaylistSummary[] = [];
        const seen = new Set<string>();
        let url: string | undefined;
        let guard = 0;
        do {
            const page = await fetchSpotifyPlaylists(token, url, this.#fetch());
            for (const item of page.items) {
                if (!seen.has(item.id)) {
                    seen.add(item.id);
                    all.push(item);
                }
            }
            url = page.next;
            guard += 1;
        } while (url && guard < 100);
        return all;
    }

    /** Morceaux d'une playlist Spotify (pagination complète, entrées indisponibles conservées nulles). */
    async listSpotifyPlaylistTracks(
        playlistId: string,
    ): Promise<(SpotifyTrackRef | null)[]> {
        const token = await this.getSpotifyAccessToken();
        const all: (SpotifyTrackRef | null)[] = [];
        let url: string | undefined;
        let guard = 0;
        do {
            const page = await fetchSpotifyPlaylistTracks(
                token,
                playlistId,
                url,
                this.#fetch(),
            );
            all.push(...page.tracks);
            url = page.next;
            guard += 1;
        } while (url && guard < 200);
        return all;
    }

    async #fetchAndCacheProfile(): Promise<SpotifyProfile | undefined> {
        const token = await this.getSpotifyAccessToken();
        const profile = await fetchSpotifyProfile(token, this.#fetch());
        this.#deps.prefs.set(PREF_PROFILE, JSON.stringify(profile));
        return profile;
    }

    /** Marque l'écran de bienvenue comme vu (bouton « Continuer sans compte »). */
    completeOnboarding(): void {
        if (this.#snapshot.onboardingSeen) {
            return;
        }
        this.#deps.prefs.set(PREF_ONBOARDING, '1');
        this.#update({ onboardingSeen: true });
    }

    async #saveTokens(tokens: SpotifyTokens): Promise<void> {
        this.#tokens = tokens;
        this.#tokensLoaded = true;
        await this.#deps.tokens.set(TOKEN_KEY, JSON.stringify(tokens));
    }

    async #clearTokens(): Promise<void> {
        this.#tokens = null;
        this.#tokensLoaded = true;
        await this.#deps.tokens.remove(TOKEN_KEY).catch(() => undefined);
        await this.#deps.tokens.remove(PENDING_KEY).catch(() => undefined);
    }

    #fetch(): FetchLike {
        return this.#deps.fetchImpl ?? defaultFetch();
    }

    readonly #now = (): number => (this.#deps.now ?? Date.now)();

    #computeRedirectUri(): string {
        if (this.#deps.platform === 'web') {
            const origin = this.#deps.webOrigin?.() ?? '';
            const normalized = origin.replace(
                /^(https?:\/\/)localhost(?=[:/]|$)/,
                (_match, scheme: string) => `${scheme}127.0.0.1`,
            );
            if (
                normalized.startsWith('http://') ||
                normalized.startsWith('https://')
            ) {
                return `${normalized.replace(/\/+$/, '')}/auth/spotify`;
            }
            return 'musicfree://auth/spotify';
        }
        return 'musicfree://auth/spotify';
    }

    #buildSnapshot(overrides: {
        onboardingSeen?: boolean;
        spotifyClientId?: string;
        spotifyConnected?: boolean;
        spotifyProfile?: SpotifyProfile;
        spotifyNeedsReauth?: boolean;
        spotifyLastError?: string;
        spotifyBusy?: boolean;
    }): AccountsSnapshot {
        const onboardingSeen =
            overrides.onboardingSeen ?? this.#snapshot?.onboardingSeen ?? false;
        const spotifyClientId =
            overrides.spotifyClientId ?? this.#snapshot?.spotifyClientId ?? '';
        const spotifyProfile =
            'spotifyProfile' in overrides
                ? overrides.spotifyProfile
                : this.#snapshot?.spotifyProfile;
        const spotifyConnected =
            overrides.spotifyConnected ??
            this.#snapshot?.spotifyConnected ??
            false;
        const spotifyNeedsReauth =
            overrides.spotifyNeedsReauth ??
            this.#snapshot?.spotifyNeedsReauth ??
            false;
        const spotifyLastError =
            'spotifyLastError' in overrides
                ? overrides.spotifyLastError
                : this.#snapshot?.spotifyLastError;
        const spotifyBusy =
            overrides.spotifyBusy ?? this.#snapshot?.spotifyBusy ?? false;
        return Object.freeze({
            onboardingSeen,
            spotifyClientId,
            spotifyConfigured: spotifyClientId.length > 0,
            spotifyRedirectUri: this.#computeRedirectUri(),
            spotifyConnected,
            ...(spotifyProfile ? { spotifyProfile } : {}),
            spotifyNeedsReauth,
            ...(spotifyLastError !== undefined && spotifyLastError.length > 0
                ? { spotifyLastError }
                : {}),
            spotifyBusy,
            deezer: getDeezerStatus(),
        });
    }

    #update(overrides: {
        onboardingSeen?: boolean;
        spotifyClientId?: string;
        spotifyConnected?: boolean;
        spotifyProfile?: SpotifyProfile;
        spotifyNeedsReauth?: boolean;
        spotifyLastError?: string;
        spotifyBusy?: boolean;
    }): void {
        this.#snapshot = this.#buildSnapshot(overrides);
        for (const listener of this.#listeners) {
            listener();
        }
    }
}

function subscribeAccounts(onChange: () => void): () => void {
    return accounts.subscribe(onChange);
}

function getAccountsSnapshot(): AccountsSnapshot {
    return accounts.getState();
}

/** État réactif des comptes locaux (accueil, Spotify, Deezer indisponible). */
export function useAccounts(): AccountsSnapshot {
    return useSyncExternalStore(subscribeAccounts, getAccountsSnapshot);
}

/** Liaison live fournie par app/container au démarrage. */
let accounts: Accounts;

function provideAccounts(instance: Accounts): void {
    accounts = instance;
}

export { accounts, provideAccounts };
export {
    DEEZER_STATUS,
    DeezerUnavailableError,
    disconnectDeezer,
    getDeezerConnector,
    getDeezerStatus,
    isDeezerLoginAvailable,
    registerDeezerConnector,
    startDeezerLogin,
} from './deezer';
export type { DeezerConnector } from './deezer';
export {
    SPOTIFY_DASHBOARD_URL,
    SPOTIFY_SCOPES,
    SpotifyApiError,
    buildSpotifyAuthorizeUrl,
    exchangeSpotifyCode,
    fetchSpotifyPlaylistTracks,
    fetchSpotifyPlaylists,
    fetchSpotifyProfile,
    refreshSpotifyAccessToken,
} from './spotifyApi';
export {
    base64UrlEncode,
    createCodeChallenge,
    createCodeVerifier,
    createOAuthState,
    createPkcePair,
} from './pkce';
export type {
    AccountsDeps,
    AccountsSnapshot,
    DeezerStatus,
    SpotifyConfigStatus,
    SpotifyPlaylistPage,
    SpotifyPlaylistSummary,
    SpotifyProfile,
    SpotifyRedirectOutcome,
    SpotifyTokens,
    SpotifyTrackRef,
    SpotifyTracksPage,
    TokenStore,
} from './types';
