import { planGlassMotion } from './glassMotion';
import {
    buildGlassTokens,
    DEFAULT_LIQUID_GLASS_SETTINGS,
    type LiquidGlassSettings,
} from './liquidGlass';
import { resolveMotionBudget } from './motionBudget';

const GB = 1024 * 1024 * 1024;
const base: LiquidGlassSettings = DEFAULT_LIQUID_GLASS_SETTINGS;

function budget(
    overrides: Partial<Parameters<typeof resolveMotionBudget>[0]> = {},
) {
    return resolveMotionBudget({
        reduceMotion: false,
        systemReducedMotion: false,
        animationIntensity: 60,
        totalMemoryBytes: 8 * GB,
        platform: 'android',
        ...overrides,
    });
}

describe('planGlassMotion', () => {
    it('active toutes les animations en plein régime', () => {
        const plan = planGlassMotion(buildGlassTokens(base), budget());
        expect(plan.ambient).toBe(true);
        expect(plan.shimmer).toBe(true);
        expect(plan.pressGlow).toBe(true);
        expect(plan.ambientDurationMs).toBeGreaterThanOrEqual(1800);
        expect(plan.shimmerDurationMs).toBeGreaterThanOrEqual(900);
        expect(plan.driftPx).toBeGreaterThan(0);
        expect(plan.pageScaleDelta).toBeGreaterThan(0);
        expect(plan.sheetScaleDelta).toBeGreaterThan(plan.pageScaleDelta);
        expect(plan.playerScaleDelta).toBeGreaterThan(plan.sheetScaleDelta);
    });

    it('coupe tout avec « Réduire les animations »', () => {
        const tokens = buildGlassTokens({ ...base, reduceMotion: true });
        const plan = planGlassMotion(tokens, budget({ reduceMotion: true }));
        expect(plan).toEqual({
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
    });

    it('coupe tout quand la préférence système réduit le mouvement', () => {
        const plan = planGlassMotion(
            buildGlassTokens(base),
            budget({ systemReducedMotion: true }),
        );
        expect(plan.ambient).toBe(false);
        expect(plan.shimmer).toBe(false);
        expect(plan.pressGlow).toBe(false);
        expect(plan.sheetScaleDelta).toBe(0);
        expect(plan.playerScaleDelta).toBe(0);
    });

    it('coupe tout en Classic Adtify (verre désactivé)', () => {
        const plan = planGlassMotion(
            buildGlassTokens({ ...base, glassEnabled: false }),
            budget(),
        );
        expect(plan.ambient).toBe(false);
        expect(plan.shimmer).toBe(false);
        expect(plan.pageScaleDelta).toBe(0);
    });

    it('coupe les boucles et le parallaxe sur appareil faible (lite)', () => {
        const plan = planGlassMotion(
            buildGlassTokens(base),
            budget({ totalMemoryBytes: 2 * GB }),
        );
        expect(plan.ambient).toBe(false);
        expect(plan.shimmer).toBe(false);
        // les micro-interactions et transitions restent autorisées en lite
        expect(plan.pressGlow).toBe(true);
        expect(plan.playerScaleDelta).toBeGreaterThan(0);
    });

    it('respecte le choix « reflets animés » désactivé', () => {
        const plan = planGlassMotion(
            buildGlassTokens({ ...base, animatedReflections: false }),
            budget(),
        );
        expect(plan.ambient).toBe(false);
        expect(plan.shimmer).toBe(false);
        expect(plan.pressGlow).toBe(true);
    });

    it('respecte « effets de mouvement » désactivé', () => {
        const plan = planGlassMotion(
            buildGlassTokens({ ...base, motionEffects: false }),
            budget(),
        );
        expect(plan.ambient).toBe(false);
        expect(plan.shimmer).toBe(false);
        expect(plan.pressGlow).toBe(false);
        expect(plan.pageScaleDelta).toBe(0);
    });

    it('la vitesse des transitions règle la durée des boucles', () => {
        const slow = planGlassMotion(
            buildGlassTokens({ ...base, transitionSpeed: 0 }),
            budget(),
        );
        const fast = planGlassMotion(
            buildGlassTokens({ ...base, transitionSpeed: 100 }),
            budget(),
        );
        expect(fast.ambientDurationMs).toBeLessThan(slow.ambientDurationMs);
        expect(fast.shimmerDurationMs).toBeLessThan(slow.shimmerDurationMs);
    });
});
