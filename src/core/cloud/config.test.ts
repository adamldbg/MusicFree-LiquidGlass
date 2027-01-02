import {
    checkAnonKey,
    checkSupabaseUrl,
    decodeJwtPayload,
    parseOAuthProviders,
    readSessionId,
    resolveCloudConfig,
    validateRuntimeConfig,
} from './config';

function makeJwt(payload: Record<string, unknown>): string {
    const enc = (value: unknown) =>
        Buffer.from(JSON.stringify(value)).toString('base64url');
    return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}.signature`;
}

describe('cloud/config', () => {
    const anonJwt = makeJwt({ role: 'anon', iss: 'supabase' });
    const serviceJwt = makeJwt({ role: 'service_role', iss: 'supabase' });
    const sessionJwt = makeJwt({
        role: 'authenticated',
        session_id: '11111111-2222-4333-8444-555555555555',
    });

    it('valide l’URL du projet (https obligatoire, local autorisé)', () => {
        expect(checkSupabaseUrl('https://abc.supabase.co')).toEqual({
            ok: true,
            url: 'https://abc.supabase.co',
        });
        expect(checkSupabaseUrl('https://abc.supabase.co/')).toEqual({
            ok: true,
            url: 'https://abc.supabase.co',
        });
        expect(checkSupabaseUrl('http://10.0.2.2:54321')).toEqual({
            ok: true,
            url: 'http://10.0.2.2:54321',
        });
        expect(checkSupabaseUrl('http://abc.supabase.co')).toEqual({
            ok: false,
            reason: 'insecure',
        });
        expect(checkSupabaseUrl('')).toEqual({ ok: false, reason: 'empty' });
        expect(checkSupabaseUrl('pas une url')).toEqual({
            ok: false,
            reason: 'malformed',
        });
        expect(checkSupabaseUrl('ftp://abc.supabase.co')).toEqual({
            ok: false,
            reason: 'malformed',
        });
    });

    it('accepte une clé anon/publishable et refuse toute clé secrète', () => {
        expect(checkAnonKey(anonJwt)).toEqual({ ok: true, key: anonJwt });
        expect(
            checkAnonKey('sb_publishable_abcdefghijklmnopqrstuvwx'),
        ).toEqual({
            ok: true,
            key: 'sb_publishable_abcdefghijklmnopqrstuvwx',
        });
        expect(checkAnonKey(serviceJwt)).toEqual({
            ok: false,
            reason: 'secret',
        });
        expect(checkAnonKey('sb_secret_abcdefghijklmnopqrstuvwx')).toEqual({
            ok: false,
            reason: 'secret',
        });
        expect(checkAnonKey('')).toEqual({ ok: false, reason: 'empty' });
        expect(checkAnonKey('trop-court')).toEqual({
            ok: false,
            reason: 'malformed',
        });
        expect(checkAnonKey('a.b.c')).toEqual({ ok: false, reason: 'malformed' });
    });

    it('refuse une configuration runtime contenant une clé secrète', () => {
        const result = validateRuntimeConfig({
            url: 'https://abc.supabase.co',
            anonKey: serviceJwt,
        });
        expect(result).toEqual({
            ok: false,
            errorKey: 'cloud.errors.configSecretKey',
        });
        expect(
            validateRuntimeConfig({ url: 'nope', anonKey: 'sb_publishable_abcdefghijklmnopqrstuvwx' }),
        ).toEqual({ ok: false, errorKey: 'cloud.errors.configUrl' });
        expect(
            validateRuntimeConfig({
                url: 'https://abc.supabase.co',
                anonKey: 'sb_publishable_abcdefghijklmnopqrstuvwx',
            }),
        ).toEqual({
            ok: true,
            url: 'https://abc.supabase.co',
            anonKey: 'sb_publishable_abcdefghijklmnopqrstuvwx',
        });
    });

    it('résout la configuration : runtime prioritaire, sinon env, sinon local', () => {
        const env = {
            EXPO_PUBLIC_SUPABASE_URL: 'https://env.supabase.co',
            EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_envkeysenvkeysenvkeys',
            EXPO_PUBLIC_SUPABASE_OAUTH_PROVIDERS: 'google, apple,autre',
        };
        const fromEnv = resolveCloudConfig(env, undefined);
        expect(fromEnv.configured).toBe(true);
        expect(fromEnv.source).toBe('env');
        expect(fromEnv.url).toBe('https://env.supabase.co');
        expect(fromEnv.providers).toEqual(['google', 'apple']);

        const fromRuntime = resolveCloudConfig(env, {
            url: 'https://runtime.supabase.co',
            anonKey: 'sb_publishable_runtimekeyruntimekeyru',
            oauthProviders: 'apple',
        });
        expect(fromRuntime.source).toBe('runtime');
        expect(fromRuntime.url).toBe('https://runtime.supabase.co');
        expect(fromRuntime.providers).toEqual(['apple']);

        // Runtime invalide (clé secrète) → repli sur l'environnement
        const fallback = resolveCloudConfig(env, {
            url: 'https://runtime.supabase.co',
            anonKey: serviceJwt,
        });
        expect(fallback.source).toBe('env');

        const none = resolveCloudConfig({}, {});
        expect(none.configured).toBe(false);
        expect(none.source).toBe('none');
    });

    it('décode les jetons et lit session_id', () => {
        expect(decodeJwtPayload(anonJwt)?.role).toBe('anon');
        expect(decodeJwtPayload('pas-un-jwt')).toBeNull();
        expect(readSessionId(sessionJwt)).toBe(
            '11111111-2222-4333-8444-555555555555',
        );
        expect(readSessionId(anonJwt)).toBeUndefined();
        expect(readSessionId(undefined)).toBeUndefined();
    });

    it('parse les fournisseurs OAuth', () => {
        expect(parseOAuthProviders('GOOGLE,apple,google,x')).toEqual([
            'google',
            'apple',
        ]);
        expect(parseOAuthProviders(undefined)).toEqual([]);
    });
});
