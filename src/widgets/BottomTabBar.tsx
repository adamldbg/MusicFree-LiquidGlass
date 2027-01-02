import { StackActions } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { GlassDecor } from '@/components/ui/GlassSurface';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import {
    borderWidth,
    budgetDuration,
    layout,
    space,
    spring,
    useColors,
    useGlassTokens,
} from '@/design';
import { useMotionBudget } from '@/hooks/useMotionBudget';
import { useT } from '@/i18n';
import { navigationRef } from '@/infra/navigation';

import type { MainTab } from './navigationState';
import type { IconName } from '@/components/ui/icons.generated';

interface TabDefinition {
    key: MainTab;
    route: 'Home' | 'SearchPage' | 'Library' | 'Settings';
    icon: IconName;
    labelKey: 'nav.home' | 'nav.search' | 'nav.library' | 'nav.settings';
}

const TABS: readonly TabDefinition[] = [
    { key: 'home', route: 'Home', icon: 'house', labelKey: 'nav.home' },
    {
        key: 'search',
        route: 'SearchPage',
        icon: 'search',
        labelKey: 'nav.search',
    },
    {
        key: 'library',
        route: 'Library',
        icon: 'list-music',
        labelKey: 'nav.library',
    },
    {
        key: 'settings',
        route: 'Settings',
        icon: 'settings',
        labelKey: 'nav.settings',
    },
];

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function TabButton({
    tab,
    active,
    onPress,
}: {
    tab: TabDefinition;
    active: boolean;
    onPress: () => void;
}) {
    const t = useT();
    const colors = useColors();
    const budget = useMotionBudget();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.94);
    const label = t(tab.labelKey);
    const activeProgress = useSharedValue(active ? 1 : 0);
    useEffect(() => {
        if (!budget.micro) {
            activeProgress.value = active ? 1 : 0;
            return;
        }
        activeProgress.value = withSpring(active ? 1 : 0, {
            damping: 16,
            stiffness: 220,
            mass: 0.6,
        });
    }, [active, budget, activeProgress]);
    const iconStyle = useAnimatedStyle(() => ({
        transform: [
            { scale: 1 + 0.1 * activeProgress.value },
            { translateY: -1.5 * activeProgress.value },
        ],
    }));
    return (
        <AnimatedPressable
            onPress={onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={label}
            style={[styles.tab, animatedStyle]}
        >
            <Animated.View style={iconStyle}>
                <Icon
                    name={tab.icon}
                    size="md"
                    color={active ? colors.primary : colors.textSecondary}
                />
            </Animated.View>
            <Text
                size="xs"
                weight={active ? 'bold' : 'regular'}
                color={active ? 'primary' : 'textSecondary'}
                numberOfLines={1}
                style={styles.label}
            >
                {label}
            </Text>
        </AnimatedPressable>
    );
}

/**
 * Navigation basse simplifiée (téléphone) : Accueil, Recherche, Bibliothèque, Réglages.
 * Rendue par la coque globale, au-dessus du lecteur permanent. Les onglets remplacent
 * l'écran courant dans la pile racine (POP_TO) pour garder une navigation plate.
 *
 * Motion v1.6.2 : une pastille vitrée unique glisse d'un onglet à l'autre
 * (ressort sur le thread UI) au lieu de s'éteindre puis se rallumer. Coupée par
 * « Réduire les animations » : la pastille saute directement à sa place.
 */
export function BottomTabBar({ active }: { active: MainTab }) {
    const colors = useColors();
    const tokens = useGlassTokens();
    const budget = useMotionBudget();
    const insets = useSafeAreaInsets();
    const activeIndex = Math.max(
        0,
        TABS.findIndex(tab => tab.key === active),
    );
    const [rowWidth, setRowWidth] = useState(0);
    const position = useSharedValue(activeIndex);
    const tabWidth = rowWidth > 0 ? (rowWidth - space.xs * 2) / TABS.length : 0;

    useEffect(() => {
        if (!budget.micro) {
            position.value = activeIndex;
            return;
        }
        position.value = withSpring(activeIndex, {
            ...spring.snap,
            duration: budgetDuration(spring.snap.duration, budget, 120),
            dampingRatio: 0.86,
        });
    }, [activeIndex, budget, position]);

    const indicatorStyle = useAnimatedStyle(
        () => ({
            width: tabWidth,
            transform: [
                { translateX: space.xs + position.value * tabWidth },
                {
                    scale: 1 + 0.03 * Math.abs(position.value - activeIndex),
                },
            ],
        }),
        [tabWidth, activeIndex],
    );
    const indicatorVisible = tokens.enabled && tabWidth > 0;

    const jump = (tab: TabDefinition) => {
        if (tab.key === active || !navigationRef.isReady()) {
            return;
        }
        const params = tab.key === 'home' ? undefined : { fromTab: true };
        navigationRef.dispatch(StackActions.popTo(tab.route, params));
    };

    return (
        <View
            style={[
                styles.root,
                {
                    backgroundColor: colors.surface,
                    borderTopColor: colors.border,
                    borderTopWidth: tokens.enabled
                        ? tokens.borderWidth
                        : borderWidth.hairline,
                    paddingBottom: insets.bottom,
                },
            ]}
        >
            {tokens.enabled ? <GlassDecor tokens={tokens} animated /> : null}
            <View
                style={styles.row}
                accessibilityRole="tablist"
                onLayout={e => {
                    const next = e.nativeEvent.layout.width;
                    setRowWidth(prev => (prev === next ? prev : next));
                }}
            >
                {indicatorVisible ? (
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            styles.indicator,
                            {
                                backgroundColor: colors.primarySoft,
                                borderRadius: Math.min(tokens.radius, 20),
                                borderColor: tokens.glow,
                                borderWidth: tokens.borderWidth,
                            },
                            indicatorStyle,
                        ]}
                    />
                ) : null}
                {TABS.map(tab => (
                    <TabButton
                        key={tab.key}
                        tab={tab}
                        active={tab.key === active}
                        onPress={() => jump(tab)}
                    />
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        borderTopWidth: borderWidth.hairline,
        overflow: 'hidden',
    },
    row: {
        width: '100%',
        maxWidth: layout.listContentMaxWidth,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'stretch',
        paddingHorizontal: space.xs,
    },
    indicator: {
        position: 'absolute',
        top: 6,
        bottom: 6,
        left: 0,
    },
    tab: {
        flex: 1,
        minHeight: 54,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        paddingVertical: space.xs,
    },
    label: {
        textAlign: 'center',
    },
});
