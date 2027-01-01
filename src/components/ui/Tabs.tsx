import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import {
    borderWidth,
    duration,
    easing,
    layout,
    radius,
    space,
    useColors,
} from '@/design';

import { Text } from './Text';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Épaisseur du trait de soulignement (dp) */
const TAB_INDICATOR_HEIGHT = 2.5;
/** Marge intérieure horizontale du soulignement en mode segmenté (dp) */
const SEGMENTED_INDICATOR_INSET = 14;

export interface TabItem<K extends string = string> {
    /** Identifiant stable (ex. MediaType) */
    key: K;
    label: string;
}

type TabAlign = 'fill' | 'start';
type TabVariant = 'underline' | 'segmented';

/** Position mesurée d'un onglet (mode start / segmenté) */
interface TabRect {
    x: number;
    width: number;
}

interface TabsProps<K extends string = string> {
    items: readonly TabItem<K>[];
    /** Clé de l'onglet actif */
    value: K;
    onChange: (key: K) => void;
    /** fill = largeur égale (défaut) ; start = largeur mesurée, aligné à gauche */
    align?: TabAlign;
    /** underline = onglets classiques ; segmented = pilule segmentée (accueil) */
    variant?: TabVariant;
    fontSize?: 'sm' | 'md' | 'lg';
}

/**
 * Sélecteur d'onglets : soulignement orange glissant vers l'onglet actif.
 * La variante « segmented » place les onglets dans une pilule sombre bordée,
 * l'onglet actif étant orange avec un soulignement orange.
 */
export function Tabs<K extends string>({
    items,
    value,
    onChange,
    align = 'fill',
    variant = 'underline',
    fontSize = 'md',
}: TabsProps<K>) {
    const colors = useColors();
    const barWidth = useSharedValue(0);
    const count = items.length;
    const activeIndex = items.findIndex(item => item.key === value);
    const segmented = variant === 'segmented';
    const measured = segmented || align === 'start';
    const fillInset = space.xl;
    const [tabRects, setTabRects] = useState<(TabRect | undefined)[]>([]);

    const animatedIndex = useSharedValue(Math.max(activeIndex, 0));
    useEffect(() => {
        if (activeIndex >= 0) {
            animatedIndex.value = withTiming(activeIndex, {
                duration: duration.base,
                easing: easing.standard,
            });
        }
    }, [activeIndex, animatedIndex]);

    const measureTab = useCallback(
        (index: number, x: number, width: number) => {
            setTabRects(prev => {
                const cur = prev[index];
                if (cur && cur.x === x && cur.width === width) {
                    return prev;
                }
                const next = [...prev];
                next[index] = { x, width };
                return next;
            });
        },
        [],
    );

    const indicatorStyle = useAnimatedStyle(() => {
        if (count === 0 || activeIndex < 0) {
            return { width: 0, transform: [{ translateX: 0 }] };
        }
        if (!measured) {
            const tabWidth = barWidth.value / count;
            return {
                width: Math.max(tabWidth - fillInset * 2, 0),
                transform: [
                    { translateX: animatedIndex.value * tabWidth + fillInset },
                ],
            };
        }
        const i = Math.max(
            0,
            Math.min(Math.floor(animatedIndex.value), count - 1),
        );
        const j = Math.min(i + 1, count - 1);
        const a = tabRects[i];
        const b = tabRects[j];
        if (!a || !b) {
            return { width: 0, transform: [{ translateX: 0 }] };
        }
        const f = animatedIndex.value - i;
        if (segmented) {
            const wa = Math.max(a.width - SEGMENTED_INDICATOR_INSET * 2, 12);
            const wb = Math.max(b.width - SEGMENTED_INDICATOR_INSET * 2, 12);
            const xa = a.x + (a.width - wa) / 2;
            const xb = b.x + (b.width - wb) / 2;
            return {
                width: wa + (wb - wa) * f,
                transform: [{ translateX: xa + (xb - xa) * f }],
            };
        }
        const x = a.x + (b.x - a.x) * f;
        const w = a.width + (b.width - a.width) * f;
        return { width: w, transform: [{ translateX: x }] };
    }, [tabRects, align, segmented, measured, count, activeIndex, fillInset]);

    return (
        <View
            accessibilityRole="tablist"
            onLayout={e => {
                barWidth.value = e.nativeEvent.layout.width;
            }}
            style={
                segmented
                    ? [
                          styles.barSegmented,
                          {
                              backgroundColor: colors.surface,
                              borderColor: colors.border,
                          },
                      ]
                    : align === 'fill'
                    ? [
                          styles.barFill,
                          {
                              backgroundColor: colors.surface,
                              borderBottomColor: colors.border,
                          },
                      ]
                    : styles.barStart
            }
        >
            {items.map((item, index) => (
                <Tab
                    key={item.key}
                    label={item.label}
                    selected={item.key === value}
                    align={align}
                    segmented={segmented}
                    fontSize={fontSize}
                    onPress={() => {
                        if (item.key !== value) {
                            onChange(item.key);
                        }
                    }}
                    onMeasure={
                        measured ? (x, w) => measureTab(index, x, w) : undefined
                    }
                />
            ))}
            {activeIndex >= 0 ? (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.indicator,
                        segmented ? styles.indicatorSegmented : null,
                        { backgroundColor: colors.primary },
                        indicatorStyle,
                    ]}
                />
            ) : null}
        </View>
    );
}

function Tab({
    label,
    selected,
    fontSize,
    align,
    segmented,
    onPress,
    onMeasure,
}: {
    label: string;
    selected: boolean;
    align: TabAlign;
    segmented: boolean;
    fontSize?: 'sm' | 'md' | 'lg';
    onPress: () => void;
    onMeasure?: (x: number, width: number) => void;
}) {
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(1);
    return (
        <AnimatedPressable
            onPress={onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            onLayout={
                onMeasure
                    ? e => {
                          const { x, width } = e.nativeEvent.layout;
                          onMeasure(x, width);
                      }
                    : undefined
            }
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            style={[
                segmented
                    ? styles.tabSegmented
                    : align === 'fill'
                    ? styles.tabFill
                    : styles.tabStart,
                animatedStyle,
            ]}
        >
            <Text
                size={fontSize ?? 'md'}
                weight={selected ? 'bold' : 'regular'}
                color={selected ? 'onPrimarySoft' : 'textSecondary'}
                numberOfLines={1}
            >
                {label}
            </Text>
        </AnimatedPressable>
    );
}

const styles = StyleSheet.create({
    barFill: {
        flexDirection: 'row',
        borderBottomWidth: borderWidth.hairline,
    },
    barStart: {
        flexDirection: 'row',
        gap: space.lg,
    },
    barSegmented: {
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: radius.full,
        borderWidth: borderWidth.hairline,
        padding: 3,
        overflow: 'hidden',
    },
    tabFill: {
        flex: 1,
        minHeight: layout.hitTarget,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabStart: {
        minWidth: layout.hitTarget,
        minHeight: layout.hitTarget,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabSegmented: {
        flex: 1,
        minHeight: 38,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space.sm,
    },
    indicator: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        height: TAB_INDICATOR_HEIGHT,
        borderRadius: radius.full,
    },
    indicatorSegmented: {
        bottom: 2,
    },
});
