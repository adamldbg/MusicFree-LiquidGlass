/**
 * Analyse des liens de retour Supabase (confirmation d'e-mail, changement
 * d'adresse, réinitialisation de mot de passe, OAuth).
 *
 * Liens acceptés :
 *   musicfree://auth/account            (confirmation, changement d'e-mail)
 *   musicfree://auth/account/recovery   (réinitialisation du mot de passe)
 *   http(s)://<hôte>/auth/account[/recovery]  (web)
 *
 * Supabase peut renvoyer ?code=... (PKCE) ou #access_token=...&refresh_token=...
 * (implicite), ou une erreur ?error=...&error_description=...
 */

export type AuthCallbackFlow = 'confirmation' | 'recovery';

export interface AuthCallbackParams {
    /** Un paramètre d'authentification exploitable est présent */
    readonly hasAuthParams: boolean;
    readonly flow: AuthCallbackFlow;
    readonly code?: string;
    readonly accessToken?: string;
    readonly refreshToken?: string;
    readonly tokenHash?: string;
    readonly type?: string;
    readonly error?: string;
    readonly errorDescription?: string;
}

const ACCOUNT_PATH = /\/auth\/account(?:\/(recovery))?\/?$/i;

function decodeComponent(value: string): string {
    try {
        return decodeURIComponent(value.replace(/\+/g, ' '));
    } catch {
        return value;
    }
}

function parseParams(part: string): Record<string, string> {
    const out: Record<string, string> = {};
    for (const pair of part.split('&')) {
        if (pair.length === 0) {
            continue;
        }
        const index = pair.indexOf('=');
        const rawKey = index < 0 ? pair : pair.slice(0, index);
        const rawValue = index < 0 ? '' : pair.slice(index + 1);
        const key = decodeComponent(rawKey);
        if (key.length > 0 && !(key in out)) {
            out[key] = decodeComponent(rawValue);
        }
    }
    return out;
}

/** Vrai si l'URL est un retour d'authentification Adtify */
export function isCloudAuthUrl(url: string): boolean {
    const stripped = stripFragmentAndQuery(url);
    return ACCOUNT_PATH.test(stripped);
}

function stripFragmentAndQuery(url: string): string {
    const hash = url.indexOf('#');
    const query = url.indexOf('?');
    let end = url.length;
    if (hash >= 0) {
        end = Math.min(end, hash);
    }
    if (query >= 0) {
        end = Math.min(end, query);
    }
    return url.slice(0, end);
}

export function parseAuthCallback(url: string): AuthCallbackParams {
    const stripped = stripFragmentAndQuery(url);
    const pathMatch = ACCOUNT_PATH.exec(stripped);
    const hashIndex = url.indexOf('#');
    const beforeHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
    const fragment = hashIndex >= 0 ? url.slice(hashIndex + 1) : '';
    const queryIndex = beforeHash.indexOf('?');
    const query = queryIndex >= 0 ? beforeHash.slice(queryIndex + 1) : '';

    // Le fragment est prioritaire pour les jetons (implicite), la requête
    // fournit le code PKCE et les erreurs.
    const params: Record<string, string> = {
        ...parseParams(query),
        ...parseParams(fragment),
    };

    const type = params.type;
    const flow: AuthCallbackFlow =
        pathMatch?.[1] === 'recovery' || type === 'recovery'
            ? 'recovery'
            : 'confirmation';

    const code = params.code;
    const accessToken = params.access_token;
    const refreshToken = params.refresh_token;
    const tokenHash = params.token_hash;
    const error = params.error;
    const errorDescription = params.error_description;

    const hasAuthParams =
        Boolean(code) ||
        Boolean(accessToken) ||
        Boolean(tokenHash) ||
        Boolean(error);

    return {
        hasAuthParams,
        flow,
        ...(code ? { code } : {}),
        ...(accessToken ? { accessToken } : {}),
        ...(refreshToken ? { refreshToken } : {}),
        ...(tokenHash ? { tokenHash } : {}),
        ...(type ? { type } : {}),
        ...(error ? { error } : {}),
        ...(errorDescription ? { errorDescription } : {}),
    };
}

/** URL de redirection à donner à Supabase (mobile ou web) */
export function buildAuthRedirectUrl(options: {
    platform: string;
    webOrigin?: string;
    flow: AuthCallbackFlow;
}): string {
    const suffix = options.flow === 'recovery' ? '/recovery' : '';
    if (options.platform === 'web') {
        const origin = (options.webOrigin ?? '').replace(/\/+$/, '');
        if (/^https?:\/\//i.test(origin)) {
            return `${origin}/auth/account${suffix}`;
        }
    }
    return `musicfree://auth/account${suffix}`;
}
