import { Linking, Platform } from 'react-native';

/** Contrat structurel du stockage de jetons (compatible TokenStore de core/accounts) */
interface TokenStore {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    remove(key: string): Promise<void>;
}

function webStorage(): Storage | null {
    try {
        const candidate = (globalThis as { localStorage?: Storage })
            .localStorage;
        return candidate ?? null;
    } catch {
        return null;
    }
}

/**
 * Stockage des jetons OAuth :
 * - Android / iOS : expo-secure-store (Keystore / Keychain via le module natif)
 * - Web : localStorage du navigateur (pas de stockage natif sécurisé sur le web)
 */
export const secureTokenStore: TokenStore = {
    async get(key: string): Promise<string | null> {
        if (Platform.OS === 'web') {
            return webStorage()?.getItem(key) ?? null;
        }
        const SecureStore =
            require('expo-secure-store') as typeof import('expo-secure-store');
        return SecureStore.getItemAsync(key);
    },
    async set(key: string, value: string): Promise<void> {
        if (Platform.OS === 'web') {
            const storage = webStorage();
            if (!storage) {
                throw new Error('Stockage local du navigateur indisponible');
            }
            storage.setItem(key, value);
            return;
        }
        const SecureStore =
            require('expo-secure-store') as typeof import('expo-secure-store');
        await SecureStore.setItemAsync(key, value);
    },
    async remove(key: string): Promise<void> {
        if (Platform.OS === 'web') {
            webStorage()?.removeItem(key);
            return;
        }
        const SecureStore =
            require('expo-secure-store') as typeof import('expo-secure-store');
        await SecureStore.deleteItemAsync(key);
    },
};

/** Ouvre le navigateur système (ou l'onglet courant sur le web). */
export async function openAuthUrl(url: string): Promise<void> {
    if (Platform.OS === 'web') {
        const location = (
            globalThis as { location?: { assign?: (target: string) => void } }
        ).location;
        if (!location?.assign) {
            throw new Error('Navigation navigateur indisponible');
        }
        location.assign(url);
        return;
    }
    await Linking.openURL(url);
}

/** Écoute les retours par deep link pendant que l'application tourne. */
export function addAuthUrlListener(handler: (url: string) => void): () => void {
    if (Platform.OS === 'web') {
        return () => undefined;
    }
    const subscription = Linking.addEventListener('url', event => {
        handler(event.url);
    });
    return () => subscription.remove();
}

export async function getInitialAuthUrl(): Promise<string | null> {
    if (Platform.OS === 'web') {
        const href = (globalThis as { location?: { href?: string } }).location
            ?.href;
        return typeof href === 'string' ? href : null;
    }
    return (await Linking.getInitialURL()) ?? null;
}

export function getWebOrigin(): string | undefined {
    if (Platform.OS !== 'web') {
        return undefined;
    }
    return (globalThis as { location?: { origin?: string } }).location?.origin;
}
