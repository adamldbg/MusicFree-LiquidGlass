/**
 * Plan de mouvement du Liquid Glass : traduit les tokens du verre et le budget
 * de mouvement (réglages, accessibilité, appareil) en valeurs prêtes à l'emploi
 * pour les animations (halos, reflets, lueur d'appui, morphing des feuilles et
 * du lecteur). Fonction pure, sans accès natif : testable isolément.
 *
 * Règle unique : « Réduire les animations », la préférence système, l'intensité
 * nulle, le verre désactivé ou « effets de mouvement » coupé → tout est coupé.
 */
import type { GlassTokens } from './liquidGlass';
import type { MotionBudget } from './motionBudget';

export interface GlassMotionPlan {
    /** Halos d'ambiance qui dérivent lentement */
    readonly ambient: boolean;
    /** Reflet lumineux qui balaie les surfaces vitrées */
    readonly shimmer: boolean;
    /** Lueur / teinte au toucher sur les surfaces interactives */
    readonly pressGlow: boolean;
    /** Demi-cycle de dérive des halos (ms) */
    readonly ambientDurationMs: number;
    /** Durée d'un balayage de reflet (ms) */
    readonly shimmerDurationMs: number;
    /** Amplitude de dérive des halos (px) */
    readonly driftPx: number;
    /** Écart de scale à l'ouverture d'une page (0 = aucun) */
    readonly pageScaleDelta: number;
    /** Écart de scale à l'ouverture d'une feuille / panneau (0 = aucun) */
    readonly sheetScaleDelta: number;
    /** Écart de scale à l'ouverture du lecteur plein écran (0 = aucun) */
    readonly playerScaleDelta: number;
}

const OFF_PLAN: GlassMotionPlan = Object.freeze({
    ambient: false,
    shimmer: false,
    pressGlow: false,
    ambientDurationMs: 0,
    shimmerDurationMs: 0,
    driftPx: 0,
    pageScaleDelta: 0,
    sheetScaleDelta: 0,
    playerScaleDelta: 0,
});

export function planGlassMotion(
    tokens: GlassTokens,
    budget: MotionBudget,
): GlassMotionPlan {
    if (!tokens.enabled || !tokens.motion.enabled || budget.level === 'off') {
        return OFF_PLAN;
    }
    // durationFactor du verre : 0.35 (rapide) .. 1.6 (lent) ; jamais 0 ici
    const speed =
        tokens.motion.durationFactor > 0 ? tokens.motion.durationFactor : 1;
    const continuous = budget.continuous && tokens.motion.animatedReflections;
    return {
        ambient: continuous,
        shimmer: continuous,
        pressGlow: tokens.motion.hoverGlow && budget.micro,
        ambientDurationMs: Math.max(1800, Math.round(5200 * speed)),
        shimmerDurationMs: Math.max(900, Math.round(2800 * speed)),
        driftPx: Math.round(16 * budget.intensityFactor),
        pageScaleDelta:
            budget.transitions && tokens.motion.windowAnimations ? 0.02 : 0,
        sheetScaleDelta:
            budget.transitions && tokens.motion.windowAnimations ? 0.04 : 0,
        playerScaleDelta: budget.transitions ? 0.06 : 0,
    };
}
