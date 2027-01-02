import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ScrollView,
    StyleSheet,
    View,
    useWindowDimensions,
} from 'react-native';

import { PressableScale } from '@/components/motion/PressableScale';
import { Reveal } from '@/components/motion/Reveal';
import { Shimmer } from '@/components/motion/Shimmer';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { IconButton } from '@/components/ui/IconButton';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { useHistory } from '@/core/history';
import { homeFeed } from '@/core/homeFeed';
import { player } from '@/core/player';
import { useFavoriteMusic } from '@/core/playlist';
import { layout, radius, space, useColors } from '@/design';
import { useT } from '@/i18n';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';

import type {
    HomeFeedEntry,
    HomeFeedSectionId,
    HomeFeedSeeds,
} from '@/core/homeFeed';
import type { PlainKey } from '@/i18n';
import type { AlbumItemBase, MusicItem } from '@/types';

const SECTION_IDS: readonly HomeFeedSectionId[] = [
    'trending',
    'weekly',
    'discover',
    'pop',
    'rap',
    'electro',
    'recommended',
];

const TITLE_KEYS: Record<HomeFeedSectionId, PlainKey> = {
    trending: 'home.feed.trending',
    weekly: 'home.feed.weekly',
    discover: 'home.feed.discover',
    pop: 'home.feed.pop',
    rap: 'home.feed.rap',
    electro: 'home.feed.electro',
    recommended: 'home.feed.recommended',
};

const SKELETON_COUNT = 5;

interface SectionState {
    status: 'loading' | 'ready' | 'error';
    items: HomeFeedEntry[];
    personalized?: boolean;
}

type FeedStates = Record<HomeFeedSectionId, SectionState>;

function createInitialStates(): FeedStates {
    return SECTION_IDS.reduce((acc, id) => {
        acc[id] = { status: 'loading', items: [] };
        return acc;
    }, {} as FeedStates);
}

/**
 * Sections musicales réelles de l’accueil (Tendances, Sélection de la semaine,
 * Pour découvrir, genres, Recommandé pour toi). Chaque section charge, échoue
 * et réessaie indépendamment ; le chargement affiche des squelettes de cartes
 * avec reflet animé, jamais de fausses données. « Recommandé pour toi » se base
 * sur l’historique et les favoris locaux quand ils existent, sinon sur une
 * sélection générale explicitement neutre.
 */
export function HomeFeed() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const { width } = useWindowDimensions();
    const cardWidth = width < 600 ? 148 : 168;
    const history = useHistory();
    const favorites = useFavoriteMusic();
    const [states, setStates] = useState<FeedStates>(createInitialStates);
    const requestIds = useRef<Partial<Record<HomeFeedSectionId, number>>>({});

    const seeds = useMemo<HomeFeedSeeds>(
        () => ({ history, favorites }),
        [history, favorites],
    );
    const seedsRef = useRef(seeds);
    seedsRef.current = seeds;

    const profileSignature = useMemo(() => {
        const fav = favorites
            .map(item => `${item.platform}:${item.id}`)
            .join(',');
        const hist = history
            .slice(0, 5)
            .map(item => `${item.platform}:${item.id}`)
            .join(',');
        return `${fav}|${hist}`;
    }, [favorites, history]);

    const loadSection = useCallback((id: HomeFeedSectionId) => {
        const requestId = (requestIds.current[id] ?? 0) + 1;
        requestIds.current[id] = requestId;
        setStates(prev => ({
            ...prev,
            [id]: { status: 'loading', items: [] },
        }));
        homeFeed
            .getSection(id, seedsRef.current)
            .then(result => {
                if (requestIds.current[id] !== requestId) {
                    return;
                }
                setStates(prev => ({
                    ...prev,
                    [id]: {
                        status: 'ready',
                        items: result.items,
                        personalized: result.personalized,
                    },
                }));
            })
            .catch(() => {
                if (requestIds.current[id] !== requestId) {
                    return;
                }
                setStates(prev => ({
                    ...prev,
                    [id]: { status: 'error', items: [] },
                }));
            });
    }, []);

    useEffect(() => {
        for (const id of SECTION_IDS) {
            loadSection(id);
        }
    }, [loadSection]);

    // Les graines de personnalisation ont changé : seule « Recommandé pour toi » se recharge.
    const lastSignature = useRef(profileSignature);
    useEffect(() => {
        if (lastSignature.current === profileSignature) {
            return;
        }
        lastSignature.current = profileSignature;
        loadSection('recommended');
    }, [loadSection, profileSignature]);

    // Menu d'un morceau de l'accueil : même panneau que les autres listes
    // (favori, « Ajouter à une playlist », suite, partage…).
    const openEntryMenu = useCallback((item: MusicItem) => {
        showMusicItemOptionsPanel({ item, source: { kind: 'generic' } });
    }, []);

    const openEntry = useCallback(
        (entry: HomeFeedEntry, queue: MusicItem[]) => {
            if (entry.mediaType === 'album') {
                const album = entry.item as AlbumItemBase;
                navigation.navigate('CatalogDetail', {
                    provider: entry.provider,
                    type: 'album',
                    id: album.id,
                    title: entry.title,
                    ...(entry.artist ? { subtitle: entry.artist } : {}),
                    ...(entry.artwork ? { artwork: entry.artwork } : {}),
                });
                return;
            }
            player
                .replaceQueueAndPlay(entry.item as MusicItem, queue)
                .catch(() => {});
        },
        [navigation],
    );

    return (
        <View style={styles.root}>
            {SECTION_IDS.map((id, sectionIndex) => {
                const state = states[id];
                const title = t(TITLE_KEYS[id]);
                const recommendationNote =
                    id === 'recommended' && state.status === 'ready'
                        ? state.personalized
                            ? t('home.feed.recommendedPersonalized')
                            : t('home.feed.recommendedGeneral')
                        : undefined;
                const musicQueue = state.items
                    .filter(entry => entry.mediaType === 'music')
                    .map(entry => entry.item as MusicItem);

                return (
                    <Reveal
                        key={id}
                        delay={sectionIndex * 45}
                        distance={14}
                        style={styles.section}
                    >
                        <View style={styles.heading}>
                            <Text
                                size="xl"
                                weight="bold"
                                numberOfLines={1}
                                style={styles.title}
                            >
                                {title}
                            </Text>
                            {recommendationNote ? (
                                <Text
                                    size="xs"
                                    color="textSecondary"
                                    numberOfLines={2}
                                >
                                    {recommendationNote}
                                </Text>
                            ) : null}
                        </View>

                        {state.status === 'loading' ? (
                            <View
                                accessible
                                accessibilityLabel={t('home.feed.loadingA11y', {
                                    title,
                                })}
                            >
                                <ScrollView
                                    horizontal
                                    scrollEnabled={false}
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.rail}
                                >
                                    {Array.from(
                                        { length: SKELETON_COUNT },
                                        (_, index) => (
                                            <Shimmer
                                                key={index}
                                                style={[
                                                    styles.card,
                                                    styles.skeletonCard,
                                                    {
                                                        width: cardWidth,
                                                        backgroundColor:
                                                            colors.surfaceVariant,
                                                    },
                                                ]}
                                            >
                                                <View
                                                    style={[
                                                        styles.skeletonCover,
                                                        {
                                                            width: cardWidth,
                                                            height: cardWidth,
                                                            backgroundColor:
                                                                colors.surfaceVariant,
                                                        },
                                                    ]}
                                                />
                                                <View
                                                    style={[
                                                        styles.skeletonLine,
                                                        {
                                                            width:
                                                                cardWidth *
                                                                0.78,
                                                            backgroundColor:
                                                                colors.surfaceVariant,
                                                        },
                                                    ]}
                                                />
                                                <View
                                                    style={[
                                                        styles.skeletonLine,
                                                        styles.skeletonShort,
                                                        {
                                                            width:
                                                                cardWidth *
                                                                0.52,
                                                            backgroundColor:
                                                                colors.surfaceVariant,
                                                        },
                                                    ]}
                                                />
                                            </Shimmer>
                                        ),
                                    )}
                                </ScrollView>
                            </View>
                        ) : state.status === 'error' ||
                          state.items.length === 0 ? (
                            <View
                                style={[
                                    styles.errorBox,
                                    {
                                        marginHorizontal: layout.screenGutter,
                                        backgroundColor: colors.card,
                                        borderColor: colors.border,
                                    },
                                ]}
                            >
                                <ContentUnavailable
                                    icon="triangle-alert"
                                    title={t('home.feed.unavailable')}
                                    description={t('home.feed.unavailableHint')}
                                    action={{
                                        label: t('home.feed.retry'),
                                        icon: 'refresh-cw',
                                        onPress: () => loadSection(id),
                                    }}
                                    style={styles.errorContent}
                                />
                            </View>
                        ) : (
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.rail}
                            >
                                {state.items.map(entry => (
                                    <PressableScale
                                        key={entry.key}
                                        onPress={() =>
                                            openEntry(entry, musicQueue)
                                        }
                                        onLongPress={
                                            entry.mediaType === 'music'
                                                ? () =>
                                                      openEntryMenu(
                                                          entry.item as MusicItem,
                                                      )
                                                : undefined
                                        }
                                        pressedScale={0.95}
                                        accessibilityLabel={
                                            entry.mediaType === 'album'
                                                ? t('home.feed.a11yOpenAlbum', {
                                                      title: entry.title,
                                                      artist: entry.artist,
                                                  })
                                                : t('home.feed.a11yPlay', {
                                                      title: entry.title,
                                                      artist: entry.artist,
                                                  })
                                        }
                                        style={[
                                            styles.card,
                                            { width: cardWidth },
                                        ]}
                                    >
                                        <View
                                            style={[
                                                styles.coverWrap,
                                                {
                                                    width: cardWidth,
                                                    height: cardWidth,
                                                },
                                            ]}
                                        >
                                            <MediaCover
                                                source={entry.artwork}
                                                fallbackIcon="disc-3"
                                                size={cardWidth}
                                                radius={radius.lg}
                                            />
                                            {entry.mediaType === 'music' ? (
                                                <View
                                                    style={[
                                                        styles.cardMenu,
                                                        {
                                                            backgroundColor:
                                                                colors.card,
                                                            borderColor:
                                                                colors.border,
                                                        },
                                                    ]}
                                                >
                                                    <IconButton
                                                        icon="ellipsis-vertical"
                                                        size="sm"
                                                        compact
                                                        tone="text"
                                                        accessibilityLabel={t(
                                                            'musicRow.a11y.more',
                                                            {
                                                                title: entry.title,
                                                            },
                                                        )}
                                                        onPress={() =>
                                                            openEntryMenu(
                                                                entry.item as MusicItem,
                                                            )
                                                        }
                                                    />
                                                </View>
                                            ) : null}
                                        </View>
                                        <Text
                                            size="md"
                                            weight="bold"
                                            numberOfLines={1}
                                            style={styles.cardTitle}
                                        >
                                            {entry.title}
                                        </Text>
                                        <Text
                                            size="xs"
                                            color="textSecondary"
                                            numberOfLines={1}
                                        >
                                            {entry.artist}
                                        </Text>
                                    </PressableScale>
                                ))}
                            </ScrollView>
                        )}
                    </Reveal>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        gap: space.xl,
    },
    section: {
        gap: space.md,
    },
    heading: {
        paddingHorizontal: layout.screenGutter,
        gap: 2,
    },
    title: {
        flexShrink: 1,
    },
    rail: {
        paddingHorizontal: layout.screenGutter,
        gap: space.md,
    },
    card: {
        gap: 2,
    },
    skeletonCard: {
        borderRadius: radius.lg,
        overflow: 'hidden',
    },
    cardTitle: {
        marginTop: space.xs,
    },
    coverWrap: {
        position: 'relative',
    },
    cardMenu: {
        position: 'absolute',
        top: space.xs,
        right: space.xs,
        borderRadius: radius.full,
        borderWidth: StyleSheet.hairlineWidth,
        overflow: 'hidden',
    },
    skeletonCover: {
        borderRadius: radius.lg,
    },
    skeletonLine: {
        height: 12,
        borderRadius: radius.full,
        marginTop: space.xs,
    },
    skeletonShort: {
        marginTop: space.xs,
    },
    errorBox: {
        borderRadius: radius.xl,
        borderWidth: StyleSheet.hairlineWidth,
    },
    errorContent: {
        flex: 0,
        paddingVertical: space.lg,
        paddingHorizontal: space.md,
    },
});
