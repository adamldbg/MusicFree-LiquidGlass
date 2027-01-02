/**
 * Stockage des sessions cloud :
 * - Android / iOS : expo-secure-store (Keystore / Keychain), valeurs découpées
 *   en morceaux car une session dépasse la limite d'environ 2 Ko ;
 * - Web : localStorage du navigateur (pas de stockage natif sécurisé) ;
 * - Mémoire : quand « Rester connecté » est désactivé ou si le stockage
 *   sécurisé est indisponible (la session ne survit alors pas au redémarrage).
 */
import { Platform } from 'react-native';

/** Contrat structurel attendu par core/cloud (évite un import infra → core) */
export interface KeyValueStore {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
}

const CHUNK_SIZE = 1500;
const CHUNK_MARKER = '__adtify_chunks__:';
const MAX_CHUNKS = 64;

function chunkKey(key: string, index: number): string {
    return `${key}.chunk.${index}`;
}

/** Stockage clé/valeur en mémoire */
export function createMemoryStore(): KeyValueStore {
    const data = new Map<string, string>();
    return {
        async getItem(key) {
            return data.get(key) ?? null;
        },
        async setItem(key, value) {
            data.set(key, value);
        },
        async removeItem(key) {
            data.delete(key);
        },
    };
}

/** Enveloppe un stockage de base avec découpage des grandes valeurs */
export function chunkedStore(base: KeyValueStore): KeyValueStore {
    async function readCount(key: string): Promise<number> {
        try {
            const manifest = await base.getItem(key);
            if (!manifest || !manifest.startsWith(CHUNK_MARKER)) {
                return 0;
            }
            const count = Number(manifest.slice(CHUNK_MARKER.length));
            return Number.isInteger(count) &&
                count > 0 &&
                count <= MAX_CHUNKS
                ? count
                : 0;
        } catch {
            return 0;
        }
    }
    return {
        async getItem(key) {
            const manifest = await base.getItem(key);
            if (manifest === null) {
                return null;
            }
            if (!manifest.startsWith(CHUNK_MARKER)) {
                return manifest;
            }
            const count = Number(manifest.slice(CHUNK_MARKER.length));
            if (!Number.isInteger(count) || count <= 0 || count > MAX_CHUNKS) {
                return null;
            }
            let out = '';
            for (let index = 0; index < count; index += 1) {
                const part = await base.getItem(chunkKey(key, index));
                if (part === null) {
                    return null;
                }
                out += part;
            }
            return out;
        },
        async setItem(key, value) {
            const previous = await readCount(key);
            if (value.length <= CHUNK_SIZE) {
                for (let index = 0; index < previous; index += 1) {
                    await base.removeItem(chunkKey(key, index));
                }
                await base.setItem(key, value);
                return;
            }
            const count = Math.ceil(value.length / CHUNK_SIZE);
            if (count > MAX_CHUNKS) {
                throw new RangeError('Session trop volumineuse à stocker');
            }
            for (let index = 0; index < count; index += 1) {
                await base.setItem(
                    chunkKey(key, index),
                    value.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE),
                );
            }
            await base.setItem(key, `${CHUNK_MARKER}${count}`);
            for (let index = count; index < previous; index += 1) {
                await base.removeItem(chunkKey(key, index));
            }
        },
        async removeItem(key) {
            const previous = await readCount(key);
            for (let index = 0; index < previous; index += 1) {
                await base.removeItem(chunkKey(key, index));
            }
            await base.removeItem(key);
        },
    };
}

/** Stockage expo-secure-store (mobile) */
function createSecureStore(): KeyValueStore {
    const SecureStore =
        require('expo-secure-store') as typeof import('expo-secure-store');
    return {
        getItem: key => SecureStore.getItemAsync(key),
        async setItem(key, value) {
            await SecureStore.setItemAsync(key, value);
        },
        async removeItem(key) {
            await SecureStore.deleteItemAsync(key);
        },
    };
}

/** Stockage localStorage (web) ; mémoire si indisponible */
function createWebStore(): KeyValueStore {
    try {
        const storage = (globalThis as { localStorage?: Storage }).localStorage;
        if (!storage) {
            return createMemoryStore();
        }
        const probe = '__adtify_cloud_probe__';
        storage.setItem(probe, '1');
        storage.removeItem(probe);
        return {
            async getItem(key) {
                return storage.getItem(key);
            },
            async setItem(key, value) {
                storage.setItem(key, value);
            },
            async removeItem(key) {
                storage.removeItem(key);
            },
        };
    } catch {
        return createMemoryStore();
    }
}

/**
 * Stockage de session cloud selon la plateforme et l'option « rester connecté ».
 * Persistant = stockage sécurisé (mobile) ou navigateur (web) ; sinon mémoire.
 */
export function createCloudSessionStore(persistSession: boolean): KeyValueStore {
    if (!persistSession) {
        return createMemoryStore();
    }
    if (Platform.OS === 'web') {
        return chunkedStore(createWebStore());
    }
    try {
        return chunkedStore(createSecureStore());
    } catch {
        return createMemoryStore();
    }
}
