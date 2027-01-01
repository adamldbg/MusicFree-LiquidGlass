import {
    clampGlassSettings,
    DEFAULT_GLASS_PRESET_ID,
    GLASS_PRESETS,
    LIQUID_GLASS_LIMITS,
    LiquidGlass,
} from '.';

import type { GlassPresetId, GlassSettings } from '.';

const mockMemory = new Map<string, string>();
let mockVersion = 0;
const mockListeners = new Set<(key: string) => void>();
let mockWriteShouldFail = false;

jest.mock('@/infra/storage', () => ({
    getOrCreateMMKV: jest.fn(() => ({
        addOnValueChangedListener: (listener: (key: string) => void) => {
            mockListeners.add(listener);
            return { remove: () => mockListeners.delete(listener) };
        },
    })),
    getObject: (_store: unknown, key: string) => {
        const raw = mockMemory.get(key);
        if (raw === undefined) {
            return undefined;
        }
        try {
            return JSON.parse(raw);
        } catch {
            return undefined;
        }
    },
    setObject: (_store: unknown, key: string, value: unknown) => {
        if (mockWriteShouldFail) {
            return false;
        }
        if (value === undefined) {
            mockMemory.delete(key);
        } else {
            mockMemory.set(key, JSON.stringify(value));
        }
        mockListeners.forEach(listener => listener(key));
        return true;
    },
    getStoreVersion: () => mockVersion,
    setStoreVersion: (_store: unknown, version: number) => {
        mockVersion = version;
        mockListeners.forEach(listener => listener('$version'));
    },
}));

const PRESET_IDS = Object.keys(GLASS_PRESETS) as GlassPresetId[];

const customSettings: GlassSettings = {
    ...GLASS_PRESETS.liquidDark.settings,
    transparency: 62,
    blur: 88,
    reflection: 'intense',
    borderIntensity: 77,
    borderOpacity: 64,
    borderWidth: 3,
    cornerRadius: 28,
    glassColor: 'blue',
    customColor: '#123456',
    accentColor: '#ABCDEF',
    animationIntensity: 90,
    transitionSpeed: 80,
};

beforeEach(() => {
    mockMemory.clear();
    mockVersion = 0;
    mockListeners.clear();
    mockWriteShouldFail = false;
});

describe('LiquidGlass — état par défaut', () => {
    test('démarre sur Liquid Dark avec les réglages d’origine', () => {
        const lg = new LiquidGlass();
        const state = lg.getState();
        expect(state.selection).toEqual({
            kind: 'preset',
            id: DEFAULT_GLASS_PRESET_ID,
        });
        expect(state.settings).toEqual(GLASS_PRESETS.liquidDark.settings);
        expect(state.settings.glassEnabled).toBe(true);
        expect(state.settings.transparency).toBe(35);
        expect(state.settings.blur).toBe(55);
        expect(state.customThemes).toEqual([]);
    });

    test('expose les 7 préréglages demandés, distincts, dont Classic Adtify sans verre', () => {
        expect(PRESET_IDS).toEqual([
            'liquidDark',
            'liquidLight',
            'liquidNeon',
            'liquidMidnight',
            'liquidPurple',
            'liquidAurora',
            'classicAdtify',
        ]);
        const serialized = PRESET_IDS.map(id =>
            JSON.stringify(GLASS_PRESETS[id].settings),
        );
        expect(new Set(serialized).size).toBe(PRESET_IDS.length);
        expect(GLASS_PRESETS.classicAdtify.settings.glassEnabled).toBe(false);
        expect(GLASS_PRESETS.liquidLight.settings.lightScheme).toBe(true);
        expect(GLASS_PRESETS.liquidNeon.settings.accentColor).toBe('#22D3EE');
        expect(GLASS_PRESETS.liquidAurora.settings.glassColor).toBe('custom');
    });

    test('getState renvoie une référence stable sans changement', () => {
        const lg = new LiquidGlass();
        expect(lg.getState()).toBe(lg.getState());
    });
});

describe('LiquidGlass — préréglages et persistance', () => {
    test('chaque préréglage s’applique, se sélectionne et survit à un redémarrage', () => {
        for (const id of PRESET_IDS) {
            const lg = new LiquidGlass();
            const applied = lg.applyPreset(id);
            expect(applied.selection).toEqual({ kind: 'preset', id });
            expect(applied.settings).toEqual(GLASS_PRESETS[id].settings);

            // Nouvelle instance = redémarrage de l'app, relit le MMKV
            const restarted = new LiquidGlass();
            expect(restarted.getState().selection).toEqual({
                kind: 'preset',
                id,
            });
            expect(restarted.getState().settings).toEqual(
                GLASS_PRESETS[id].settings,
            );
        }
    });

    test('applySettings détecte le préréglage correspondant', () => {
        const lg = new LiquidGlass();
        lg.applyPreset('liquidNeon');
        lg.applyPreset('liquidLight');
        const state = lg.applySettings(GLASS_PRESETS.liquidPurple.settings);
        expect(state.selection).toEqual({
            kind: 'preset',
            id: 'liquidPurple',
        });
        expect(state.settings).toEqual(GLASS_PRESETS.liquidPurple.settings);
    });

    test('applySettings arbitraire passe en réglages personnalisés et persiste', () => {
        const lg = new LiquidGlass();
        const state = lg.applySettings(customSettings);
        expect(state.selection).toEqual({ kind: 'custom-settings' });
        expect(state.settings.borderWidth).toBe(3);
        expect(state.settings.cornerRadius).toBe(28);
        expect(new LiquidGlass().getState().settings).toEqual(customSettings);
    });

    test('un préréglage inconnu est refusé', () => {
        const lg = new LiquidGlass();
        expect(() =>
            lg.applyPreset('inconnu' as unknown as GlassPresetId),
        ).toThrow(TypeError);
    });

    test('un état stocké corrompu retombe proprement sur les défauts', () => {
        mockVersion = 1;
        mockMemory.set('state', '{pas du json');
        const lg = new LiquidGlass();
        expect(lg.getState().selection).toEqual({
            kind: 'preset',
            id: DEFAULT_GLASS_PRESET_ID,
        });
        expect(lg.getState().settings).toEqual(
            GLASS_PRESETS.liquidDark.settings,
        );
        expect(lg.getState().customThemes).toEqual([]);
    });
});

describe('LiquidGlass — valeurs limites 0 et 100', () => {
    test('clampGlassSettings borne tous les curseurs entre 0 et 100', () => {
        const zero = clampGlassSettings({
            ...customSettings,
            transparency: 0,
            blur: 0,
            reflection: 'off',
            borderIntensity: 0,
            borderOpacity: 0,
            borderWidth: 0,
            cornerRadius: 0,
            animationIntensity: 0,
            transitionSpeed: 0,
        });
        expect(zero.transparency).toBe(0);
        expect(zero.blur).toBe(0);
        expect(zero.reflection).toBe('off');
        expect(zero.borderIntensity).toBe(0);
        expect(zero.borderOpacity).toBe(0);
        expect(zero.borderWidth).toBe(0);
        expect(zero.cornerRadius).toBe(0);
        expect(zero.animationIntensity).toBe(0);
        expect(zero.transitionSpeed).toBe(0);

        const hundred = clampGlassSettings({
            ...customSettings,
            transparency: 100,
            blur: 100,
            borderIntensity: 100,
            borderOpacity: 100,
            borderWidth: 100,
            cornerRadius: 100,
            animationIntensity: 100,
            transitionSpeed: 100,
        });
        expect(hundred.transparency).toBe(100);
        expect(hundred.blur).toBe(100);
        expect(hundred.borderIntensity).toBe(100);
        expect(hundred.borderOpacity).toBe(100);
        expect(hundred.borderWidth).toBe(LIQUID_GLASS_LIMITS.borderWidthMax);
        expect(hundred.cornerRadius).toBe(LIQUID_GLASS_LIMITS.cornerRadiusMax);
        expect(hundred.animationIntensity).toBe(100);
        expect(hundred.transitionSpeed).toBe(100);
    });

    test('les valeurs hors bornes sont ramenées dans l’intervalle', () => {
        const clamped = clampGlassSettings({
            ...customSettings,
            transparency: -40,
            blur: 999,
            borderIntensity: -1,
            borderOpacity: 150,
            borderWidth: -3,
            cornerRadius: 500,
            animationIntensity: -10,
            transitionSpeed: 300,
        });
        expect(clamped.transparency).toBe(0);
        expect(clamped.blur).toBe(100);
        expect(clamped.borderIntensity).toBe(0);
        expect(clamped.borderOpacity).toBe(100);
        expect(clamped.borderWidth).toBe(0);
        expect(clamped.cornerRadius).toBe(40);
        expect(clamped.animationIntensity).toBe(0);
        expect(clamped.transitionSpeed).toBe(100);
    });

    test('les types invalides et couleurs invalides retombent sur les défauts', () => {
        const clamped = clampGlassSettings({
            ...customSettings,
            intensity: 'xxl',
            reflection: 'miroir',
            glassColor: 'rose',
            customColor: 'rouge',
            accentColor: '#12',
            borderWidth: '3',
            reduceMotion: 'oui',
        });
        expect(clamped.intensity).toBe('medium');
        expect(clamped.reflection).toBe('medium');
        expect(clamped.glassColor).toBe('black');
        expect(clamped.customColor).toBe('#0B0B0D');
        expect(clamped.accentColor).toBe('#FA6326');
        expect(clamped.borderWidth).toBe(1);
        expect(clamped.reduceMotion).toBe(false);
    });

    test('applySettings borne aussi les valeurs reçues de l’éditeur', () => {
        const lg = new LiquidGlass();
        const state = lg.applySettings({
            ...customSettings,
            transparency: 100,
            blur: 0,
            cornerRadius: 0,
            borderOpacity: 100,
        });
        expect(state.settings.transparency).toBe(100);
        expect(state.settings.blur).toBe(0);
        expect(state.settings.cornerRadius).toBe(0);
        expect(state.settings.borderOpacity).toBe(100);
        expect(new LiquidGlass().getState().settings.transparency).toBe(100);
    });
});

describe('LiquidGlass — thèmes personnalisés', () => {
    test('créer un thème personnalisé l’enregistre, l’applique et le persiste', () => {
        const lg = new LiquidGlass();
        const theme = lg.saveCustomTheme('Mon verre bleu', customSettings);
        expect(theme.name).toBe('Mon verre bleu');
        expect(theme.settings).toEqual(customSettings);

        const state = lg.getState();
        expect(state.customThemes).toHaveLength(1);
        expect(state.customThemes[0]!.id).toBe(theme.id);
        expect(state.selection).toEqual({ kind: 'custom', id: theme.id });
        expect(state.settings).toEqual(customSettings);

        const restarted = new LiquidGlass();
        expect(restarted.getState().customThemes).toHaveLength(1);
        expect(restarted.getState().customThemes[0]!.name).toBe(
            'Mon verre bleu',
        );
        expect(restarted.getState().selection).toEqual({
            kind: 'custom',
            id: theme.id,
        });
    });

    test('appliquer un thème personnalisé après un préréglage le restaure', () => {
        const lg = new LiquidGlass();
        const theme = lg.saveCustomTheme('Bleu', customSettings);
        lg.applyPreset('liquidNeon');
        expect(lg.getState().selection).toEqual({
            kind: 'preset',
            id: 'liquidNeon',
        });
        const restored = lg.applyCustomTheme(theme.id);
        expect(restored.selection).toEqual({ kind: 'custom', id: theme.id });
        expect(restored.settings).toEqual(customSettings);
    });

    test('un thème personnalisé créé avec les réglages d’un préréglage reste sélectionnable', () => {
        const lg = new LiquidGlass();
        const theme = lg.saveCustomTheme(
            'Copie Purple',
            GLASS_PRESETS.liquidPurple.settings,
        );
        expect(lg.getState().selection).toEqual({
            kind: 'custom',
            id: theme.id,
        });
        expect(lg.getState().settings).toEqual(
            GLASS_PRESETS.liquidPurple.settings,
        );
    });

    test('renommer un thème personnalisé met à jour le nom et persiste', () => {
        const lg = new LiquidGlass();
        const theme = lg.saveCustomTheme('Ancien nom', customSettings);
        lg.renameCustomTheme(theme.id, 'Nouveau nom');
        expect(lg.getState().customThemes[0]!.name).toBe('Nouveau nom');
        expect(new LiquidGlass().getState().customThemes[0]!.name).toBe(
            'Nouveau nom',
        );
        expect(lg.getState().settings).toEqual(customSettings);
        expect(lg.getState().selection).toEqual({
            kind: 'custom',
            id: theme.id,
        });
    });

    test('refuse un nom vide, trop long ou un thème inconnu', () => {
        const lg = new LiquidGlass();
        expect(() => lg.saveCustomTheme('   ', customSettings)).toThrow(
            RangeError,
        );
        expect(() =>
            lg.saveCustomTheme(
                'x'.repeat(LIQUID_GLASS_LIMITS.nameMaxLength + 1),
                customSettings,
            ),
        ).toThrow(RangeError);
        const theme = lg.saveCustomTheme('Valide', customSettings);
        expect(() => lg.renameCustomTheme(theme.id, '')).toThrow(RangeError);
        expect(() => lg.renameCustomTheme('absent', 'Nom')).toThrow(TypeError);
        expect(() => lg.applyCustomTheme('absent')).toThrow(TypeError);
        expect(() => lg.deleteCustomTheme('absent')).toThrow(TypeError);
        expect(lg.getState().customThemes).toHaveLength(1);
    });

    test('supprimer le thème actif revient à Liquid Dark et conserve les autres', () => {
        const lg = new LiquidGlass();
        const first = lg.saveCustomTheme('Premier', customSettings);
        const second = lg.saveCustomTheme('Deuxième', {
            ...customSettings,
            transparency: 12,
        });
        lg.applyCustomTheme(first.id);
        lg.deleteCustomTheme(second.id);
        expect(lg.getState().customThemes.map(t => t.name)).toEqual([
            'Premier',
        ]);
        expect(lg.getState().selection).toEqual({
            kind: 'custom',
            id: first.id,
        });

        lg.deleteCustomTheme(first.id);
        const state = lg.getState();
        expect(state.customThemes).toEqual([]);
        expect(state.selection).toEqual({
            kind: 'preset',
            id: DEFAULT_GLASS_PRESET_ID,
        });
        expect(state.settings).toEqual(GLASS_PRESETS.liquidDark.settings);
        expect(new LiquidGlass().getState().customThemes).toEqual([]);
    });

    test('supprimer un thème non actif ne change pas le thème courant', () => {
        const lg = new LiquidGlass();
        const active = lg.saveCustomTheme('Actif', customSettings);
        const other = lg.saveCustomTheme('Autre', {
            ...customSettings,
            blur: 10,
        });
        lg.applyCustomTheme(active.id);
        lg.deleteCustomTheme(other.id);
        expect(lg.getState().selection).toEqual({
            kind: 'custom',
            id: active.id,
        });
        expect(lg.getState().settings).toEqual(customSettings);
        expect(lg.getState().customThemes).toHaveLength(1);
    });

    test('respecte la limite du nombre de thèmes personnalisés', () => {
        const lg = new LiquidGlass();
        for (let i = 0; i < LIQUID_GLASS_LIMITS.maxCustomThemes; i += 1) {
            lg.saveCustomTheme(`Thème ${i}`, {
                ...customSettings,
                transparency: i,
            });
        }
        expect(lg.getState().customThemes).toHaveLength(
            LIQUID_GLASS_LIMITS.maxCustomThemes,
        );
        expect(() => lg.saveCustomTheme('Trop', customSettings)).toThrow(
            RangeError,
        );
    });
});

describe('LiquidGlass — réinitialisation et retour au thème d’origine', () => {
    test('resetToDefault revient à Liquid Dark sans supprimer les thèmes personnalisés', () => {
        const lg = new LiquidGlass();
        const theme = lg.saveCustomTheme('Perso', customSettings);
        lg.applyPreset('liquidAurora');
        lg.resetToDefault();
        const state = lg.getState();
        expect(state.selection).toEqual({
            kind: 'preset',
            id: DEFAULT_GLASS_PRESET_ID,
        });
        expect(state.settings).toEqual(GLASS_PRESETS.liquidDark.settings);
        expect(state.customThemes.map(item => item.id)).toEqual([theme.id]);
        expect(new LiquidGlass().getState().settings).toEqual(
            GLASS_PRESETS.liquidDark.settings,
        );
    });

    test('restoreOriginal revient à Classic Adtify sans verre et persiste', () => {
        const lg = new LiquidGlass();
        lg.applyPreset('liquidNeon');
        lg.restoreOriginal();
        const state = lg.getState();
        expect(state.selection).toEqual({
            kind: 'preset',
            id: 'classicAdtify',
        });
        expect(state.settings.glassEnabled).toBe(false);
        expect(state.settings).toEqual(GLASS_PRESETS.classicAdtify.settings);
        expect(new LiquidGlass().getState().selection).toEqual({
            kind: 'preset',
            id: 'classicAdtify',
        });
    });
});

describe('LiquidGlass — abonnements et erreurs d’écriture', () => {
    test('notifie les abonnés à chaque changement et se désabonne', () => {
        const lg = new LiquidGlass();
        const listener = jest.fn();
        const unsubscribe = lg.subscribe(listener);
        lg.applyPreset('liquidNeon');
        expect(listener).toHaveBeenCalledTimes(1);
        lg.applyPreset('liquidNeon');
        expect(listener).toHaveBeenCalledTimes(1);
        unsubscribe();
        lg.applyPreset('liquidPurple');
        expect(listener).toHaveBeenCalledTimes(1);
    });

    test('une écriture MMKV en échec lève une erreur claire', () => {
        const lg = new LiquidGlass();
        mockWriteShouldFail = true;
        expect(() => lg.applyPreset('liquidNeon')).toThrow(
            /enregistrer les préférences Liquid Glass/i,
        );
        expect(lg.getState().selection).toEqual({
            kind: 'preset',
            id: DEFAULT_GLASS_PRESET_ID,
        });
    });

    test('un état stocké avec thèmes invalides ne garde que les entrées valides', () => {
        mockVersion = 1;
        mockMemory.set(
            'state',
            JSON.stringify({
                settings: { ...customSettings, transparency: 999 },
                selection: { kind: 'custom', id: 'disparu' },
                customThemes: [
                    null,
                    { id: '', name: 'Sans id', settings: customSettings },
                    {
                        id: 'ok',
                        name: 'Valide',
                        settings: { ...customSettings, blur: -5 },
                        createdAt: 1,
                        updatedAt: 2,
                    },
                    { id: 'ok', name: 'Doublon', settings: customSettings },
                ],
            }),
        );
        const state = new LiquidGlass().getState();
        expect(state.customThemes).toHaveLength(1);
        expect(state.customThemes[0]!.name).toBe('Valide');
        expect(state.customThemes[0]!.settings.blur).toBe(0);
        // Sélection orpheline → réglages détectés comme personnalisés
        expect(state.settings.transparency).toBe(100);
        expect(state.selection).toEqual({ kind: 'custom-settings' });
    });
});

describe('LiquidGlass — transfert sauvegarde/restauration', () => {
    test('snapshot puis restaurer en overwrite remplace réglages et thèmes', () => {
        const source = new LiquidGlass();
        source.applyPreset('liquidNeon');
        const theme = source.saveCustomTheme('Perso source', customSettings);
        const snapshot = source.snapshotLiquidGlass();
        expect(snapshot.customThemes).toHaveLength(1);
        expect(snapshot.selection).toEqual({ kind: 'custom', id: theme.id });

        const target = new LiquidGlass();
        target.applyPreset('liquidLight');
        target.saveCustomTheme('Ancien', GLASS_PRESETS.liquidPurple.settings);
        const counts = target.restoreLiquidGlass(snapshot, 'overwrite');

        expect(counts).toEqual({
            settingsApplied: true,
            themesAdded: 1,
            themesSkipped: 0,
            themesRemoved: 2,
        });
        const state = target.getState();
        expect(state.settings).toEqual(customSettings);
        expect(state.selection).toEqual({ kind: 'custom', id: theme.id });
        expect(state.customThemes.map(item => item.name)).toEqual([
            'Perso source',
        ]);
    });

    test('append ajoute les thèmes absents, ignore les doublons et applique les réglages', () => {
        const target = new LiquidGlass();
        const own = target.saveCustomTheme('Existant', customSettings);
        const snapshot = target.snapshotLiquidGlass();
        const newTheme = {
            ...snapshot.customThemes[0]!,
            id: 'nouveau',
            name: 'Nouveau',
            settings: { ...customSettings, blur: 12 },
        };
        const incoming = {
            settings: { ...customSettings, transparency: 5 },
            selection: { kind: 'preset' as const, id: 'liquidDark' as const },
            customThemes: [snapshot.customThemes[0]!, newTheme],
        };

        const counts = target.restoreLiquidGlass(incoming, 'append');

        expect(counts).toEqual({
            settingsApplied: true,
            themesAdded: 1,
            themesSkipped: 1,
            themesRemoved: 0,
        });
        const state = target.getState();
        expect(state.customThemes.map(item => item.id)).toEqual([
            own.id,
            'nouveau',
        ]);
        expect(state.settings.transparency).toBe(5);
        expect(state.selection).toEqual({ kind: 'preset', id: 'liquidDark' });
    });

    test('restauration de données invalides : bornes appliquées et thèmes invalides ignorés', () => {
        const lg = new LiquidGlass();
        const counts = lg.restoreLiquidGlass(
            {
                settings: { ...customSettings, transparency: 500, blur: -20 },
                selection: { kind: 'custom', id: 'inconnu' },
                customThemes: [
                    null as never,
                    {
                        id: 'x',
                        name: '   ',
                        settings: customSettings,
                        createdAt: 1,
                        updatedAt: 1,
                    },
                    {
                        id: 'y',
                        name: 'Valide',
                        settings: {
                            ...customSettings,
                            transparency: 500,
                            blur: -20,
                        },
                        createdAt: 1,
                        updatedAt: 1,
                    },
                ],
            },
            'overwrite',
        );
        expect(counts.themesAdded).toBe(1);
        const state = lg.getState();
        expect(state.settings.transparency).toBe(100);
        expect(state.settings.blur).toBe(0);
        expect(state.customThemes.map(item => item.id)).toEqual(['y']);
        expect(state.selection).toEqual({ kind: 'custom', id: 'y' });
    });
});
