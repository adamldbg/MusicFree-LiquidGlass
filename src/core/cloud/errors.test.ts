import { classifyCloudError, cloudErrorKey, cloudErrorKeyFrom } from './errors';

describe('cloud/errors', () => {
    it('classe les erreurs Supabase Auth par code', () => {
        expect(classifyCloudError({ code: 'invalid_credentials' })).toBe(
            'invalid_credentials',
        );
        expect(classifyCloudError({ code: 'email_not_confirmed' })).toBe(
            'email_not_confirmed',
        );
        expect(classifyCloudError({ code: 'user_already_exists' })).toBe(
            'email_taken',
        );
        expect(classifyCloudError({ code: 'weak_password' })).toBe('weak_password');
        expect(classifyCloudError({ code: 'over_email_send_rate_limit' })).toBe(
            'rate_limited',
        );
        expect(classifyCloudError({ code: 'same_password' })).toBe('same_password');
        expect(classifyCloudError({ code: 'otp_expired' })).toBe('invalid_token');
        expect(classifyCloudError({ code: 'refresh_token_not_found' })).toBe(
            'session_expired',
        );
    });

    it('classe les erreurs réseau (TypeError, statut 0/5xx, message)', () => {
        expect(classifyCloudError(new TypeError('Network request failed'))).toBe(
            'network',
        );
        expect(classifyCloudError({ name: 'AuthRetryableFetchError' })).toBe(
            'network',
        );
        expect(classifyCloudError({ status: 0 })).toBe('network');
        expect(classifyCloudError({ status: 503 })).toBe('network');
        expect(classifyCloudError({ message: 'Failed to fetch' })).toBe('network');
        expect(classifyCloudError('fetch failed')).toBe('network');
        expect(classifyCloudError({ message: 'timeout of 10000ms exceeded' })).toBe(
            'network',
        );
    });

    it('classe les erreurs PostgREST / session / inconnues', () => {
        expect(classifyCloudError({ code: 'PGRST301' })).toBe('session_expired');
        expect(classifyCloudError({ code: '42501' })).toBe('not_authenticated');
        expect(classifyCloudError({ status: 401 })).toBe('session_expired');
        expect(classifyCloudError({ status: 429 })).toBe('rate_limited');
        expect(classifyCloudError({ message: 'User already registered' })).toBe(
            'email_taken',
        );
        expect(
            classifyCloudError({ message: 'Invalid login credentials' }),
        ).toBe('invalid_credentials');
        expect(classifyCloudError({ message: 'boom' })).toBe('unknown');
        expect(classifyCloudError(null)).toBe('unknown');
        expect(classifyCloudError(42)).toBe('unknown');
    });

    it('renvoie une clé i18n stable', () => {
        expect(cloudErrorKey('network')).toBe('cloud.errors.network');
        expect(cloudErrorKeyFrom({ code: 'invalid_credentials' })).toBe(
            'cloud.errors.invalidCredentials',
        );
    });
});
