import type {
    GlassColorId,
    GlassIntensity,
    GlassPresetId,
    GlassReflection,
    GlassSettings,
} from '@/types/liquidGlass';

/** Teintes de base proposées pour le verre */
export const GLASS_COLOR_HEX: Record<
    Exclude<GlassColorId, 'custom'>,
    string
> = {
    black: '#0B0B0D',
    gray: '#6B7280',
    white: '#F5F7FB',
    blue: '#2563EB',
    purple: '#7C3AED',
};

/** Bornes de l'éditeur */
export const LIQUID_GLASS_LIMITS = {
    percentMin: 0,
    percentMax: 100,
    borderWidthMin: 0,
    borderWidthMax: 8,
    cornerRadiusMin: 0,
    cornerRadiusMax: 40,
    maxCustomThemes: 30,
    nameMaxLength: 32,
} as const;

/** Bases communes à tous les préréglages */
const BASE: GlassSettings = {
    intensity: 'medium',
    glassEnabled: true,
    transparency: 35,
    blur: 55,
    reflection: 'medium',
    borderIntensity: 55,
    borderOpacity: 45,
    borderWidth: 1,
    cornerRadius: 20,
    glassColor: 'black',
    customColor: '#0B0B0D',
    accentColor: '#FA6326',
    lightScheme: false,
    animationIntensity: 60,
    transitionSpeed: 60,
    animatedReflections: true,
    hoverGlow: true,
    windowAnimations: true,
    motionEffects: true,
    reduceMotion: false,
};

/** Préréglages livrés avec l'application (lecture seule) */
export const GLASS_PRESETS: Readonly<
    Record<
        GlassPresetId,
        { readonly labelKey: string; readonly settings: GlassSettings }
    >
> = Object.freeze({
    liquidDark: {
        labelKey: 'liquidGlass.presets.liquidDark',
        settings: { ...BASE },
    },
    liquidLight: {
        labelKey: 'liquidGlass.presets.liquidLight',
        settings: {
            ...BASE,
            transparency: 28,
            blur: 45,
            reflection: 'subtle',
            borderIntensity: 45,
            borderOpacity: 55,
            glassColor: 'white',
            customColor: GLASS_COLOR_HEX.white,
            lightScheme: true,
            animatedReflections: false,
        },
    },
    liquidNeon: {
        labelKey: 'liquidGlass.presets.liquidNeon',
        settings: {
            ...BASE,
            intensity: 'strong',
            transparency: 42,
            blur: 70,
            reflection: 'intense',
            borderIntensity: 92,
            borderOpacity: 78,
            borderWidth: 2,
            cornerRadius: 24,
            glassColor: 'custom',
            customColor: '#071B26',
            accentColor: '#22D3EE',
            animationIntensity: 85,
            transitionSpeed: 75,
        },
    },
    liquidMidnight: {
        labelKey: 'liquidGlass.presets.liquidMidnight',
        settings: {
            ...BASE,
            transparency: 45,
            blur: 78,
            reflection: 'subtle',
            borderIntensity: 65,
            borderOpacity: 50,
            glassColor: 'blue',
            customColor: '#0F1B33',
            accentColor: '#60A5FA',
            animatedReflections: false,
        },
    },
    liquidPurple: {
        labelKey: 'liquidGlass.presets.liquidPurple',
        settings: {
            ...BASE,
            transparency: 38,
            blur: 62,
            reflection: 'medium',
            borderIntensity: 70,
            borderOpacity: 58,
            borderWidth: 1,
            glassColor: 'purple',
            customColor: '#2A1350',
            accentColor: '#C084FC',
        },
    },
    liquidAurora: {
        labelKey: 'liquidGlass.presets.liquidAurora',
        settings: {
            ...BASE,
            intensity: 'strong',
            transparency: 40,
            blur: 74,
            reflection: 'intense',
            borderIntensity: 82,
            borderOpacity: 66,
            borderWidth: 2,
            cornerRadius: 26,
            glassColor: 'custom',
            customColor: '#0B2E2B',
            accentColor: '#34D399',
            animationIntensity: 80,
            transitionSpeed: 65,
        },
    },
    classicAdtify: {
        labelKey: 'liquidGlass.presets.classicAdtify',
        settings: {
            ...BASE,
            intensity: 'low',
            glassEnabled: false,
            transparency: 0,
            blur: 0,
            reflection: 'off',
            borderIntensity: 0,
            borderOpacity: 0,
            borderWidth: 0,
            cornerRadius: 0,
            animatedReflections: false,
            hoverGlow: false,
            windowAnimations: true,
            motionEffects: true,
            accentColor: '#FA6326',
        },
    },
});

/** Préréglage par défaut à l'installation / reset */
export const DEFAULT_GLASS_PRESET_ID: GlassPresetId = 'liquidDark';

/** Valeurs associées aux trois intensités prédéfinies */
export const GLASS_INTENSITY_VALUES: Readonly<
    Record<
        Exclude<GlassIntensity, 'custom'>,
        Pick<
            GlassSettings,
            | 'transparency'
            | 'blur'
            | 'reflection'
            | 'borderIntensity'
            | 'borderOpacity'
            | 'borderWidth'
        >
    >
> = Object.freeze({
    low: {
        transparency: 15,
        blur: 30,
        reflection: 'subtle',
        borderIntensity: 35,
        borderOpacity: 30,
        borderWidth: 1,
    },
    medium: {
        transparency: 35,
        blur: 55,
        reflection: 'medium',
        borderIntensity: 55,
        borderOpacity: 45,
        borderWidth: 1,
    },
    strong: {
        transparency: 55,
        blur: 85,
        reflection: 'intense',
        borderIntensity: 85,
        borderOpacity: 65,
        borderWidth: 2,
    },
});

/** Renvoie une copie des réglages avec l'intensité choisie appliquée */
export function applyGlassIntensity(
    settings: GlassSettings,
    intensity: GlassIntensity,
): GlassSettings {
    if (intensity === 'custom') {
        return { ...settings, intensity };
    }
    return {
        ...settings,
        ...GLASS_INTENSITY_VALUES[intensity],
        intensity,
        glassEnabled: true,
    };
}

/** Renvoie le préréglage exact si les réglages sont identiques, sinon null */
export function findMatchingPreset(
    settings: GlassSettings,
): GlassPresetId | null {
    for (const id of Object.keys(GLASS_PRESETS) as GlassPresetId[]) {
        if (sameGlassSettings(GLASS_PRESETS[id].settings, settings)) {
            return id;
        }
    }
    return null;
}

const INTENSITIES: readonly GlassIntensity[] = [
    'low',
    'medium',
    'strong',
    'custom',
];
const REFLECTIONS: readonly GlassReflection[] = [
    'off',
    'subtle',
    'medium',
    'intense',
];
const GLASS_COLORS: readonly GlassColorId[] = [
    'black',
    'gray',
    'white',
    'blue',
    'purple',
    'custom',
];
const HEX_COLOR = /^#[0-9A-F]{6}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampPercent(value: unknown, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return fallback;
    }
    return Math.round(
        Math.min(
            LIQUID_GLASS_LIMITS.percentMax,
            Math.max(LIQUID_GLASS_LIMITS.percentMin, value),
        ),
    );
}

function clampRange(
    value: unknown,
    min: number,
    max: number,
    fallback: number,
): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return fallback;
    }
    return Math.round(Math.min(max, Math.max(min, value)));
}

function normalizeColor(value: unknown, fallback: string): string {
    return typeof value === 'string' && HEX_COLOR.test(value)
        ? value.toUpperCase()
        : fallback;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function isOneOf<T extends string>(
    list: readonly T[],
    value: unknown,
): value is T {
    return (
        typeof value === 'string' && (list as readonly string[]).includes(value)
    );
}

/**
 * Normalise des réglages venus du stockage, de l'éditeur ou d'une sauvegarde :
 * valeurs hors bornes ramenées dans l'intervalle, types invalides remplacés par le défaut.
 */
export function clampGlassSettings(
    value: unknown,
    fallback: GlassSettings = GLASS_PRESETS[DEFAULT_GLASS_PRESET_ID].settings,
): GlassSettings {
    const input = isRecord(value) ? value : {};
    const glassColor = isOneOf(GLASS_COLORS, input.glassColor)
        ? input.glassColor
        : fallback.glassColor;
    return {
        intensity: isOneOf(INTENSITIES, input.intensity)
            ? input.intensity
            : fallback.intensity,
        glassEnabled: normalizeBoolean(
            input.glassEnabled,
            fallback.glassEnabled,
        ),
        transparency: clampPercent(input.transparency, fallback.transparency),
        blur: clampPercent(input.blur, fallback.blur),
        reflection: isOneOf(REFLECTIONS, input.reflection)
            ? input.reflection
            : fallback.reflection,
        borderIntensity: clampPercent(
            input.borderIntensity,
            fallback.borderIntensity,
        ),
        borderOpacity: clampPercent(
            input.borderOpacity,
            fallback.borderOpacity,
        ),
        borderWidth: clampRange(
            input.borderWidth,
            LIQUID_GLASS_LIMITS.borderWidthMin,
            LIQUID_GLASS_LIMITS.borderWidthMax,
            fallback.borderWidth,
        ),
        cornerRadius: clampRange(
            input.cornerRadius,
            LIQUID_GLASS_LIMITS.cornerRadiusMin,
            LIQUID_GLASS_LIMITS.cornerRadiusMax,
            fallback.cornerRadius,
        ),
        glassColor,
        customColor: normalizeColor(input.customColor, fallback.customColor),
        accentColor: normalizeColor(input.accentColor, fallback.accentColor),
        lightScheme: normalizeBoolean(input.lightScheme, fallback.lightScheme),
        animationIntensity: clampPercent(
            input.animationIntensity,
            fallback.animationIntensity,
        ),
        transitionSpeed: clampPercent(
            input.transitionSpeed,
            fallback.transitionSpeed,
        ),
        animatedReflections: normalizeBoolean(
            input.animatedReflections,
            fallback.animatedReflections,
        ),
        hoverGlow: normalizeBoolean(input.hoverGlow, fallback.hoverGlow),
        windowAnimations: normalizeBoolean(
            input.windowAnimations,
            fallback.windowAnimations,
        ),
        motionEffects: normalizeBoolean(
            input.motionEffects,
            fallback.motionEffects,
        ),
        reduceMotion: normalizeBoolean(
            input.reduceMotion,
            fallback.reduceMotion,
        ),
    };
}

/** Égalité champ à champ des réglages normalisés */
export function sameGlassSettings(a: GlassSettings, b: GlassSettings): boolean {
    return (
        a.intensity === b.intensity &&
        a.glassEnabled === b.glassEnabled &&
        a.transparency === b.transparency &&
        a.blur === b.blur &&
        a.reflection === b.reflection &&
        a.borderIntensity === b.borderIntensity &&
        a.borderOpacity === b.borderOpacity &&
        a.borderWidth === b.borderWidth &&
        a.cornerRadius === b.cornerRadius &&
        a.glassColor === b.glassColor &&
        a.customColor === b.customColor &&
        a.accentColor === b.accentColor &&
        a.lightScheme === b.lightScheme &&
        a.animationIntensity === b.animationIntensity &&
        a.transitionSpeed === b.transitionSpeed &&
        a.animatedReflections === b.animatedReflections &&
        a.hoverGlow === b.hoverGlow &&
        a.windowAnimations === b.windowAnimations &&
        a.motionEffects === b.motionEffects &&
        a.reduceMotion === b.reduceMotion
    );
}
