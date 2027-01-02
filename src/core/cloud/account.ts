/**
 * CloudAccount : comptes utilisateurs Adtify sur Supabase Auth + Postgres
 * (RLS) + Storage. Aucune simulation : sans configuration valide, l'état reste
 * « unconfigured » et toutes les actions échouent proprement avec une clé
 * d'erreur claire. L'app continue de fonctionner en local.
 */
import { decodeBase64 } from '@/utils/base64';

import {
    buildAuthRedirectUrl,
    isCloudAuthUrl,
    parseAuthCallback,
} from './callback';
import {
    readSessionId,
    resolveCloudConfig,
    TERMS_VERSION,
    validateRuntimeConfig,
} from './config';
import { classifyCloudError, cloudErrorKey } from './errors';
import {
    avatarExtension,
    normalizeEmail,
    validateAvatar,
    validateDisplayName,
    validateEmail,
    validateNickname,
    validatePassword,
    validatePasswordChange,
    validateSignInForm,
    validateSignUpForm,
    type AvatarMime,
} from './validation';

import type {
    CloudAccountDeps,
    CloudActionResult,
    CloudDevice,
    CloudPreferences,
    CloudResolvedConfig,
    CloudSession,
    CloudSnapshot,
    CloudSupabaseClient,
    CloudSyncPrefs,
    CloudUser,
    SignInInput,
    SignUpInput,
    StorageUsage,
} from './types';
import type { PlainKey } from '@/i18n';

const SYNC_FALLBACK = {
    playlists: true,
    settings: true,
    appearance: true,
    history: true,
    library: true,
    audio: true,
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

function asOptionalString(value: unknown): string | undefined {
    return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function parseUserPreferences(data: unknown): CloudPreferences {
    const row = isRecord(data) ? data : {};
    const syncRaw = isRecord(row.sync) ? row.sync : {};
    const sync: CloudSyncPrefs = {
        playlists:
            typeof syncRaw.playlists === 'boolean'
                ? syncRaw.playlists
                : SYNC_FALLBACK.playlists,
        settings:
            typeof syncRaw.settings === 'boolean'
                ? syncRaw.settings
                : SYNC_FALLBACK.settings,
        appearance:
            typeof syncRaw.appearance === 'boolean'
                ? syncRaw.appearance
                : SYNC_FALLBACK.appearance,
        history:
            typeof syncRaw.history === 'boolean'
                ? syncRaw.history
                : SYNC_FALLBACK.history,
        library:
            typeof syncRaw.library === 'boolean'
                ? syncRaw.library
                : SYNC_FALLBACK.library,
        audio:
            typeof syncRaw.audio === 'boolean'
                ? syncRaw.audio
                : SYNC_FALLBACK.audio,
    };
    return {
        sync,
        historyEnabled:
            typeof row.history_enabled === 'boolean'
                ? row.history_enabled
                : true,
    };
}

function parseUsage(data: unknown): StorageUsage {
    const root = isRecord(data) ? data : {};
    const counts = isRecord(root.counts) ? root.counts : {};
    return {
        avatarBytes: asNumber(root.avatar_bytes),
        dataBytes: asNumber(root.data_bytes),
        quotaBytes: asNumber(root.quota_bytes),
        counts: {
            playlists: asNumber(counts.playlists),
            tracks: asNumber(counts.tracks),
            favorites: asNumber(counts.favorites),
            followedPlaylists: asNumber(counts.followed_playlists),
            history: asNumber(counts.history),
            devices: asNumber(counts.devices),
        },
    };
}

interface InternalState {
    config: CloudResolvedConfig;
    staySignedIn: boolean;
    busy: boolean;
    user?: CloudUser;
    pendingEmail?: string;
    pendingConfirmation: boolean;
    recoveryMode: boolean;
    lastErrorKey?: string;
    infoKey?: string;
}

export class CloudAccount {
    readonly #deps: CloudAccountDeps;
    readonly #listeners = new Set<() => void>();
    #state: InternalState;
    #snapshot: CloudSnapshot;
    #client?: CloudSupabaseClient;
    #authSub?: { unsubscribe(): void };
    #setupPromise: Promise<void> | null = null;
    #redirectListenerActive = false;
    #sessionKey?: string;

    constructor(deps: CloudAccountDeps) {
        this.#deps = deps;
        this.#state = {
            config: resolveCloudConfig(deps.readEnv(), deps.readStoredConfig()),
            staySignedIn: deps.readStaySignedIn(),
            busy: false,
            pendingConfirmation: false,
            recoveryMode: false,
        };
        this.#snapshot = this.#buildSnapshot();
    }

    getState(): CloudSnapshot {
        return this.#snapshot;
    }

    subscribe(listener: () => void): () => void {
        this.#listeners.add(listener);
        return () => {
            this.#listeners.delete(listener);
        };
    }

    /** Charge la session persistée, écoute les liens de retour, s'inscrit. */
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
                void this.handleUrl(url);
            });
        }
        if (this.#state.config.configured) {
            const client = this.#ensureClient();
            if (client) {
                try {
                    const { data } = await client.auth.getSession();
                    if (data.session) {
                        const failure = await this.#applySession(data.session);
                        if (failure) {
                            this.#state.lastErrorKey = failure;
                        }
                    }
                } catch (error) {
                    this.#state.lastErrorKey = this.#errorKeyOf(error);
                }
            }
        }
        this.#emit();
        let initial: string | null = null;
        try {
            initial = await this.#deps.getInitialUrl();
        } catch {
            initial = null;
        }
        if (initial) {
            await this.handleUrl(initial);
        }
    }

    // ------------------------------------------------------------------
    // Liens de retour (confirmation, récupération, OAuth)
    // ------------------------------------------------------------------

    /** Traite un lien de retour Supabase ; false si l'URL ne nous concerne pas */
    async handleUrl(url: string): Promise<boolean> {
        if (!isCloudAuthUrl(url)) {
            return false;
        }
        const parsed = parseAuthCallback(url);
        if (!parsed.hasAuthParams) {
            return false;
        }
        if (parsed.flow === 'recovery') {
            this.#state.recoveryMode = true;
        }
        if (parsed.error) {
            this.#state.lastErrorKey = cloudErrorKey(
                classifyCloudError({
                    code: parsed.error,
                    message: parsed.errorDescription ?? parsed.error,
                }),
            );
            this.#emit();
            return true;
        }
        const client = this.#ensureClient();
        if (!client) {
            this.#state.lastErrorKey = 'cloud.errors.notConfigured';
            this.#emit();
            return true;
        }
        this.#begin();
        try {
            let session: CloudSession | null = null;
            if (parsed.accessToken && parsed.refreshToken) {
                const res = await client.auth.setSession({
                    access_token: parsed.accessToken,
                    refresh_token: parsed.refreshToken,
                });
                if (res.error) {
                    throw res.error;
                }
                session = res.data.session;
            } else if (parsed.code && client.auth.exchangeCodeForSession) {
                const res = await client.auth.exchangeCodeForSession(
                    parsed.code,
                );
                if (res.error) {
                    throw res.error;
                }
                session = res.data.session;
            } else if (parsed.tokenHash && parsed.type && client.auth.verifyOtp) {
                const res = await client.auth.verifyOtp({
                    token_hash: parsed.tokenHash,
                    type: parsed.type,
                });
                if (res.error) {
                    throw res.error;
                }
                session = res.data.session;
            }
            if (!session) {
                throw { code: 'invalid_token' };
            }
            const failure = await this.#applySession(session);
            if (failure) {
                this.#state.lastErrorKey = failure;
                if (parsed.flow === 'recovery') {
                    this.#state.recoveryMode = false;
                }
            } else if (parsed.flow !== 'recovery') {
                this.#state.infoKey = 'cloud.info.emailConfirmed';
            }
        } catch (error) {
            this.#state.lastErrorKey = this.#errorKeyOf(error);
        } finally {
            this.#end();
        }
        return true;
    }

    // ------------------------------------------------------------------
    // Inscription / connexion / déconnexion
    // ------------------------------------------------------------------

    async signUp(input: SignUpInput): Promise<CloudActionResult> {
        const invalid = validateSignUpForm({
            email: input.email,
            password: input.password,
            confirmPassword: input.password,
            displayName: input.displayName,
            acceptedTerms: input.acceptedTerms,
        });
        if (invalid) {
            return this.#fail(invalid);
        }
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        const email = normalizeEmail(input.email);
        this.#begin();
        try {
            const res = await client.auth.signUp({
                email,
                password: input.password,
                options: {
                    data: {
                        display_name: input.displayName.trim(),
                        nickname: '',
                        locale: 'fr-FR',
                        terms_version: TERMS_VERSION,
                        terms_accepted_at: new Date(this.#now()).toISOString(),
                    },
                    emailRedirectTo: this.#redirect('confirmation'),
                },
            });
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            const session = res.data.session;
            if (session) {
                const failure = await this.#applySession(session);
                if (failure) {
                    return this.#fail(failure);
                }
                this.#state.recoveryMode = false;
                return this.#ok('cloud.info.accountCreated');
            }
            this.#state.user = undefined;
            this.#sessionKey = undefined;
            this.#state.pendingEmail = email;
            this.#state.pendingConfirmation = true;
            return this.#ok('cloud.info.confirmationSent');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async signIn(input: SignInInput): Promise<CloudActionResult> {
        const invalid = validateSignInForm({
            email: input.email,
            password: input.password,
        });
        if (invalid) {
            return this.#fail(invalid);
        }
        if (
            input.staySignedIn !== undefined &&
            input.staySignedIn !== this.#state.staySignedIn
        ) {
            const switched = await this.setStaySignedIn(input.staySignedIn);
            if (!switched.ok) {
                return switched;
            }
        }
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        this.#begin();
        try {
            const res = await client.auth.signInWithPassword({
                email: normalizeEmail(input.email),
                password: input.password,
            });
            if (res.error) {
                const key = this.#errorKeyOf(res.error);
                if (key === 'cloud.errors.emailNotConfirmed') {
                    this.#state.pendingEmail = normalizeEmail(input.email);
                    this.#state.pendingConfirmation = true;
                }
                return this.#fail(key);
            }
            const session = res.data.session;
            if (!session) {
                return this.#fail('cloud.errors.invalidCredentials');
            }
            const failure = await this.#applySession(session);
            if (failure) {
                return this.#fail(failure);
            }
            this.#state.recoveryMode = false;
            return this.#ok();
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async signOut(
        options: { global?: boolean } = {},
    ): Promise<CloudActionResult> {
        const client = this.#client;
        this.#begin();
        try {
            if (client) {
                const user = this.#state.user;
                if (user && this.#sessionKey) {
                    // Retire l'appareil courant de la liste (best-effort)
                    try {
                        await client
                            .from('devices')
                            .delete()
                            .eq('user_id', user.id)
                            .eq('session_key', this.#sessionKey);
                    } catch {
                        // la déconnexion continue
                    }
                }
                try {
                    await client.auth.signOut({
                        scope: options.global ? 'global' : 'local',
                    });
                } catch {
                    // session déjà absente côté serveur : on nettoie localement
                }
            }
            const configured = this.#state.config.configured;
            this.#clearUser();
            this.#state.pendingEmail = undefined;
            this.#state.pendingConfirmation = false;
            this.#state.recoveryMode = false;
            if (!configured) {
                return this.#fail('cloud.errors.notConfigured');
            }
            return this.#ok();
        } finally {
            this.#end();
        }
    }

    async resendConfirmation(emailInput: string): Promise<CloudActionResult> {
        const invalid = validateEmail(emailInput);
        if (invalid) {
            return this.#fail(invalid);
        }
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        if (!client.auth.resend) {
            return this.#fail('cloud.errors.unknown');
        }
        this.#begin();
        try {
            const email = normalizeEmail(emailInput);
            const res = await client.auth.resend({
                type: 'signup',
                email,
                options: {
                    emailRedirectTo: this.#redirect('confirmation'),
                },
            });
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            this.#state.pendingEmail = email;
            this.#state.pendingConfirmation = true;
            return this.#ok('cloud.info.confirmationSent');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    // ------------------------------------------------------------------
    // Mot de passe / e-mail / profil
    // ------------------------------------------------------------------

    async requestPasswordReset(emailInput: string): Promise<CloudActionResult> {
        const invalid = validateEmail(emailInput);
        if (invalid) {
            return this.#fail(invalid);
        }
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        this.#begin();
        try {
            const res = await client.auth.resetPasswordForEmail(
                normalizeEmail(emailInput),
                { redirectTo: this.#redirect('recovery') },
            );
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            return this.#ok('cloud.info.resetSent');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async updatePassword(input: {
        password: string;
        confirmPassword: string;
    }): Promise<CloudActionResult> {
        const invalid = validatePasswordChange(input);
        if (invalid) {
            return this.#fail(invalid);
        }
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        if (!this.#state.user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        this.#begin();
        try {
            const res = await client.auth.updateUser({
                password: input.password,
            });
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            this.#state.recoveryMode = false;
            return this.#ok('cloud.info.passwordUpdated');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async requestEmailChange(emailInput: string): Promise<CloudActionResult> {
        const invalid = validateEmail(emailInput);
        if (invalid) {
            return this.#fail(invalid);
        }
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        if (!this.#state.user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        const email = normalizeEmail(emailInput);
        if (email === normalizeEmail(this.#state.user.email)) {
            return this.#fail('cloud.errors.emailSame');
        }
        this.#begin();
        try {
            const res = await client.auth.updateUser(
                { email },
                { emailRedirectTo: this.#redirect('confirmation') },
            );
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            this.#state.pendingEmail = email;
            return this.#ok('cloud.info.emailChangeSent');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async updateProfile(input: {
        displayName: string;
        nickname: string;
    }): Promise<CloudActionResult> {
        const invalid =
            validateDisplayName(input.displayName) ??
            validateNickname(input.nickname);
        if (invalid) {
            return this.#fail(invalid);
        }
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        const user = this.#state.user;
        if (!user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        this.#begin();
        try {
            const displayName = input.displayName.trim();
            const nickname = input.nickname.trim();
            const res = await client
                .from('profiles')
                .update({ display_name: displayName, nickname })
                .eq('id', user.id);
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            this.#state.user = { ...user, displayName, nickname };
            return this.#ok('cloud.info.profileSaved');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async uploadAvatar(input: {
        base64: string;
        mime: string;
    }): Promise<CloudActionResult> {
        let bytes: Uint8Array;
        try {
            bytes = decodeBase64(input.base64);
        } catch {
            return this.#fail('cloud.errors.avatarType');
        }
        const invalid = validateAvatar(bytes.byteLength, input.mime);
        if (invalid) {
            return this.#fail(invalid);
        }
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        const user = this.#state.user;
        if (!user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        this.#begin();
        try {
            const bucket = client.storage.from('avatars');
            const extension = avatarExtension(input.mime as AvatarMime);
            const path = `${user.id}/avatar-${this.#now()}.${extension}`;
            const buffer = bytes.buffer.slice(
                bytes.byteOffset,
                bytes.byteOffset + bytes.byteLength,
            ) as ArrayBuffer;
            const uploaded = await bucket.upload(path, buffer, {
                contentType: input.mime,
                upsert: true,
            });
            if (uploaded.error) {
                return this.#fail(this.#errorKeyOf(uploaded.error));
            }
            const { data: publicData } = bucket.getPublicUrl(path);
            const avatarUrl = publicData.publicUrl;
            const updated = await client
                .from('profiles')
                .update({ avatar_url: avatarUrl })
                .eq('id', user.id);
            if (updated.error) {
                return this.#fail(this.#errorKeyOf(updated.error));
            }
            // Supprime les anciennes photos du dossier (best-effort)
            try {
                const listed = await bucket.list(user.id);
                if (!listed.error && listed.data) {
                    const old = listed.data
                        .map(file => `${user.id}/${file.name}`)
                        .filter(item => item !== path);
                    if (old.length > 0) {
                        await bucket.remove(old);
                    }
                }
            } catch {
                // nettoyage facultatif
            }
            this.#state.user = { ...user, avatarUrl };
            return this.#ok('cloud.info.avatarUpdated');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async removeAvatar(): Promise<CloudActionResult> {
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        const user = this.#state.user;
        if (!user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        this.#begin();
        try {
            const bucket = client.storage.from('avatars');
            const listed = await bucket.list(user.id);
            if (listed.error) {
                return this.#fail(this.#errorKeyOf(listed.error));
            }
            const files = (listed.data ?? []).map(
                file => `${user.id}/${file.name}`,
            );
            if (files.length > 0) {
                const removed = await bucket.remove(files);
                if (removed.error) {
                    return this.#fail(this.#errorKeyOf(removed.error));
                }
            }
            const updated = await client
                .from('profiles')
                .update({ avatar_url: null })
                .eq('id', user.id);
            if (updated.error) {
                return this.#fail(this.#errorKeyOf(updated.error));
            }
            this.#state.user = { ...user, avatarUrl: undefined };
            return this.#ok('cloud.info.avatarRemoved');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    // ------------------------------------------------------------------
    // Appareils, stockage, export, suppression, préférences
    // ------------------------------------------------------------------

    async listDevices(): Promise<
        | { ok: true; devices: CloudDevice[] }
        | { ok: false; errorKey: string }
    > {
        const client = this.#ensureClient();
        if (!client) {
            return { ok: false, errorKey: 'cloud.errors.notConfigured' };
        }
        const user = this.#state.user;
        if (!user) {
            return { ok: false, errorKey: 'cloud.errors.notAuthenticated' };
        }
        try {
            const res = await client
                .from('devices')
                .select(
                    'id, device_name, platform, os_version, app_version, created_at, last_seen_at, revoked_at, session_key',
                )
                .eq('user_id', user.id)
                .order('last_seen_at', { ascending: false })
                .limit(50);
            if (res.error) {
                return { ok: false, errorKey: this.#errorKeyOf(res.error) };
            }
            const rows = Array.isArray(res.data) ? res.data : [];
            const devices: CloudDevice[] = rows.filter(isRecord).map(row => ({
                id: asString(row.id),
                deviceName: asString(row.device_name),
                platform: asString(row.platform),
                osVersion: asString(row.os_version),
                appVersion: asString(row.app_version),
                createdAt: asOptionalString(row.created_at),
                lastSeenAt: asOptionalString(row.last_seen_at),
                revokedAt: asOptionalString(row.revoked_at),
                current:
                    this.#sessionKey !== undefined &&
                    row.session_key === this.#sessionKey,
            }));
            return { ok: true, devices };
        } catch (error) {
            return { ok: false, errorKey: this.#errorKeyOf(error) };
        }
    }

    async revokeDevice(deviceId: string): Promise<CloudActionResult> {
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        if (!this.#state.user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        this.#begin();
        try {
            const res = await client.rpc('revoke_device', {
                p_device_id: deviceId,
            });
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            return this.#ok('cloud.info.deviceRevoked');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async revokeOtherDevices(): Promise<CloudActionResult> {
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        if (!this.#state.user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        this.#begin();
        try {
            const res = await client.rpc('revoke_all_other_devices');
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            return this.#ok('cloud.info.devicesRevoked');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async getStorageUsage(): Promise<
        | { ok: true; usage: StorageUsage }
        | { ok: false; errorKey: string }
    > {
        const client = this.#ensureClient();
        if (!client) {
            return { ok: false, errorKey: 'cloud.errors.notConfigured' };
        }
        if (!this.#state.user) {
            return { ok: false, errorKey: 'cloud.errors.notAuthenticated' };
        }
        try {
            const res = await client.rpc('get_storage_usage');
            if (res.error) {
                return { ok: false, errorKey: this.#errorKeyOf(res.error) };
            }
            return { ok: true, usage: parseUsage(res.data) };
        } catch (error) {
            return { ok: false, errorKey: this.#errorKeyOf(error) };
        }
    }

    /** Export RGPD : renvoie le dossier complet en JSON indenté */
    async exportMyData(): Promise<
        | { ok: true; json: string; payload: Record<string, unknown> }
        | { ok: false; errorKey: string }
    > {
        const client = this.#ensureClient();
        if (!client) {
            return { ok: false, errorKey: 'cloud.errors.notConfigured' };
        }
        const user = this.#state.user;
        if (!user) {
            return { ok: false, errorKey: 'cloud.errors.notAuthenticated' };
        }
        try {
            const res = await client.rpc('export_my_data');
            if (res.error) {
                return { ok: false, errorKey: this.#errorKeyOf(res.error) };
            }
            if (!isRecord(res.data)) {
                return { ok: false, errorKey: 'cloud.errors.unknown' };
            }
            try {
                await client
                    .from('data_exports')
                    .insert({ user_id: user.id, format: 'json' });
            } catch {
                // journal facultatif
            }
            return {
                ok: true,
                json: JSON.stringify(res.data, null, 2),
                payload: res.data,
            };
        } catch (error) {
            return { ok: false, errorKey: this.#errorKeyOf(error) };
        }
    }

    /** Suppression définitive : RPC sécurisée puis nettoyage local */
    async deleteAccount(): Promise<CloudActionResult> {
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        if (!this.#state.user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        this.#begin();
        try {
            const res = await client.rpc('delete_my_account');
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            try {
                await client.auth.signOut({ scope: 'local' });
            } catch {
                // compte déjà supprimé côté serveur
            }
            this.#clearUser();
            this.#state.pendingEmail = undefined;
            this.#state.pendingConfirmation = false;
            this.#state.recoveryMode = false;
            return this.#ok('cloud.info.accountDeleted');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async getPreferences(): Promise<
        | { ok: true; preferences: CloudPreferences }
        | { ok: false; errorKey: string }
    > {
        const client = this.#ensureClient();
        if (!client) {
            return { ok: false, errorKey: 'cloud.errors.notConfigured' };
        }
        const user = this.#state.user;
        if (!user) {
            return { ok: false, errorKey: 'cloud.errors.notAuthenticated' };
        }
        try {
            const res = await client
                .from('user_preferences')
                .select('sync, history_enabled')
                .eq('user_id', user.id)
                .maybeSingle();
            if (res.error) {
                return { ok: false, errorKey: this.#errorKeyOf(res.error) };
            }
            return { ok: true, preferences: parseUserPreferences(res.data) };
        } catch (error) {
            return { ok: false, errorKey: this.#errorKeyOf(error) };
        }
    }

    async saveSyncPrefs(
        patch: Partial<CloudSyncPrefs>,
    ): Promise<CloudActionResult> {
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        const user = this.#state.user;
        if (!user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        this.#begin();
        try {
            const current = await this.getPreferences();
            if (!current.ok) {
                return this.#fail(current.errorKey);
            }
            const sync: CloudSyncPrefs = {
                ...current.preferences.sync,
                ...patch,
            };
            const res = await client
                .from('user_preferences')
                .update({ sync })
                .eq('user_id', user.id);
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            return this.#ok('cloud.info.syncSaved');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    async setHistoryEnabled(enabled: boolean): Promise<CloudActionResult> {
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        const user = this.#state.user;
        if (!user) {
            return this.#fail('cloud.errors.notAuthenticated');
        }
        this.#begin();
        try {
            const res = await client
                .from('user_preferences')
                .update({ history_enabled: enabled })
                .eq('user_id', user.id);
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            return this.#ok('cloud.info.prefsSaved');
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    // ------------------------------------------------------------------
    // Configuration et option « rester connecté »
    // ------------------------------------------------------------------

    async updateRuntimeConfig(input: {
        url: string;
        anonKey: string;
        oauthProviders?: string;
    }): Promise<CloudActionResult> {
        const checked = validateRuntimeConfig(input);
        if (!checked.ok) {
            return this.#fail(checked.errorKey);
        }
        this.#deps.saveStoredConfig({
            url: checked.url,
            anonKey: checked.anonKey,
            oauthProviders: input.oauthProviders ?? '',
        });
        await this.#reloadConfig();
        return this.#ok('cloud.info.configSaved');
    }

    async clearRuntimeConfig(): Promise<CloudActionResult> {
        this.#deps.clearStoredConfig();
        await this.#reloadConfig();
        return this.#ok('cloud.info.configCleared');
    }

    async setStaySignedIn(value: boolean): Promise<CloudActionResult> {
        if (value === this.#state.staySignedIn) {
            return { ok: true };
        }
        this.#deps.saveStaySignedIn(value);
        this.#state.staySignedIn = value;
        if (!this.#state.config.configured) {
            this.#emit();
            return { ok: true };
        }
        const old = this.#client;
        let session: CloudSession | null = null;
        if (old) {
            try {
                session = (await old.auth.getSession()).data.session;
            } catch {
                session = null;
            }
        }
        this.#disposeClient();
        const client = this.#ensureClient();
        if (client && session) {
            try {
                await client.auth.setSession({
                    access_token: session.access_token,
                    refresh_token: session.refresh_token ?? '',
                });
            } catch {
                // la session sera redemandée à la prochaine connexion
            }
        }
        this.#emit();
        return { ok: true };
    }

    /** Connexion Google / Apple via Supabase OAuth (si fournisseur activé) */
    async signInWithProvider(
        provider: 'google' | 'apple',
    ): Promise<CloudActionResult> {
        if (!this.#state.config.providers.includes(provider)) {
            return this.#fail('cloud.errors.providerUnconfigured');
        }
        const client = this.#ensureClient();
        if (!client) {
            return this.#fail('cloud.errors.notConfigured');
        }
        if (!client.auth.signInWithOAuth) {
            return this.#fail('cloud.errors.providerUnconfigured');
        }
        this.#begin();
        try {
            const res = await client.auth.signInWithOAuth({
                provider,
                options: {
                    redirectTo: this.#redirect('confirmation'),
                    skipBrowserRedirect: true,
                },
            });
            if (res.error) {
                return this.#fail(this.#errorKeyOf(res.error));
            }
            if (!res.data.url) {
                return this.#fail('cloud.errors.unknown');
            }
            await this.#deps.openUrl(res.data.url);
            return this.#ok();
        } catch (error) {
            return this.#fail(this.#errorKeyOf(error));
        } finally {
            this.#end();
        }
    }

    // ------------------------------------------------------------------
    // Interne
    // ------------------------------------------------------------------

    #now(): number {
        return (this.#deps.now ?? Date.now)();
    }

    #redirect(flow: 'confirmation' | 'recovery'): string {
        return buildAuthRedirectUrl({
            platform: this.#deps.device.platform,
            flow,
            ...(this.#deps.getWebOrigin
                ? { webOrigin: this.#deps.getWebOrigin() }
                : {}),
        });
    }

    #ensureClient(): CloudSupabaseClient | undefined {
        if (
            !this.#state.config.configured ||
            !this.#state.config.url ||
            !this.#state.config.anonKey
        ) {
            return undefined;
        }
        if (!this.#client) {
            const persist = this.#state.staySignedIn;
            const storage = this.#deps.createStorage(persist);
            const client = this.#deps.createClient(
                { url: this.#state.config.url, anonKey: this.#state.config.anonKey },
                { persistSession: persist, storage },
            );
            try {
                const sub = client.auth.onAuthStateChange?.((event, session) => {
                    if (event === 'SIGNED_OUT') {
                        if (this.#state.user) {
                            this.#clearUser();
                            this.#emit();
                        }
                    } else if (session) {
                        // le jeton a été rafraîchi : rien à refaire côté UI
                    }
                });
                this.#authSub = sub?.data?.subscription;
            } catch {
                // un client sans onAuthStateChange reste valide
            }
            this.#client = client;
        }
        return this.#client;
    }

    #disposeClient(): void {
        try {
            this.#authSub?.unsubscribe();
        } catch {
            // ignore
        }
        this.#authSub = undefined;
        try {
            this.#client?.auth.stopAutoRefresh?.();
        } catch {
            // ignore
        }
        this.#client = undefined;
    }

    async #reloadConfig(): Promise<void> {
        this.#disposeClient();
        this.#clearUser();
        this.#state.pendingEmail = undefined;
        this.#state.pendingConfirmation = false;
        this.#state.recoveryMode = false;
        this.#state.lastErrorKey = undefined;
        this.#state.infoKey = undefined;
        this.#state.config = resolveCloudConfig(
            this.#deps.readEnv(),
            this.#deps.readStoredConfig(),
        );
        if (this.#state.config.configured) {
            const client = this.#ensureClient();
            if (client) {
                try {
                    const { data } = await client.auth.getSession();
                    if (data.session) {
                        const failure = await this.#applySession(data.session);
                        if (failure) {
                            this.#state.lastErrorKey = failure;
                        }
                    }
                } catch {
                    // reste déconnecté
                }
            }
        }
        this.#emit();
    }

    async #applySession(session: CloudSession): Promise<PlainKey | undefined> {
        const client = this.#ensureClient();
        if (!client) {
            return 'cloud.errors.notConfigured';
        }
        const user = session.user;
        const sessionId = readSessionId(session.access_token);
        this.#sessionKey =
            sessionId ?? `install:${this.#deps.device.installationId}`;
        const profile = await this.#loadProfile(user);
        const nowIso = new Date(this.#now()).toISOString();
        const res = await client.from('devices').upsert(
            {
                user_id: user.id,
                session_id: sessionId ?? null,
                session_key: this.#sessionKey,
                installation_id: this.#deps.device.installationId,
                device_name: this.#deps.device.name,
                platform: this.#deps.device.platform,
                os_version: this.#deps.device.osVersion,
                app_version: this.#deps.device.appVersion,
                last_seen_at: nowIso,
                revoked_at: null,
            },
            { onConflict: 'user_id,session_key' },
        );
        if (res.error) {
            try {
                await client.auth.signOut({ scope: 'local' });
            } catch {
                // ignore
            }
            this.#clearUser();
            return cloudErrorKey(classifyCloudError(res.error));
        }
        this.#state.user = profile;
        this.#state.pendingEmail = undefined;
        this.#state.pendingConfirmation = false;
        return undefined;
    }

    async #loadProfile(user: {
        id: string;
        email?: string;
        email_confirmed_at?: string | null;
        user_metadata?: Record<string, unknown>;
        created_at?: string;
    }): Promise<CloudUser> {
        const client = this.#ensureClient();
        let row: Record<string, unknown> | undefined;
        if (client) {
            try {
                const res = await client
                    .from('profiles')
                    .select('display_name, nickname, avatar_url, created_at')
                    .eq('id', user.id)
                    .maybeSingle();
                if (!res.error && isRecord(res.data)) {
                    row = res.data;
                }
            } catch {
                row = undefined;
            }
        }
        const meta = isRecord(user.user_metadata) ? user.user_metadata : {};
        const displayName =
            asOptionalString(row?.display_name) ??
            asOptionalString(meta.display_name) ??
            '';
        return {
            id: user.id,
            email: user.email ?? '',
            displayName,
            nickname: asString(row?.nickname),
            avatarUrl: asOptionalString(row?.avatar_url),
            emailConfirmed: Boolean(user.email_confirmed_at),
            createdAt:
                asOptionalString(row?.created_at) ??
                asOptionalString(user.created_at),
        };
    }

    #clearUser(): void {
        this.#state.user = undefined;
        this.#sessionKey = undefined;
    }

    #begin(): void {
        this.#state.busy = true;
        this.#state.lastErrorKey = undefined;
        this.#state.infoKey = undefined;
        this.#emit();
    }

    #end(): void {
        this.#state.busy = false;
        this.#emit();
    }

    #fail(errorKey: string): { ok: false; errorKey: string } {
        this.#state.lastErrorKey = errorKey;
        this.#state.infoKey = undefined;
        // Met à jour l'instantané même quand l'échec précède #begin (validation,
        // configuration manquante) pour que l'UI lise la bonne erreur.
        this.#emit();
        return { ok: false, errorKey };
    }

    #ok(infoKey?: string): { ok: true } {
        this.#state.lastErrorKey = undefined;
        this.#state.infoKey = infoKey;
        return { ok: true };
    }

    #errorKeyOf(error: unknown): PlainKey {
        return cloudErrorKey(classifyCloudError(error));
    }

    #buildSnapshot(): CloudSnapshot {
        const s = this.#state;
        return Object.freeze({
            status: !s.config.configured
                ? 'unconfigured'
                : s.user
                ? 'signedIn'
                : 'signedOut',
            configured: s.config.configured,
            configSource: s.config.source,
            ...(s.config.url ? { supabaseUrl: s.config.url } : {}),
            oauthProviders: s.config.providers,
            staySignedIn: s.staySignedIn,
            busy: s.busy,
            ...(s.user ? { user: s.user } : {}),
            ...(s.pendingEmail ? { pendingEmail: s.pendingEmail } : {}),
            pendingConfirmation: s.pendingConfirmation,
            recoveryMode: s.recoveryMode,
            ...(s.lastErrorKey ? { lastErrorKey: s.lastErrorKey } : {}),
            ...(s.infoKey ? { infoKey: s.infoKey } : {}),
        });
    }

    #emit(): void {
        this.#snapshot = this.#buildSnapshot();
        for (const listener of this.#listeners) {
            try {
                listener();
            } catch {
                // un abonné défaillant ne casse pas les autres
            }
        }
    }
}

export { validatePassword };
