/**
 * Validation des saisies du compte (e-mail, mot de passe, profil, photo).
 * Fonctions pures renvoyant une clé i18n ou null si la saisie est valide.
 */
import type { PlainKey } from '@/i18n';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;
export const DISPLAY_NAME_MAX_LENGTH = 80;
export const NICKNAME_MAX_LENGTH = 40;
export const EMAIL_MAX_LENGTH = 254;
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export type PasswordIssue = 'tooShort' | 'tooLong' | 'noLetter' | 'noDigit';
export type AvatarMime = 'image/jpeg' | 'image/png' | 'image/webp';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(value: string): string {
    return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
    const email = normalizeEmail(value);
    return email.length > 0 && email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email);
}

export function validateEmail(value: string): PlainKey | null {
    const email = normalizeEmail(value);
    if (email.length === 0) {
        return 'cloud.errors.emailRequired';
    }
    if (!isValidEmail(email)) {
        return 'cloud.errors.emailInvalid';
    }
    return null;
}

/** Liste complète des règles manquantes pour un mot de passe */
export function checkPassword(value: string): PasswordIssue[] {
    const issues: PasswordIssue[] = [];
    if (value.length < PASSWORD_MIN_LENGTH) {
        issues.push('tooShort');
    }
    if (value.length > PASSWORD_MAX_LENGTH) {
        issues.push('tooLong');
    }
    if (!/[A-Za-zÀ-ÖØ-öø-ÿ]/.test(value)) {
        issues.push('noLetter');
    }
    if (!/[0-9]/.test(value)) {
        issues.push('noDigit');
    }
    return issues;
}

export function validatePassword(value: string): PlainKey | null {
    const issues = checkPassword(value);
    const first = issues[0];
    if (!first) {
        return null;
    }
    switch (first) {
        case 'tooShort':
            return 'cloud.errors.passwordTooShort';
        case 'tooLong':
            return 'cloud.errors.passwordTooLong';
        case 'noLetter':
            return 'cloud.errors.passwordNoLetter';
        case 'noDigit':
            return 'cloud.errors.passwordNoDigit';
    }
}

export function validateDisplayName(value: string): PlainKey | null {
    const name = value.trim();
    if (name.length === 0) {
        return 'cloud.errors.displayNameRequired';
    }
    if (name.length > DISPLAY_NAME_MAX_LENGTH) {
        return 'cloud.errors.displayNameTooLong';
    }
    return null;
}

export function validateNickname(value: string): PlainKey | null {
    return value.trim().length > NICKNAME_MAX_LENGTH
        ? 'cloud.errors.nicknameTooLong'
        : null;
}

export interface SignUpForm {
    email: string;
    password: string;
    confirmPassword: string;
    displayName: string;
    acceptedTerms: boolean;
}

/** Première erreur bloquant une inscription (null = formulaire valide) */
export function validateSignUpForm(form: SignUpForm): PlainKey | null {
    return (
        validateEmail(form.email) ??
        validateDisplayName(form.displayName) ??
        validatePassword(form.password) ??
        (form.password !== form.confirmPassword
            ? 'cloud.errors.passwordMismatch'
            : null) ??
        (!form.acceptedTerms ? 'cloud.errors.termsRequired' : null)
    );
}

/** Première erreur bloquant une connexion */
export function validateSignInForm(form: {
    email: string;
    password: string;
}): PlainKey | null {
    return (
        validateEmail(form.email) ??
        (form.password.length === 0 ? 'cloud.errors.passwordRequired' : null)
    );
}

/** Première erreur bloquant un changement de mot de passe */
export function validatePasswordChange(form: {
    password: string;
    confirmPassword: string;
}): PlainKey | null {
    return (
        validatePassword(form.password) ??
        (form.password !== form.confirmPassword
            ? 'cloud.errors.passwordMismatch'
            : null)
    );
}

export function validateAvatar(
    sizeBytes: number,
    mime: string,
): PlainKey | null {
    if (sizeBytes <= 0) {
        return 'cloud.errors.avatarEmpty';
    }
    if (sizeBytes > AVATAR_MAX_BYTES) {
        return 'cloud.errors.avatarTooLarge';
    }
    if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/webp') {
        return 'cloud.errors.avatarType';
    }
    return null;
}

/** Extension de stockage déduite du type MIME validé */
export function avatarExtension(mime: AvatarMime): string {
    switch (mime) {
        case 'image/png':
            return 'png';
        case 'image/webp':
            return 'webp';
        default:
            return 'jpg';
    }
}
