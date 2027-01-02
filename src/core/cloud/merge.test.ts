import {
    mergeFavorites,
    mergeHistory,
    mergePlaylists,
    mergePreferences,
    pickNewest,
    pruneTombstones,
} from './merge';

interface Playlist {
    id: string;
    title: string;
    updatedAt: number;
    deletedAt?: number | null;
    position: number;
}

describe('cloud/merge', () => {
    it('pickNewest : le plus récent gagne, égalité → local', () => {
        expect(pickNewest('local', 'remote', 10, 20)).toBe('remote');
        expect(pickNewest('local', 'remote', 20, 10)).toBe('local');
        expect(pickNewest('local', 'remote', 10, 10)).toBe('local');
        expect(pickNewest(undefined, 'remote', 0, 0)).toBe('remote');
        expect(pickNewest('local', undefined, 0, 0)).toBe('local');
        expect(pickNewest(undefined, undefined, 0, 0)).toBeUndefined();
    });

    it('mergePlaylists : union par id, version récente gagne, tri par position', () => {
        const local: Playlist[] = [
            { id: 'a', title: 'A local', updatedAt: 100, position: 2 },
            { id: 'b', title: 'B', updatedAt: 50, position: 1, deletedAt: null },
            { id: 'c', title: 'C local', updatedAt: 10, position: 3 },
        ];
        const remote: Playlist[] = [
            { id: 'a', title: 'A remote', updatedAt: 200, position: 2 },
            { id: 'b', title: 'B', updatedAt: 50, position: 1, deletedAt: 60 },
            { id: 'd', title: 'D', updatedAt: 5, position: 4, deletedAt: null },
        ];
        const merged = mergePlaylists(local, remote);
        expect(merged.map(item => item.id)).toEqual(['b', 'a', 'c', 'd']);
        expect(merged.find(item => item.id === 'a')?.title).toBe('A remote');
        // égalité sur updatedAt mais pierre tombale distante plus récente
        expect(merged.find(item => item.id === 'b')?.deletedAt).toBe(60);
        // local plus récent que distant
        expect(merged.find(item => item.id === 'c')?.title).toBe('C local');
    });

    it('mergePlaylists : une pierre tombale locale récente gagne sur un remote plus ancien', () => {
        const local: Playlist[] = [
            { id: 'a', title: 'A', updatedAt: 10, deletedAt: 300, position: 0 },
        ];
        const remote: Playlist[] = [
            { id: 'a', title: 'A', updatedAt: 200, position: 0 },
        ];
        const merged = mergePlaylists(local, remote);
        expect(merged).toHaveLength(1);
        expect(merged[0]?.deletedAt).toBe(300);
    });

    it('mergeHistory : déduplique par platform+id, local d’abord, tronqué', () => {
        const local = [
            { platform: 'p1', id: '1', title: 'Local 1' },
            { platform: 'p1', id: '2', title: 'Local 2' },
        ];
        const remote = [
            { platform: 'p1', id: '2', title: 'Remote 2' },
            { platform: 'p1', id: '3', title: 'Remote 3' },
            { platform: 'p2', id: '1', title: 'Autre source' },
            { platform: '', id: 'x', title: 'Invalide' },
        ];
        const merged = mergeHistory(local, remote, 10);
        expect(merged.map(item => `${item.platform}:${item.id}`)).toEqual([
            'p1:1',
            'p1:2',
            'p1:3',
            'p2:1',
        ]);
        expect(merged[1]?.title).toBe('Local 2');
        expect(mergeHistory(local, remote, 2)).toHaveLength(2);
        expect(mergeHistory(local, remote, 0)).toEqual([]);
    });

    it('mergeFavorites : union dédupliquée', () => {
        const merged = mergeFavorites(
            [{ platform: 'p1', id: '1' }],
            [
                { platform: 'p1', id: '1' },
                { platform: 'p1', id: '2' },
            ],
        );
        expect(merged).toHaveLength(2);
    });

    it('mergePreferences : dernier écrivain gagne, égalité → local', () => {
        expect(
            mergePreferences({ a: 1, b: 2 }, { a: 9, b: 8 }, 10, 20),
        ).toEqual({ a: 9, b: 8 });
        expect(
            mergePreferences({ a: 1, b: 2 }, { a: 9, b: 8 }, 20, 10),
        ).toEqual({ a: 1, b: 2 });
        expect(
            mergePreferences({ a: 1, b: 2 }, { a: 9 }, 10, 10),
        ).toEqual({ a: 1, b: 2 });
    });

    it('pruneTombstones : retire les pierres tombales trop anciennes', () => {
        const items: Playlist[] = [
            { id: 'a', title: 'A', updatedAt: 0, deletedAt: 100, position: 0 },
            { id: 'b', title: 'B', updatedAt: 0, deletedAt: 900, position: 1 },
            { id: 'c', title: 'C', updatedAt: 0, deletedAt: null, position: 2 },
        ];
        const kept = pruneTombstones(items, 1000, 500);
        expect(kept.map(item => item.id)).toEqual(['b', 'c']);
    });
});
