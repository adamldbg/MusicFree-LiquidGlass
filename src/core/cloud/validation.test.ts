import {
    avatarExtension,
    checkPassword,
    isValidEmail,
    normalizeEmail,
    validateAvatar,
    validateDisplayName,
    validateEmail,
    validateNickname,
    validatePassword,
    validatePasswordChange,
    validateSignInForm,
    validateSignUpForm,
} from './validation';

describe('cloud/validation', () => {
    it('normalise et valide les adresses e-mail', () => {
        expect(normalizeEmail('  Adam@Example.COM ')).toBe('adam@example.com');
        expect(isValidEmail('adam@example.com')).toBe(true);
        expect(isValidEmail('adam@example')).toBe(false);
        expect(isValidEmail('adam example.com')).toBe(false);
        expect(validateEmail('')).toBe('cloud.errors.emailRequired');
        expect(validateEmail('nope')).toBe('cloud.errors.emailInvalid');
        expect(validateEmail('ok@adtify.app')).toBeNull();
    });

    it('exige 8 caractères, une lettre et un chiffre pour le mot de passe', () => {
        expect(checkPassword('abc')).toEqual(['tooShort', 'noDigit']);
        expect(checkPassword('12345678')).toEqual(['noLetter']);
        expect(checkPassword('abcdefgh')).toEqual(['noDigit']);
        expect(checkPassword('a'.repeat(73) + '1')).toEqual(['tooLong']);
        expect(checkPassword('Adtify2026')).toEqual([]);
        expect(validatePassword('court1')).toBe('cloud.errors.passwordTooShort');
        expect(validatePassword('12345678')).toBe('cloud.errors.passwordNoLetter');
        expect(validatePassword('abcdefgh')).toBe('cloud.errors.passwordNoDigit');
        expect(validatePassword('Adtify2026')).toBeNull();
        expect(validatePassword('a'.repeat(72) + '1')).toBe(
            'cloud.errors.passwordTooLong',
        );
    });

    it('valide le formulaire d’inscription dans l’ordre', () => {
        const base = {
            email: 'adam@example.com',
            password: 'Adtify2026',
            confirmPassword: 'Adtify2026',
            displayName: 'Adam',
            acceptedTerms: true,
        };
        expect(validateSignUpForm(base)).toBeNull();
        expect(validateSignUpForm({ ...base, email: 'x' })).toBe(
            'cloud.errors.emailInvalid',
        );
        expect(validateSignUpForm({ ...base, displayName: '  ' })).toBe(
            'cloud.errors.displayNameRequired',
        );
        expect(validateSignUpForm({ ...base, password: 'court' })).toBe(
            'cloud.errors.passwordTooShort',
        );
        expect(validateSignUpForm({ ...base, confirmPassword: 'Autre2026' })).toBe(
            'cloud.errors.passwordMismatch',
        );
        expect(validateSignUpForm({ ...base, acceptedTerms: false })).toBe(
            'cloud.errors.termsRequired',
        );
    });

    it('valide la connexion et le changement de mot de passe', () => {
        expect(validateSignInForm({ email: '', password: '' })).toBe(
            'cloud.errors.emailRequired',
        );
        expect(validateSignInForm({ email: 'a@b.co', password: '' })).toBe(
            'cloud.errors.passwordRequired',
        );
        expect(validateSignInForm({ email: 'a@b.co', password: 'x' })).toBeNull();
        expect(
            validatePasswordChange({ password: 'Adtify2026', confirmPassword: 'Adtify2026' }),
        ).toBeNull();
        expect(
            validatePasswordChange({ password: 'Adtify2026', confirmPassword: 'Adtify2027' }),
        ).toBe('cloud.errors.passwordMismatch');
    });

    it('borne le nom affiché et le pseudo', () => {
        expect(validateDisplayName('')).toBe('cloud.errors.displayNameRequired');
        expect(validateDisplayName('a'.repeat(81))).toBe(
            'cloud.errors.displayNameTooLong',
        );
        expect(validateDisplayName('Adam')).toBeNull();
        expect(validateNickname('a'.repeat(41))).toBe(
            'cloud.errors.nicknameTooLong',
        );
        expect(validateNickname('')).toBeNull();
    });

    it('valide la photo de profil (taille et type)', () => {
        expect(validateAvatar(0, 'image/png')).toBe('cloud.errors.avatarEmpty');
        expect(validateAvatar(2 * 1024 * 1024 + 1, 'image/png')).toBe(
            'cloud.errors.avatarTooLarge',
        );
        expect(validateAvatar(1000, 'image/gif')).toBe(
            'cloud.errors.avatarType',
        );
        expect(validateAvatar(1000, 'image/jpeg')).toBeNull();
        expect(validateAvatar(1000, 'image/webp')).toBeNull();
        expect(avatarExtension('image/png')).toBe('png');
        expect(avatarExtension('image/webp')).toBe('webp');
        expect(avatarExtension('image/jpeg')).toBe('jpg');
    });
});
