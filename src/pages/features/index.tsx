import { useNavigation } from '@react-navigation/native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Tag } from '@/components/ui/Tag';
import { Text } from '@/components/ui/Text';
import { useDownloadedList, useDownloadSummary } from '@/core/download';
import { borderWidth, radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { formatFileSize } from '@/utils/number';
import { showEqualizerPanel } from '@/widgets/overlays/EqualizerPanel';
import { showSleepTimerPanel } from '@/widgets/overlays/SleepTimerPanel';

import type { IconName } from '@/components/ui/icons.generated';

interface FeatureCard {
    key: string;
    icon: IconName;
    title: string;
    description: string;
    onPress?: () => void;
    /** Carte annoncée pour une phase ultérieure (non cliquable) */
    upcoming?: boolean;
}

/**
 * Écran « Fonctionnalités » : grille 2 colonnes de cartes. Téléchargements
 * est active et affiche le contenu réel (nombre de fichiers et espace
 * utilisés). Les autres cartes ouvrent un écran/panneau réel existant ou
 * annoncent clairement une phase suivante (karaoké).
 */
export default function FeaturesScreen() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const back = useBackAction();
    const insets = useSafeAreaInsets();
    const column = useContentColumn('reading');
    const downloaded = useDownloadedList();
    const summary = useDownloadSummary();
    const count = downloaded.length;
    const totalBytes = downloaded.reduce(
        (sum, entry) => sum + entry.file.sizeBytes,
        0,
    );
    const activeCount = summary.inProgress + summary.queued;

    const downloadDescription =
        count > 0
            ? t('features.downloadsSummary', {
                  count,
                  size: formatFileSize(totalBytes),
              })
            : t('features.cards.downloadsEmpty');
    const downloadNote =
        activeCount > 0
            ? t('features.downloadsActive', { count: activeCount })
            : undefined;

    const cards: FeatureCard[] = [
        {
            key: 'downloads',
            icon: 'download',
            title: t('features.cards.downloads'),
            description: downloadNote
                ? `${downloadDescription} · ${downloadNote}`
                : downloadDescription,
            onPress: () => navigation.navigate('DownloadManager'),
        },
        {
            key: 'lyrics',
            icon: 'mic-vocal',
            title: t('features.cards.lyrics'),
            description: t('features.cards.lyricsDescription'),
            upcoming: true,
        },
        {
            key: 'dj',
            icon: 'sparkles',
            title: t('features.cards.dj'),
            description: t('features.cards.djDescription'),
            onPress: () => navigation.navigate('Dj'),
        },
        {
            key: 'equalizer',
            icon: 'sliders-vertical',
            title: t('features.cards.equalizer'),
            description: t('features.cards.equalizerDescription'),
            onPress: () => showEqualizerPanel(),
        },
        {
            key: 'devices',
            icon: 'monitor-speaker',
            title: t('features.cards.devices'),
            description: t('features.cards.devicesDescription'),
            onPress: () => navigation.navigate('Devices'),
        },
        {
            key: 'sleep',
            icon: 'moon',
            title: t('features.cards.sleep'),
            description: t('features.cards.sleepDescription'),
            onPress: () => showSleepTimerPanel(),
        },
    ];

    return (
        <Screen edges={[]}>
            <AppBar
                title={t('features.title')}
                leading={back}
                contentWidth="reading"
            />
            <ScrollView
                contentContainerStyle={[
                    styles.content,
                    column,
                    { paddingBottom: insets.bottom + space.xl },
                ]}
            >
                <Text color="textSecondary" style={styles.intro}>
                    {t('features.intro')}
                </Text>
                <View style={styles.grid}>
                    {cards.map(card => {
                        const body = (
                            <>
                                <View
                                    style={[
                                        styles.iconBox,
                                        {
                                            backgroundColor:
                                                colors.surfaceVariant,
                                        },
                                    ]}
                                >
                                    <Icon
                                        name={card.icon}
                                        size="lg"
                                        color={
                                            card.upcoming
                                                ? 'textDisabled'
                                                : 'textSecondary'
                                        }
                                    />
                                </View>
                                <View style={styles.cardText}>
                                    <View style={styles.titleRow}>
                                        <Text
                                            size="md"
                                            weight="bold"
                                            numberOfLines={1}
                                            style={styles.flex}
                                        >
                                            {card.title}
                                        </Text>
                                        {card.upcoming ? (
                                            <Tag
                                                label={t('features.nextPhase')}
                                            />
                                        ) : null}
                                    </View>
                                    <Text
                                        size="sm"
                                        color="textSecondary"
                                        numberOfLines={3}
                                    >
                                        {card.description}
                                    </Text>
                                </View>
                            </>
                        );
                        if (!card.onPress) {
                            return (
                                <View
                                    key={card.key}
                                    accessibilityLabel={`${card.title}, ${card.description}`}
                                    style={[
                                        styles.card,
                                        {
                                            backgroundColor: colors.card,
                                            borderColor: colors.border,
                                        },
                                    ]}
                                >
                                    {body}
                                </View>
                            );
                        }
                        return (
                            <Pressable
                                key={card.key}
                                onPress={card.onPress}
                                accessibilityRole="button"
                                accessibilityLabel={`${card.title}, ${card.description}`}
                                style={({ pressed }) => [
                                    styles.card,
                                    {
                                        backgroundColor: colors.card,
                                        borderColor: colors.border,
                                        opacity: pressed ? 0.9 : 1,
                                    },
                                ]}
                            >
                                {body}
                            </Pressable>
                        );
                    })}
                </View>
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: space.lg,
        paddingTop: space.lg,
    },
    intro: {
        marginBottom: space.md,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.md,
    },
    flex: {
        flex: 1,
        minWidth: 0,
    },
    card: {
        flexGrow: 1,
        flexBasis: '44%',
        minWidth: 140,
        minHeight: 156,
        padding: space.md,
        borderRadius: radius.lg,
        borderWidth: borderWidth.hairline,
        gap: space.sm,
    },
    iconBox: {
        width: 44,
        height: 44,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardText: {
        flex: 1,
        gap: space.xs,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
    },
});
