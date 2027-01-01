/**
 * Moteur d'import d'une playlist Spotify vers une playlist locale Adtify.
 * Correspondance ISRC puis titre + artiste via les plugins source installés.
 * Aucun accès réseau direct ici : la recherche, la création et l'ajout sont injectés.
 */
import { buildSearchQuery, matchTrack, musicRefKey } from './match';

import type {
    ImportPlaylistOptions,
    ImportPlaylistResult,
    ImportProgress,
    ImportTrackOutcome,
    SpotifyTrackRef,
} from './types';
import type { MusicItem } from '@/types';

const DEFAULT_BATCH_SIZE = 25;

function isValidSourceTrack(
    track: SpotifyTrackRef | null | undefined,
): track is SpotifyTrackRef {
    return (
        !!track &&
        typeof track.name === 'string' &&
        track.name.trim().length > 0
    );
}

/** Clé de déduplication d'un morceau source (ISRC, sinon id Spotify, sinon titre+artistes). */
function sourceKey(track: SpotifyTrackRef): string {
    if (track.isrc) {
        return `isrc:${track.isrc.toUpperCase().replace(/[^A-Z0-9]/g, '')}`;
    }
    if (track.id) {
        return `spotify:${track.id}`;
    }
    return `meta:${track.name.toLowerCase()}\u0000${track.artists
        .join(',')
        .toLowerCase()}`;
}

/**
 * Importe une playlist Spotify dans une playlist locale.
 *
 * - Chaque morceau source valide est recherché via `deps.searchMusic`.
 * - Correspondance : ISRC exact d'abord, puis titre + artiste avec seuils.
 * - Les doublons (même morceau source ou même référence catalogue déjà retenue)
 *   sont ignorés et comptés ; les morceaux introuvables sont listés.
 * - La playlist locale n'est créée que si au moins un morceau est trouvé.
 * - Les lots sont ajoutés au fur et à mesure (batchSize) ; une annulation
 *   laisse en place les lots déjà ajoutés et marque `aborted`.
 */
export async function importSpotifyPlaylist(
    options: ImportPlaylistOptions,
): Promise<ImportPlaylistResult> {
    const {
        deps,
        onProgress,
        signal,
        batchSize = DEFAULT_BATCH_SIZE,
        minScore,
        title,
        description,
    } = options;
    const validTracks = options.tracks.filter(isValidSourceTrack);
    const unavailable = options.tracks.length - validTracks.length;
    const total = validTracks.length;
    const outcomes: ImportTrackOutcome[] = [];
    const notFound: ImportTrackOutcome[] = [];
    const seenSources = new Set<string>();
    const seenMusic = new Set<string>();
    const pending: {
        outcome: ImportTrackOutcome;
        music: NonNullable<ImportTrackOutcome['music']>;
    }[] = [];
    let playlistId: string | undefined;
    let imported = 0;
    let duplicates = 0;
    let searchErrors = 0;
    let processed = 0;
    let currentTitle: string | undefined;
    let aborted = false;

    const effectiveBatch = Math.max(1, Math.floor(batchSize));
    const getIsrc = deps.getIsrc;

    const emitProgress = (): void => {
        if (!onProgress) {
            return;
        }
        const progress: ImportProgress = {
            processed,
            total,
            ...(currentTitle !== undefined ? { currentTitle } : {}),
            imported,
            duplicates,
            notFound: notFound.length,
        };
        onProgress(progress);
    };

    const isAborted = (): boolean => {
        if (signal?.aborted) {
            aborted = true;
            return true;
        }
        return false;
    };

    const flush = async (): Promise<void> => {
        if (pending.length === 0) {
            return;
        }
        const batch = pending.splice(0, pending.length);
        if (!playlistId) {
            playlistId = await deps.createPlaylist({
                title,
                ...(description !== undefined ? { description } : {}),
            });
        }
        const result = await deps.addMusic(
            playlistId,
            batch.map(entry => entry.music),
        );
        imported += result.added;
        duplicates += result.duplicates;
    };

    for (const track of validTracks) {
        if (isAborted()) {
            break;
        }
        processed += 1;
        currentTitle = track.name;
        emitProgress();

        const alreadySeenSource = seenSources.has(sourceKey(track));
        seenSources.add(sourceKey(track));

        if (alreadySeenSource) {
            const outcome: ImportTrackOutcome = {
                source: track,
                status: 'duplicate',
                method: 'none',
                candidatesCount: 0,
            };
            outcomes.push(outcome);
            duplicates += 1;
            emitProgress();
            continue;
        }

        let candidates: readonly unknown[] = [];
        let searchError: string | undefined;
        try {
            candidates = await deps.searchMusic(buildSearchQuery(track));
        } catch (error) {
            searchErrors += 1;
            searchError =
                error instanceof Error ? error.message : String(error);
        }
        const musicCandidates = candidates.filter(
            (item): item is NonNullable<ImportTrackOutcome['music']> =>
                !!item &&
                typeof item === 'object' &&
                typeof (item as { platform?: unknown }).platform === 'string' &&
                typeof (item as { id?: unknown }).id === 'string',
        );
        const match = matchTrack(track, musicCandidates, {
            ...(minScore !== undefined ? { minScore } : {}),
            ...(getIsrc !== undefined ? { getIsrc } : {}),
        });

        if (!match.music) {
            const outcome: ImportTrackOutcome = {
                source: track,
                status: 'not-found',
                method: 'none',
                candidatesCount: match.candidatesCount,
                ...(searchError !== undefined ? { error: searchError } : {}),
            };
            outcomes.push(outcome);
            notFound.push(outcome);
            emitProgress();
            continue;
        }

        // Conserve la pochette Spotify si le plugin n'en fournit pas, et garde les
        // identifiants source disponibles (Spotify + ISRC) sur le morceau importé.
        const matchedMusic: MusicItem = {
            ...match.music,
            ...(!match.music.artwork && track.artwork
                ? { artwork: track.artwork }
                : {}),
            ...(track.id ? { spotifyId: track.id } : {}),
            ...(track.isrc ? { isrc: track.isrc } : {}),
        };
        const refKey = musicRefKey(matchedMusic);
        if (seenMusic.has(refKey)) {
            const outcome: ImportTrackOutcome = {
                source: track,
                status: 'duplicate',
                method: match.method,
                music: matchedMusic,
                candidatesCount: match.candidatesCount,
            };
            outcomes.push(outcome);
            duplicates += 1;
            emitProgress();
            continue;
        }
        seenMusic.add(refKey);

        const outcome: ImportTrackOutcome = {
            source: track,
            status: 'matched',
            method: match.method,
            music: matchedMusic,
            candidatesCount: match.candidatesCount,
        };
        outcomes.push(outcome);
        pending.push({ outcome, music: matchedMusic });
        if (pending.length >= effectiveBatch) {
            if (isAborted()) {
                break;
            }
            await flush();
            emitProgress();
        } else {
            emitProgress();
        }
    }

    if (!aborted && !isAborted()) {
        await flush();
    }
    currentTitle = undefined;
    emitProgress();

    return {
        ...(playlistId !== undefined ? { playlistId } : {}),
        total,
        unavailable,
        imported,
        duplicates,
        searchErrors,
        notFound,
        outcomes,
        aborted,
    };
}

export type {
    ImportPlaylistDeps,
    ImportPlaylistOptions,
    ImportPlaylistResult,
    ImportProgress,
    ImportTrackOutcome,
    ImportTrackStatus,
    MatchMethod,
    SpotifyTrackRef,
} from './types';
export {
    DEFAULT_MIN_SCORE,
    MIN_ARTIST_SIMILARITY,
    MIN_TITLE_SIMILARITY,
    artistSimilarity,
    buildSearchQuery,
    extractCandidateIsrc,
    matchTrack,
    musicRefKey,
    normalizeIsrc,
    normalizeText,
    scoreCandidate,
    titleSimilarity,
} from './match';
export type { MatchResult, ScoredCandidate } from './match';
