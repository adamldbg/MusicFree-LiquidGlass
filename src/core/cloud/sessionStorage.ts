/**
 * Stockage de session pour Supabase Auth.
 * Les sessions dépassent la limite de valeur d'expo-secure-store (~2 Ko) :
 * on les découpe en morceaux et on stocke un manifeste sous la clé d'origine.
 * Les clés de morceau n'utilisent que [A-Za-z0-9._-] (exigence SecureStore).
 */
export interface AsyncKeyValue {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
}

/** Taille d'un morceau : marge sous la limite de 2048 octets de SecureStore */
export const SESSION_CHUNK_SIZE = 1500;
const CHUNK_MARKER = '__adtify_chunks__:';
const MAX_CHUNKS = 64;

function chunkKey(key: string, index: number): string {
    return `${key}.chunk.${index}`;
}

/** Enveloppe un stockage clé/valeur avec découpage automatique des valeurs */
export function createChunkedStore(
    base: AsyncKeyValue,
    chunkSize: number = SESSION_CHUNK_SIZE,
): AsyncKeyValue {
    if (chunkSize <= 0) {
        throw new RangeError('chunkSize doit être positif');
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
            if (
                !Number.isInteger(count) ||
                count <= 0 ||
                count > MAX_CHUNKS
            ) {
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
            if (value.length <= chunkSize) {
                // Petite valeur : écriture directe, on nettoie d'anciens morceaux
                await removeChunks(base, key, await readChunkCount(base, key));
                await base.setItem(key, value);
                return;
            }
            const count = Math.ceil(value.length / chunkSize);
            if (count > MAX_CHUNKS) {
                throw new RangeError('Session trop volumineuse à stocker');
            }
            const previous = await readChunkCount(base, key);
            for (let index = 0; index < count; index += 1) {
                await base.setItem(
                    chunkKey(key, index),
                    value.slice(index * chunkSize, (index + 1) * chunkSize),
                );
            }
            await base.setItem(key, `${CHUNK_MARKER}${count}`);
            // Nettoie les morceaux d'une version précédente plus longue
            for (let index = count; index < previous; index += 1) {
                await base.removeItem(chunkKey(key, index));
            }
        },
        async removeItem(key) {
            const previous = await readChunkCount(base, key);
            await removeChunks(base, key, previous);
            await base.removeItem(key);
        },
    };
}

async function readChunkCount(base: AsyncKeyValue, key: string): Promise<number> {
    try {
        const manifest = await base.getItem(key);
        if (!manifest || !manifest.startsWith(CHUNK_MARKER)) {
            return 0;
        }
        const count = Number(manifest.slice(CHUNK_MARKER.length));
        return Number.isInteger(count) && count > 0 && count <= MAX_CHUNKS
            ? count
            : 0;
    } catch {
        return 0;
    }
}

async function removeChunks(
    base: AsyncKeyValue,
    key: string,
    count: number,
): Promise<void> {
    for (let index = 0; index < count; index += 1) {
        await base.removeItem(chunkKey(key, index));
    }
}

/** Stockage en mémoire (option « rester connecté » désactivée, tests) */
export function createMemoryStore(
    initial?: Record<string, string>,
): AsyncKeyValue {
    const data = new Map<string, string>(Object.entries(initial ?? {}));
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

/** Adaptateur minimal attendu par supabase-js */
export function toSupabaseStorage(store: AsyncKeyValue): {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
} {
    return {
        getItem: key => store.getItem(key),
        setItem: (key, value) => store.setItem(key, value),
        removeItem: key => store.removeItem(key),
    };
}
