import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { borderWidth, layout, radius, space, useColors } from '@/design';
import { useCompactHeight } from '@/hooks/useCompactHeight';

import {
    entryGridColumnsFor,
    entryGridKeyFor,
    entryGridWidthFor,
    type EntryGridMeasurement,
} from '../lib/entryGrid';

import type { IconName } from '@/components/ui/icons.generated';

/** Une carte d'entrée : clé stable + libellé traduit + icône + action de navigation */
export interface EntryCardItem {
    key: string;
    label: string;
    icon: IconName;
    a11yLabel: string;
    onPress: () => void;
}

/** Hauteur de carte (dp) */
const CARD_HEIGHT = 72;
/** Côté du carré arrondi de l'icône (dp) */
const ICON_WELL = 38;
/** Espacement entre cartes (dp) */
const GAP = space.md;

const GRID_BASE = {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    paddingHorizontal: layout.screenGutter,
} as const;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface EntryCardsProps {
    items: readonly EntryCardItem[];
    /** Carte pleine largeur au-dessus de la grille (ex. « Récemment joué ») */
    featured?: ReactNode;
}

/** Carte sombre cliquable : icône orange dans un carré teinté à gauche, titre blanc à droite. */
function EntryCard({ item, width }: { item: EntryCardItem; width: number }) {
    const colors = useColors();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.97);
    return (
        <AnimatedPressable
            onPress={item.onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="button"
            accessibilityLabel={item.a11yLabel}
            style={[
                styles.card,
                {
                    width,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                },
                animatedStyle,
            ]}
        >
            <View
                style={[
                    styles.iconWell,
                    { backgroundColor: colors.primarySoft },
                ]}
            >
                <Icon name={item.icon} size="lg" color="onPrimarySoft" />
            </View>
            <Text
                size="sm"
                weight="medium"
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.9}
                style={styles.label}
            >
                {item.label}
            </Text>
        </AnimatedPressable>
    );
}

/**
 * Grille d'entrées de l'accueil : carte pleine largeur en option, puis cartes
 * types en grille adaptative (2 colonnes sur téléphone, colonne centrée sur tablette).
 */
export function EntryCards({ items, featured }: EntryCardsProps) {
    const { width: windowWidth } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const isCompact = useCompactHeight();
    const [measured, setMeasured] = useState<EntryGridMeasurement | null>(null);
    const availableWidth = windowWidth - insets.left - insets.right;
    const layoutKey = entryGridKeyFor(availableWidth, isCompact);
    const gridWidth = entryGridWidthFor(availableWidth, isCompact, measured);
    const columns = entryGridColumnsFor(gridWidth, items.length);
    const contentWidth = gridWidth - layout.screenGutter * 2;
    const cardWidth = Math.floor(
        (contentWidth - GAP * (columns - 1)) / columns,
    );
    return (
        <View
            style={isCompact ? styles.gridCompact : styles.grid}
            onLayout={event => {
                const width = event.nativeEvent.layout.width;
                setMeasured(prev =>
                    prev?.width === width && prev.layoutKey === layoutKey
                        ? prev
                        : { width, layoutKey },
                );
            }}
        >
            {featured}
            {items.map(item => (
                <EntryCard key={item.key} item={item} width={cardWidth} />
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    grid: { ...GRID_BASE, maxWidth: layout.listContentMaxWidth },
    gridCompact: GRID_BASE,
    card: {
        height: CARD_HEIGHT,
        borderRadius: radius.lg,
        borderWidth: borderWidth.hairline,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingHorizontal: 10,
    },
    iconWell: {
        width: ICON_WELL,
        height: ICON_WELL,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
    },
    label: {
        flex: 1,
        minWidth: 0,
    },
});
