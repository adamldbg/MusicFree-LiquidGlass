import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { borderWidth, layout, radius, space, useColors } from '@/design';
import { useT } from '@/i18n';

/** Hauteur visuelle de la pilule de recherche (dp) */
const ENTRY_HEIGHT = 44;

/** Entrée de recherche en forme de pilule sombre : loupe à gauche, texte indicatif gris. */
export function SearchEntry({ onPress }: { onPress: () => void }) {
    const t = useT();
    const colors = useColors();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.98);
    return (
        <Pressable
            onPress={onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="button"
            accessibilityLabel={t('home.searchPrompt')}
            style={styles.touch}
        >
            <Animated.View
                style={[
                    styles.pill,
                    {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                    },
                    animatedStyle,
                ]}
            >
                <Icon name="search" size="md" color="textSecondary" />
                <Text
                    size="md"
                    color="textSecondary"
                    numberOfLines={1}
                    style={styles.placeholder}
                >
                    {t('home.searchPrompt')}
                </Text>
            </Animated.View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    touch: {
        height: layout.hitTarget,
        justifyContent: 'center',
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        height: ENTRY_HEIGHT,
        paddingHorizontal: space.lg,
        borderRadius: radius.full,
        borderWidth: borderWidth.hairline,
        gap: space.sm,
    },
    placeholder: {
        flex: 1,
    },
});
