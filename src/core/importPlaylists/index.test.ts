import {
    artistSimilarity,
    buildSearchQuery,
    extractCandidateIsrc,
    importSpotifyPlaylist,
    matchTrack,
    normalizeIsrc,
    normalizeText,
    scoreCandidate,
    titleSimilarity,
} from '.';

import type { SpotifyTrackRef } from './types';
import type { MusicItem } from '@/types';

function music(partial: Partial<MusicItem> & Pick<MusicItem, 'id'>): MusicItem {
    const base: MusicItem = {
        platform: 'test',
        title: 'Titre',
        artist: 'Artiste',
        album: '',
        artwork: '',
        duration: 200,
        ...partial,
    };
    return base;
}

const source = (partial: Partial<SpotifyTrackRef> = {}): SpotifyTrackRef => ({
    id: 'sp1',
    name: 'Rivière',
    artists: ['Test Artiste'],
    isrc: 'FRABC1234567',
    durationMs: 200000,
    ...partial,
});

describe('normalisation et similarité', () => {
    it('normalise accents, casse et ponctuation', () => {
        expect(normalizeText('  Rivière — L’Été ! ')).toBe('riviere l ete');
        expect(normalizeIsrc('fr-abc 1234567')).toBe('FRABC1234567');
        expect(normalizeIsrc('abc')).toBeUndefined();
    });

    it('compare titres et artistes avec seuils', () => {
        expect(titleSimilarity('Rivière (feat. X)', 'Riviere')).toBe(1);
        expect(titleSimilarity('Rivière', 'Rivière')).toBe(1);
        expect(titleSimilarity('Rivière', 'Océan')).toBe(0);
        expect(artistSimilarity(['Test Artiste'], 'Test Artiste')).toBe(1);
        expect(artistSimilarity(['A', 'B'], 'A, B')).toBe(1);
        expect(artistSimilarity(['Test Artiste'], 'Autre')).toBe(0);
    });

    it('extrait ISRC depuis les champs directs et external_ids', () => {
        expect(
            extractCandidateIsrc(music({ id: '1', isrc: 'fr-abc-1234567' })),
        ).toBe('FRABC1234567');
        expect(
            extractCandidateIsrc(
                music({ id: '1', external_ids: { isrc: 'FRABC1234567' } }),
            ),
        ).toBe('FRABC1234567');
        expect(extractCandidateIsrc(music({ id: '1' }))).toBeUndefined();
    });
});

describe('matchTrack', () => {
    it('privilégie l’ISRC même si un autre candidat a un meilleur titre', () => {
        const isrcMatch = music({
            id: 'isrc',
            title: 'Version totalement différente',
            artist: 'Inconnu',
            isrc: 'FRABC1234567',
        });
        const titleMatch = music({
            id: 'title',
            title: 'Rivière',
            artist: 'Test Artiste',
        });
        const result = matchTrack(source(), [titleMatch, isrcMatch]);
        expect(result.method).toBe('isrc');
        expect(result.music?.id).toBe('isrc');
        expect(result.candidatesCount).toBe(2);
    });

    it('retombe sur titre + artiste quand aucun ISRC ne correspond', () => {
        const result = matchTrack(source(), [
            music({
                id: 'a',
                title: 'Rivière',
                artist: 'Test Artiste',
                isrc: 'AUTRE123456',
            }),
            music({ id: 'b', title: 'Rivière', artist: 'Test Artiste' }),
        ]);
        expect(result.method).toBe('title-artist');
        expect(result.music?.id).toBe('a');
    });

    it('rejette les quasi-correspondances (titre proche mais artiste différent)', () => {
        const result = matchTrack(source(), [
            music({
                id: 'x',
                title: 'Rivière',
                artist: 'Artiste Sans Rapport',
            }),
            music({ id: 'y', title: 'Rivière', artist: 'Test Artiste' }),
        ]);
        expect(result.music?.id).toBe('y');
        const none = matchTrack(source(), [
            music({
                id: 'x',
                title: 'Rivière',
                artist: 'Artiste Sans Rapport',
            }),
        ]);
        expect(none.method).toBe('none');
        expect(none.music).toBeUndefined();
    });

    it('est déterministe à score égal', () => {
        const a = music({
            id: 'b',
            platform: 'p1',
            title: 'Rivière',
            artist: 'Test Artiste',
        });
        const b = music({
            id: 'a',
            platform: 'p2',
            title: 'Rivière',
            artist: 'Test Artiste',
        });
        const result = matchTrack(source(), [a, b]);
        expect(result.music?.platform).toBe('p1');
        expect(result.music?.id).toBe('b');
    });

    it('scoreCandidate pénalise une durée très différente', () => {
        const exact = scoreCandidate(
            source(),
            music({
                id: '1',
                title: 'Rivière Live',
                artist: 'Test Artiste',
                duration: 200,
            }),
        );
        const far = scoreCandidate(
            source(),
            music({
                id: '1',
                title: 'Rivière Live',
                artist: 'Test Artiste',
                duration: 320,
            }),
        );
        expect(exact?.titleScore).toBe(0.85);
        expect(exact?.score).toBeGreaterThan(far?.score ?? 0);
    });

    it('construit la requête de recherche', () => {
        expect(buildSearchQuery(source())).toBe('Rivière Test Artiste');
    });
});

describe('importSpotifyPlaylist', () => {
    it('importe par ISRC puis titre+artiste, compte doublons et introuvables', async () => {
        const createPlaylist = jest.fn().mockResolvedValue('pl-1');
        const addMusic = jest
            .fn()
            .mockImplementation(async (_id, items: MusicItem[]) => ({
                added: items.length,
                duplicates: 0,
            }));
        const searchMusic = jest.fn(async (query: string) => {
            if (query.includes('Rivière')) {
                return [
                    music({
                        id: 'm1',
                        title: 'Rivière',
                        artist: 'Test Artiste',
                        isrc: 'FRABC1234567',
                    }),
                ];
            }
            if (query.includes('Océan')) {
                return [
                    music({
                        id: 'm2',
                        title: 'Océan',
                        artist: 'Autre Artiste',
                    }),
                ];
            }
            return [];
        });
        const progress: number[] = [];
        const result = await importSpotifyPlaylist({
            title: 'Ma playlist',
            description: 'Importée depuis Spotify',
            tracks: [
                source(),
                source({
                    id: 'sp2',
                    name: 'Océan',
                    artists: ['Autre Artiste'],
                    isrc: undefined,
                }),
                source({
                    id: 'sp3',
                    name: 'Océan',
                    artists: ['Autre Artiste'],
                    isrc: undefined,
                }),
                source({
                    id: 'sp4',
                    name: 'Introuvable',
                    artists: ['Personne'],
                    isrc: undefined,
                }),
                source({
                    id: 'sp5',
                    name: 'Rivière',
                    artists: ['Test Artiste'],
                }),
                null,
                { id: 'sp6', name: '   ', artists: [] },
            ],
            deps: { searchMusic, createPlaylist, addMusic },
            onProgress: p => progress.push(p.processed),
        });

        expect(createPlaylist).toHaveBeenCalledWith({
            title: 'Ma playlist',
            description: 'Importée depuis Spotify',
        });
        expect(addMusic).toHaveBeenCalledTimes(1);
        expect(result.playlistId).toBe('pl-1');
        expect(result.total).toBe(5);
        expect(result.unavailable).toBe(2);
        expect(result.imported).toBe(2);
        expect(result.duplicates).toBe(2);
        expect(result.notFound).toHaveLength(1);
        expect(result.notFound[0]?.source.name).toBe('Introuvable');
        expect(result.outcomes[0]).toMatchObject({
            status: 'matched',
            method: 'isrc',
        });
        expect(result.outcomes[1]).toMatchObject({
            status: 'matched',
            method: 'title-artist',
        });
        expect(result.outcomes[2]?.status).toBe('duplicate');
        expect(result.outcomes[4]?.status).toBe('duplicate');
        expect(result.aborted).toBe(false);
        expect(progress[progress.length - 1]).toBe(5);
    });

    it('conserve la pochette Spotify et les identifiants source sans écraser la pochette du plugin', async () => {
        const addMusic = jest.fn(async (_id, items: MusicItem[]) => ({
            added: items.length,
            duplicates: 0,
        }));
        const result = await importSpotifyPlaylist({
            title: 'Pochettes',
            tracks: [
                source({
                    id: 'sp1',
                    name: 'Rivière',
                    artists: ['Test Artiste'],
                    isrc: 'FRABC1234567',
                    artwork: 'https://img.example/spotify1.jpg',
                }),
                source({
                    id: 'sp2',
                    name: 'Océan',
                    artists: ['Autre Artiste'],
                    isrc: undefined,
                    artwork: 'https://img.example/spotify2.jpg',
                }),
            ],
            deps: {
                searchMusic: async q => {
                    if (q.includes('Rivière')) {
                        return [
                            music({
                                id: 'm1',
                                title: 'Rivière',
                                artist: 'Test Artiste',
                                artwork: '',
                            }),
                        ];
                    }
                    return [
                        music({
                            id: 'm2',
                            title: 'Océan',
                            artist: 'Autre Artiste',
                            artwork: 'https://img.example/plugin.jpg',
                        }),
                    ];
                },
                createPlaylist: async () => 'pl-covers',
                addMusic,
            },
        });
        expect(result.imported).toBe(2);
        const added = addMusic.mock.calls[0]?.[1] as MusicItem[];
        expect(added.map(item => item.title)).toEqual(['Rivière', 'Océan']);
        expect(added[0]).toMatchObject({
            artwork: 'https://img.example/spotify1.jpg',
            spotifyId: 'sp1',
            isrc: 'FRABC1234567',
        });
        expect(added[1]).toMatchObject({
            artwork: 'https://img.example/plugin.jpg',
            spotifyId: 'sp2',
        });
    });

    it('ne crée pas de playlist si aucun morceau n’est trouvé', async () => {
        const createPlaylist = jest.fn();
        const addMusic = jest.fn();
        const result = await importSpotifyPlaylist({
            title: 'Vide',
            tracks: [source()],
            deps: {
                searchMusic: async () => [],
                createPlaylist,
                addMusic,
            },
        });
        expect(result.playlistId).toBeUndefined();
        expect(result.imported).toBe(0);
        expect(result.notFound).toHaveLength(1);
        expect(createPlaylist).not.toHaveBeenCalled();
        expect(addMusic).not.toHaveBeenCalled();
    });

    it('ajoute par lots et additionne les doublons signalés par le stockage', async () => {
        const createPlaylist = jest.fn().mockResolvedValue('pl-2');
        const addMusic = jest
            .fn()
            .mockResolvedValueOnce({ added: 2, duplicates: 0 })
            .mockResolvedValueOnce({ added: 1, duplicates: 1 });
        const result = await importSpotifyPlaylist({
            title: 'Lots',
            batchSize: 2,
            tracks: [
                source({
                    id: 's1',
                    name: 'Titre 1',
                    artists: ['A'],
                    isrc: 'ISRC0000001',
                }),
                source({
                    id: 's2',
                    name: 'Titre 2',
                    artists: ['A'],
                    isrc: 'ISRC0000002',
                }),
                source({
                    id: 's3',
                    name: 'Titre 3',
                    artists: ['A'],
                    isrc: 'ISRC0000003',
                }),
                source({
                    id: 's4',
                    name: 'Titre 4',
                    artists: ['A'],
                    isrc: 'ISRC0000004',
                }),
            ],
            deps: {
                searchMusic: async q => {
                    const n = q.match(/\d/)?.[0] ?? '1';
                    return [
                        music({
                            id: `m${n}`,
                            title: `Titre ${n}`,
                            artist: 'A',
                        }),
                    ];
                },
                createPlaylist,
                addMusic,
            },
        });
        expect(addMusic).toHaveBeenCalledTimes(2);
        expect(createPlaylist).toHaveBeenCalledTimes(1);
        expect(addMusic.mock.calls[0]?.[1]).toHaveLength(2);
        expect(addMusic.mock.calls[1]?.[1]).toHaveLength(2);
        expect(result.imported).toBe(3);
        expect(result.duplicates).toBe(1);
    });

    it('isole les erreurs de recherche et les compte comme introuvables', async () => {
        const result = await importSpotifyPlaylist({
            title: 'Erreurs',
            tracks: [source({ id: 'e1', name: 'Erreur', isrc: undefined })],
            deps: {
                searchMusic: async () => {
                    throw new Error('plugin indisponible');
                },
                createPlaylist: jest.fn(),
                addMusic: jest.fn(),
            },
        });
        expect(result.searchErrors).toBe(1);
        expect(result.notFound).toHaveLength(1);
        expect(result.notFound[0]?.error).toBe('plugin indisponible');
        expect(result.playlistId).toBeUndefined();
    });

    it('propage une erreur de création de playlist', async () => {
        await expect(
            importSpotifyPlaylist({
                title: 'KO',
                tracks: [source()],
                deps: {
                    searchMusic: async () => [
                        music({
                            id: 'm1',
                            title: 'Rivière',
                            artist: 'Test Artiste',
                        }),
                    ],
                    createPlaylist: async () => {
                        throw new Error('stockage plein');
                    },
                    addMusic: jest.fn(),
                },
            }),
        ).rejects.toThrow('stockage plein');
    });

    it('s’arrête proprement sur AbortSignal sans créer de playlist si rien n’a été ajouté', async () => {
        const controller = new AbortController();
        const createPlaylist = jest.fn();
        const addMusic = jest.fn();
        const searchMusic = jest.fn(async () => {
            controller.abort();
            return [
                music({ id: 'm1', title: 'Rivière', artist: 'Test Artiste' }),
            ];
        });
        const result = await importSpotifyPlaylist({
            title: 'Annulé',
            tracks: [
                source({ id: 'a1' }),
                source({ id: 'a2', name: 'Deuxième' }),
            ],
            deps: { searchMusic, createPlaylist, addMusic },
            signal: controller.signal,
        });
        expect(result.aborted).toBe(true);
        expect(result.imported).toBe(0);
        expect(searchMusic).toHaveBeenCalledTimes(1);
        expect(createPlaylist).not.toHaveBeenCalled();
        expect(addMusic).not.toHaveBeenCalled();
    });

    it('conserve les lots déjà ajoutés en cas d’annulation', async () => {
        const controller = new AbortController();
        const createPlaylist = jest.fn().mockResolvedValue('pl-3');
        const addMusic = jest.fn(async (_id, items: MusicItem[]) => {
            controller.abort();
            return { added: items.length, duplicates: 0 };
        });
        const result = await importSpotifyPlaylist({
            title: 'Partiel',
            batchSize: 1,
            tracks: [
                source({ id: 'a1', isrc: 'ISRC1111111' }),
                source({ id: 'a2', isrc: 'ISRC2222222' }),
            ],
            deps: {
                searchMusic: async () => [
                    music({
                        id: 'm1',
                        title: 'Rivière',
                        artist: 'Test Artiste',
                    }),
                ],
                createPlaylist,
                addMusic,
            },
            signal: controller.signal,
        });
        expect(result.aborted).toBe(true);
        expect(result.playlistId).toBe('pl-3');
        expect(result.imported).toBe(1);
        expect(addMusic).toHaveBeenCalledTimes(1);
    });
});
