/**
 * Configuration cloud : lecture des variables Expo (EXPO_PUBLIC_*),
 * validation de l'URL et de la clé anon, détection d'une clé secrète.
 * Fonctions pures : testables sans réseau ni natif.
 */
import { decodeBase64 } from '@/utils/base64';

import type {
    CloudProvider,
    CloudResolvedConfig,
    StoredCloudConfig,
} from './types';

export const CLOUD_ENV_URL = 'EXPO_PUBLIC_SUPABASE_URL';
export const CLOUD_ENV_ANON_KEY = 'EXPO_PUBLIC_SUPABASE_ANON_KEY';
export const CLOUD_ENV_PROVIDERS = 'EXPO_PUBLIC_SUPABASE_OAUTH_PROVIDERS';

/** Version des conditions d'utilisation / politique de confidentialité acceptées */
export const TERMS_VERSION = '2026-01';

export type UrlCheck = { ok: true; url: string } | { ok: false; reason: 'empty' | 'malformed' | 'insecure' };

export type AnonKeyCheck =
    | { ok: true; key: string }
    | { ok: false; reason: 'empty' | 'malformed' | 'secret' };

/** Clé publique Supabase : JWT anon ou clé publishable `sb_publishable_…` */
const PUBLISHABLE_PREFIX = 'sb_publishable_';
const SECRET_PREFIXES = ['sb_secret_', 'service_role'];

/** Hôtes de développement local autorisés en HTTP (émulateur Android, web local) */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '10.0.2.2', '10.0.3.2']);

/**
 * Normalise et valide l'URL du projet Supabase.
 * HTTPS obligatoire sauf pour le développement local (localhost / émulateur).
 */
export function checkSupabaseUrl(raw: string): UrlCheck {
    const value = raw.trim();
    if (value.length === 0) {
        return { ok: false, reason: 'empty' };
    }
    if (/\s/.test(value)) {
        return { ok: false, reason: 'malformed' };
    }
    const match = /^(https?):\/\/([^/:?#]+)(?::(\d+))?(\/[^?#]*)?$/i.exec(value);
    if (!match) {
        return { ok: false, reason: 'malformed' };
    }
    const scheme = match[1]!.toLowerCase();
    const host = match[2]!.toLowerCase();
    const port = match[3];
    const path = (match[4] ?? '').replace(/\/+$/, '');
    const isLocal = LOCAL_HOSTS.has(host);
    if (scheme !== 'https' && !(scheme === 'http' && isLocal)) {
        return { ok: false, reason: 'insecure' };
    }
    const hasDot = host.includes('.') || isLocal;
    if (!hasDot) {
        return { ok: false, reason: 'malformed' };
    }
    const normalized = `${scheme}://${host}${port ? `:${port}` : ''}${path}`;
    return { ok: true, url: normalized };
}

/** Décode la charge utile d'un JWT sans vérifier la signature (lecture seule) */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) {
        return null;
    }
    try {
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
        const bytes = decodeBase64(padded);
        let text = '';
        for (const byte of bytes) {
            text += String.fromCharCode(byte);
        }
        const parsed: unknown = JSON.parse(text);
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : null;
    } catch {
        return null;
    }
}

/**
 * Valide la clé anon / publishable.
 * Refuse explicitement une clé service_role ou sb_secret_ : une clé secrète
 * ne doit jamais entrer dans l'application.
 */
export function checkAnonKey(raw: string): AnonKeyCheck {
    const value = raw.trim();
    if (value.length === 0) {
        return { ok: false, reason: 'empty' };
    }
    if (/\s/.test(value)) {
        return { ok: false, reason: 'malformed' };
    }
    const lower = value.toLowerCase();
    if (SECRET_PREFIXES.some(prefix => lower.startsWith(prefix))) {
        return { ok: false, reason: 'secret' };
    }
    if (lower.startsWith(PUBLISHABLE_PREFIX)) {
        return value.length >= 24
            ? { ok: true, key: value }
            : { ok: false, reason: 'malformed' };
    }
    if (value.split('.').length === 3) {
        const payload = decodeJwtPayload(value);
        if (!payload) {
            return { ok: false, reason: 'malformed' };
        }
        const role = typeof payload.role === 'string' ? payload.role : '';
        if (role === 'service_role' || role === 'supabase_admin') {
            return { ok: false, reason: 'secret' };
        }
        if (role !== 'anon' && payload.iss !== 'supabase') {
            return { ok: false, reason: 'malformed' };
        }
        return { ok: true, key: value };
    }
    return { ok: false, reason: 'malformed' };
}

/** Liste de fournisseurs OAuth activés (google, apple) */
export function parseOAuthProviders(raw: string | undefined): CloudProvider[] {
    if (!raw) {
        return [];
    }
    const out: CloudProvider[] = [];
    for (const item of raw.split(',')) {
        const value = item.trim().toLowerCase();
        if ((value === 'google' || value === 'apple') && !out.includes(value)) {
            out.push(value);
        }
    }
    return out;
}

/** Source d'environnement (process.env inliné par Expo au build) */
export function readExpoEnv(): Record<string, string | undefined> {
    const holder = globalThis as {
        process?: { env?: Record<string, string | undefined> };
    };
    return holder.process?.env ?? {};
}

export type ConfigErrorKey =
    | 'cloud.errors.configUrl'
    | 'cloud.errors.configKey'
    | 'cloud.errors.configSecretKey';

/** Valide un couple URL + clé saisi par l'utilisateur */
export function validateRuntimeConfig(input: {
    url: string;
    anonKey: string;
}): { ok: true; url: string; anonKey: string } | { ok: false; errorKey: ConfigErrorKey } {
    const url = checkSupabaseUrl(input.url);
    if (!url.ok) {
        return { ok: false, errorKey: 'cloud.errors.configUrl' };
    }
    const key = checkAnonKey(input.anonKey);
    if (!key.ok) {
        return {
            ok: false,
            errorKey:
                key.reason === 'secret'
                    ? 'cloud.errors.configSecretKey'
                    : 'cloud.errors.configKey',
        };
    }
    return { ok: true, url: url.url, anonKey: key.key };
}

/**
 * Résout la configuration effective : la configuration enregistrée dans l'app
 * (runtime) prime sur les variables Expo quand elle est valide.
 * Une configuration incomplète ou invalide laisse `configured = false`.
 */
export function resolveCloudConfig(
    env: Record<string, string | undefined>,
    stored: StoredCloudConfig | undefined,
): CloudResolvedConfig {
    const runtimeUrl = checkSupabaseUrl(stored?.url ?? '');
    const runtimeKey = checkAnonKey(stored?.anonKey ?? '');
    if (runtimeUrl.ok && runtimeKey.ok) {
        return {
            configured: true,
            source: 'runtime',
            url: runtimeUrl.url,
            anonKey: runtimeKey.key,
            providers: parseOAuthProviders(stored?.oauthProviders),
        };
    }
    const envUrl = checkSupabaseUrl(env[CLOUD_ENV_URL] ?? '');
    const envKey = checkAnonKey(env[CLOUD_ENV_ANON_KEY] ?? '');
    if (envUrl.ok && envKey.ok) {
        return {
            configured: true,
            source: 'env',
            url: envUrl.url,
            anonKey: envKey.key,
            providers: parseOAuthProviders(env[CLOUD_ENV_PROVIDERS]),
        };
    }
    return {
        configured: false,
        source: 'none',
        providers: parseOAuthProviders(env[CLOUD_ENV_PROVIDERS]),
    };
}

/** session_id porté par le jeton d'accès (uuid) ou undefined */
export function readSessionId(accessToken: string | undefined): string | undefined {
    if (!accessToken) {
        return undefined;
    }
    const payload = decodeJwtPayload(accessToken);
    const value = payload?.session_id;
    return typeof value === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            value,
        )
        ? value
        : undefined;
}
