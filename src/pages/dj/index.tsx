import { useNavigation } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { generateDjRecommendations } from '@/core/dj';
import {
    PlaybackState,
    player,
    useCurrentMusic,
    usePlaybackState,
} from '@/core/player';
import { FAVORITE_PLAYLIST_ID } from '@/core/playlist';
import { radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { mediaKey } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';

import { DJ_MOODS } from './moods';
import { useDjLibrary } from './useDjLibrary';

import type { DjEmptyReason, DjMoodId, DjResult } from '@/core/dj';
import type { PlainKey } from '@/i18n';

const EMPTY_MESSAGE_KEYS: Record<DjEmptyReason, PlainKey> = {
    'no-data': 'dj.empty.noData',
    'no-liked': 'dj.empty.noLiked',
    'recent-only': 'dj.empty.recentOnly',
    'no-discover': 'dj.empty.noDiscover',
    'no-throwback': 'dj.empty.noThrowback',
    'no-artists': 'dj.empty.noArtists',
    'no-duration': 'dj.empty.noDuration',
    'no-offline': 'dj.empty.noOffline',
};

/**
 * Écran « Votre DJ » : moteur de recommandations 100 % local, 8 ambiances
 * réelles, file lue par le lecteur existant (lecture continue via la file).
 */
export default function DjScreen() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const back = useBackAction();
    const insets = useSafeAreaInsets();
    const column = useContentColumn('list');
    const { library, loading } = useDjLibrary();
    const [mood, setMood] = useState<DjMoodId>('mix');
    const [seed, setSeed] = useState(1);
    const [excludeKeys, setExcludeKeys] = useState<readonly string[]>([]);
    const current = useCurrentMusic();
    const state = usePlaybackState();

    const results = useMemo(() => {
        const map = {} as Record<DjMoodId, DjResult>;
        for (const item of DJ_MOODS) {
            map[item.id] = generateDjRecommendations(library, {
                mood: item.id,
                seed,
                excludeKeys,
            });
        }
        return map;
    }, [library, seed, excludeKeys]);

    const result = results[mood];
    const recommended = result.items;
    const selectedMood = DJ_MOODS.find(item => item.id === mood) ?? DJ_MOODS[0];
    const alternativeMoods = DJ_MOODS.filter(
        item => item.id !== mood && results[item.id].items.length > 0,
    ).slice(0, 2);
    const stats = result.stats;

    const selecting = state === PlaybackState.Playing;
    const currentKey = current ? mediaKey(current) : null;

    const selectMood = useCallback((id: DjMoodId) => {
        setMood(id);
        setExcludeKeys([]);
    }, []);

    const refresh = useCallback(() => {
        setExcludeKeys(recommended.map(item => mediaKey(item)));
        setSeed(previous => previous + 1);
    }, [recommended]);

    const playQueue = useCallback(() => {
        if (recommended.length === 0) {
            return;
        }
        player.playAll(recommended).catch(() => {});
    }, [recommended]);

    const playTrack = useCallback(
        (item: (typeof recommended)[number]) => {
            player.replaceQueueAndPlay(item, recommended).catch(() => {});
        },
        [recommended],
    );

    const limitedDetails: string[] = [];
    if (result.items.length > 0 && result.limited) {
        if (result.missing.includes('genres')) {
            limitedDetails.push(t('dj.limited.missingGenres'));
        }
        if (result.missing.includes('liked')) {
            limitedDetails.push(t('dj.limited.missingLiked'));
        }
        if (result.missing.includes('history')) {
            limitedDetails.push(t('dj.limited.missingHistory'));
        }
        if (result.missing.includes('playlists')) {
            limitedDetails.push(t('dj.limited.missingPlaylists'));
        }
        if (
            result.missing.includes('local') &&
            result.missing.includes('downloaded')
        ) {
            limitedDetails.push(t('dj.limited.missingOffline'));
        }
        if (stats.uniqueTracks < 8) {
            limitedDetails.push(
                t('dj.limited.few', { count: stats.uniqueTracks }),
            );
        }
    }

    const statText = [
        t('dj.stats.liked', { count: stats.likedTracks }),
        t('dj.stats.history', { count: stats.historyEntries }),
        t('dj.stats.playlists', { count: stats.playlists }),
        t('dj.stats.local', { count: stats.localTracks }),
        t('dj.stats.downloaded', { count: stats.downloadedTracks }),
        t('dj.stats.genres', { count: stats.genres }),
    ].join(' · ');

    if (!selectedMood) {
        return null;
    }

    return (
        <Screen edges={[]}>
            <AppBar title={t('dj.title')} leading={back} contentWidth="list" />
            <ScrollView
                contentContainerStyle={[
                    styles.content,
                    column,
                    { paddingBottom: insets.bottom + space.xl },
                ]}
            >
                <View
                    style={[
                        styles.hero,
                        {
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                        },
                    ]}
                >
                    <View style={styles.heroTop}>
                        <View
                            style={[
                                styles.heroIcon,
                                { backgroundColor: colors.primarySoft },
                            ]}
                        >
                            <Icon name="sparkles" size="2xl" color="primary" />
                        </View>
                        <View style={styles.flex}>
                            <Text size="xl" weight="bold">
                                {t('dj.title')}
                            </Text>
                            <Text size="sm" color="onPrimarySoft">
                                {t('dj.localBadge')}
                            </Text>
                        </View>
                    </View>
                    <Text color="textSecondary" style={styles.body}>
                        {t('dj.intro')}
                    </Text>
                    <Text size="xs" color="textDisabled">
                        {statText}
                    </Text>
                </View>

                {result.items.length > 0 && result.limited ? (
                    <View
                        style={[
                            styles.limitedCard,
                            {
                                backgroundColor: colors.surface,
                                borderColor: colors.border,
                            },
                        ]}
                    >
                        <View style={styles.limitedHead}>
                            <Icon
                                name="triangle-alert"
                                size="sm"
                                color="primary"
                            />
                            <Text size="sm" weight="bold" style={styles.flex}>
                                {t('dj.limited.title')}
                            </Text>
                        </View>
                        {limitedDetails.map(detail => (
                            <Text key={detail} size="xs" color="textSecondary">
                                {detail}
                            </Text>
                        ))}
                    </View>
                ) : null}

                <View style={styles.section}>
                    <Text size="lg" weight="bold">
                        {t('dj.moodsTitle')}
                    </Text>
                    <View style={styles.moodGrid}>
                        {DJ_MOODS.map(item => {
                            const selected = item.id === mood;
                            const count = results[item.id].items.length;
                            const title = t(item.titleKey);
                            const description = t(item.descriptionKey);
                            return (
                                <Pressable
                                    key={item.id}
                                    onPress={() => selectMood(item.id)}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    accessibilityLabel={`${title}. ${description}`}
                                    style={({ pressed }) => [
                                        styles.moodCard,
                                        {
                                            backgroundColor: colors.surface,
                                            borderColor: selected
                                                ? colors.primary
                                                : colors.border,
                                            opacity: pressed ? 0.9 : 1,
                                        },
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.moodIcon,
                                            {
                                                backgroundColor: selected
                                                    ? colors.primarySoft
                                                    : colors.surfaceVariant,
                                            },
                                        ]}
                                    >
                                        <Icon
                                            name={item.icon}
                                            size="lg"
                                            color={
                                                selected
                                                    ? 'primary'
                                                    : 'textSecondary'
                                            }
                                        />
                                    </View>
                                    <Text
                                        size="md"
                                        weight="bold"
                                        numberOfLines={1}
                                    >
                                        {title}
                                    </Text>
                                    <Text
                                        size="sm"
                                        color="textSecondary"
                                        numberOfLines={3}
                                        style={styles.flex}
                                    >
                                        {description}
                                    </Text>
                                    <Text
                                        size="xs"
                                        color={
                                            selected
                                                ? 'primary'
                                                : 'textDisabled'
                                        }
                                    >
                                        {t('dj.trackCount', { count })}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>
                </View>

                <View
                    style={[
                        styles.selectedPanel,
                        {
                            backgroundColor: colors.surface,
                            borderColor: colors.border,
                        },
                    ]}
                >
                    <View style={styles.selectedHead}>
                        <View
                            style={[
                                styles.selectedIcon,
                                { backgroundColor: colors.primarySoft },
                            ]}
                        >
                            <Icon
                                name={selectedMood.icon}
                                size="lg"
                                color="primary"
                            />
                        </View>
                        <View style={styles.flex}>
                            <Text
                                size="xs"
                                weight="bold"
                                color="primary"
                                numberOfLines={1}
                            >
                                {t('dj.selectedMood')}
                            </Text>
                            <Text size="lg" weight="bold" numberOfLines={1}>
                                {t(selectedMood.titleKey)}
                            </Text>
                        </View>
                    </View>
                    <Text color="textSecondary">
                        {t(selectedMood.descriptionKey)}
                    </Text>
                    <View style={styles.actionsRow}>
                        <Button
                            variant="filled"
                            tone="primary"
                            size="lg"
                            icon="play"
                            disabled={loading || result.items.length === 0}
                            onPress={playQueue}
                            style={styles.flex}
                        >
                            {t('dj.playQueue')}
                        </Button>
                        <Button
                            variant="outline"
                            tone="neutral"
                            size="lg"
                            icon="refresh-cw"
                            disabled={loading}
                            onPress={refresh}
                            accessibilityLabel={t('dj.refreshA11y')}
                            style={styles.flex}
                        >
                            {t('dj.refresh')}
                        </Button>
                    </View>
                </View>

                {loading ? (
                    <View
                        style={[
                            styles.stateCard,
                            {
                                backgroundColor: colors.surface,
                                borderColor: colors.border,
                            },
                        ]}
                    >
                        <Spinner size="lg" color="primary" />
                        <Text color="textSecondary">{t('dj.loading')}</Text>
                    </View>
                ) : result.items.length === 0 ? (
                    <View
                        style={[
                            styles.stateCard,
                            {
                                backgroundColor: colors.surface,
                                borderColor: colors.border,
                            },
                        ]}
                    >
                        <View
                            style={[
                                styles.emptyIcon,
                                { backgroundColor: colors.surfaceVariant },
                            ]}
                        >
                            <Icon
                                name="circle-help"
                                size="xl"
                                color="textSecondary"
                            />
                        </View>
                        <Text size="lg" weight="bold" style={styles.centerText}>
                            {t('dj.empty.title')}
                        </Text>
                        <Text color="textSecondary" style={styles.centerText}>
                            {result.emptyReason
                                ? t(EMPTY_MESSAGE_KEYS[result.emptyReason])
                                : t('dj.empty.noData')}
                        </Text>
                        {alternativeMoods.length > 0 ? (
                            <View style={styles.alternatives}>
                                <Text
                                    size="sm"
                                    weight="bold"
                                    color="textSecondary"
                                    style={styles.centerText}
                                >
                                    {t('dj.alternatives')}
                                </Text>
                                <View style={styles.altRow}>
                                    {alternativeMoods.map(item => (
                                        <Button
                                            key={item.id}
                                            variant="soft"
                                            size="md"
                                            icon={item.icon}
                                            onPress={() => selectMood(item.id)}
                                        >
                                            {t('dj.alternativeMood', {
                                                mood: t(item.titleKey),
                                            })}
                                        </Button>
                                    ))}
                                </View>
                            </View>
                        ) : null}
                        <View style={styles.emptyActions}>
                            <Button
                                variant="outline"
                                tone="neutral"
                                size="md"
                                icon="heart"
                                onPress={() =>
                                    navigation.navigate('PlaylistDetail', {
                                        id: FAVORITE_PLAYLIST_ID,
                                    })
                                }
                            >
                                {t('dj.openLiked')}
                            </Button>
                            <Button
                                variant="outline"
                                tone="neutral"
                                size="md"
                                icon="search"
                                onPress={() =>
                                    navigation.navigate('SearchPage', {
                                        fromTab: true,
                                    })
                                }
                            >
                                {t('dj.openSearch')}
                            </Button>
                        </View>
                    </View>
                ) : (
                    <View style={styles.section}>
                        <View style={styles.listHead}>
                            <Text size="lg" weight="bold">
                                {t('dj.recommendedTitle')}
                            </Text>
                            <Text size="sm" color="textSecondary">
                                {t('dj.trackCount', {
                                    count: result.items.length,
                                })}
                            </Text>
                        </View>
                        <View style={styles.list}>
                            {result.items.map(item => {
                                const key = mediaKey(item);
                                const active = currentKey === key;
                                const title =
                                    firstNonBlank(item.title) ??
                                    t('media.unknownTitle');
                                const artist =
                                    firstNonBlank(item.artist) ??
                                    t('media.unknownArtist');
                                return (
                                    <Pressable
                                        key={key}
                                        onPress={() => playTrack(item)}
                                        accessibilityRole="button"
                                        accessibilityLabel={t(
                                            'dj.playTrackA11y',
                                            { title, artist },
                                        )}
                                        style={({ pressed }) => [
                                            styles.trackRow,
                                            {
                                                backgroundColor: colors.card,
                                                borderColor: active
                                                    ? colors.primary
                                                    : colors.border,
                                                opacity: pressed ? 0.88 : 1,
                                            },
                                        ]}
                                    >
                                        <MediaCover
                                            source={firstNonBlank(item.artwork)}
                                            fallbackIcon="disc-3"
                                            size={48}
                                            radius={radius.md}
                                        />
                                        <View style={styles.flex}>
                                            <Text
                                                size="md"
                                                weight="bold"
                                                color={
                                                    active ? 'primary' : 'text'
                                                }
                                                numberOfLines={1}
                                            >
                                                {title}
                                            </Text>
                                            <Text
                                                size="sm"
                                                color="textSecondary"
                                                numberOfLines={1}
                                            >
                                                {artist}
                                            </Text>
                                            {active ? (
                                                <Text
                                                    size="xs"
                                                    color="primary"
                                                    numberOfLines={1}
                                                >
                                                    {selecting
                                                        ? t('dj.nowPlaying')
                                                        : t('dj.resume')}
                                                </Text>
                                            ) : null}
                                        </View>
                                        <Icon
                                            name={
                                                active && selecting
                                                    ? 'volume-2'
                                                    : 'play'
                                            }
                                            size="md"
                                            color={
                                                active
                                                    ? 'primary'
                                                    : 'textSecondary'
                                            }
                                        />
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>
                )}
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: space.lg,
        paddingTop: space.lg,
        gap: space.lg,
        width: '100%',
        alignSelf: 'center',
    },
    flex: {
        flex: 1,
        minWidth: 0,
    },
    hero: {
        borderRadius: radius.xl,
        borderWidth: StyleSheet.hairlineWidth,
        padding: space.xl,
        gap: space.md,
    },
    heroTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
    },
    heroIcon: {
        width: 56,
        height: 56,
        borderRadius: radius.xl,
        alignItems: 'center',
        justifyContent: 'center',
    },
    body: {
        flexShrink: 1,
    },
    limitedCard: {
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        padding: space.md,
        gap: space.xs,
    },
    limitedHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
    },
    section: {
        gap: space.md,
    },
    moodGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.sm,
    },
    moodCard: {
        flexGrow: 1,
        flexBasis: '46%',
        minHeight: 164,
        borderRadius: radius.lg,
        borderWidth: 1,
        padding: space.md,
        gap: space.xs,
    },
    moodIcon: {
        width: 42,
        height: 42,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: space.xs,
    },
    selectedPanel: {
        borderRadius: radius.xl,
        borderWidth: StyleSheet.hairlineWidth,
        padding: space.lg,
        gap: space.md,
    },
    selectedHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
    },
    selectedIcon: {
        width: 48,
        height: 48,
        borderRadius: radius.lg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionsRow: {
        flexDirection: 'row',
        gap: space.sm,
    },
    stateCard: {
        borderRadius: radius.xl,
        borderWidth: StyleSheet.hairlineWidth,
        padding: space.xl,
        alignItems: 'center',
        gap: space.md,
    },
    emptyIcon: {
        width: 52,
        height: 52,
        borderRadius: radius.lg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    centerText: {
        textAlign: 'center',
    },
    alternatives: {
        alignSelf: 'stretch',
        gap: space.sm,
        marginTop: space.xs,
    },
    altRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: space.sm,
    },
    emptyActions: {
        alignSelf: 'stretch',
        gap: space.sm,
        marginTop: space.xs,
    },
    listHead: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: space.md,
    },
    list: {
        gap: space.sm,
    },
    trackRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.sm,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
    },
});
