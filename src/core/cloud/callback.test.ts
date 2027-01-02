import {
    buildAuthRedirectUrl,
    isCloudAuthUrl,
    parseAuthCallback,
} from './callback';

describe('cloud/callback', () => {
    it('reconnaît les liens de retour Adtify', () => {
        expect(isCloudAuthUrl('musicfree://auth/account?code=abc')).toBe(true);
        expect(isCloudAuthUrl('musicfree://auth/account/recovery#access_token=x')).toBe(
            true,
        );
        expect(isCloudAuthUrl('http://localhost:8081/auth/account?code=abc')).toBe(
            true,
        );
        expect(isCloudAuthUrl('musicfree://auth/spotify?code=abc')).toBe(false);
        expect(isCloudAuthUrl('musicfree://app/now-playing')).toBe(false);
    });

    it('extrait le code PKCE et le flux de confirmation', () => {
        const parsed = parseAuthCallback(
            'musicfree://auth/account?code=abc123&flow=confirmation',
        );
        expect(parsed.hasAuthParams).toBe(true);
        expect(parsed.flow).toBe('confirmation');
        expect(parsed.code).toBe('abc123');
    });

    it('extrait les jetons implicites du fragment', () => {
        const parsed = parseAuthCallback(
            'musicfree://auth/account#access_token=tok&refresh_token=ref&type=signup',
        );
        expect(parsed.flow).toBe('confirmation');
        expect(parsed.accessToken).toBe('tok');
        expect(parsed.refreshToken).toBe('ref');
        expect(parsed.type).toBe('signup');
    });

    it('détecte le flux de réinitialisation (chemin ou type)', () => {
        expect(
            parseAuthCallback('musicfree://auth/account/recovery?code=abc').flow,
        ).toBe('recovery');
        expect(
            parseAuthCallback(
                'musicfree://auth/account#access_token=t&refresh_token=r&type=recovery',
            ).flow,
        ).toBe('recovery');
    });

    it('remonte les erreurs de lien', () => {
        const parsed = parseAuthCallback(
            'musicfree://auth/account/recovery?error=otp_expired&error_description=Lien+expir%C3%A9',
        );
        expect(parsed.error).toBe('otp_expired');
        expect(parsed.errorDescription).toBe('Lien expiré');
        expect(parsed.hasAuthParams).toBe(true);
    });

    it('ignore les URL sans paramètre d’authentification', () => {
        const parsed = parseAuthCallback('musicfree://auth/account');
        expect(parsed.hasAuthParams).toBe(false);
    });

    it('construit l’URL de redirection mobile et web', () => {
        expect(
            buildAuthRedirectUrl({ platform: 'android', flow: 'confirmation' }),
        ).toBe('musicfree://auth/account');
        expect(
            buildAuthRedirectUrl({ platform: 'ios', flow: 'recovery' }),
        ).toBe('musicfree://auth/account/recovery');
        expect(
            buildAuthRedirectUrl({
                platform: 'web',
                webOrigin: 'http://localhost:8081/',
                flow: 'confirmation',
            }),
        ).toBe('http://localhost:8081/auth/account');
        expect(
            buildAuthRedirectUrl({
                platform: 'web',
                webOrigin: 'https://adtify.app',
                flow: 'recovery',
            }),
        ).toBe('https://adtify.app/auth/account/recovery');
    });
});
