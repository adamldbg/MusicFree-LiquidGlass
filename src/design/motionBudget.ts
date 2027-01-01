/**
 * Budget de mouvement : décide quelles animations sont autorisées selon
 * l'accessibilité (réduction système ou réglage Adtify), l'intensité choisie
 * et la mémoire de l'appareil (mode « lite » automatique sur appareil faible).
 * Fonction pure, sans accès natif : testable et réutilisable côté web.
 */
export type MotionBudgetLevel = 'full' | 'lite' | 'off';

export interface MotionBudgetInput {
    /** Réglage « Réduire les animations » de Liquid Glass */
    readonly reduceMotion: boolean;
    /** Préférence système « Réduire les animations » */
    readonly systemReducedMotion: boolean;
    /** Intensité des animations Liquid Glass 0–100 */
    readonly animationIntensity: number;
    /** Mémoire totale de l'appareil en octets ; null/absent = inconnue */
    readonly totalMemoryBytes?: number | null;
    /** Plateforme ('android' | 'ios' | 'web' | …) */
    readonly platform?: string;
}

export interface MotionBudget {
    readonly level: MotionBudgetLevel;
    /** Animations en boucle (respiration, reflets, égaliseur) */
    readonly continuous: boolean;
    /** Effets de parallaxe et mouvements amples */
    readonly parallax: boolean;
    /** Transformations de pression / micro-interactions */
    readonly micro: boolean;
    /** Transitions de pages et de fenêtres */
    readonly transitions: boolean;
    /** Multiplicateur de durée (1 = référence) */
    readonly durationFactor: number;
    /** Multiplicateur d'amplitude (0 = aucun mouvement) */
    readonly intensityFactor: number;
}

/** Seuil mémoire « appareil faible » : moins de 3 Gio de RAM */
const LOW_END_MEMORY_BYTES = 3 * 1024 * 1024 * 1024;

const OFF: MotionBudget = Object.freeze({
    level: 'off',
    continuous: false,
    parallax: false,
    micro: false,
    transitions: false,
    durationFactor: 0,
    intensityFactor: 0,
});

const LITE: MotionBudget = Object.freeze({
    level: 'lite',
    continuous: false,
    parallax: false,
    micro: true,
    transitions: true,
    durationFactor: 0.65,
    intensityFactor: 0.55,
});

const FULL: MotionBudget = Object.freeze({
    level: 'full',
    continuous: true,
    parallax: true,
    micro: true,
    transitions: true,
    durationFactor: 1,
    intensityFactor: 1,
});

function clamp01(value: number): number {
    if (!Number.isFinite(value)) {
        return 0;
    }
    return Math.min(1, Math.max(0, value));
}

/** Vrai si la mémoire indique un appareil d'entrée de gamme (hors web) */
export function isLowEndDevice(
    totalMemoryBytes: number | null | undefined,
    platform: string | undefined,
): boolean {
    if (platform === 'web') {
        return false;
    }
    return (
        typeof totalMemoryBytes === 'number' &&
        Number.isFinite(totalMemoryBytes) &&
        totalMemoryBytes > 0 &&
        totalMemoryBytes < LOW_END_MEMORY_BYTES
    );
}

/**
 * Résout le budget :
 * - réduction (réglage ou système) ou intensité 0 → off ;
 * - appareil faible ou intensité ≤ 25 → lite (pas de boucles continues, pas de parallaxe) ;
 * - sinon full avec amplitude/durée ajustées par l'intensité.
 */
export function resolveMotionBudget(input: MotionBudgetInput): MotionBudget {
    if (input.reduceMotion || input.systemReducedMotion) {
        return OFF;
    }
    const intensity = clamp01(input.animationIntensity / 100);
    if (intensity <= 0.01) {
        return OFF;
    }
    const lowEnd = isLowEndDevice(input.totalMemoryBytes, input.platform);
    if (lowEnd || intensity <= 0.25) {
        return {
            ...LITE,
            durationFactor: LITE.durationFactor + (1 - intensity) * 0.25,
            intensityFactor: Math.max(0.35, 0.4 + intensity * 0.5),
        };
    }
    // Plein régime : l'intensité module l'amplitude et accélère un peu les durées
    return {
        ...FULL,
        intensityFactor: 0.55 + intensity * 0.45,
        durationFactor: 1.15 - intensity * 0.35,
    };
}

/** Durée effective d'une animation de référence (ms), jamais négative */
export function budgetDuration(
    baseMs: number,
    budget: MotionBudget,
    floorMs = 0,
): number {
    if (budget.level === 'off') {
        return 0;
    }
    return Math.max(floorMs, Math.round(baseMs * budget.durationFactor));
}
