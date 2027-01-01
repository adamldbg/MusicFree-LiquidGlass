/**
 * Correspondance entre un morceau Spotify et les résultats des plugins source.
 * Priorité à l'ISRC quand le candidat en expose un ; sinon correspondance
 * titre + artiste normalisés avec seuils stricts pour éviter les faux positifs.
 */
import type { MatchMethod, SpotifyTrackRef } from './types';
import type { MusicItem } from '@/types';

/** Seuil par défaut : titre et artiste doivent tous deux être crédibles. */
export const DEFAULT_MIN_SCORE = 0.72;
export const MIN_TITLE_SIMILARITY = 0.7;
export const MIN_ARTIST_SIMILARITY = 0.45;

/** Normalise une chaîne : minuscules, sans diacritiques, ponctuation en espaces. */
export function normalizeText(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[’'`]/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ');
}

/** Normalise un ISRC : majuscules, sans espaces ni tirets. */
export function normalizeIsrc(value: unknown): string | undefined {
    if (typeof value !== 'string') {
        return undefined;
    }
    const normalized = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    return normalized.length >= 10 ? normalized : undefined;
}

/** Extrait l'ISRC d'un MusicItem (champ d'extension plugin toléré). */
export function extractCandidateIsrc(candidate: MusicItem): string | undefined {
    const rec = candidate as Record<string, unknown>;
    const direct = normalizeIsrc(rec.isrc) ?? normalizeIsrc(rec.ISRC);
    if (direct) {
        return direct;
    }
    const external = rec.external_ids ?? rec.externalIds;
    if (external && typeof external === 'object') {
        return normalizeIsrc((external as Record<string, unknown>).isrc);
    }
    return undefined;
}

/** Retire les mentions de featuring d'un titre pour comparer le corps du titre. */
function stripFeaturing(title: string): string {
    return title
        .replace(/\s*[([]\s*(?:feat\.?|ft\.?|featuring)\b[^)\]]*[)\]]/gi, ' ')
        .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, ' ')
        .trim();
}

/** Similarité de titres : 1 = égal, contenance prudente, sinon Dice sur les mots. */
export function titleSimilarity(a: string, b: string): number {
    const na = normalizeText(stripFeaturing(a));
    const nb = normalizeText(stripFeaturing(b));
    if (!na || !nb) {
        return 0;
    }
    if (na === nb) {
        return 1;
    }
    const shorter = na.length <= nb.length ? na : nb;
    const longer = na.length <= nb.length ? nb : na;
    if (shorter.length >= 4 && longer.includes(shorter)) {
        return 0.85;
    }
    const setA = new Set(na.split(' '));
    const setB = new Set(nb.split(' '));
    let common = 0;
    for (const token of setA) {
        if (setB.has(token)) {
            common += 1;
        }
    }
    const dice = (2 * common) / (setA.size + setB.size);
    return dice;
}

/** Découpe une chaîne d'artistes (candidat ou source) en jetons normalisés. */
function splitArtists(value: string): string[] {
    return value
        .split(
            /\s*(?:,|&|\/|;|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b|\bx\b)\s*/i,
        )
        .map(part => normalizeText(part))
        .filter(Boolean);
}

/** Similarité d'artistes : jeton source présent dans le candidat, ou Dice. */
export function artistSimilarity(
    sourceArtists: readonly string[],
    candidateArtist: string,
): number {
    const candidateTokens = new Set(splitArtists(candidateArtist));
    if (candidateTokens.size === 0) {
        return 0;
    }
    const sourceTokenArrays = sourceArtists
        .flatMap(artist => splitArtists(artist))
        .filter(Boolean);
    if (sourceTokenArrays.length === 0) {
        return 0;
    }
    let matched = 0;
    for (const token of sourceTokenArrays) {
        if (candidateTokens.has(token)) {
            matched += 1;
            continue;
        }
        // Artiste composé (« A B ») contenu dans un artiste candidat plus long
        const exactPhrase = [...candidateTokens].some(
            cand =>
                cand === token || (token.length >= 4 && cand.includes(token)),
        );
        if (exactPhrase) {
            matched += 0.75;
        }
    }
    const overlap = matched / sourceTokenArrays.length;
    const setA = new Set(sourceTokenArrays);
    let common = 0;
    for (const token of setA) {
        if (candidateTokens.has(token)) {
            common += 1;
        }
    }
    const dice = (2 * common) / (setA.size + candidateTokens.size);
    return Math.min(1, Math.max(overlap, dice));
}

/** Bonus de durée si les deux durées sont connues (millisecondes). */
function durationBonus(
    sourceDurationMs: number | undefined,
    candidateDurationSec: number | undefined,
): number {
    if (
        typeof sourceDurationMs !== 'number' ||
        !Number.isFinite(sourceDurationMs) ||
        typeof candidateDurationSec !== 'number' ||
        !Number.isFinite(candidateDurationSec) ||
        candidateDurationSec <= 0
    ) {
        return 0;
    }
    const diffSec = Math.abs(sourceDurationMs / 1000 - candidateDurationSec);
    if (diffSec <= 3) {
        return 0.06;
    }
    if (diffSec <= 8) {
        return 0.02;
    }
    return 0;
}

export interface ScoredCandidate {
    readonly candidate: MusicItem;
    readonly score: number;
    readonly titleScore: number;
    readonly artistScore: number;
}

/**
 * Évalue un candidat titre + artiste.
 * Retourne null si le titre ou l'artiste n'atteint pas son seuil minimal.
 */
export function scoreCandidate(
    source: SpotifyTrackRef,
    candidate: MusicItem,
    minScore = DEFAULT_MIN_SCORE,
): ScoredCandidate | null {
    const titleScore = titleSimilarity(source.name, candidate.title ?? '');
    if (titleScore < MIN_TITLE_SIMILARITY) {
        return null;
    }
    const artistScore = artistSimilarity(
        source.artists,
        candidate.artist ?? '',
    );
    if (artistScore < MIN_ARTIST_SIMILARITY) {
        return null;
    }
    const base =
        titleScore * 0.65 +
        artistScore * 0.35 +
        durationBonus(source.durationMs, candidate.duration);
    const score = Math.min(1, base);
    if (score < minScore) {
        return null;
    }
    return { candidate, score, titleScore, artistScore };
}

export interface MatchResult {
    readonly music?: MusicItem;
    readonly method: MatchMethod;
    readonly candidatesCount: number;
}

/**
 * Sélectionne le meilleur candidat : ISRC exact d'abord, puis titre + artiste.
 * Départage déterministe : score décroissant, puis platform et id croissants.
 */
export function matchTrack(
    source: SpotifyTrackRef,
    candidates: readonly MusicItem[],
    options: {
        minScore?: number;
        getIsrc?: (candidate: MusicItem) => string | undefined;
    } = {},
): MatchResult {
    const candidatesCount = candidates.length;
    const sourceIsrc = normalizeIsrc(source.isrc);
    const getIsrc = options.getIsrc ?? extractCandidateIsrc;
    if (sourceIsrc) {
        const byIsrc = candidates.filter(
            candidate => normalizeIsrc(getIsrc(candidate)) === sourceIsrc,
        );
        if (byIsrc.length > 0) {
            const sorted = [...byIsrc].sort(compareIdentity);
            return {
                music: sorted[0],
                method: 'isrc',
                candidatesCount,
            };
        }
    }
    const minScore = options.minScore ?? DEFAULT_MIN_SCORE;
    const scored: ScoredCandidate[] = [];
    for (const candidate of candidates) {
        const result = scoreCandidate(source, candidate, minScore);
        if (result) {
            scored.push(result);
        }
    }
    if (scored.length === 0) {
        return { method: 'none', candidatesCount };
    }
    scored.sort((a, b) => {
        if (b.score !== a.score) {
            return b.score - a.score;
        }
        if (b.titleScore !== a.titleScore) {
            return b.titleScore - a.titleScore;
        }
        if (b.artistScore !== a.artistScore) {
            return b.artistScore - a.artistScore;
        }
        return compareIdentity(a.candidate, b.candidate);
    });
    return {
        music: scored[0]?.candidate,
        method: 'title-artist',
        candidatesCount,
    };
}

function compareIdentity(a: MusicItem, b: MusicItem): number {
    if (a.platform !== b.platform) {
        return a.platform < b.platform ? -1 : 1;
    }
    if (a.id !== b.id) {
        return a.id < b.id ? -1 : 1;
    }
    return 0;
}

/** Clé d'identité d'un morceau du catalogue (platform + id). */
export function musicRefKey(item: MusicItem): string {
    return `${item.platform}\u0000${item.id}`;
}

/** Requête de recherche naturelle pour un morceau Spotify. */
export function buildSearchQuery(source: SpotifyTrackRef): string {
    return [source.name, ...source.artists].join(' ').trim();
}
