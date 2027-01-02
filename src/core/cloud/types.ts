/**
 * Types du module cloud Adtify (comptes utilisateurs + sauvegarde Supabase).
 * Le client Supabase est décrit par une interface structurelle minimale :
 * l'implémentation réelle vit dans `infra/supabaseClient.ts`, les tests
 * utilisent un faux client en mémoire.
 */
import type { AsyncKeyValue } from './sessionStorage';

export type CloudProvider = 'google' | 'apple';

export type CloudConfigSource = 'none' | 'env' | 'runtime';

/** Configuration brute saisie par l'utilisateur ou lue dans l'environnement */
export interface StoredCloudConfig {
    url?: string;
    anonKey?: string;
    oauthProviders?: string;
}

/** Configuration résolue (runtime prioritaire, sinon variables Expo) */
export interface CloudResolvedConfig {
    readonly configured: boolean;
    readonly source: CloudConfigSource;
    readonly url?: string;
    readonly anonKey?: string;
    readonly providers: readonly CloudProvider[];
}

export type CloudStatus = 'unconfigured' | 'signedOut' | 'signedIn';

/** Profil affiché dans l'app (table public.profiles + compte auth) */
export interface CloudUser {
    readonly id: string;
    readonly email: string;
    readonly displayName: string;
    readonly nickname: string;
    readonly avatarUrl?: string;
    readonly emailConfirmed: boolean;
    readonly createdAt?: string;
}

/** Alias de CloudUser (nom historique) */
export type CloudProfile = CloudUser;

export interface CloudSnapshot {
    readonly status: CloudStatus;
    readonly configured: boolean;
    readonly configSource: CloudConfigSource;
    readonly supabaseUrl?: string;
    readonly oauthProviders: readonly CloudProvider[];
    /** « Rester connecté » : session conservée dans le stockage sécurisé */
    readonly staySignedIn: boolean;
    readonly busy: boolean;
    readonly user?: CloudUser;
    /** Adresse en attente de confirmation ou de changement */
    readonly pendingEmail?: string;
    /** Inscription faite, e-mail de confirmation à valider */
    readonly pendingConfirmation: boolean;
    /** Lien de réinitialisation du mot de passe reçu */
    readonly recoveryMode: boolean;
    readonly lastErrorKey?: string;
    readonly infoKey?: string;
}

/** Résultat d'une action cloud : clé i18n en cas d'échec */
export type CloudActionResult =
    | { readonly ok: true }
    | { readonly ok: false; readonly errorKey: string };

export interface SignUpInput {
    email: string;
    password: string;
    displayName: string;
    acceptedTerms: boolean;
}

export interface SignInInput {
    email: string;
    password: string;
    /** Option « rester connecté » ; absente = conserver le réglage actuel */
    staySignedIn?: boolean;
}

export interface CloudDevice {
    readonly id: string;
    readonly deviceName: string;
    readonly platform: string;
    readonly osVersion: string;
    readonly appVersion: string;
    readonly createdAt?: string;
    readonly lastSeenAt?: string;
    readonly revokedAt?: string;
    readonly current: boolean;
}

export interface StorageUsage {
    readonly avatarBytes: number;
    readonly dataBytes: number;
    readonly quotaBytes: number;
    readonly counts: {
        readonly playlists: number;
        readonly tracks: number;
        readonly favorites: number;
        readonly followedPlaylists: number;
        readonly history: number;
        readonly devices: number;
    };
}

/** Réglages de synchronisation stockés dans user_preferences.sync */
export interface CloudSyncPrefs {
    readonly playlists: boolean;
    readonly settings: boolean;
    readonly appearance: boolean;
    readonly history: boolean;
    readonly library: boolean;
    readonly audio: boolean;
}

export interface CloudPreferences {
    readonly sync: CloudSyncPrefs;
    /** Historique d'écoute désactivable (user_preferences.history_enabled) */
    readonly historyEnabled: boolean;
}

export const DEFAULT_SYNC_PREFS: CloudSyncPrefs = Object.freeze({
    playlists: true,
    settings: true,
    appearance: true,
    history: true,
    library: true,
    audio: true,
});

// ---------------------------------------------------------------------------
// Sous-ensemble structurel du client @supabase/supabase-js réellement utilisé
// ---------------------------------------------------------------------------

export interface CloudAuthUser {
    readonly id: string;
    readonly email?: string;
    readonly email_confirmed_at?: string | null;
    readonly user_metadata?: Record<string, unknown>;
    readonly created_at?: string;
}

export interface CloudSession {
    readonly access_token: string;
    readonly refresh_token?: string;
    readonly user: CloudAuthUser;
}

export interface CloudAuthData {
    readonly user: CloudAuthUser | null;
    readonly session: CloudSession | null;
}

export interface CloudAuthResponse {
    readonly data: CloudAuthData;
    readonly error: unknown;
}

export interface CloudFilterLike
    extends PromiseLike<{ data: unknown; error: unknown }> {
    eq(column: string, value: unknown): CloudFilterLike;
    is(column: string, value: unknown): CloudFilterLike;
    order(column: string, options?: { ascending?: boolean }): CloudFilterLike;
    limit(count: number): CloudFilterLike;
    single(): Promise<{ data: unknown; error: unknown }>;
    maybeSingle(): Promise<{ data: unknown; error: unknown }>;
}

export interface CloudTableLike {
    select(columns?: string): CloudFilterLike;
    insert(
        values: Record<string, unknown> | Record<string, unknown>[],
    ): CloudFilterLike;
    update(values: Record<string, unknown>): CloudFilterLike;
    upsert(
        values: Record<string, unknown> | Record<string, unknown>[],
        options?: { onConflict?: string },
    ): CloudFilterLike;
    delete(): CloudFilterLike;
}

export interface CloudBucketLike {
    upload(
        path: string,
        body: ArrayBuffer,
        options?: { contentType?: string; upsert?: boolean },
    ): Promise<{ data: { path: string } | null; error: unknown }>;
    remove(paths: string[]): Promise<{ data: unknown; error: unknown }>;
    getPublicUrl(path: string): { data: { publicUrl: string } };
    list(
        path?: string,
        options?: { limit?: number; offset?: number },
    ): Promise<{ data: Array<{ name: string }> | null; error: unknown }>;
}

export interface CloudSupabaseClient {
    auth: {
        signUp(credentials: {
            email: string;
            password: string;
            options?: {
                data?: Record<string, unknown>;
                emailRedirectTo?: string;
            };
        }): Promise<CloudAuthResponse>;
        signInWithPassword(credentials: {
            email: string;
            password: string;
        }): Promise<CloudAuthResponse>;
        signOut(options?: {
            scope?: 'global' | 'local' | 'others';
        }): Promise<{ error: unknown }>;
        resetPasswordForEmail(
            email: string,
            options?: { redirectTo?: string },
        ): Promise<{ data: unknown; error: unknown }>;
        resend?(params: {
            type: 'signup';
            email: string;
            options?: { emailRedirectTo?: string };
        }): Promise<{ error: unknown }>;
        updateUser(
            attributes: {
                password?: string;
                email?: string;
                data?: Record<string, unknown>;
            },
            options?: { emailRedirectTo?: string },
        ): Promise<CloudAuthResponse>;
        getUser(): Promise<{
            data: { user: CloudAuthUser | null };
            error: unknown;
        }>;
        getSession(): Promise<{
            data: { session: CloudSession | null };
            error: unknown;
        }>;
        setSession(tokens: {
            access_token: string;
            refresh_token: string;
        }): Promise<CloudAuthResponse>;
        exchangeCodeForSession?(code: string): Promise<CloudAuthResponse>;
        verifyOtp?(params: {
            token_hash: string;
            type: string;
        }): Promise<CloudAuthResponse>;
        signInWithOAuth?(params: {
            provider: CloudProvider;
            options?: { redirectTo?: string; skipBrowserRedirect?: boolean };
        }): Promise<{
            data: { url?: string; provider?: string };
            error: unknown;
        }>;
        onAuthStateChange?(
            callback: (event: string, session: CloudSession | null) => void,
        ): { data: { subscription: { unsubscribe(): void } } };
        stopAutoRefresh?(): void;
    };
    from(table: string): CloudTableLike;
    rpc(
        fn: string,
        args?: Record<string, unknown>,
    ): Promise<{ data: unknown; error: unknown }>;
    storage: {
        from(bucket: string): CloudBucketLike;
    };
}

/** Dépendances injectées dans CloudAccount (composition root) */
export interface CloudAccountDeps {
    /** Configuration enregistrée dans l'app (MMKV) */
    readStoredConfig(): StoredCloudConfig | undefined;
    saveStoredConfig(config: StoredCloudConfig): void;
    clearStoredConfig(): void;
    readStaySignedIn(): boolean;
    saveStaySignedIn(value: boolean): void;
    /** Variables d'environnement Expo (EXPO_PUBLIC_*) */
    readEnv(): Record<string, string | undefined>;
    /** Fabrique du client réel ou d'un faux client (tests) */
    createClient(
        config: { url: string; anonKey: string },
        options: { persistSession: boolean; storage: AsyncKeyValue },
    ): CloudSupabaseClient;
    /** Stockage des jetons : sécurisé + découpé si persistSession, mémoire sinon */
    createStorage(persistSession: boolean): AsyncKeyValue;
    device: {
        name: string;
        platform: string;
        osVersion: string;
        appVersion: string;
        installationId: string;
    };
    addUrlListener(handler: (url: string) => void): () => void;
    getInitialUrl(): Promise<string | null>;
    openUrl(url: string): Promise<void>;
    /** Origine web (redirection OAuth / e-mail sur navigateur) */
    getWebOrigin?: () => string | undefined;
    now?: () => number;
}
