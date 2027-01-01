import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useHistory } from '@/core/history';
import { borderWidth, radius, space, useColors } from '@/design';
import { useT } from '@/i18n';
import { firstNonBlank } from '@/utils/text';

/** Hauteur de carte (dp) */
const CARD_HEIGHT = 76;
/** Côté du carré d'icône (dp) */
const ICON_WELL = 44;
/** Nombre de titres récents affichés dans le sous-titre */
const RECENT_TITLES = 3;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** « Récemment joué » : carte pleine largeur, icône orange, sous-titre et chevron. */
export function HistoryEntryCard() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const history = useHistory();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.98);
    const recent = history
        .slice(0, RECENT_TITLES)
        .map(item => firstNonBlank(item.title) ?? t('media.unknownTitle'))
        .join(' · ');
    const subtitle = recent || t('history.empty');
    return (
        <AnimatedPressable
            onPress={() => navigation.navigate('History')}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="button"
            accessibilityLabel={t('home.a11y.openHistory')}
            accessibilityValue={{ text: subtitle }}
            style={[
                styles.card,
                {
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
                <Icon name="history" size="lg" color="onPrimarySoft" />
            </View>
            <View style={styles.text}>
                <Text size="md" weight="medium" numberOfLines={1}>
                    {t('history.title')}
                </Text>
                <Text size="xs" color="textSecondary" numberOfLines={1}>
                    {subtitle}
                </Text>
            </View>
            <Icon name="chevron-right" size="sm" color="textSecondary" />
        </AnimatedPressable>
    );
}

const styles = StyleSheet.create({
    card: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        height: CARD_HEIGHT,
        paddingLeft: space.md,
        paddingRight: space.md,
        borderRadius: radius.lg,
        borderWidth: borderWidth.hairline,
    },
    iconWell: {
        width: ICON_WELL,
        height: ICON_WELL,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
    },
    text: {
        flex: 1,
        minWidth: 0,
        gap: space.xs,
    },
});
