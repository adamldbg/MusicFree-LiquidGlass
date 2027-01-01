import { useNavigation } from '@react-navigation/native';
import { useCallback, useMemo } from 'react';
import {
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { isDownloadSupported, useDownloadedList } from '@/core/download';
import { useHistory } from '@/core/history';
import { useLocalMusicList } from '@/core/localMusic';
import { player } from '@/core/player';
import { useLocalPlaylists } from '@/core/playlist';
import { layout, radius, space } from '@/design';
import { useLayoutClass } from '@/hooks/useLayoutClass';
import { useT } from '@/i18n';
import { firstNonBlank } from '@/utils/text';

import type { IconName } from '@/components/ui/icons.generated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const RECENT_LIMIT = 10;
const MIX_LIMIT = 8;

interface DiscoverCard {
    key: string;
    title: string;
    subtitle: string;
    artwork?: string;
    fallbackIcon: IconName;
    onPress: () => void;
    accessibilityLabel?: string;
}

function SectionHeading({
    title,
    actionLabel,
    onAction,
}: {
    title: string;
    actionLabel?: string;
    onAction?: () => void;
}) {
    return (
        <View style={styles.sectionHeading}>
            <Text
                size="xl"
                weight="bold"
                numberOfLines={1}
                style={styles.sectionTitle}
            >
                {title}
            </Text>
            {actionLabel && onAction ? (
                <Pressable
                    onPress={onAction}
                    accessibilityRole="button"
                    accessibilityLabel={actionLabel}
                    hitSlop={12}
                    style={styles.seeAll}
                >
                    <Text size="sm" weight="medium" color="textSecondary">
                        {actionLabel}
                    </Text>
                </Pressable>
            ) : null}
        </View>
    );
}

function CardItem({ card, width }: { card: DiscoverCard; width: number }) {
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.96);
    return (
        <AnimatedPressable
            onPress={card.onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="button"
            accessibilityLabel={
                card.accessibilityLabel ?? `${card.title}, ${card.subtitle}`
            }
            style={[styles.card, { width }, animatedStyle]}
        >
            <MediaCover
                source={card.artwork}
                fallbackIcon={card.fallbackIcon}
                size={width}
                radius={radius.lg}
            />
            <Text
                size="md"
                weight="bold"
                numberOfLines={2}
                style={styles.cardTitle}
            >
                {card.title}
            </Text>
            <Text size="sm" color="textSecondary" numberOfLines={1}>
                {card.subtitle}
            </Text>
        </AnimatedPressable>
    );
}

function CardRow({
    cards,
    width,
}: {
    cards: readonly DiscoverCard[];
    width: number;
}) {
    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rowContent}
            style={styles.rowScroll}
        >
            {cards.map(card => (
                <CardItem key={card.key} card={card} width={width} />
            ))}
        </ScrollView>
    );
}

/**
 * Accueil façon Spotify : salutation, « Récemment joué » et « Mix pour vous ».
 * Les cartes reprennent les entrées existantes (musique locale, téléchargements,
 * classements, recommandations, favoris, playlists) pour ne rien retirer.
 */
export function HomeDiscover() {
    const t = useT();
    const navigation = useNavigation();
    const layoutClass = useLayoutClass();
    const history = useHistory();
    const localMusic = useLocalMusicList();
    const downloaded = useDownloadedList();
    const localPlaylists = useLocalPlaylists();
    const cardWidth = layoutClass === 'phone' ? 148 : 168;

    const recent = useMemo<DiscoverCard[]>(() => {
        if (history.length === 0) {
            return [
                {
                    key: 'recent-empty',
                    title: t('history.empty'),
                    subtitle: t('home.recentEmptyHint'),
                    fallbackIcon: 'history',
                    onPress: () => navigation.navigate('History'),
                    accessibilityLabel: `${t('history.title')}, ${t(
                        'home.recentEmptyHint',
                    )}`,
                },
            ];
        }
        return history.slice(0, RECENT_LIMIT).map(item => {
            const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
            const artist =
                firstNonBlank(item.artist) ??
                firstNonBlank(item.album) ??
                t('media.unknownArtist');
            return {
                key: `recent-${item.platform}-${item.id}`,
                title,
                subtitle: artist,
                artwork: firstNonBlank(item.artwork),
                fallbackIcon: 'disc-3',
                onPress: () => {
                    player.play(item).catch(() => {});
                },
                accessibilityLabel: `${t('home.recentA11y', {
                    title,
                })}, ${artist}`,
            };
        });
    }, [history, navigation, t]);

    const mix = useMemo<DiscoverCard[]>(() => {
        const cards: DiscoverCard[] = [];
        const favorite = localPlaylists.find(p => p.kind === 'favorite');
        const favoriteCount = favorite?.musicCount ?? 0;
        const localCover = localMusic
            .map(item => firstNonBlank(item.artwork))
            .find(Boolean);

        if (Platform.OS === 'android') {
            cards.push({
                key: 'mix-local',
                title: t('home.mix.local'),
                subtitle:
                    localMusic.length > 0
                        ? `${t('media.songCount', {
                              count: localMusic.length,
                          })} · ${t('home.mix.localHint')}`
                        : t('home.mix.localHint'),
                artwork: localCover,
                fallbackIcon: 'folder-open',
                onPress: () => navigation.navigate('LocalMusic'),
            });
        }
        cards.push({
            key: 'mix-favorites',
            title: t('home.mix.favorite'),
            subtitle:
                favoriteCount > 0
                    ? t('media.songCount', { count: favoriteCount })
                    : t('home.mix.favoriteHint'),
            artwork: favorite?.artwork,
            fallbackIcon: 'heart',
            onPress: () =>
                navigation.navigate('PlaylistDetail', { id: 'favorite' }),
        });
        cards.push({
            key: 'mix-discover',
            title: t('home.mix.discover'),
            subtitle: t('home.mix.discoverHint'),
            fallbackIcon: 'trophy',
            onPress: () => navigation.navigate('TopList'),
        });
        if (isDownloadSupported) {
            cards.push({
                key: 'mix-downloads',
                title: t('home.mix.downloads'),
                subtitle:
                    downloaded.length > 0
                        ? t('media.songCount', { count: downloaded.length })
                        : t('home.mix.downloadsHint'),
                artwork: firstNonBlank(downloaded[0]?.item.artwork),
                fallbackIcon: 'download',
                onPress: () => navigation.navigate('DownloadManager'),
            });
        }
        cards.push({
            key: 'mix-recommend',
            title: t('home.mix.recommend'),
            subtitle: t('home.mix.recommendHint'),
            fallbackIcon: 'flame',
            onPress: () => navigation.navigate('RecommendPlaylists'),
        });
        for (const playlist of localPlaylists) {
            if (cards.length >= MIX_LIMIT) {
                break;
            }
            if (playlist.kind !== 'user') {
                continue;
            }
            const title = playlist.title.trim() || t('media.unknownTitle');
            cards.push({
                key: `mix-playlist-${playlist.id}`,
                title,
                subtitle: `${t('library.types.playlist')} · ${t(
                    'media.songCount',
                    { count: playlist.musicCount },
                )}`,
                artwork: playlist.artwork,
                fallbackIcon: 'list-music',
                onPress: () =>
                    navigation.navigate('PlaylistDetail', { id: playlist.id }),
            });
        }
        return cards;
    }, [downloaded, localMusic, localPlaylists, navigation, t]);

    const openHistory = useCallback(
        () => navigation.navigate('History'),
        [navigation],
    );

    return (
        <View style={styles.root}>
            <View style={styles.greeting}>
                <Text
                    size="sm"
                    weight="bold"
                    color="primary"
                    style={styles.brand}
                >
                    adtify
                </Text>
                <Text size="3xl" weight="bold" lineHeight="tight">
                    {t('home.greeting')}
                </Text>
                <Text size="sm" color="textSecondary">
                    {t('home.greetingSubtitle')}
                </Text>
            </View>

            <View style={styles.section}>
                <SectionHeading
                    title={t('home.sections.recent')}
                    actionLabel={t('home.seeAll')}
                    onAction={openHistory}
                />
                <CardRow cards={recent} width={cardWidth} />
            </View>

            <View style={styles.section}>
                <SectionHeading title={t('home.sections.mix')} />
                <CardRow cards={mix} width={cardWidth} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        gap: space.xl,
    },
    greeting: {
        paddingHorizontal: layout.screenGutter,
        gap: space.xs,
    },
    brand: {
        letterSpacing: 0.4,
    },
    section: {
        gap: space.md,
    },
    sectionHeading: {
        paddingHorizontal: layout.screenGutter,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space.md,
    },
    sectionTitle: {
        flex: 1,
        minWidth: 0,
    },
    seeAll: {
        minHeight: 32,
        justifyContent: 'center',
    },
    rowScroll: {
        flexGrow: 0,
    },
    rowContent: {
        paddingHorizontal: layout.screenGutter,
        gap: space.md,
        paddingBottom: space.xs,
    },
    card: {
        gap: space.xs,
    },
    cardTitle: {
        marginTop: space.xs,
    },
});
