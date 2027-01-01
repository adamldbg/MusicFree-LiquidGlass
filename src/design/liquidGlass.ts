import { atom, useAtomValue } from 'jotai';
import { useMemo } from 'react';
import { Platform } from 'react-native';

import { atomStore } from '@/utils/atomStore';
import { colord } from '@/utils/color';

import type { ColorScheme, Colors } from './tokens/colors';

/** Types miroir des réglages core (design est une feuille : aucun import core) */
export type GlassIntensity = 'low' | 'medium' | 'strong' | 'custom';
export type GlassReflection = 'off' | 'subtle' | 'medium' | 'intense';
export type GlassColorId =
    | 'black'
    | 'gray'
    | 'white'
    | 'blue'
    | 'purple'
    | 'custom';

export interface LiquidGlassSettings {
    intensity: GlassIntensity;
    glassEnabled: boolean;
    transparency: number;
    blur: number;
    reflection: GlassReflection;
    borderIntensity: number;
    borderOpacity: number;
    borderWidth: number;
    cornerRadius: number;
    glassColor: GlassColorId;
    customColor: string;
    accentColor: string;
    lightScheme: boolean;
    animationIntensity: number;
    transitionSpeed: number;
    animatedReflections: boolean;
    hoverGlow: boolean;
    windowAnimations: boolean;
    motionEffects: boolean;
    reduceMotion: boolean;
}

/** État par défaut (Liquid Dark) — identique au préréglage core, dupliqué car design est une feuille */
export const DEFAULT_LIQUID_GLASS_SETTINGS: LiquidGlassSettings = Object.freeze(
    {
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
    },
);

const COLOR_HEX: Record<Exclude<GlassColorId, 'custom'>, string> = {
    black: '#0B0B0D',
    gray: '#6B7280',
    white: '#F5F7FB',
    blue: '#2563EB',
    purple: '#7C3AED',
};

const REFLECTION_LEVEL: Record<GlassReflection, number> = {
    off: 0,
    subtle: 0.1,
    medium: 0.22,
    intense: 0.38,
};

/** Tokens visuels dérivés, consommés par les composants et l'aperçu de l'éditeur */
export interface GlassTokens {
    readonly enabled: boolean;
    readonly scheme: ColorScheme;
    readonly isLight: boolean;
    readonly supportsBlur: boolean;
    readonly blurEnabled: boolean;
    readonly blurIntensity: number;
    readonly transparency: number;
    readonly tint: string;
    readonly tintStrong: string;
    readonly surface: string;
    readonly card: string;
    readonly surfaceVariant: string;
    readonly overlaySurface: string;
    readonly border: string;
    readonly borderWidth: number;
    readonly radius: number;
    readonly highlight: string;
    readonly sheenOpacity: number;
    readonly reflectionOpacity: number;
    readonly reflectionGradient: readonly [string, string, string];
    readonly accent: string;
    readonly onAccent: string;
    readonly accentSoftText: string;
    readonly ambient: readonly [string, string, string];
    readonly glow: string;
    readonly gradient: readonly [string, string];
    readonly depthShadow: string;
    readonly motion: GlassMotion;
}

export interface GlassMotion {
    /** Animations de pression / mouvement actives */
    readonly enabled: boolean;
    /** Échelle de l'effet de pression (0 = aucun mouvement) */
    readonly intensityFactor: number;
    /** Multiplicateur de durée (plus petit = plus rapide) */
    readonly durationFactor: number;
    readonly windowAnimations: boolean;
    readonly animatedReflections: boolean;
    readonly hoverGlow: boolean;
}

const SETTINGS_KEY = 'liquidGlassRuntime';

/**
 * Avant le bootstrap, le rendu reste sur le thème classique : activateLiquidGlass()
 * projette ensuite les préférences persistées (Liquid Dark par défaut).
 * Cela garde aussi les tests de design indépendants du bootstrap.
 */
const liquidGlassRuntimeAtom = atom<LiquidGlassSettings>({
    ...DEFAULT_LIQUID_GLASS_SETTINGS,
    glassEnabled: false,
});
const liquidGlassPreviewAtom = atom<LiquidGlassSettings | undefined>(undefined);

/** Réglages actifs pour le rendu : aperçu de l'éditeur prioritaire, sinon réglages appliqués */
const activeLiquidGlassSettingsAtom = atom<LiquidGlassSettings>(get => {
    return get(liquidGlassPreviewAtom) ?? get(liquidGlassRuntimeAtom);
});

/** Scheme effectif : le verre clair / une teinte claire bascule la base en clair */
export function resolveGlassScheme(
    settings: LiquidGlassSettings,
    fallback: ColorScheme,
): ColorScheme {
    if (!settings.glassEnabled) {
        return fallback;
    }
    if (settings.glassColor === 'white') {
        return 'light';
    }
    if (
        settings.glassColor === 'custom' &&
        colord(settings.customColor).luminance() > 0.55
    ) {
        return 'light';
    }
    return settings.lightScheme ? 'light' : 'dark';
}

function clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
}

function hexOf(settings: LiquidGlassSettings): string {
    return settings.glassColor === 'custom'
        ? settings.customColor
        : COLOR_HEX[settings.glassColor];
}

function rgba(hex: string, alpha: number): string {
    return colord(hex).alpha(clamp01(alpha)).toRgbString();
}

/**
 * Calcule tous les tokens visuels du verre à partir des réglages.
 * Fonction pure : utilisée par le thème global et par l'aperçu temps réel.
 */
export function buildGlassTokens(
    settings: LiquidGlassSettings,
    fallbackScheme: ColorScheme = 'dark',
): GlassTokens {
    const scheme = resolveGlassScheme(settings, fallbackScheme);
    const isLight = scheme === 'light';
    const enabled = settings.glassEnabled;
    const transparency = clamp01(settings.transparency / 100);
    const blurIntensity = Math.round(Math.min(100, Math.max(0, settings.blur)));
    const accent = /^#[0-9A-F]{6}$/i.test(settings.accentColor)
        ? settings.accentColor.toUpperCase()
        : '#FA6326';
    const baseBg = isLight ? '#F5F5F5' : '#121212';
    const glassHex = hexOf(settings);
    const tint = colord(glassHex)
        .mix(baseBg, isLight ? 0.4 : 0.32)
        .toHex();
    const tintStrong = colord(glassHex)
        .mix(baseBg, isLight ? 0.22 : 0.18)
        .toHex();

    // Transparence 0 = verre dense, 100 = verre très clair
    const surfaceAlpha = 0.9 - 0.68 * transparency;
    const cardAlpha = Math.max(0.1, surfaceAlpha - 0.04);
    const variantAlpha = Math.max(0.12, surfaceAlpha + 0.02);
    const overlayAlpha = 0.95 - 0.3 * transparency;
    // Platform peut être absent dans certains tests unitaires qui mockent react-native
    const supportsBlur = Platform?.OS !== 'web';
    const blurEnabled = enabled && supportsBlur && blurIntensity > 0;

    const borderBase = isLight ? '#111827' : '#FFFFFF';
    const borderIntensity = clamp01(settings.borderIntensity / 100);
    const borderOpacity = clamp01(settings.borderOpacity / 100);
    const borderAlpha = clamp01(
        borderOpacity * (0.35 + 0.65 * borderIntensity),
    );
    const reflectionLevel = REFLECTION_LEVEL[settings.reflection] ?? 0.22;
    const reflectionOpacity = clamp01(
        reflectionLevel * (0.55 + 0.45 * borderIntensity),
    );
    const sheenOpacity = reflectionOpacity;
    const highlightColor = isLight ? '#111827' : '#FFFFFF';
    const radius = Math.max(0, Math.min(40, Math.round(settings.cornerRadius)));
    const borderWidth = Math.max(
        0,
        Math.min(8, Math.round(settings.borderWidth)),
    );

    const white = isLight ? '#111827' : '#FFFFFF';
    const reflectionGradient: readonly [string, string, string] = [
        rgba(white, hiddenWhenDisabled(enabled, sheenOpacity)),
        rgba(white, 0),
        rgba(accent, hiddenWhenDisabled(enabled, sheenOpacity * 0.45)),
    ];
    const clear = rgba('#000000', 0);
    const ambient: readonly [string, string, string] = enabled
        ? [
              rgba(accent, isLight ? 0.14 : 0.18),
              rgba(tintStrong, isLight ? 0.2 : 0.3),
              clear,
          ]
        : [clear, clear, clear];

    const onAccent =
        colord(accent).contrast('#ffffff') >= 3 ? '#FFFFFF' : '#000000';
    const accentParsed = colord(accent);
    const accentSoftText = isLight
        ? accentParsed.darken(0.18).toHex()
        : accentParsed.lighten(0.12).toHex();

    const reduceAll = settings.reduceMotion;
    const motionEnabled = !reduceAll && settings.motionEffects;
    const intensityFactor = clamp01(settings.animationIntensity / 100);
    // transitionSpeed 0 = lent (x1.6), 100 = rapide (x0.35)
    const durationFactor = reduceAll
        ? 0
        : 1.6 - clamp01(settings.transitionSpeed / 100) * 1.25;

    return {
        enabled,
        scheme,
        isLight,
        supportsBlur,
        blurEnabled,
        blurIntensity,
        transparency,
        tint,
        tintStrong,
        surface: enabled ? rgba(tint, surfaceAlpha) : 'transparent',
        card: enabled ? rgba(tint, cardAlpha) : 'transparent',
        surfaceVariant: enabled
            ? rgba(tintStrong, variantAlpha)
            : 'transparent',
        overlaySurface: enabled
            ? rgba(tintStrong, overlayAlpha)
            : 'transparent',
        border: enabled ? rgba(borderBase, borderAlpha) : 'rgba(0,0,0,0)',
        borderWidth: enabled ? borderWidth : 0,
        radius,
        highlight: enabled
            ? rgba(borderBase, clamp01(borderAlpha + 0.15))
            : 'rgba(0,0,0,0)',
        sheenOpacity: enabled ? sheenOpacity : 0,
        reflectionOpacity: enabled ? reflectionOpacity : 0,
        reflectionGradient,
        accent,
        onAccent,
        accentSoftText,
        ambient,
        glow:
            enabled && reflectionLevel > 0
                ? rgba(
                      accent,
                      clamp01(
                          (0.18 + 0.25 * borderIntensity) *
                              (0.35 + 0.65 * (reflectionLevel / 0.38)),
                      ),
                  )
                : rgba(accent, 0),
        gradient: enabled
            ? [
                  rgba(highlightColor, isLight ? 0.22 : 0.12),
                  rgba(highlightColor, 0),
              ]
            : ['rgba(0,0,0,0)', 'rgba(0,0,0,0)'],
        depthShadow: enabled
            ? rgba('#000000', isLight ? 0.14 : 0.4)
            : 'rgba(0,0,0,0)',
        motion: {
            enabled: motionEnabled,
            intensityFactor,
            durationFactor,
            windowAnimations: !reduceAll && settings.windowAnimations,
            animatedReflections:
                enabled && !reduceAll && settings.animatedReflections,
            hoverGlow: enabled && !reduceAll && settings.hoverGlow,
        },
    };
}

function hiddenWhenDisabled(enabled: boolean, value: number): number {
    return enabled ? value : 0;
}

/** Applique les tokens du verre aux couleurs sémantiques résolues */
export function applyGlassColors(colors: Colors, tokens: GlassTokens): Colors {
    if (!tokens.enabled) {
        return colors;
    }
    const shadowAlpha = tokens.isLight ? 0.16 : 0.45;
    return {
        ...colors,
        surface: tokens.surface,
        card: tokens.card,
        surfaceVariant: tokens.surfaceVariant,
        overlaySurface: tokens.overlaySurface,
        border: tokens.border,
        primary: tokens.accent,
        onPrimary: tokens.onAccent,
        primarySoft: rgba(tokens.accent, tokens.isLight ? 0.14 : 0.2),
        onPrimarySoft: tokens.accentSoftText,
        shadow: rgba('#000000', shadowAlpha),
        ripple: tokens.isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)',
        coverAccent: tokens.accent,
        coverAccentStrong: tokens.accent,
        onCoverAccentStrong: tokens.onAccent,
    };
}

function sameSettings(a: LiquidGlassSettings, b: LiquidGlassSettings): boolean {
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

/** Synchronise les réglages persistés vers le rendu */
function setLiquidGlassRuntime(settings: LiquidGlassSettings): void {
    if (!sameSettings(atomStore.get(liquidGlassRuntimeAtom), settings)) {
        atomStore.set(liquidGlassRuntimeAtom, settings);
    }
}

/** Aperçu temps réel de l'éditeur ; undefined retire l'aperçu */
function setLiquidGlassPreview(
    settings: LiquidGlassSettings | undefined,
): void {
    const current = atomStore.get(liquidGlassPreviewAtom);
    if (current === settings) {
        return;
    }
    if (current && settings && sameSettings(current, settings)) {
        return;
    }
    atomStore.set(liquidGlassPreviewAtom, settings);
}

/** Réglages actifs (aperçu compris) */
function useLiquidGlassSettings(): LiquidGlassSettings {
    return useAtomValue(activeLiquidGlassSettingsAtom);
}

/** Tokens du verre actif ; le scheme de repli suit le thème classique */
function useGlassTokens(fallbackScheme: ColorScheme = 'dark'): GlassTokens {
    const settings = useLiquidGlassSettings();
    return useMemo(
        () => buildGlassTokens(settings, fallbackScheme),
        [settings, fallbackScheme],
    );
}

/** Tokens de mouvement pour les hooks d'animation globaux */
function useGlassMotion(): GlassMotion {
    const settings = useLiquidGlassSettings();
    return useMemo(() => buildGlassTokens(settings).motion, [settings]);
}

export {
    activeLiquidGlassSettingsAtom,
    liquidGlassPreviewAtom,
    liquidGlassRuntimeAtom,
    setLiquidGlassPreview,
    setLiquidGlassRuntime,
    SETTINGS_KEY,
    useGlassMotion,
    useGlassTokens,
    useLiquidGlassSettings,
};
