/**
 * Tests du module CloudAccount avec un faux client Supabase en mémoire :
 * inscription, connexion, liens de retour, profil, photo, appareils, RGPD,
 * erreurs réseau, configuration et option « rester connecté ».
 * Aucun appel réseau réel n'est fait ici.
 */
import { CloudAccount } from './account';
import { createMemoryStore } from './sessionStorage';

import type { AsyncKeyValue } from './sessionStorage';
import type {
    CloudAccountDeps,
    CloudAuthResponse,
    CloudSession,
    CloudSupabaseClient,
    StoredCloudConfig,
} from './types';

type Row = Record<string, unknown>;

function makeJwt(payload: Record<string, unknown>): string {
    const enc = (value: unknown) =>
        Buffer.from(JSON.stringify(value)).toString('base64url');
    return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}.sig`;
}

const URL_ENV = 'https://demo.supabase.co';
const KEY_ENV = 'sb_publishable_envkeysenvkeysenvkey1';

interface FakeControls {
    requireEmailConfirmation: boolean;
    signInError: unknown;
    signUpError: unknown;
    resetError: unknown;
    dataErrors: Record<string, unknown>;
    rpcErrors: Record<string, unknown>;
}

function createFakeSupabase() {
    const controls: FakeControls = {
        requireEmailConfirmation: false,
        signInError: null,
        signUpError: null,
        resetError: null,
        dataErrors: {},
        rpcErrors: {},
    };
    interface FakeTables {
        profiles: Row[];
        user_preferences: Row[];
        appearance_prefs: Row[];
        devices: Row[];
        data_exports: Row[];
        playlists: Row[];
        playlist_tracks: Row[];
        favorite_tracks: Row[];
        followed_playlists: Row[];
        play_history: Row[];
        legal_consents: Row[];
        [key: string]: Row[];
    }
    const tables: FakeTables = {
        profiles: [],
        user_preferences: [],
        appearance_prefs: [],
        devices: [],
        data_exports: [],
        playlists: [],
        playlist_tracks: [],
        favorite_tracks: [],
        followed_playlists: [],
        play_history: [],
        legal_consents: [],
    };
    const users = new Map<
        string,
        { id: string; email: string; password: string; email_confirmed_at: string | null; user_metadata: Row; created_at: string }
    >();
    const files = new Map<string, ArrayBuffer>();
    const calls: Array<{ method: string; args: unknown[] }> = [];
    let session: CloudSession | null = null;
    let sessionCounter = 0;
    let userCounter = 0;
    let lastSignUpOptions: Record<string, unknown> | undefined;
    let lastResetOptions: { redirectTo?: string } | undefined;
    let lastEmailChangeOptions: Record<string, unknown> | undefined;

    const record = (method: string, ...args: unknown[]) => {
        calls.push({ method, args });
    };

    function createSession(user: {
        id: string;
        email: string;
        email_confirmed_at?: string | null;
        user_metadata?: Row;
        created_at?: string;
    }): CloudSession {
        sessionCounter += 1;
        const sessionId = `00000000-0000-4000-8000-${String(sessionCounter).padStart(12, '0')}`;
        return {
            access_token: makeJwt({ sub: user.id, session_id: sessionId }),
            refresh_token: `refresh-${sessionCounter}`,
            user: {
                id: user.id,
                email: user.email,
                email_confirmed_at: user.email_confirmed_at ?? null,
                user_metadata: user.user_metadata ?? {},
                created_at: user.created_at,
            },
        };
    }

    function ok(s: CloudSession | null): CloudAuthResponse {
        return { data: { user: s?.user ?? null, session: s }, error: null };
    }

    function query(tableName: string) {
        let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
        let payload: unknown;
        let onConflict: string | undefined;
        const filters: Array<{ column: string; value: unknown }> = [];
        let limit: number | undefined;

        const match = (row: Row) =>
            filters.every(
                filter => (row[filter.column] ?? null) === (filter.value ?? null),
            );

        const run = async (single: 'many' | 'single' | 'maybeSingle') => {
            record(`db.${tableName}.${op}`, payload, filters, onConflict);
            const injected = controls.dataErrors[tableName];
            if (injected) {
                return { data: null, error: injected };
            }
            const rows = tables[tableName] ?? (tables[tableName] = []);
            if (op === 'select') {
                let out = rows.filter(match);
                if (limit !== undefined) {
                    out = out.slice(0, limit);
                }
                if (single === 'many') {
                    return { data: out.map(row => ({ ...row })), error: null };
                }
                return { data: out[0] ? { ...out[0] } : null, error: null };
            }
            if (op === 'insert') {
                const items = Array.isArray(payload) ? payload : [payload];
                for (const item of items) {
                    rows.push({ ...(item as Row) });
                }
                return { data: null, error: null };
            }
            if (op === 'update') {
                rows.filter(match).forEach(row => Object.assign(row, payload as Row));
                return { data: null, error: null };
            }
            if (op === 'delete') {
                tables[tableName] = rows.filter(row => !match(row));
                return { data: null, error: null };
            }
            const items = Array.isArray(payload) ? payload : [payload];
            const keys = (onConflict ?? 'id').split(',');
            for (const raw of items) {
                const item = raw as Row;
                const existing = rows.find(row =>
                    keys.every(key => (row[key] ?? null) === (item[key] ?? null)),
                );
                if (existing) {
                    Object.assign(existing, item);
                } else {
                    rows.push({ ...item });
                }
            }
            return { data: null, error: null };
        };

        const builder: Record<string, unknown> = {
            select: () => builder,
            insert: (values: unknown) => {
                op = 'insert';
                payload = values;
                return builder;
            },
            update: (values: unknown) => {
                op = 'update';
                payload = values;
                return builder;
            },
            upsert: (values: unknown, options?: { onConflict?: string }) => {
                op = 'upsert';
                payload = values;
                onConflict = options?.onConflict;
                return builder;
            },
            delete: () => {
                op = 'delete';
                return builder;
            },
            eq: (column: string, value: unknown) => {
                filters.push({ column, value });
                return builder;
            },
            is: (column: string, value: unknown) => {
                filters.push({ column, value });
                return builder;
            },
            order: () => builder,
            limit: (count: number) => {
                limit = count;
                return builder;
            },
            single: () => run('single'),
            maybeSingle: () => run('maybeSingle'),
            then: (
                resolve?: (value: unknown) => unknown,
                reject?: (reason: unknown) => unknown,
            ) => run('many').then(resolve, reject),
        };
        return builder;
    }

    const bucket = {
        async upload(path: string, body: ArrayBuffer, options?: { contentType?: string }) {
            record('storage.upload', path, options);
            files.set(path, body);
            return { data: { path }, error: null };
        },
        async remove(paths: string[]) {
            record('storage.remove', paths);
            paths.forEach(path => files.delete(path));
            return { data: null, error: null };
        },
        getPublicUrl(path: string) {
            return { data: { publicUrl: `https://cdn.test/avatars/${path}` } };
        },
        async list(prefix?: string) {
            record('storage.list', prefix);
            const base = prefix ? `${prefix}/` : '';
            const names = [...files.keys()]
                .filter(key => key.startsWith(base))
                .map(key => key.slice(base.length));
            return { data: names.map(name => ({ name })), error: null };
        },
    };

    const client = {
        auth: {
            signUp: jest.fn(async (credentials: {
                email: string;
                password: string;
                options?: { data?: Row; emailRedirectTo?: string };
            }): Promise<CloudAuthResponse> => {
                record('auth.signUp', credentials.email, credentials.options);
                lastSignUpOptions = {
                    ...credentials.options,
                    data: credentials.options?.data,
                };
                if (controls.signUpError) {
                    return { data: { user: null, session: null }, error: controls.signUpError };
                }
                userCounter += 1;
                const user = {
                    id: `user-${userCounter}`,
                    email: credentials.email,
                    password: credentials.password,
                    email_confirmed_at: controls.requireEmailConfirmation
                        ? null
                        : '2026-01-02T00:00:00.000Z',
                    user_metadata: credentials.options?.data ?? {},
                    created_at: '2026-01-02T00:00:00.000Z',
                };
                users.set(credentials.email, user);
                tables.profiles.push({
                    id: user.id,
                    display_name: String(user.user_metadata.display_name ?? ''),
                    nickname: '',
                    avatar_url: null,
                    created_at: user.created_at,
                });
                tables.user_preferences.push({ user_id: user.id, sync: {}, history_enabled: true });
                if (user.user_metadata.terms_version) {
                    tables.legal_consents.push({
                        user_id: user.id,
                        document: 'terms',
                        version: user.user_metadata.terms_version,
                    });
                }
                if (controls.requireEmailConfirmation) {
                    return ok(null);
                }
                session = createSession(user);
                return ok(session);
            }),
            signInWithPassword: jest.fn(async (credentials: { email: string; password: string }) => {
                record('auth.signInWithPassword', credentials.email);
                if (controls.signInError) {
                    return { data: { user: null, session: null }, error: controls.signInError };
                }
                const user = users.get(credentials.email);
                if (!user || user.password !== credentials.password) {
                    return {
                        data: { user: null, session: null },
                        error: { code: 'invalid_credentials', message: 'Invalid login credentials' },
                    };
                }
                if (!user.email_confirmed_at) {
                    return {
                        data: { user: null, session: null },
                        error: { code: 'email_not_confirmed' },
                    };
                }
                session = createSession(user);
                return ok(session);
            }),
            signOut: jest.fn(async () => {
                record('auth.signOut');
                session = null;
                return { error: null };
            }),
            resetPasswordForEmail: jest.fn(async (email: string, options?: { redirectTo?: string }) => {
                record('auth.resetPasswordForEmail', email);
                lastResetOptions = options;
                return { data: {}, error: controls.resetError };
            }),
            resend: jest.fn(async () => {
                record('auth.resend');
                return { error: null };
            }),
            updateUser: jest.fn(async (
                attributes: { password?: string; email?: string },
                options?: Record<string, unknown>,
            ) => {
                record('auth.updateUser', attributes);
                lastEmailChangeOptions = options;
                const current = session?.user;
                const user = current ? users.get(current.email ?? '') : undefined;
                if (user) {
                    if (attributes.password) {
                        user.password = attributes.password;
                    }
                    if (attributes.email) {
                        const updated = { ...user, email: attributes.email };
                        users.delete(user.email);
                        users.set(updated.email, updated);
                        if (session) {
                            session = {
                                ...session,
                                user: { ...session.user, email: updated.email },
                            };
                        }
                    }
                }
                return ok(session);
            }),
            getUser: jest.fn(async () => ({
                data: { user: session?.user ?? null },
                error: null,
            })),
            getSession: jest.fn(async () => ({ data: { session }, error: null })),
            setSession: jest.fn(async (tokens: { access_token: string; refresh_token: string }) => {
                record('auth.setSession');
                const payload = JSON.parse(
                    Buffer.from(tokens.access_token.split('.')[1] ?? '', 'base64url').toString('utf8'),
                ) as { sub?: string };
                if (controls.signInError) {
                    return { data: { user: null, session: null }, error: controls.signInError };
                }
                const user = [...users.values()].find(item => item.id === payload.sub);
                if (!user) {
                    return { data: { user: null, session: null }, error: { code: 'invalid_token' } };
                }
                session = { access_token: tokens.access_token, refresh_token: tokens.refresh_token, user: { id: user.id, email: user.email, email_confirmed_at: user.email_confirmed_at, user_metadata: user.user_metadata, created_at: user.created_at } };
                return ok(session);
            }),
            exchangeCodeForSession: jest.fn(async (code: string) => {
                record('auth.exchangeCodeForSession', code);
                const user = [...users.values()][0];
                if (code === 'otp_expired' || !user) {
                    return {
                        data: { user: null, session: null },
                        error: { code: 'otp_expired', message: 'Token has expired' },
                    };
                }
                session = createSession(user);
                return ok(session);
            }),
            verifyOtp: jest.fn(async (params: { token_hash: string; type: string }) => {
                record('auth.verifyOtp', params);
                const user = [...users.values()][0];
                if (!user || params.token_hash === 'bad') {
                    return { data: { user: null, session: null }, error: { code: 'invalid_token' } };
                }
                session = createSession(user);
                return ok(session);
            }),
            signInWithOAuth: jest.fn(async (params: { provider: string; options?: { redirectTo?: string } }) => {
                record('auth.signInWithOAuth', params.provider);
                return {
                    data: { url: `https://auth.test/${params.provider}`, provider: params.provider },
                    error: null,
                };
            }),
            onAuthStateChange: jest.fn(() => ({
                data: { subscription: { unsubscribe: jest.fn() } },
            })),
            stopAutoRefresh: jest.fn(),
        },
        from: (tableName: string) => query(tableName),
        rpc: jest.fn(async (fn: string, args?: Record<string, unknown>) => {
            record(`rpc.${fn}`, args);
            const injected = controls.rpcErrors[fn];
            if (injected) {
                return { data: null, error: injected };
            }
            if (fn === 'delete_my_account') {
                const uid = session?.user.id;
                Object.keys(tables).forEach(name => {
                    tables[name] = (tables[name] ?? []).filter(
                        row => row.user_id !== uid && row.id !== uid,
                    );
                });
                files.clear();
                return { data: null, error: null };
            }
            if (fn === 'revoke_device') {
                const device = tables.devices.find(
                    row => row.id === args?.p_device_id && row.revoked_at === null,
                );
                if (!device) {
                    return { data: false, error: null };
                }
                device.revoked_at = '2026-01-02T01:00:00.000Z';
                return { data: true, error: null };
            }
            if (fn === 'revoke_all_other_devices') {
                const currentKey = session
                    ? `session:${JSON.parse(Buffer.from(session.access_token.split('.')[1] ?? '', 'base64url').toString('utf8')).session_id}`
                    : '';
                let count = 0;
                tables.devices.forEach(row => {
                    if (row.revoked_at === null && row.session_key !== currentKey) {
                        row.revoked_at = '2026-01-02T01:00:00.000Z';
                        count += 1;
                    }
                });
                return { data: count, error: null };
            }
            if (fn === 'export_my_data') {
                return {
                    data: {
                        format: 'adtify-export-v1',
                        profile: tables.profiles[0] ?? null,
                        playlists: [],
                    },
                    error: null,
                };
            }
            if (fn === 'get_storage_usage') {
                return {
                    data: {
                        avatar_bytes: 1024,
                        data_bytes: 4096,
                        quota_bytes: 104857600,
                        counts: {
                            playlists: 2,
                            tracks: 3,
                            favorites: 1,
                            followed_playlists: 0,
                            history: 4,
                            devices: tables.devices.filter(row => row.revoked_at === null).length,
                        },
                    },
                    error: null,
                };
            }
            return { data: null, error: null };
        }),
        storage: {
            from: (name: string) => {
                record('storage.from', name);
                return bucket;
            },
        },
    };

    return {
        client: client as unknown as CloudSupabaseClient,
        raw: client,
        controls,
        tables,
        users,
        files,
        calls,
        setSession(value: CloudSession | null) {
            session = value;
        },
        getSignUpOptions: () => lastSignUpOptions,
        getResetOptions: () => lastResetOptions,
        getEmailChangeOptions: () => lastEmailChangeOptions,
    };
}

function makeHarness(overrides?: {
    env?: Record<string, string | undefined>;
    stored?: StoredCloudConfig;
    initialUrl?: string | null;
    staySignedIn?: boolean;
}) {
    const fake = createFakeSupabase();
    let stored: StoredCloudConfig | undefined = overrides?.stored;
    let stay = overrides?.staySignedIn ?? true;
    const env: Record<string, string | undefined> =
        overrides?.env ?? {
            EXPO_PUBLIC_SUPABASE_URL: URL_ENV,
            EXPO_PUBLIC_SUPABASE_ANON_KEY: KEY_ENV,
        };
    const listeners: Array<(url: string) => void> = [];
    const opened: string[] = [];
    const storageCalls: boolean[] = [];
    const clientCalls: Array<{ url: string; anonKey: string; persistSession: boolean }> = [];
    const memoryStores: AsyncKeyValue[] = [];
    const deps: CloudAccountDeps = {
        readStoredConfig: () => stored,
        saveStoredConfig: value => {
            stored = value;
        },
        clearStoredConfig: () => {
            stored = undefined;
        },
        readStaySignedIn: () => stay,
        saveStaySignedIn: value => {
            stay = value;
        },
        readEnv: () => env,
        createClient: (config, options) => {
            clientCalls.push({
                url: config.url,
                anonKey: config.anonKey,
                persistSession: options.persistSession,
            });
            return fake.client;
        },
        createStorage: persist => {
            storageCalls.push(persist);
            const store = createMemoryStore();
            memoryStores.push(store);
            return store;
        },
        device: {
            name: 'Pixel de test',
            platform: 'android',
            osVersion: '15',
            appVersion: '1.7.0',
            installationId: 'install-1',
        },
        addUrlListener: handler => {
            listeners.push(handler);
            return () => undefined;
        },
        getInitialUrl: async () => overrides?.initialUrl ?? null,
        openUrl: async url => {
            opened.push(url);
        },
        getWebOrigin: () => undefined,
        now: () => 1767326400000,
    };
    const account = new CloudAccount(deps);
    return {
        account,
        fake,
        env,
        opened,
        listeners,
        storageCalls,
        clientCalls,
        memoryStores,
        getStored: () => stored,
        setEnv: (key: string, value: string | undefined) => {
            env[key] = value;
        },
    };
}

const GOOD_CREDENTIALS = {
    email: 'adam@example.com',
    password: 'Adtify2026',
    displayName: 'Adam',
    acceptedTerms: true,
};

describe('cloud/account — mode non configuré', () => {
    it('reste local sans configuration et n’invente pas de connexion', async () => {
        const harness = makeHarness({ env: {} });
        await harness.account.setup();
        const state = harness.account.getState();
        expect(state.status).toBe('unconfigured');
        expect(state.configured).toBe(false);
        expect(state.configSource).toBe('none');
        expect(harness.clientCalls).toHaveLength(0);

        const result = await harness.account.signIn({
            email: 'adam@example.com',
            password: 'Adtify2026',
        });
        expect(result).toEqual({ ok: false, errorKey: 'cloud.errors.notConfigured' });
        expect(harness.account.getState().lastErrorKey).toBe(
            'cloud.errors.notConfigured',
        );
        const reset = await harness.account.requestPasswordReset('adam@example.com');
        expect(reset.ok).toBe(false);
        expect(harness.fake.calls).toHaveLength(0);
    });

    it('refuse une clé service_role dans la configuration runtime', async () => {
        const harness = makeHarness({ env: {} });
        const result = await harness.account.updateRuntimeConfig({
            url: 'https://demo.supabase.co',
            anonKey: makeJwt({ role: 'service_role' }),
        });
        expect(result).toEqual({
            ok: false,
            errorKey: 'cloud.errors.configSecretKey',
        });
        expect(harness.getStored()).toBeUndefined();
        expect(harness.account.getState().configured).toBe(false);
    });

    it('passe en configuré après enregistrement d’une configuration runtime valide', async () => {
        const harness = makeHarness({ env: {} });
        const result = await harness.account.updateRuntimeConfig({
            url: 'https://runtime.supabase.co/',
            anonKey: 'sb_publishable_runtimekeyruntimekeyru',
            oauthProviders: 'google',
        });
        expect(result.ok).toBe(true);
        const state = harness.account.getState();
        expect(state.status).toBe('signedOut');
        expect(state.configSource).toBe('runtime');
        expect(state.supabaseUrl).toBe('https://runtime.supabase.co');
        expect(state.oauthProviders).toEqual(['google']);
        expect(harness.clientCalls[0]?.url).toBe('https://runtime.supabase.co');

        const cleared = await harness.account.clearRuntimeConfig();
        expect(cleared.ok).toBe(true);
        expect(harness.account.getState().status).toBe('unconfigured');
    });
});

describe('cloud/account — inscription et confirmation', () => {
    it('envoie les métadonnées, le consentement RGPD et l’URL de retour', async () => {
        const harness = makeHarness();
        const result = await harness.account.signUp(GOOD_CREDENTIALS);
        expect(result).toEqual({ ok: true });
        const state = harness.account.getState();
        expect(state.status).toBe('signedIn');
        expect(state.user).toMatchObject({
            email: 'adam@example.com',
            displayName: 'Adam',
            emailConfirmed: true,
        });
        const options = harness.fake.getSignUpOptions() as {
            data: Row;
            emailRedirectTo: string;
        };
        expect(options.emailRedirectTo).toBe('musicfree://auth/account');
        expect(options.data.display_name).toBe('Adam');
        expect(options.data.terms_version).toBeTruthy();
        expect(harness.fake.tables.legal_consents).toHaveLength(1);
    });

    it('crée un compte sans session quand la confirmation d’e-mail est active', async () => {
        const harness = makeHarness();
        harness.fake.controls.requireEmailConfirmation = true;
        const result = await harness.account.signUp(GOOD_CREDENTIALS);
        expect(result.ok).toBe(true);
        const state = harness.account.getState();
        expect(state.status).toBe('signedOut');
        expect(state.user).toBeUndefined();
        expect(state.pendingConfirmation).toBe(true);
        expect(state.pendingEmail).toBe('adam@example.com');
        expect(state.infoKey).toBe('cloud.info.confirmationSent');

        // La connexion avant confirmation renvoie une erreur claire
        const login = await harness.account.signIn({
            email: 'adam@example.com',
            password: 'Adtify2026',
        });
        expect(login).toEqual({
            ok: false,
            errorKey: 'cloud.errors.emailNotConfirmed',
        });

        const resend = await harness.account.resendConfirmation('adam@example.com');
        expect(resend.ok).toBe(true);
        expect(harness.fake.raw.auth.resend).toHaveBeenCalled();
    });

    it('refuse une inscription sans conditions d’utilisation ou avec mot de passe faible', async () => {
        const harness = makeHarness();
        expect(
            await harness.account.signUp({ ...GOOD_CREDENTIALS, acceptedTerms: false }),
        ).toEqual({ ok: false, errorKey: 'cloud.errors.termsRequired' });
        expect(
            await harness.account.signUp({ ...GOOD_CREDENTIALS, password: 'court' }),
        ).toEqual({ ok: false, errorKey: 'cloud.errors.passwordTooShort' });
        expect(harness.fake.calls).toHaveLength(0);
    });
});

describe('cloud/account — connexion, sessions et appareils', () => {
    it('se connecte, enregistre l’appareil avec le session_id du jeton', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        await harness.account.signOut();
        expect(harness.account.getState().status).toBe('signedOut');
        expect(harness.fake.tables.devices).toHaveLength(0);

        const result = await harness.account.signIn({
            email: 'ADAM@example.com',
            password: 'Adtify2026',
        });
        expect(result.ok).toBe(true);
        expect(harness.account.getState().user?.email).toBe('adam@example.com');
        expect(harness.fake.tables.devices).toHaveLength(1);
        const device = harness.fake.tables.devices[0]!;
        expect(device.session_key).toMatch(/^00000000-0000-4000-8000-/);
        expect(device.session_id).toBe(device.session_key);
        expect(device.device_name).toBe('Pixel de test');
        expect(device.platform).toBe('android');
        expect(device.installation_id).toBe('install-1');
    });

    it('classe les erreurs d’identifiants et les erreurs réseau', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        await harness.account.signOut();
        const wrong = await harness.account.signIn({
            email: 'adam@example.com',
            password: 'Mauvais2026',
        });
        expect(wrong).toEqual({
            ok: false,
            errorKey: 'cloud.errors.invalidCredentials',
        });

        harness.fake.controls.signInError = new TypeError('Network request failed');
        const offline = await harness.account.signIn({
            email: 'adam@example.com',
            password: 'Adtify2026',
        });
        expect(offline).toEqual({ ok: false, errorKey: 'cloud.errors.network' });
        expect(harness.account.getState().busy).toBe(false);
    });

    it('respecte « rester connecté » : stockage mémoire si désactivé', async () => {
        const harness = makeHarness({ staySignedIn: true });
        const result = await harness.account.signIn({
            email: 'inconnu@example.com',
            password: 'Adtify2026',
            staySignedIn: false,
        });
        expect(result.ok).toBe(false); // compte inexistant, mais le client a été recréé
        expect(harness.storageCalls).toContain(false);
        expect(harness.clientCalls[harness.clientCalls.length - 1]?.persistSession).toBe(
            false,
        );
        expect(harness.account.getState().staySignedIn).toBe(false);
    });

    it('liste les appareils, marque le courant et révoque les autres', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        harness.fake.tables.devices.push({
            id: 'other-device',
            user_id: harness.account.getState().user?.id,
            session_id: null,
            session_key: 'install:autre',
            device_name: 'Tablette',
            platform: 'android',
            os_version: '14',
            app_version: '1.7.0',
            last_seen_at: '2026-01-01T10:00:00.000Z',
            created_at: '2026-01-01T10:00:00.000Z',
            revoked_at: null,
        });
        const list = await harness.account.listDevices();
        expect(list.ok).toBe(true);
        if (list.ok) {
            expect(list.devices).toHaveLength(2);
            expect(list.devices.filter(device => device.current)).toHaveLength(1);
            expect(list.devices.find(device => device.current)?.deviceName).toBe(
                'Pixel de test',
            );
        }
        const revoke = await harness.account.revokeDevice('other-device');
        expect(revoke.ok).toBe(true);
        expect(
            harness.fake.tables.devices.find(row => row.id === 'other-device')
                ?.revoked_at,
        ).toBeTruthy();

        harness.fake.tables.devices.push({
            id: 'third-device',
            user_id: harness.account.getState().user?.id,
            session_id: null,
            session_key: 'install:third',
            device_name: 'PC',
            platform: 'web',
            os_version: '',
            app_version: '',
            last_seen_at: '2026-01-01T10:00:00.000Z',
            revoked_at: null,
        });
        const all = await harness.account.revokeOtherDevices();
        expect(all.ok).toBe(true);
        expect(
            harness.fake.tables.devices.find(row => row.id === 'third-device')
                ?.revoked_at,
        ).toBeTruthy();
    });

    it('se déconnecte partout (scope global)', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        const result = await harness.account.signOut({ global: true });
        expect(result.ok).toBe(true);
        expect(harness.fake.raw.auth.signOut).toHaveBeenCalledWith({ scope: 'global' });
        expect(harness.account.getState().user).toBeUndefined();
    });
});

describe('cloud/account — mot de passe, e-mail, liens de retour', () => {
    it('demande une réinitialisation avec l’URL de retour recovery', async () => {
        const harness = makeHarness();
        const result = await harness.account.requestPasswordReset('Adam@Example.com');
        expect(result.ok).toBe(true);
        expect(harness.fake.getResetOptions()).toEqual({
            redirectTo: 'musicfree://auth/account/recovery',
        });
        expect(harness.account.getState().infoKey).toBe('cloud.info.resetSent');
        expect(
            await harness.account.requestPasswordReset('pas-un-email'),
        ).toEqual({ ok: false, errorKey: 'cloud.errors.emailInvalid' });
    });

    it('traite un lien de réinitialisation PKCE puis change le mot de passe', async () => {
        const harness = makeHarness();
        // Compte existant en attente de session
        harness.fake.controls.requireEmailConfirmation = true;
        await harness.account.signUp(GOOD_CREDENTIALS);

        const handled = await harness.account.handleUrl(
            'musicfree://auth/account/recovery?code=recovery-code',
        );
        expect(handled).toBe(true);
        const state = harness.account.getState();
        expect(state.status).toBe('signedIn');
        expect(state.recoveryMode).toBe(true);

        const weak = await harness.account.updatePassword({
            password: 'court',
            confirmPassword: 'court',
        });
        expect(weak).toEqual({
            ok: false,
            errorKey: 'cloud.errors.passwordTooShort',
        });
        const updated = await harness.account.updatePassword({
            password: 'Nouveau2027',
            confirmPassword: 'Nouveau2027',
        });
        expect(updated.ok).toBe(true);
        expect(harness.account.getState().recoveryMode).toBe(false);
        expect(harness.account.getState().infoKey).toBe('cloud.info.passwordUpdated');
    });

    it('traite un lien de confirmation implicite (jetons dans le fragment)', async () => {
        const harness = makeHarness();
        harness.fake.controls.requireEmailConfirmation = true;
        await harness.account.signUp(GOOD_CREDENTIALS);
        const user = [...harness.fake.users.values()][0]!;
        user.email_confirmed_at = '2026-01-02T00:00:00.000Z';
        const session = {
            access_token: makeJwt({ sub: user.id, session_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }),
            refresh_token: 'refresh-x',
            user: {
                id: user.id,
                email: user.email,
                email_confirmed_at: user.email_confirmed_at,
                user_metadata: user.user_metadata,
            },
        };
        const handled = await harness.account.handleUrl(
            `musicfree://auth/account#access_token=${session.access_token}&refresh_token=refresh-x&type=signup`,
        );
        expect(handled).toBe(true);
        const state = harness.account.getState();
        expect(state.status).toBe('signedIn');
        expect(state.recoveryMode).toBe(false);
        expect(state.infoKey).toBe('cloud.info.emailConfirmed');
    });

    it('signale un lien expiré et ignore les URL étrangères', async () => {
        const harness = makeHarness();
        await harness.account.setup();
        expect(await harness.account.handleUrl('musicfree://auth/spotify?code=x')).toBe(
            false,
        );
        expect(await harness.account.handleUrl('musicfree://auth/account')).toBe(false);
        await harness.account.handleUrl(
            'musicfree://auth/account/recovery?error=otp_expired&error_description=Expir%C3%A9',
        );
        const state = harness.account.getState();
        expect(state.recoveryMode).toBe(true);
        expect(state.lastErrorKey).toBe('cloud.errors.invalidToken');
    });

    it('demande un changement d’adresse e-mail avec confirmation', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        const same = await harness.account.requestEmailChange('adam@example.com');
        expect(same).toEqual({ ok: false, errorKey: 'cloud.errors.emailSame' });
        const changed = await harness.account.requestEmailChange('nouveau@example.com');
        expect(changed.ok).toBe(true);
        expect(harness.account.getState().pendingEmail).toBe('nouveau@example.com');
        expect(harness.fake.getEmailChangeOptions()).toEqual({
            emailRedirectTo: 'musicfree://auth/account',
        });
    });

    it('restaure la session persistée au démarrage', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);

        // Nouvelle instance de compte, même faux serveur (session persistée)
        const deps: CloudAccountDeps = {
            readStoredConfig: () => undefined,
            saveStoredConfig: () => undefined,
            clearStoredConfig: () => undefined,
            readStaySignedIn: () => true,
            saveStaySignedIn: () => undefined,
            readEnv: () => ({
                EXPO_PUBLIC_SUPABASE_URL: URL_ENV,
                EXPO_PUBLIC_SUPABASE_ANON_KEY: KEY_ENV,
            }),
            createClient: () => harness.fake.client,
            createStorage: () => createMemoryStore(),
            device: {
                name: 'Pixel de test',
                platform: 'android',
                osVersion: '15',
                appVersion: '1.7.0',
                installationId: 'install-1',
            },
            addUrlListener: () => () => undefined,
            getInitialUrl: async () => null,
            openUrl: async () => undefined,
        };
        const restored = new CloudAccount(deps);
        expect(restored.getState().status).toBe('signedOut');
        await restored.setup();
        expect(restored.getState().status).toBe('signedIn');
        expect(restored.getState().user?.email).toBe('adam@example.com');
    });

    it('traite le lien fourni au démarrage à froid', async () => {
        const cold = makeHarness({
            initialUrl: 'musicfree://auth/account?token_hash=hash-ok&type=signup',
        });
        cold.fake.controls.requireEmailConfirmation = true;
        await cold.account.signUp(GOOD_CREDENTIALS);
        await cold.account.setup();
        expect(cold.listeners).toHaveLength(1);
        expect(cold.fake.raw.auth.verifyOtp).toHaveBeenCalledWith({
            token_hash: 'hash-ok',
            type: 'signup',
        });
        expect(cold.account.getState().status).toBe('signedIn');
        expect(cold.account.getState().infoKey).toBe('cloud.info.emailConfirmed');
    });
});

describe('cloud/account — profil, photo, préférences, RGPD', () => {
    it('met à jour le profil (nom et pseudo) dans profiles', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        const invalid = await harness.account.updateProfile({
            displayName: '',
            nickname: '',
        });
        expect(invalid).toEqual({
            ok: false,
            errorKey: 'cloud.errors.displayNameRequired',
        });
        const result = await harness.account.updateProfile({
            displayName: '  Adam L.  ',
            nickname: 'adam',
        });
        expect(result.ok).toBe(true);
        expect(harness.account.getState().user).toMatchObject({
            displayName: 'Adam L.',
            nickname: 'adam',
        });
        expect(harness.fake.tables.profiles[0]).toMatchObject({
            display_name: 'Adam L.',
            nickname: 'adam',
        });
    });

    it('envoie la photo dans Storage, met à jour avatar_url et remplace l’ancienne', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        const jpeg = Buffer.from('hello').toString('base64');

        const badMime = await harness.account.uploadAvatar({
            base64: jpeg,
            mime: 'image/gif',
        });
        expect(badMime).toEqual({
            ok: false,
            errorKey: 'cloud.errors.avatarType',
        });

        const first = await harness.account.uploadAvatar({
            base64: jpeg,
            mime: 'image/png',
        });
        expect(first.ok).toBe(true);
        expect(harness.account.getState().user?.avatarUrl).toMatch(
            /^https:\/\/cdn\.test\/avatars\/user-1\/avatar-1767326400000\.png$/,
        );
        expect(harness.fake.tables.profiles[0]?.avatar_url).toBe(
            harness.account.getState().user?.avatarUrl,
        );
        expect(harness.fake.files.size).toBe(1);

        // Deuxième photo au même instant simulé mais chemin identique : on vérifie
        // surtout la suppression de l'ancienne via un nom différent
        harness.fake.files.set('user-1/avatar-old.jpg', new ArrayBuffer(1));
        const second = await harness.account.uploadAvatar({
            base64: jpeg,
            mime: 'image/jpeg',
        });
        expect(second.ok).toBe(true);
        expect(harness.fake.files.has('user-1/avatar-old.jpg')).toBe(false);

        const removed = await harness.account.removeAvatar();
        expect(removed.ok).toBe(true);
        expect(harness.account.getState().user?.avatarUrl).toBeUndefined();
        expect(harness.fake.files.size).toBe(0);
    });

    it('lit et enregistre les préférences de synchronisation et l’historique', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        const initial = await harness.account.getPreferences();
        expect(initial.ok).toBe(true);
        if (initial.ok) {
            expect(initial.preferences.historyEnabled).toBe(true);
            expect(initial.preferences.sync.playlists).toBe(true);
        }
        const saved = await harness.account.saveSyncPrefs({ audio: false, library: false });
        expect(saved.ok).toBe(true);
        const after = await harness.account.getPreferences();
        if (after.ok) {
            expect(after.preferences.sync).toMatchObject({
                audio: false,
                library: false,
                playlists: true,
            });
        }
        const history = await harness.account.setHistoryEnabled(false);
        expect(history.ok).toBe(true);
        const finalPrefs = await harness.account.getPreferences();
        if (finalPrefs.ok) {
            expect(finalPrefs.preferences.historyEnabled).toBe(false);
        }
    });

    it('calcule l’espace de stockage et exporte les données en JSON', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        const usage = await harness.account.getStorageUsage();
        expect(usage.ok).toBe(true);
        if (usage.ok) {
            expect(usage.usage.avatarBytes).toBe(1024);
            expect(usage.usage.dataBytes).toBe(4096);
            expect(usage.usage.counts.playlists).toBe(2);
            expect(usage.usage.quotaBytes).toBe(104857600);
        }
        const exported = await harness.account.exportMyData();
        expect(exported.ok).toBe(true);
        if (exported.ok) {
            const parsed = JSON.parse(exported.json) as { format: string };
            expect(parsed.format).toBe('adtify-export-v1');
            expect(exported.json).toContain('\n');
        }
        expect(
            harness.fake.tables.data_exports.some(row => row.format === 'json'),
        ).toBe(true);
    });

    it('supprime définitivement le compte via la RPC et vide l’état local', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        harness.fake.tables.playlists.push({ id: 'p1', user_id: 'user-1', title: 'Ma playlist' });
        const result = await harness.account.deleteAccount();
        expect(result.ok).toBe(true);
        expect(harness.fake.calls.some(call => call.method === 'rpc.delete_my_account')).toBe(
            true,
        );
        expect(harness.account.getState().status).toBe('signedOut');
        expect(harness.account.getState().user).toBeUndefined();
        expect(harness.fake.tables.playlists).toHaveLength(0);
    });

    it('signale les erreurs serveur (ex. RLS/révocation) sans faire croire au succès', async () => {
        const harness = makeHarness();
        await harness.account.signUp(GOOD_CREDENTIALS);
        harness.fake.controls.rpcErrors.delete_my_account = {
            code: '42501',
            message: 'permission denied',
        };
        const result = await harness.account.deleteAccount();
        expect(result).toEqual({
            ok: false,
            errorKey: 'cloud.errors.notAuthenticated',
        });
        expect(harness.account.getState().status).toBe('signedIn');

        harness.fake.controls.dataErrors.profiles = { message: 'Failed to fetch' };
        const profile = await harness.account.updateProfile({
            displayName: 'Adam',
            nickname: '',
        });
        expect(profile).toEqual({ ok: false, errorKey: 'cloud.errors.network' });
    });
});

describe('cloud/account — fournisseurs OAuth', () => {
    it('refuse un fournisseur non activé', async () => {
        const harness = makeHarness();
        const result = await harness.account.signInWithProvider('google');
        expect(result).toEqual({
            ok: false,
            errorKey: 'cloud.errors.providerUnconfigured',
        });
        expect(harness.opened).toHaveLength(0);
    });

    it('ouvre l’URL OAuth quand le fournisseur est activé', async () => {
        const harness = makeHarness({
            stored: {
                url: 'https://demo.supabase.co',
                anonKey: KEY_ENV,
                oauthProviders: 'google',
            },
        });
        const result = await harness.account.signInWithProvider('google');
        expect(result.ok).toBe(true);
        expect(harness.opened).toEqual(['https://auth.test/google']);
        const apple = await harness.account.signInWithProvider('apple');
        expect(apple.ok).toBe(false);
    });
});
