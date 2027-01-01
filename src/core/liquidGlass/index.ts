import { v4 as uuidv4 } from 'uuid';

import {
    getObject,
    getOrCreateMMKV,
    getStoreVersion,
    setObject,
    setStoreVersion,
} from '@/infra/storage';

import {
    DEFAULT_GLASS_PRESET_ID,
    findMatchingPreset,
    GLASS_PRESETS,
    LIQUID_GLASS_LIMITS,
    sameGlassSettings,
} from './presets';

import type {
    CustomGlassTheme,
    GlassColorId,
    GlassIntensity,
    GlassPresetId,
    GlassReflection,
    GlassSelection,
    GlassSettings,
    ILiquidGlass,
    LiquidGlassState,
} from './types';

const liquidGlassStore = getOrCreateMMKV('App.liquidGlass');
const STATE_KEY = 'state';
const STORAGE_VERSION = 1;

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
const PRESET_IDS = Object.keys(GLASS_PRESETS) as GlassPresetId[];
const HEX_COLOR = /^#[0-9A-F]{6}$/i;

/** État d'usine : Liquid Dark */
const DEFAULT_SETTINGS: GlassSettings =
    GLASS_PRESETS[DEFAULT_GLASS_PRESET_ID].settings;
const DEFAULT_STATE: LiquidGlassState = Object.freeze({
    settings: DEFAULT_SETTINGS,
    selection: Object.freeze({
        kind: 'preset' as const,
        id: DEFAULT_GLASS_PRESET_ID,
    }),
    customThemes: Object.freeze([]),
});

let stateCache: LiquidGlassState | null = null;
let cacheInvalidationSubscribed = false;

function subscribeCacheInvalidation(): void {
    if (cacheInvalidationSubscribed) {
        return;
    }
    cacheInvalidationSubscribed = true;
    liquidGlassStore.addOnValueChangedListener(() => {
        stateCache = null;
    });
}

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
 * Normalise des réglages venus du stockage ou de l'éditeur :
 * valeurs hors bornes ramenées dans l'intervalle, types invalides remplacés par le défaut.
 */
export function clampGlassSettings(
    value: unknown,
    fallback: GlassSettings = DEFAULT_SETTINGS,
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

function normalizeThemeName(value: unknown): string {
    if (typeof value !== 'string') {
        return '';
    }
    return [...value.trim()]
        .slice(0, LIQUID_GLASS_LIMITS.nameMaxLength)
        .join('');
}

function requireThemeName(name: string): string {
    if (typeof name !== 'string') {
        throw new TypeError('Nom de thème invalide');
    }
    const trimmed = name.trim();
    const length = [...trimmed].length;
    if (length === 0) {
        throw new RangeError('Le nom du thème ne peut pas être vide');
    }
    if (length > LIQUID_GLASS_LIMITS.nameMaxLength) {
        throw new RangeError(
            `Le nom du thème doit contenir au plus ${LIQUID_GLASS_LIMITS.nameMaxLength} caractères`,
        );
    }
    return trimmed;
}

function normalizeCustomTheme(value: unknown): CustomGlassTheme | null {
    if (!isRecord(value) || typeof value.id !== 'string' || value.id === '') {
        return null;
    }
    const name = normalizeThemeName(value.name);
    if (name === '') {
        return null;
    }
    const settings = clampGlassSettings(value.settings);
    const createdAt =
        typeof value.createdAt === 'number' && Number.isFinite(value.createdAt)
            ? value.createdAt
            : Date.now();
    const updatedAt =
        typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt)
            ? value.updatedAt
            : createdAt;
    return {
        id: value.id,
        name,
        settings,
        createdAt,
        updatedAt,
    };
}

function normalizeCustomThemes(value: unknown): readonly CustomGlassTheme[] {
    if (!Array.isArray(value)) {
        return [];
    }
    const themes: CustomGlassTheme[] = [];
    const seen = new Set<string>();
    for (const item of value) {
        const theme = normalizeCustomTheme(item);
        if (
            !theme ||
            seen.has(theme.id) ||
            themes.length >= LIQUID_GLASS_LIMITS.maxCustomThemes
        ) {
            continue;
        }
        seen.add(theme.id);
        themes.push(theme);
    }
    return themes;
}

function resolveSelection(
    value: unknown,
    settings: GlassSettings,
    themes: readonly CustomGlassTheme[],
): GlassSelection {
    if (isRecord(value)) {
        if (value.kind === 'preset' && isOneOf(PRESET_IDS, value.id)) {
            return { kind: 'preset', id: value.id };
        }
        if (
            value.kind === 'custom' &&
            typeof value.id === 'string' &&
            themes.some(theme => theme.id === value.id)
        ) {
            return { kind: 'custom', id: value.id };
        }
        if (value.kind === 'custom-settings') {
            return { kind: 'custom-settings' };
        }
    }
    return detectSelection(settings, themes);
}

function detectSelection(
    settings: GlassSettings,
    themes: readonly CustomGlassTheme[],
): GlassSelection {
    const presetId = findMatchingPreset(settings);
    if (presetId) {
        return { kind: 'preset', id: presetId };
    }
    const custom = themes.find(theme =>
        sameGlassSettings(settings, theme.settings),
    );
    if (custom) {
        return { kind: 'custom', id: custom.id };
    }
    return { kind: 'custom-settings' };
}

function freezeState(
    settings: GlassSettings,
    selection: GlassSelection,
    customThemes: readonly CustomGlassTheme[],
): LiquidGlassState {
    return Object.freeze({
        settings: Object.freeze({ ...settings }),
        selection: Object.freeze({ ...selection }),
        customThemes: Object.freeze(
            customThemes.map(theme =>
                Object.freeze({
                    ...theme,
                    settings: Object.freeze({ ...theme.settings }),
                }),
            ),
        ),
    });
}

function parseStoredState(): LiquidGlassState {
    if (getStoreVersion(liquidGlassStore) !== STORAGE_VERSION) {
        return DEFAULT_STATE;
    }
    const stored = getObject<unknown>(liquidGlassStore, STATE_KEY);
    if (!isRecord(stored)) {
        return DEFAULT_STATE;
    }
    const settings = clampGlassSettings(stored.settings);
    const customThemes = normalizeCustomThemes(stored.customThemes);
    return freezeState(
        settings,
        resolveSelection(stored.selection, settings, customThemes),
        customThemes,
    );
}

/** Lit l'état complet ; référence stable tant que rien n'a changé */
function readState(): LiquidGlassState {
    subscribeCacheInvalidation();
    if (stateCache) {
        return stateCache;
    }
    stateCache = parseStoredState();
    return stateCache;
}

/** Implémentation persistante (MMKV) du thème Liquid Glass */
export class LiquidGlass implements ILiquidGlass {
    constructor() {
        stateCache = null;
        if (getStoreVersion(liquidGlassStore) === 0) {
            setStoreVersion(liquidGlassStore, STORAGE_VERSION);
        }
    }

    getState(): LiquidGlassState {
        return readState();
    }

    subscribe(listener: () => void): () => void {
        const subscription = liquidGlassStore.addOnValueChangedListener(() => {
            listener();
        });
        return () => subscription.remove();
    }

    applySettings(settings: GlassSettings): LiquidGlassState {
        const normalized = clampGlassSettings(settings);
        const current = readState();
        const selection = detectSelection(normalized, current.customThemes);
        if (
            sameGlassSettings(current.settings, normalized) &&
            current.selection.kind === selection.kind &&
            (selection.kind === 'custom-settings' ||
                ('id' in current.selection &&
                    'id' in selection &&
                    current.selection.id === selection.id))
        ) {
            return current;
        }
        return this.#commit(normalized, selection, current.customThemes);
    }

    applyPreset(id: GlassPresetId): LiquidGlassState {
        const preset = GLASS_PRESETS[id];
        if (!preset) {
            throw new TypeError(
                `Préréglage Liquid Glass inconnu : ${String(id)}`,
            );
        }
        const current = readState();
        if (
            current.selection.kind === 'preset' &&
            current.selection.id === id &&
            sameGlassSettings(current.settings, preset.settings)
        ) {
            return current;
        }
        return this.#commit(
            preset.settings,
            { kind: 'preset', id },
            current.customThemes,
        );
    }

    applyCustomTheme(id: string): LiquidGlassState {
        const current = readState();
        const theme = current.customThemes.find(item => item.id === id);
        if (!theme) {
            throw new TypeError(`Thème Liquid Glass inconnu : ${String(id)}`);
        }
        if (
            current.selection.kind === 'custom' &&
            current.selection.id === id &&
            sameGlassSettings(current.settings, theme.settings)
        ) {
            return current;
        }
        return this.#commit(
            theme.settings,
            { kind: 'custom', id },
            current.customThemes,
        );
    }

    saveCustomTheme(name: string, settings: GlassSettings): CustomGlassTheme {
        const themeName = requireThemeName(name);
        const current = readState();
        if (
            current.customThemes.length >= LIQUID_GLASS_LIMITS.maxCustomThemes
        ) {
            throw new RangeError(
                `Vous pouvez créer au maximum ${LIQUID_GLASS_LIMITS.maxCustomThemes} thèmes`,
            );
        }
        const normalized = clampGlassSettings(settings);
        // Un thème enregistré avec le verre désactivé n'a pas de sens : on garde le mode classique tel quel
        const now = Date.now();
        const theme: CustomGlassTheme = {
            id: uuidv4(),
            name: themeName,
            settings: normalized,
            createdAt: now,
            updatedAt: now,
        };
        const themes = [...current.customThemes, theme];
        this.#commit(normalized, { kind: 'custom', id: theme.id }, themes);
        return theme;
    }

    renameCustomTheme(id: string, name: string): void {
        const themeName = requireThemeName(name);
        const current = readState();
        const target = current.customThemes.find(item => item.id === id);
        if (!target) {
            throw new TypeError(`Thème Liquid Glass inconnu : ${String(id)}`);
        }
        if (target.name === themeName) {
            return;
        }
        const themes = current.customThemes.map(item =>
            item.id === id
                ? { ...item, name: themeName, updatedAt: Date.now() }
                : item,
        );
        this.#commit(current.settings, current.selection, themes);
    }

    deleteCustomTheme(id: string): void {
        const current = readState();
        if (!current.customThemes.some(item => item.id === id)) {
            throw new TypeError(`Thème Liquid Glass inconnu : ${String(id)}`);
        }
        const themes = current.customThemes.filter(item => item.id !== id);
        const wasActive =
            current.selection.kind === 'custom' && current.selection.id === id;
        if (wasActive) {
            const fallback = GLASS_PRESETS[DEFAULT_GLASS_PRESET_ID].settings;
            this.#commit(
                fallback,
                { kind: 'preset', id: DEFAULT_GLASS_PRESET_ID },
                themes,
            );
            return;
        }
        this.#commit(current.settings, current.selection, themes);
    }

    resetToDefault(): LiquidGlassState {
        return this.applyPreset(DEFAULT_GLASS_PRESET_ID);
    }

    restoreOriginal(): LiquidGlassState {
        return this.applyPreset('classicAdtify');
    }

    #commit(
        settings: GlassSettings,
        selection: GlassSelection,
        customThemes: readonly CustomGlassTheme[],
    ): LiquidGlassState {
        const snapshot = freezeState(settings, selection, customThemes);
        const stored = {
            settings: { ...snapshot.settings },
            selection: { ...snapshot.selection },
            customThemes: snapshot.customThemes.map(theme => ({
                ...theme,
                settings: { ...theme.settings },
            })),
        };
        if (!setObject(liquidGlassStore, STATE_KEY, stored)) {
            throw new Error(
                'Impossible d’enregistrer les préférences Liquid Glass',
            );
        }
        stateCache = snapshot;
        return snapshot;
    }
}

/** Liaison live : fournie par app/container au démarrage */
let liquidGlass: ILiquidGlass;

/** Réservé à app/container */
function provideLiquidGlass(instance: ILiquidGlass): void {
    liquidGlass = instance;
}

export { liquidGlass, provideLiquidGlass };
export {
    DEFAULT_GLASS_PRESET_ID,
    GLASS_COLOR_HEX,
    GLASS_INTENSITY_VALUES,
    GLASS_PRESETS,
    LIQUID_GLASS_LIMITS,
    applyGlassIntensity,
    findMatchingPreset,
    sameGlassSettings,
} from './presets';
export type {
    CustomGlassTheme,
    GlassColorId,
    GlassIntensity,
    GlassPresetId,
    GlassReflection,
    GlassSelection,
    GlassSettings,
    ILiquidGlass,
    LiquidGlassState,
} from './types';
