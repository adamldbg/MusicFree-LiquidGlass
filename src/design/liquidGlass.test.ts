import {
    applyGlassColors,
    buildGlassTokens,
    DEFAULT_LIQUID_GLASS_SETTINGS,
    resolveGlassScheme,
    type LiquidGlassSettings,
} from './liquidGlass';
import { darkColors, lightColors } from './tokens/colors';

const base: LiquidGlassSettings = DEFAULT_LIQUID_GLASS_SETTINGS;

describe('buildGlassTokens — effets réels des réglages', () => {
    test('transparence 0 et 100 changent l’opacité des surfaces', () => {
        const dense = buildGlassTokens({ ...base, transparency: 0 });
        const clear = buildGlassTokens({ ...base, transparency: 100 });
        expect(dense.transparency).toBe(0);
        expect(clear.transparency).toBe(1);
        expect(dense.surface).not.toBe(clear.surface);
        // alpha plus faible quand la transparence augmente
        expect(alphaOf(clear.surface)).toBeLessThan(alphaOf(dense.surface));
        expect(alphaOf(clear.overlaySurface)).toBeLessThan(
            alphaOf(dense.overlaySurface),
        );
    });

    test('flou 0 désactive le flou, flou 100 monte l’intensité au maximum', () => {
        const none = buildGlassTokens({ ...base, blur: 0 });
        const max = buildGlassTokens({ ...base, blur: 100 });
        expect(none.blurIntensity).toBe(0);
        expect(none.blurEnabled).toBe(false);
        expect(max.blurIntensity).toBe(100);
        expect(max.blurEnabled).toBe(true);
    });

    test('reflets : désactivés → aucun reflet, intenses → reflet et halo plus forts', () => {
        const off = buildGlassTokens({ ...base, reflection: 'off' });
        const intense = buildGlassTokens({ ...base, reflection: 'intense' });
        expect(off.sheenOpacity).toBe(0);
        expect(off.reflectionOpacity).toBe(0);
        expect(off.reflectionGradient[0]).toBe('rgba(255, 255, 255, 0)');
        expect(intense.sheenOpacity).toBeGreaterThan(0.2);
        expect(intense.reflectionOpacity).toBeGreaterThan(
            off.reflectionOpacity,
        );
        expect(intense.glow).not.toBe(off.glow);
    });

    test('bordures : épaisseur, opacité et arrondi 0 / max sont respectés', () => {
        const zero = buildGlassTokens({
            ...base,
            borderWidth: 0,
            borderOpacity: 0,
            borderIntensity: 0,
            cornerRadius: 0,
        });
        const max = buildGlassTokens({
            ...base,
            borderWidth: 8,
            borderOpacity: 100,
            borderIntensity: 100,
            cornerRadius: 40,
        });
        expect(zero.borderWidth).toBe(0);
        expect(zero.radius).toBe(0);
        expect(alphaOf(zero.border)).toBe(0);
        expect(max.borderWidth).toBe(8);
        expect(max.radius).toBe(40);
        expect(alphaOf(max.border)).toBeGreaterThan(alphaOf(zero.border));
    });

    test('couleurs du verre : blanc ou teinte libre claire → base claire', () => {
        expect(
            resolveGlassScheme({ ...base, glassColor: 'white' }, 'dark'),
        ).toBe('light');
        expect(
            resolveGlassScheme(
                { ...base, glassColor: 'custom', customColor: '#F0F0F0' },
                'dark',
            ),
        ).toBe('light');
        expect(
            resolveGlassScheme(
                { ...base, glassColor: 'custom', customColor: '#123456' },
                'dark',
            ),
        ).toBe('dark');
        expect(
            resolveGlassScheme(
                {
                    ...base,
                    glassEnabled: false,
                    glassColor: 'white',
                },
                'dark',
            ),
        ).toBe('dark');
        const blue = buildGlassTokens({ ...base, glassColor: 'blue' });
        const purple = buildGlassTokens({ ...base, glassColor: 'purple' });
        expect(blue.tint).not.toBe(purple.tint);
        expect(blue.surface).not.toBe(purple.surface);
        const customA = buildGlassTokens({
            ...base,
            glassColor: 'custom',
            customColor: '#FF0000',
        });
        const customB = buildGlassTokens({
            ...base,
            glassColor: 'custom',
            customColor: '#00FF00',
        });
        expect(customA.tint).not.toBe(customB.tint);
    });

    test('préréglages clair et classique : scheme et activation', () => {
        const light = buildGlassTokens(
            { ...base, lightScheme: true, glassColor: 'white' },
            'dark',
        );
        expect(light.scheme).toBe('light');
        expect(light.isLight).toBe(true);
        const classic = buildGlassTokens(
            { ...base, glassEnabled: false },
            'dark',
        );
        expect(classic.enabled).toBe(false);
        expect(classic.surface).toBe('transparent');
        expect(classic.ambient).toEqual([
            'rgba(0, 0, 0, 0)',
            'rgba(0, 0, 0, 0)',
            'rgba(0, 0, 0, 0)',
        ]);
        expect(classic.motion.hoverGlow).toBe(false);
    });

    test('mouvement : intensité, vitesse, réduction et options', () => {
        const slow = buildGlassTokens({
            ...base,
            animationIntensity: 0,
            transitionSpeed: 0,
        });
        const fast = buildGlassTokens({
            ...base,
            animationIntensity: 100,
            transitionSpeed: 100,
        });
        expect(slow.motion.intensityFactor).toBe(0);
        expect(fast.motion.intensityFactor).toBe(1);
        expect(fast.motion.durationFactor).toBeLessThan(
            slow.motion.durationFactor,
        );
        expect(fast.motion.enabled).toBe(true);

        const reduced = buildGlassTokens({ ...base, reduceMotion: true });
        expect(reduced.motion.enabled).toBe(false);
        expect(reduced.motion.windowAnimations).toBe(false);
        expect(reduced.motion.animatedReflections).toBe(false);
        expect(reduced.motion.hoverGlow).toBe(false);
        expect(reduced.motion.durationFactor).toBe(0);

        const noMotion = buildGlassTokens({ ...base, motionEffects: false });
        expect(noMotion.motion.enabled).toBe(false);

        const noWindow = buildGlassTokens({
            ...base,
            windowAnimations: false,
            animatedReflections: false,
            hoverGlow: false,
        });
        expect(noWindow.motion.windowAnimations).toBe(false);
        expect(noWindow.motion.animatedReflections).toBe(false);
        expect(noWindow.motion.hoverGlow).toBe(false);
    });
});

describe('applyGlassColors', () => {
    test('Classic Adtify rend exactement les couleurs d’origine', () => {
        const tokens = buildGlassTokens({ ...base, glassEnabled: false });
        expect(applyGlassColors(darkColors, tokens)).toBe(darkColors);
    });

    test('verre actif applique teinte, accent et contours aux couleurs', () => {
        const tokens = buildGlassTokens({
            ...base,
            glassColor: 'blue',
            accentColor: '#22D3EE',
            lightScheme: false,
        });
        const applied = applyGlassColors(darkColors, tokens);
        expect(applied.surface).toBe(tokens.surface);
        expect(applied.card).toBe(tokens.card);
        expect(applied.surfaceVariant).toBe(tokens.surfaceVariant);
        expect(applied.overlaySurface).toBe(tokens.overlaySurface);
        expect(applied.primary).toBe('#22D3EE');
        expect(applied.coverAccent).toBe('#22D3EE');
        expect(applied.onPrimary).toBe(tokens.onAccent);
        expect(applied.border).toBe(tokens.border);
    });

    test('base claire : surfaces vitrées claires et texte sombre conservé', () => {
        const tokens = buildGlassTokens(
            { ...base, glassColor: 'white', lightScheme: true },
            'dark',
        );
        const applied = applyGlassColors(lightColors, tokens);
        expect(tokens.scheme).toBe('light');
        expect(applied.text).toBe(lightColors.text);
        expect(applied.surface).toBe(tokens.surface);
    });
});

function alphaOf(color: string): number {
    const match = /rgba?\(([^)]+)\)/.exec(color);
    if (!match) {
        return 1;
    }
    const parts = match[1]!.split(',').map(part => part.trim());
    return parts.length >= 4 ? Number(parts[3]) : 1;
}
