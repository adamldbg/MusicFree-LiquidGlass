/**
 * Module cloud Adtify : point d'entrée public (core/cloud).
 * Le singleton `cloud` est fourni par app/container ; React le consomme via
 * `useCloud()`, comme `useAccounts()` pour les comptes locaux.
 */
import { useSyncExternalStore } from 'react';

import { CloudAccount } from './account';

import type { CloudSnapshot } from './types';

/** Liaison live fournie par app/container au démarrage. */
let cloud: CloudAccount;

function provideCloud(instance: CloudAccount): void {
    cloud = instance;
}

function subscribeCloud(onChange: () => void): () => void {
    return cloud.subscribe(onChange);
}

function getCloudSnapshot(): CloudSnapshot {
    return cloud.getState();
}

/** État réactif du compte cloud (statut, profil, erreurs, busy). */
export function useCloud(): CloudSnapshot {
    return useSyncExternalStore(subscribeCloud, getCloudSnapshot);
}

export { cloud, provideCloud, CloudAccount };
export { classifyCloudError, cloudErrorKey, cloudErrorKeyFrom } from './errors';
export type { CloudErrorCode } from './errors';
export {
    checkAnonKey,
    checkSupabaseUrl,
    CLOUD_ENV_ANON_KEY,
    CLOUD_ENV_PROVIDERS,
    CLOUD_ENV_URL,
    decodeJwtPayload,
    parseOAuthProviders,
    readExpoEnv,
    resolveCloudConfig,
    TERMS_VERSION,
    validateRuntimeConfig,
} from './config';
export type { AnonKeyCheck, ConfigErrorKey, UrlCheck } from './config';
export {
    AVATAR_MAX_BYTES,
    avatarExtension,
    checkPassword,
    DISPLAY_NAME_MAX_LENGTH,
    isValidEmail,
    NICKNAME_MAX_LENGTH,
    normalizeEmail,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    validateAvatar,
    validateDisplayName,
    validateEmail,
    validateNickname,
    validatePassword,
    validatePasswordChange,
    validateSignInForm,
    validateSignUpForm,
} from './validation';
export type { AvatarMime, PasswordIssue, SignUpForm } from './validation';
export {
    buildAuthRedirectUrl,
    isCloudAuthUrl,
    parseAuthCallback,
} from './callback';
export type { AuthCallbackFlow, AuthCallbackParams } from './callback';
export {
    mergeFavorites,
    mergeHistory,
    mergeMediaList,
    mergePlaylists,
    mergePreferences,
    pickNewest,
    pruneTombstones,
} from './merge';
export type { MediaIdentity, SyncablePlaylist } from './merge';
export {
    createChunkedStore,
    createMemoryStore,
    SESSION_CHUNK_SIZE,
    toSupabaseStorage,
} from './sessionStorage';
export type { AsyncKeyValue } from './sessionStorage';
export type {
    CloudAccountDeps,
    CloudActionResult,
    CloudDevice,
    CloudPreferences,
    CloudProfile,
    CloudProvider,
    CloudResolvedConfig,
    CloudSession,
    CloudSnapshot,
    CloudStatus,
    CloudSupabaseClient,
    CloudSyncPrefs,
    CloudUser,
    SignInInput,
    SignUpInput,
    StorageUsage,
    StoredCloudConfig,
} from './types';
