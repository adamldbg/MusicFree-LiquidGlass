import { createChunkedStore, createMemoryStore, SESSION_CHUNK_SIZE } from './sessionStorage';

describe('cloud/sessionStorage', () => {
    it('stocke et relit une petite valeur sans morceau', async () => {
        const base = createMemoryStore();
        const store = createChunkedStore(base, 10);
        await store.setItem('sb-token', 'court');
        expect(await store.getItem('sb-token')).toBe('court');
        expect(await base.getItem('sb-token')).toBe('court');
    });

    it('découpe les grandes valeurs et les relit à l’identique', async () => {
        const base = createMemoryStore();
        const store = createChunkedStore(base, 10);
        const value = 'x'.repeat(35);
        await store.setItem('sb-token', value);
        expect(await base.getItem('sb-token')).toBe('__adtify_chunks__:4');
        expect(await base.getItem('sb-token.chunk.0')).toBe('x'.repeat(10));
        expect(await base.getItem('sb-token.chunk.3')).toBe('x'.repeat(5));
        expect(await store.getItem('sb-token')).toBe(value);
    });

    it('nettoie les morceaux lors d’une écriture plus courte puis d’une suppression', async () => {
        const base = createMemoryStore();
        const store = createChunkedStore(base, 10);
        await store.setItem('k', 'x'.repeat(35));
        await store.setItem('k', 'y'.repeat(25));
        expect(await base.getItem('k.chunk.2')).toBe('y'.repeat(5));
        expect(await base.getItem('k.chunk.3')).toBeNull();
        expect(await base.getItem('k')).toBe('__adtify_chunks__:3');
        expect(await store.getItem('k')).toBe('y'.repeat(25));

        await store.setItem('k', 'court');
        expect(await base.getItem('k.chunk.0')).toBeNull();
        expect(await store.getItem('k')).toBe('court');

        await store.removeItem('k');
        expect(await store.getItem('k')).toBeNull();
        expect(await base.getItem('k')).toBeNull();
    });

    it('retourne null si un morceau manque (session corrompue)', async () => {
        const base = createMemoryStore();
        const store = createChunkedStore(base, 10);
        await store.setItem('k', 'x'.repeat(30));
        await base.removeItem('k.chunk.1');
        expect(await store.getItem('k')).toBeNull();
    });

    it('utilise une taille de morceau compatible SecureStore', () => {
        expect(SESSION_CHUNK_SIZE).toBeLessThanOrEqual(1800);
    });
});
