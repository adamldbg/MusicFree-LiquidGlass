import {
    budgetDuration,
    isLowEndDevice,
    resolveMotionBudget,
} from './motionBudget';

const GB = 1024 * 1024 * 1024;

describe('resolveMotionBudget', () => {
    it('coupe tout avec le réglage Adtify « réduire les animations »', () => {
        const budget = resolveMotionBudget({
            reduceMotion: true,
            systemReducedMotion: false,
            animationIntensity: 100,
            totalMemoryBytes: 8 * GB,
            platform: 'android',
        });
        expect(budget.level).toBe('off');
        expect(budget.continuous).toBe(false);
        expect(budget.transitions).toBe(false);
        expect(budget.micro).toBe(false);
        expect(budget.parallax).toBe(false);
        expect(budget.durationFactor).toBe(0);
        expect(budget.intensityFactor).toBe(0);
    });

    it('coupe tout avec la préférence système', () => {
        const budget = resolveMotionBudget({
            reduceMotion: false,
            systemReducedMotion: true,
            animationIntensity: 80,
            totalMemoryBytes: 8 * GB,
            platform: 'ios',
        });
        expect(budget.level).toBe('off');
    });

    it('passe en lite sur appareil faible (moins de 3 Gio)', () => {
        const budget = resolveMotionBudget({
            reduceMotion: false,
            systemReducedMotion: false,
            animationIntensity: 80,
            totalMemoryBytes: 2 * GB,
            platform: 'android',
        });
        expect(budget.level).toBe('lite');
        expect(budget.continuous).toBe(false);
        expect(budget.parallax).toBe(false);
        expect(budget.micro).toBe(true);
        expect(budget.transitions).toBe(true);
        expect(budget.durationFactor).toBeLessThan(1);
    });

    it('ignore la mémoire sur le web', () => {
        expect(isLowEndDevice(1 * GB, 'web')).toBe(false);
        expect(isLowEndDevice(1 * GB, 'android')).toBe(true);
        expect(isLowEndDevice(4 * GB, 'android')).toBe(false);
        expect(isLowEndDevice(null, 'android')).toBe(false);
    });

    it('passe en lite quand l’intensité est faible', () => {
        const budget = resolveMotionBudget({
            reduceMotion: false,
            systemReducedMotion: false,
            animationIntensity: 20,
            totalMemoryBytes: 8 * GB,
            platform: 'android',
        });
        expect(budget.level).toBe('lite');
        expect(budget.continuous).toBe(false);
    });

    it('est plein régime sur appareil correct avec intensité normale', () => {
        const budget = resolveMotionBudget({
            reduceMotion: false,
            systemReducedMotion: false,
            animationIntensity: 60,
            totalMemoryBytes: 8 * GB,
            platform: 'android',
        });
        expect(budget.level).toBe('full');
        expect(budget.continuous).toBe(true);
        expect(budget.parallax).toBe(true);
        expect(budget.durationFactor).toBeLessThan(1);
        expect(budget.intensityFactor).toBeGreaterThan(0.5);
    });

    it('amplitude augmente avec l’intensité', () => {
        const low = resolveMotionBudget({
            reduceMotion: false,
            systemReducedMotion: false,
            animationIntensity: 30,
            totalMemoryBytes: 8 * GB,
            platform: 'android',
        });
        const high = resolveMotionBudget({
            reduceMotion: false,
            systemReducedMotion: false,
            animationIntensity: 100,
            totalMemoryBytes: 8 * GB,
            platform: 'android',
        });
        expect(high.intensityFactor).toBeGreaterThan(low.intensityFactor);
        expect(high.durationFactor).toBeLessThan(low.durationFactor);
    });

    it('intensité 0 ou invalide → off', () => {
        expect(
            resolveMotionBudget({
                reduceMotion: false,
                systemReducedMotion: false,
                animationIntensity: 0,
                totalMemoryBytes: 8 * GB,
                platform: 'android',
            }).level,
        ).toBe('off');
        expect(
            resolveMotionBudget({
                reduceMotion: false,
                systemReducedMotion: false,
                animationIntensity: Number.NaN,
                totalMemoryBytes: 8 * GB,
                platform: 'android',
            }).level,
        ).toBe('off');
    });
});

describe('budgetDuration', () => {
    const full = resolveMotionBudget({
        reduceMotion: false,
        systemReducedMotion: false,
        animationIntensity: 100,
        totalMemoryBytes: 8 * GB,
        platform: 'android',
    });
    const off = resolveMotionBudget({
        reduceMotion: true,
        systemReducedMotion: false,
        animationIntensity: 100,
        totalMemoryBytes: 8 * GB,
        platform: 'android',
    });
    it('vaut 0 quand le mouvement est coupé', () => {
        expect(budgetDuration(300, off)).toBe(0);
    });
    it('applique le facteur de durée et le plancher', () => {
        expect(budgetDuration(300, full)).toBe(
            Math.round(300 * full.durationFactor),
        );
        expect(budgetDuration(300, full, 120)).toBeGreaterThanOrEqual(120);
        expect(budgetDuration(10, full, 120)).toBe(120);
    });
});
