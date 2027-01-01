import { useNavigation } from '@react-navigation/native';
import {
    useCallback,
    useEffect,
    useMemo,
    useState,
    useSyncExternalStore,
    type ReactNode,
} from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { GlassDecor, GlassSurface } from '@/components/ui/GlassSurface';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Slider } from '@/components/ui/Slider';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import {
    applyGlassIntensity,
    clampGlassSettings,
    findMatchingPreset,
    GLASS_COLOR_HEX,
    GLASS_PRESETS,
    liquidGlass,
    LIQUID_GLASS_LIMITS,
    sameGlassSettings,
} from '@/core/liquidGlass';
import {
    buildGlassTokens,
    radius,
    setLiquidGlassPreview,
    space,
    useColors,
    useGlassTokens,
    type GlassTokens,
} from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT, type PlainKey } from '@/i18n';
import { showConfirmDialog } from '@/widgets/overlays/ConfirmDialog';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';

import { GlassLivePreview } from './components/GlassLivePreview';
import { COLOR_OPTIONS, hueToHex, rgbToHue } from './lib/colors';

import type {
    CustomGlassTheme,
    GlassColorId,
    GlassIntensity,
    GlassPresetId,
    GlassReflection,
    GlassSettings,
} from '@/core/liquidGlass';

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
const PRESET_IDS = Object.keys(GLASS_PRESETS) as GlassPresetId[];

function subscribe(onChange: () => void): () => void {
    return liquidGlass.subscribe(onChange);
}
function getSnapshot() {
    return liquidGlass.getState();
}

/**
 * Éditeur Liquid Glass : aperçu temps réel (brouillon projeté par
 * setLiquidGlassPreview), réglages fins, préréglages, thèmes personnalisés.
 * « Appliquer » persiste ; « Annuler » retire l'aperçu ; les réglages persistés
 * sont écrits immédiatement dans MMKV, donc conservés après redémarrage.
 */
function LiquidGlassScreen() {
    const t = useT();
    const colors = useColors();
    const tokens = useGlassTokens();
    const navigation = useNavigation();
    const back = useBackAction();
    const column = useContentColumn('reading');
    const state = useSyncExternalStore(subscribe, getSnapshot);
    const [draft, setDraft] = useState<GlassSettings>(state.settings);

    // Projette le brouillon dans le rendu global : tout l'écran (et l'aperçu) suit en direct
    useEffect(() => {
        setLiquidGlassPreview(draft);
    }, [draft]);
    useEffect(
        () => () => {
            setLiquidGlassPreview(undefined);
        },
        [],
    );

    const updateField = useCallback((patch: Partial<GlassSettings>) => {
        setDraft(prev => {
            const next: GlassSettings = {
                ...prev,
                ...patch,
                glassEnabled:
                    patch.glassEnabled !== undefined
                        ? patch.glassEnabled
                        : true,
                intensity:
                    patch.intensity !== undefined ? patch.intensity : 'custom',
            };
            return clampGlassSettings(next, prev);
        });
    }, []);

    const selectIntensity = useCallback((level: GlassIntensity) => {
        setDraft(prev =>
            clampGlassSettings(
                applyGlassIntensity({ ...prev, glassEnabled: true }, level),
                prev,
            ),
        );
    }, []);

    const selectPreset = useCallback((id: GlassPresetId) => {
        setDraft(clampGlassSettings(GLASS_PRESETS[id].settings));
    }, []);

    const apply = useCallback(() => {
        try {
            const next = liquidGlass.applySettings(draft);
            setDraft(next.settings);
            setLiquidGlassPreview(undefined);
            showToast(t('liquidGlass.actions.applySuccess'), {
                type: 'success',
            });
        } catch {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        }
    }, [draft, t]);

    const cancel = useCallback(() => {
        setLiquidGlassPreview(undefined);
        navigation.goBack();
    }, [navigation]);

    const reset = useCallback(() => {
        try {
            const next = liquidGlass.resetToDefault();
            setDraft(next.settings);
            setLiquidGlassPreview(undefined);
            showToast(t('liquidGlass.actions.resetSuccess'), {
                type: 'success',
            });
        } catch {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        }
    }, [t]);

    const restoreOriginal = useCallback(() => {
        try {
            const next = liquidGlass.restoreOriginal();
            setDraft(next.settings);
            setLiquidGlassPreview(undefined);
            showToast(t('liquidGlass.actions.originalSuccess'), {
                type: 'success',
            });
        } catch {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        }
    }, [t]);

    const saveCustom = useCallback(() => {
        showTextPromptPanel<string>({
            title: t('liquidGlass.custom.saveTitle'),
            placeholder: t('liquidGlass.custom.namePlaceholder'),
            defaultValue: t('liquidGlass.custom.defaultName'),
            selectTextOnFocus: true,
            maxLength: LIQUID_GLASS_LIMITS.nameMaxLength,
            onSubmit: async raw => {
                const name = raw.trim();
                if (name === '') {
                    showToast(t('liquidGlass.custom.nameRequired'), {
                        type: 'error',
                    });
                    return { ok: false };
                }
                try {
                    const theme = liquidGlass.saveCustomTheme(name, draft);
                    setDraft(theme.settings);
                    setLiquidGlassPreview(undefined);
                    showToast(
                        t('liquidGlass.custom.saved', { name: theme.name }),
                        { type: 'success' },
                    );
                    return { ok: true, result: theme.name };
                } catch (error) {
                    const limit =
                        error instanceof RangeError &&
                        error.message.includes('maximum');
                    showToast(
                        limit
                            ? t('liquidGlass.custom.limitReached', {
                                  count: LIQUID_GLASS_LIMITS.maxCustomThemes,
                              })
                            : t('feedback.operationFailed'),
                        { type: 'error' },
                    );
                    return { ok: false };
                }
            },
        });
    }, [draft, t]);

    const applyCustom = useCallback(
        (theme: CustomGlassTheme) => {
            try {
                const next = liquidGlass.applyCustomTheme(theme.id);
                setDraft(next.settings);
                setLiquidGlassPreview(undefined);
                showToast(
                    t('liquidGlass.custom.applied', { name: theme.name }),
                    { type: 'success' },
                );
            } catch {
                showToast(t('feedback.operationFailed'), { type: 'error' });
            }
        },
        [t],
    );

    const renameCustom = useCallback(
        (theme: CustomGlassTheme) => {
            showTextPromptPanel<string>({
                title: t('liquidGlass.custom.renameTitle'),
                placeholder: t('liquidGlass.custom.namePlaceholder'),
                defaultValue: theme.name,
                selectTextOnFocus: true,
                maxLength: LIQUID_GLASS_LIMITS.nameMaxLength,
                onSubmit: async raw => {
                    const name = raw.trim();
                    if (name === '') {
                        showToast(t('liquidGlass.custom.nameRequired'), {
                            type: 'error',
                        });
                        return { ok: false };
                    }
                    try {
                        liquidGlass.renameCustomTheme(theme.id, name);
                        showToast(t('liquidGlass.custom.renamed'), {
                            type: 'success',
                        });
                        return { ok: true, result: name };
                    } catch {
                        showToast(t('feedback.operationFailed'), {
                            type: 'error',
                        });
                        return { ok: false };
                    }
                },
            });
        },
        [t],
    );

    const deleteCustom = useCallback(
        async (theme: CustomGlassTheme) => {
            const ok = await showConfirmDialog({
                title: t('liquidGlass.custom.delete'),
                message: t('liquidGlass.custom.deleteConfirm', {
                    name: theme.name,
                }),
                danger: true,
                confirmText: t('common.delete'),
            });
            if (!ok) {
                return;
            }
            try {
                liquidGlass.deleteCustomTheme(theme.id);
                const next = liquidGlass.getState();
                setDraft(next.settings);
                setLiquidGlassPreview(undefined);
                showToast(t('liquidGlass.custom.deleted'), {
                    type: 'success',
                });
            } catch {
                showToast(t('feedback.operationFailed'), { type: 'error' });
            }
        },
        [t],
    );

    const matchingPreset = useMemo(() => findMatchingPreset(draft), [draft]);
    const matchingCustom = useMemo(
        () =>
            state.customThemes.find(theme =>
                sameGlassSettings(theme.settings, draft),
            ),
        [draft, state.customThemes],
    );
    const statusText = useMemo(() => {
        if (!draft.glassEnabled) {
            return t('liquidGlass.status.previewClassic');
        }
        if (matchingPreset) {
            return t('liquidGlass.status.previewPreset', {
                name: t(GLASS_PRESETS[matchingPreset].labelKey as PlainKey),
            });
        }
        if (matchingCustom) {
            return t('liquidGlass.status.previewCustom', {
                name: matchingCustom.name,
            });
        }
        return t('liquidGlass.status.previewCustomSettings');
    }, [draft.glassEnabled, matchingPreset, matchingCustom, t]);

    const hue = useMemo(() => rgbToHue(draft.customColor), [draft.customColor]);
    const borderWidthValue = `${draft.borderWidth} dp`;
    const radiusValue = `${draft.cornerRadius} dp`;

    return (
        <Screen edges={['bottom']}>
            <AppBar
                title={t('liquidGlass.title')}
                leading={back}
                contentWidth="reading"
            />
            <ScrollView
                style={styles.flex}
                contentContainerStyle={[
                    styles.content,
                    column,
                    { paddingBottom: space.xl },
                ]}
                keyboardShouldPersistTaps="handled"
            >
                <Text size="sm" color="textSecondary">
                    {t('liquidGlass.subtitle')}
                </Text>
                <Text
                    size="xs"
                    weight="medium"
                    color={draft.glassEnabled ? 'primary' : 'textSecondary'}
                    accessibilityLiveRegion="polite"
                >
                    {statusText}
                </Text>

                <GlassSurface
                    variant="card"
                    animatedShimmer
                    style={styles.previewCard}
                >
                    <Text size="md" weight="bold">
                        {t('liquidGlass.preview.title')}
                    </Text>
                    <GlassLivePreview settings={draft} />
                </GlassSurface>

                <Section title={t('liquidGlass.sections.presets')}>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.presetRow}
                    >
                        {PRESET_IDS.map(id => (
                            <PresetCard
                                key={id}
                                id={id}
                                selected={
                                    matchingPreset === id &&
                                    !(
                                        id === 'classicAdtify' &&
                                        draft.glassEnabled
                                    )
                                }
                                onPress={() => selectPreset(id)}
                            />
                        ))}
                    </ScrollView>
                    <Button
                        variant="outline"
                        tone="neutral"
                        size="sm"
                        icon="refresh-cw"
                        onPress={restoreOriginal}
                    >
                        {t('liquidGlass.actions.restoreOriginal')}
                    </Button>
                </Section>

                <Section
                    title={t('liquidGlass.sections.glass')}
                    hint={t('liquidGlass.intensity.hint')}
                >
                    <Segmented
                        options={INTENSITIES.map(level => ({
                            value: level,
                            label: t(`liquidGlass.intensity.${level}`),
                        }))}
                        value={draft.intensity}
                        onChange={selectIntensity}
                    />
                    <SliderField
                        label={t('liquidGlass.transparency.label')}
                        hint={t('liquidGlass.transparency.hint')}
                        value={draft.transparency}
                        valueText={`${draft.transparency} %`}
                        onChange={value => updateField({ transparency: value })}
                    />
                    <SliderField
                        label={t('liquidGlass.blur.label')}
                        hint={t('liquidGlass.blur.hint')}
                        value={draft.blur}
                        valueText={`${draft.blur} %`}
                        onChange={value => updateField({ blur: value })}
                    />
                    <FieldLabel label={t('liquidGlass.reflection.label')} />
                    <Segmented
                        options={REFLECTIONS.map(level => ({
                            value: level,
                            label: t(`liquidGlass.reflection.${level}`),
                        }))}
                        value={draft.reflection}
                        onChange={value => updateField({ reflection: value })}
                    />
                </Section>

                <Section title={t('liquidGlass.sections.borders')}>
                    <SliderField
                        label={t('liquidGlass.borders.intensity')}
                        value={draft.borderIntensity}
                        valueText={`${draft.borderIntensity} %`}
                        onChange={value =>
                            updateField({ borderIntensity: value })
                        }
                    />
                    <SliderField
                        label={t('liquidGlass.borders.opacity')}
                        value={draft.borderOpacity}
                        valueText={`${draft.borderOpacity} %`}
                        onChange={value =>
                            updateField({ borderOpacity: value })
                        }
                    />
                    <SliderField
                        label={t('liquidGlass.borders.width')}
                        value={draft.borderWidth}
                        max={LIQUID_GLASS_LIMITS.borderWidthMax}
                        valueText={borderWidthValue}
                        onChange={value => updateField({ borderWidth: value })}
                    />
                    <SliderField
                        label={t('liquidGlass.borders.radius')}
                        value={draft.cornerRadius}
                        max={LIQUID_GLASS_LIMITS.cornerRadiusMax}
                        valueText={radiusValue}
                        onChange={value => updateField({ cornerRadius: value })}
                    />
                </Section>

                <Section title={t('liquidGlass.sections.colors')}>
                    <View style={styles.swatches}>
                        {COLOR_OPTIONS.map(id => (
                            <ColorSwatch
                                key={id}
                                id={id}
                                selected={draft.glassColor === id}
                                customColor={draft.customColor}
                                onPress={() => updateField({ glassColor: id })}
                            />
                        ))}
                    </View>
                    <View
                        style={[
                            styles.customColorRow,
                            {
                                backgroundColor: colors.surfaceVariant,
                                borderColor: colors.border,
                            },
                        ]}
                    >
                        <View
                            style={[
                                styles.customColorPreview,
                                {
                                    backgroundColor: draft.customColor,
                                    borderColor: colors.border,
                                },
                            ]}
                        />
                        <Text size="xs" color="textSecondary">
                            {t('liquidGlass.colors.hex', {
                                value: draft.customColor,
                            })}
                        </Text>
                    </View>
                    <SliderField
                        label={t('liquidGlass.colors.hue')}
                        value={hue}
                        max={360}
                        valueText={t('liquidGlass.colors.hueValue', {
                            value: hue,
                        })}
                        onChange={value =>
                            updateField({
                                glassColor: 'custom',
                                customColor: hueToHex(value),
                            })
                        }
                    />
                </Section>

                <Section title={t('liquidGlass.sections.animations')}>
                    <SliderField
                        label={t('liquidGlass.animations.intensity')}
                        value={draft.animationIntensity}
                        valueText={`${draft.animationIntensity} %`}
                        onChange={value =>
                            updateField({ animationIntensity: value })
                        }
                    />
                    <SliderField
                        label={t('liquidGlass.animations.speed')}
                        hint={t('liquidGlass.animations.hint')}
                        value={draft.transitionSpeed}
                        valueText={`${draft.transitionSpeed} %`}
                        onChange={value =>
                            updateField({ transitionSpeed: value })
                        }
                    />
                    <ToggleField
                        label={t('liquidGlass.animations.animatedReflections')}
                        value={draft.animatedReflections}
                        onChange={value =>
                            updateField({ animatedReflections: value })
                        }
                    />
                    <ToggleField
                        label={t('liquidGlass.animations.hoverGlow')}
                        value={draft.hoverGlow}
                        onChange={value => updateField({ hoverGlow: value })}
                    />
                    <ToggleField
                        label={t('liquidGlass.animations.windowAnimations')}
                        value={draft.windowAnimations}
                        onChange={value =>
                            updateField({ windowAnimations: value })
                        }
                    />
                    <ToggleField
                        label={t('liquidGlass.animations.motionEffects')}
                        value={draft.motionEffects}
                        onChange={value =>
                            updateField({ motionEffects: value })
                        }
                    />
                    <ToggleField
                        label={t('liquidGlass.animations.reduceMotion')}
                        value={draft.reduceMotion}
                        onChange={value => updateField({ reduceMotion: value })}
                    />
                </Section>

                <Section
                    title={t('liquidGlass.sections.customThemes')}
                    hint={
                        state.customThemes.length === 0
                            ? t('liquidGlass.custom.empty')
                            : undefined
                    }
                >
                    {state.customThemes.length === 0
                        ? null
                        : state.customThemes.map(theme => (
                              <CustomThemeRow
                                  key={theme.id}
                                  theme={theme}
                                  active={
                                      state.selection.kind === 'custom' &&
                                      state.selection.id === theme.id
                                  }
                                  onApply={() => applyCustom(theme)}
                                  onRename={() => renameCustom(theme)}
                                  onDelete={() => deleteCustom(theme)}
                              />
                          ))}
                </Section>

                <Section title={t('liquidGlass.sync.title')}>
                    <Text size="sm" color="textSecondary">
                        {t('liquidGlass.sync.body')}
                    </Text>
                </Section>
            </ScrollView>

            <View
                style={[
                    styles.footer,
                    {
                        backgroundColor: colors.surface,
                        borderTopColor: colors.border,
                        borderTopWidth: tokens.enabled ? tokens.borderWidth : 1,
                    },
                ]}
            >
                {tokens.enabled ? (
                    <GlassDecor tokens={tokens} animated />
                ) : null}
                <Button
                    variant="soft"
                    size="sm"
                    icon="palette"
                    onPress={saveCustom}
                    style={styles.saveButton}
                >
                    {t('liquidGlass.custom.save')}
                </Button>
                <View style={styles.footerRow}>
                    <Button
                        variant="outline"
                        tone="neutral"
                        size="sm"
                        onPress={cancel}
                        style={styles.flex}
                    >
                        {t('liquidGlass.actions.cancel')}
                    </Button>
                    <Button
                        variant="outline"
                        tone="neutral"
                        size="sm"
                        onPress={reset}
                        style={styles.flex}
                    >
                        {t('liquidGlass.actions.reset')}
                    </Button>
                    <Button
                        variant="filled"
                        tone="primary"
                        size="sm"
                        onPress={apply}
                        style={styles.flex}
                    >
                        {t('liquidGlass.actions.apply')}
                    </Button>
                </View>
            </View>
        </Screen>
    );
}

function Section({
    title,
    hint,
    children,
}: {
    title: string;
    hint?: string;
    children: ReactNode;
}) {
    return (
        <GlassSurface variant="card" style={styles.section}>
            <View style={styles.sectionHeader}>
                <Text size="md" weight="bold">
                    {title}
                </Text>
                {hint ? (
                    <Text size="xs" color="textSecondary">
                        {hint}
                    </Text>
                ) : null}
            </View>
            {children}
        </GlassSurface>
    );
}

function FieldLabel({ label }: { label: string }) {
    return (
        <Text size="sm" weight="medium" style={styles.fieldLabel}>
            {label}
        </Text>
    );
}

function Segmented<T extends string>({
    options,
    value,
    onChange,
}: {
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
}) {
    return (
        <View style={styles.chips}>
            {options.map(option => (
                <Chip
                    key={option.value}
                    label={option.label}
                    selected={option.value === value}
                    onPress={() => onChange(option.value)}
                    accessibilityLabel={option.label}
                />
            ))}
        </View>
    );
}

function SliderField({
    label,
    hint,
    value,
    max = 100,
    valueText,
    onChange,
}: {
    label: string;
    hint?: string;
    value: number;
    max?: number;
    valueText: string;
    onChange: (value: number) => void;
}) {
    return (
        <View style={styles.sliderField}>
            <View style={styles.sliderHead}>
                <Text size="sm" weight="medium" style={styles.flex}>
                    {label}
                </Text>
                <Text size="xs" color="textSecondary">
                    {valueText}
                </Text>
            </View>
            <Slider
                value={value}
                min={0}
                max={max}
                step={1}
                onChange={onChange}
                accessibilityLabel={label}
                accessibilityValueText={valueText}
                thumbSize={16}
            />
            {hint ? (
                <Text size="xs" color="textSecondary">
                    {hint}
                </Text>
            ) : null}
        </View>
    );
}

function ToggleField({
    label,
    value,
    onChange,
}: {
    label: string;
    value: boolean;
    onChange: (value: boolean) => void;
}) {
    return (
        <Pressable
            onPress={() => onChange(!value)}
            accessibilityRole="switch"
            accessibilityLabel={label}
            accessibilityState={{ checked: value }}
            style={styles.toggleRow}
        >
            <Text size="sm" style={styles.flex}>
                {label}
            </Text>
            <Switch
                checked={value}
                onChange={onChange}
                dense
                accessibilityLabel={label}
            />
        </Pressable>
    );
}

function PresetCard({
    id,
    selected,
    onPress,
}: {
    id: GlassPresetId;
    selected: boolean;
    onPress: () => void;
}) {
    const t = useT();
    const colors = useColors();
    const settings = GLASS_PRESETS[id].settings;
    const tokens = useMemo(
        () => buildGlassTokens(settings, 'dark'),
        [settings],
    );
    const preview = presetPreviewPalette(tokens);
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={t(GLASS_PRESETS[id].labelKey as PlainKey)}
            accessibilityState={{ selected }}
            style={[
                styles.presetCard,
                {
                    backgroundColor: colors.card,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth: selected ? 2 : 1,
                },
            ]}
        >
            <View
                style={[
                    styles.presetSwatch,
                    { backgroundColor: preview.background },
                ]}
            >
                <View
                    style={[
                        styles.presetSwatchBar,
                        { backgroundColor: preview.surface },
                    ]}
                />
                <View style={styles.presetSwatchRow}>
                    <View
                        style={[
                            styles.presetSwatchPill,
                            { backgroundColor: preview.accent },
                        ]}
                    />
                    <View
                        style={[
                            styles.presetSwatchPill,
                            { backgroundColor: preview.surface },
                        ]}
                    />
                </View>
                {tokens.enabled ? (
                    <View
                        style={[
                            styles.presetGlow,
                            { backgroundColor: tokens.ambient[0] },
                        ]}
                    />
                ) : null}
            </View>
            <Text size="sm" weight="bold" numberOfLines={1}>
                {t(GLASS_PRESETS[id].labelKey as PlainKey)}
            </Text>
            {id === 'classicAdtify' ? (
                <Text size="xs" color="textSecondary" numberOfLines={2}>
                    {t('liquidGlass.presets.classicHint')}
                </Text>
            ) : null}
        </Pressable>
    );
}

function presetPreviewPalette(tokens: GlassTokens) {
    return {
        background: tokens.isLight ? '#F3F4F8' : '#121212',
        surface: tokens.enabled
            ? tokens.surface
            : tokens.isLight
            ? '#FFFFFF'
            : '#1E1E1E',
        accent: tokens.enabled ? tokens.accent : '#FA6326',
    };
}

function ColorSwatch({
    id,
    selected,
    customColor,
    onPress,
}: {
    id: GlassColorId;
    selected: boolean;
    customColor: string;
    onPress: () => void;
}) {
    const t = useT();
    const colors = useColors();
    const swatchColor = id === 'custom' ? customColor : GLASS_COLOR_HEX[id];
    const label = t(`liquidGlass.colors.${id}`);
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={t('liquidGlass.colors.swatchA11y', {
                name: label,
            })}
            accessibilityState={{ selected }}
            style={styles.swatchItem}
        >
            <View
                style={[
                    styles.swatchRing,
                    {
                        borderColor: selected ? colors.primary : colors.border,
                    },
                ]}
            >
                <View
                    style={[
                        styles.swatch,
                        {
                            backgroundColor: swatchColor,
                            borderColor:
                                id === 'custom'
                                    ? colors.primary
                                    : colors.border,
                        },
                    ]}
                >
                    {selected ? (
                        <Icon
                            name="check"
                            size="sm"
                            color={
                                id === 'white' || id === 'gray'
                                    ? 'text'
                                    : 'onPrimary'
                            }
                        />
                    ) : null}
                </View>
            </View>
            <Text
                size="xs"
                color={selected ? 'primary' : 'textSecondary'}
                numberOfLines={1}
                style={styles.swatchLabel}
            >
                {label}
            </Text>
        </Pressable>
    );
}

function CustomThemeRow({
    theme,
    active,
    onApply,
    onRename,
    onDelete,
}: {
    theme: CustomGlassTheme;
    active: boolean;
    onApply: () => void;
    onRename: () => void;
    onDelete: () => void;
}) {
    const t = useT();
    const colors = useColors();
    return (
        <View
            style={[
                styles.themeRow,
                {
                    backgroundColor: active
                        ? colors.primarySoft
                        : colors.surfaceVariant,
                    borderColor: active ? colors.primary : colors.border,
                },
            ]}
        >
            <View style={styles.flex}>
                <Text size="sm" weight="bold" numberOfLines={1}>
                    {theme.name}
                </Text>
                {active ? (
                    <Text size="xs" color="onPrimarySoft">
                        {t('liquidGlass.custom.active')}
                    </Text>
                ) : null}
            </View>
            <Button
                variant="soft"
                size="sm"
                onPress={onApply}
                accessibilityLabel={`${t('liquidGlass.custom.apply')} : ${
                    theme.name
                }`}
            >
                {t('liquidGlass.custom.apply')}
            </Button>
            <IconButton
                icon="pencil"
                size="sm"
                tone="textSecondary"
                accessibilityLabel={`${t('liquidGlass.custom.rename')} : ${
                    theme.name
                }`}
                onPress={onRename}
            />
            <IconButton
                icon="trash-2"
                size="sm"
                tone="danger"
                accessibilityLabel={`${t('liquidGlass.custom.delete')} : ${
                    theme.name
                }`}
                onPress={onDelete}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
        minWidth: 0,
    },
    content: {
        width: '100%',
        paddingHorizontal: space.lg,
        paddingTop: space.sm,
        gap: space.md,
        alignSelf: 'center',
    },
    previewCard: {
        padding: space.md,
        gap: space.sm,
    },
    section: {
        padding: space.md,
        gap: space.md,
    },
    sectionHeader: {
        gap: 2,
    },
    presetRow: {
        gap: space.sm,
        paddingVertical: space.xs,
    },
    presetCard: {
        width: 132,
        borderRadius: radius.lg,
        padding: space.sm,
        gap: space.xs,
    },
    presetSwatch: {
        height: 54,
        borderRadius: radius.md,
        padding: space.xs,
        justifyContent: 'space-between',
        overflow: 'hidden',
    },
    presetSwatchBar: {
        height: 10,
        borderRadius: 4,
        opacity: 0.9,
    },
    presetSwatchRow: {
        flexDirection: 'row',
        gap: 4,
    },
    presetSwatchPill: {
        flex: 1,
        height: 12,
        borderRadius: 4,
    },
    presetGlow: {
        position: 'absolute',
        width: 64,
        height: 64,
        borderRadius: 32,
        top: -24,
        right: -16,
        opacity: 0.8,
    },
    chips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.xs,
    },
    fieldLabel: {
        marginBottom: -space.xs,
    },
    sliderField: {
        gap: 2,
    },
    sliderHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
    },
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: 40,
    },
    swatches: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.xs,
    },
    swatchItem: {
        width: 56,
        alignItems: 'center',
        gap: 3,
    },
    swatchRing: {
        width: 44,
        height: 44,
        borderRadius: 22,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
    },
    swatch: {
        width: 34,
        height: 34,
        borderRadius: 17,
        borderWidth: StyleSheet.hairlineWidth,
        alignItems: 'center',
        justifyContent: 'center',
    },
    swatchLabel: {
        textAlign: 'center',
    },
    customColorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        padding: space.sm,
        borderRadius: radius.md,
        borderWidth: StyleSheet.hairlineWidth,
    },
    customColorPreview: {
        width: 26,
        height: 26,
        borderRadius: 13,
        borderWidth: StyleSheet.hairlineWidth,
    },
    themeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        padding: space.sm,
        borderRadius: radius.md,
        borderWidth: StyleSheet.hairlineWidth,
    },
    footer: {
        paddingHorizontal: space.lg,
        paddingTop: space.sm,
        paddingBottom: space.sm,
        gap: space.xs,
        overflow: 'hidden',
    },
    footerRow: {
        flexDirection: 'row',
        gap: space.xs,
    },
    saveButton: {
        width: '100%',
    },
});

export default LiquidGlassScreen;
export type LiquidGlassParams = undefined;
