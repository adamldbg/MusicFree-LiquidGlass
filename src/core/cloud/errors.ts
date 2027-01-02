/**
 * Gestion des erreurs réseau et Supabase : classification stable puis
 * traduction en message utilisateur (clé i18n).
 */
import type { PlainKey } from '@/i18n';

export type CloudErrorCode =
    | 'not_configured'
    | 'network'
    | 'invalid_credentials'
    | 'email_not_confirmed'
    | 'email_taken'
    | 'weak_password'
    | 'rate_limited'
    | 'same_password'
    | 'invalid_token'
    | 'session_expired'
    | 'not_authenticated'
    | 'provider_unconfigured'
    | 'unknown';

export const CLOUD_ERROR_KEYS: Record<CloudErrorCode, PlainKey> = {
    not_configured: 'cloud.errors.notConfigured',
    network: 'cloud.errors.network',
    invalid_credentials: 'cloud.errors.invalidCredentials',
    email_not_confirmed: 'cloud.errors.emailNotConfirmed',
    email_taken: 'cloud.errors.emailTaken',
    weak_password: 'cloud.errors.weakPassword',
    rate_limited: 'cloud.errors.rateLimited',
    same_password: 'cloud.errors.samePassword',
    invalid_token: 'cloud.errors.invalidToken',
    session_expired: 'cloud.errors.sessionExpired',
    not_authenticated: 'cloud.errors.notAuthenticated',
    provider_unconfigured: 'cloud.errors.providerUnconfigured',
    unknown: 'cloud.errors.unknown',
};

export function cloudErrorKey(code: CloudErrorCode): PlainKey {
    return CLOUD_ERROR_KEYS[code];
}

const NETWORK_PATTERN =
    /fetch failed|failed to fetch|network request failed|networkerror|load failed|timeout|timed out|aborted|econnrefused|econnreset|enotfound|offline|r[ée]seau/i;

const CODE_MAP: Record<string, CloudErrorCode> = {
    invalid_credentials: 'invalid_credentials',
    invalid_grant: 'invalid_credentials',
    invalid_login_credentials: 'invalid_credentials',
    email_not_confirmed: 'email_not_confirmed',
    user_already_exists: 'email_taken',
    email_exists: 'email_taken',
    weak_password: 'weak_password',
    over_email_send_rate_limit: 'rate_limited',
    over_request_rate_limit: 'rate_limited',
    too_many_requests: 'rate_limited',
    same_password: 'same_password',
    otp_expired: 'invalid_token',
    invalid_token: 'invalid_token',
    bad_jwt: 'invalid_token',
    refresh_token_not_found: 'session_expired',
    session_expired: 'session_expired',
    session_not_found: 'session_expired',
    not_authenticated: 'not_authenticated',
    no_authorization: 'not_authenticated',
    PGRST301: 'session_expired',
    PGRST302: 'not_authenticated',
    PGRST303: 'session_expired',
    '28000': 'not_authenticated',
    '42501': 'not_authenticated',
};

interface ErrorLike {
    code?: unknown;
    error_code?: unknown;
    status?: unknown;
    message?: unknown;
    name?: unknown;
    error?: unknown;
    error_description?: unknown;
}

function asText(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

/** Classe une erreur (Supabase Auth, PostgREST, réseau, inconnue) */
export function classifyCloudError(error: unknown): CloudErrorCode {
    if (error === null || error === undefined) {
        return 'unknown';
    }
    if (typeof error === 'string') {
        return NETWORK_PATTERN.test(error) ? 'network' : 'unknown';
    }
    if (typeof error !== 'object') {
        return 'unknown';
    }
    const e = error as ErrorLike;
    const name = asText(e.name);
    const code = asText(e.code) || asText(e.error_code);
    const status = typeof e.status === 'number' ? e.status : undefined;
    const text = `${asText(e.message)} ${asText(e.error)} ${asText(
        e.error_description,
    )}`;

    if (code && CODE_MAP[code]) {
        return CODE_MAP[code]!;
    }
    if (name === 'AuthRetryableFetchError' || name === 'AbortError') {
        return 'network';
    }
    // Statut HTTP 0 ou 5xx sans code précis : réseau / service indisponible
    if (status === 0 || (status !== undefined && status >= 500)) {
        return 'network';
    }
    if (status === 429) {
        return 'rate_limited';
    }
    if (NETWORK_PATTERN.test(text) || name === 'TypeError') {
        return 'network';
    }
    if (status === 401) {
        return 'session_expired';
    }
    if (/already registered|already exists|deja inscrit|déjà inscrit/i.test(text)) {
        return 'email_taken';
    }
    if (/email not confirmed|email non confirm/i.test(text)) {
        return 'email_not_confirmed';
    }
    if (/invalid login credentials|identifiants invalides/i.test(text)) {
        return 'invalid_credentials';
    }
    if (/rate limit|too many requests/i.test(text)) {
        return 'rate_limited';
    }
    return 'unknown';
}

export function cloudErrorKeyFrom(error: unknown): PlainKey {
    return cloudErrorKey(classifyCloudError(error));
}
