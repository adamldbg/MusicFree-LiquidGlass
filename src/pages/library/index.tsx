import {
    useNavigation,
    useRoute,
    type RouteProp,
} from '@react-navigation/native';
import { useMemo, useState, useEffect, useCallback } from 'react';
import {
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { useHistory } from '@/core/history';
import {
    useLocalCollectionAddedAt,
    useLocalCollections,
    type LocalCollection,
} from '@/core/localMusic';
import { player } from '@/core/player';
import {
    useFavoriteMusic,
    useLocalPlaylists,
    usePlaylistActivity,
    useStarredPlaylists,
    type LocalPlaylist,
    type StarredPlaylist,
} from '@/core/playlist';
import { radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn, useGutterExtra } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { stash } from '@/infra/stash';
import { localizedPlatform, mediaKey } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';
import { CollectionCover } from '@/widgets/CollectionCover';
import { usePlaylistActions } from '@/widgets/hooks/usePlaylistActions';
import { MusicRow } from '@/widgets/MusicRow';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';

import type { IconName } from '@/components/ui/icons.generated';
import type { MusicItem, PlaylistItemBase } from '@/types';

export type LibraryFilter = 'playlists' | 'albums' | 'artists' | 'liked';
export type LibrarySort = 'recent' | 'alpha' | 'creator' | 'lastPlayed';
export type LibraryParams =
    | { fromTab?: boolean; filter?: LibraryFilter }
    | undefined;

const LIST_FILTERS: readonly {
    key: LibraryFilter;
    labelKey:
        | 'library.filters.playlists'
        | 'library.filters.albums'
        | 'library.filters.artists'
        | 'library.filters.liked';
    icon: IconName;
}[] = [
    {
        key: 'playlists',
        labelKey: 'library.filters.playlists',
        icon: 'list-music',
    },
    { key: 'albums', labelKey: 'library.filters.albums', icon: 'disc-3' },
    { key: 'artists', labelKey: 'library.filters.artists', icon: 'user-round' },
    { key: 'liked', labelKey: 'library.filters.liked', icon: 'heart' },
];

const SORTS: readonly {
    key: LibrarySort;
    labelKey:
        | 'library.sort.recent'
        | 'library.sort.alpha'
        | 'library.sort.creator'
        | 'library.sort.lastPlayed';
}[] = [
    { key: 'recent', labelKey: 'library.sort.recent' },
    { key: 'alpha', labelKey: 'library.sort.alpha' },
    { key: 'creator', labelKey: 'library.sort.creator' },
    { key: 'lastPlayed', labelKey: 'library.sort.lastPlayed' },
];

const compareText = new Intl.Collator(undefined, {
    sensitivity: 'base',
    numeric: true,
}).compare;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface SortKeys {
    recent: number;
    alpha: string;
    creator: string;
    lastPlayed: number;
}

type LibraryItem =
    | {
          kind: 'localPlaylist';
          key: string;
          item: LocalPlaylist;
          sort: SortKeys;
      }
    | {
          kind: 'starredPlaylist';
          key: string;
          item: StarredPlaylist;
          sort: SortKeys;
      }
    | {
          kind: 'album';
          key: string;
          item: Extract<LocalCollection, { kind: 'album' }>;
          sort: SortKeys;
      }
    | {
          kind: 'artist';
          key: string;
          item: Extract<LocalCollection, { kind: 'artist' }>;
          sort: SortKeys;
      }
    | {
          kind: 'liked';
          key: string;
          item: MusicItem;
          sort: SortKeys;
      };

function compareItems(
    a: LibraryItem,
    b: LibraryItem,
    sort: LibrarySort,
): number {
    if (sort === 'alpha') {
        return compareText(a.sort.alpha, b.sort.alpha);
    }
    if (sort === 'creator') {
        return (
            compareText(a.sort.creator, b.sort.creator) ||
            compareText(a.sort.alpha, b.sort.alpha)
        );
    }
    if (sort === 'recent') {
        return (
            b.sort.recent - a.sort.recent ||
            compareText(a.sort.alpha, b.sort.alpha)
        );
    }
    return (
        b.sort.lastPlayed - a.sort.lastPlayed ||
        compareText(a.sort.alpha, b.sort.alpha)
    );
}

function FilterPill({
    label,
    icon,
    selected,
    onPress,
    accessibilityLabel,
}: {
    label: string;
    icon: IconName;
    selected?: boolean;
    onPress: () => void;
    accessibilityLabel?: string;
}) {
    const colors = useColors();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.96);
    return (
        <AnimatedPressable
            onPress={onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="button"
            accessibilityState={{ selected: selected ?? false }}
            accessibilityLabel={accessibilityLabel ?? label}
            style={[
                styles.pill,
                {
                    backgroundColor: selected ? colors.primary : colors.card,
                    borderColor: selected ? colors.primary : colors.border,
                },
                animatedStyle,
            ]}
        >
            <Icon
                name={icon}
                size="xs"
                color={selected ? 'onPrimary' : 'textSecondary'}
            />
            <Text
                size="sm"
                weight={selected ? 'bold' : 'medium'}
                color={selected ? 'onPrimary' : 'textSecondary'}
                numberOfLines={1}
            >
                {label}
            </Text>
        </AnimatedPressable>
    );
}

function SortChip({
    label,
    selected,
    onPress,
    accessibilityLabel,
}: {
    label: string;
    selected: boolean;
    onPress: () => void;
    accessibilityLabel: string;
}) {
    const colors = useColors();
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={accessibilityLabel}
            style={styles.sortChip}
        >
            <Text
                size="sm"
                weight={selected ? 'bold' : 'regular'}
                color={selected ? 'primary' : 'textSecondary'}
                numberOfLines={1}
            >
                {label}
            </Text>
            <View
                style={[
                    styles.sortUnderline,
                    {
                        backgroundColor: selected
                            ? colors.primary
                            : 'transparent',
                    },
                ]}
            />
        </Pressable>
    );
}

const COVER_SIZE = 52;

function LibraryRow({
    row,
    onPress,
    onMore,
}: {
    row: LibraryItem;
    onPress: () => void;
    onMore?: () => void;
}) {
    const t = useT();
    const colors = useColors();

    if (row.kind === 'liked') {
        return <MusicRow item={row.item} onPress={onPress} onMore={onMore} />;
    }

    const content = (() => {
        if (row.kind === 'album') {
            const album =
                firstNonBlank(row.item.album) ?? t('media.unknownAlbum');
            const artist =
                firstNonBlank(row.item.albumArtist) ?? t('media.unknownArtist');
            return {
                cover: (
                    <CollectionCover
                        coverRef={row.item.coverRef}
                        fallbackIcon="disc-3"
                        size={COVER_SIZE}
                    />
                ),
                title: album,
                subtitle: `${t('library.types.album')} · ${artist} · ${t(
                    'media.songCount',
                    { count: row.item.count },
                )}`,
                a11y: `${t('library.types.album')}, ${album}, ${artist}, ${t(
                    'media.songCount',
                    { count: row.item.count },
                )}`,
            };
        }
        if (row.kind === 'artist') {
            const name =
                firstNonBlank(row.item.artist) ?? t('media.unknownArtist');
            return {
                cover: (
                    <CollectionCover
                        coverRef={row.item.coverRef}
                        fallbackIcon="user-round"
                        size={COVER_SIZE}
                        round
                    />
                ),
                title: name,
                subtitle: `${t('library.types.artist')} · ${t(
                    'media.songCount',
                    { count: row.item.count },
                )}`,
                a11y: `${t('library.types.artist')}, ${name}, ${t(
                    'media.songCount',
                    { count: row.item.count },
                )}`,
            };
        }
        if (row.kind === 'starredPlaylist') {
            const item = row.item;
            const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
            const platform = localizedPlatform(
                item.platform,
                t('media.localPlatform'),
            );
            const creator = firstNonBlank(item.artist) ?? platform;
            return {
                cover: (
                    <MediaCover
                        source={firstNonBlank(item.artwork, item.coverImg)}
                        fallbackIcon="list-music"
                        size={COVER_SIZE}
                        radius={radius.md}
                    />
                ),
                title,
                subtitle: `${t('library.types.remotePlaylist')} · ${creator}`,
                a11y: `${t(
                    'library.types.remotePlaylist',
                )}, ${title}, ${creator}`,
            };
        }
        const item = row.item;
        const isFavorite = item.kind === 'favorite';
        const title = isFavorite
            ? t('media.favoritePlaylist')
            : item.title.trim() || t('media.unknownTitle');
        return {
            cover: (
                <MediaCover
                    source={item.artwork}
                    fallbackIcon={isFavorite ? 'heart' : 'list-music'}
                    size={COVER_SIZE}
                    radius={radius.md}
                />
            ),
            title,
            subtitle: `${t('library.types.playlist')} · ${t('media.songCount', {
                count: item.musicCount,
            })}`,
            a11y: `${title}, ${t('library.types.playlist')}, ${t(
                'media.songCount',
                { count: item.musicCount },
            )}`,
        };
    })();

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={content.a11y}
            style={({ pressed }) => [
                styles.row,
                pressed ? { backgroundColor: colors.ripple } : null,
            ]}
        >
            {content.cover}
            <View style={styles.rowText}>
                <Text size="md" weight="bold" numberOfLines={1}>
                    {content.title}
                </Text>
                <Text size="sm" color="textSecondary" numberOfLines={1}>
                    {content.subtitle}
                </Text>
            </View>
        </Pressable>
    );
}

/**
 * Bibliothèque : Playlists, Albums, Artistes, Titres aimés + entrées réelles
 * Téléchargements et Historique. Tris réels : Récemment ajoutés, Ordre
 * alphabétique, Créateur, Dernière écoute (historique / activité des playlists).
 */
export default function LibraryScreen() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const back = useBackAction();
    const { createPlaylist } = usePlaylistActions();
    const route = useRoute<RouteProp<{ Library: LibraryParams }, 'Library'>>();
    const fromTab = route.params?.fromTab === true;
    const column = useContentColumn('list');
    const gutter = useGutterExtra();
    const [filter, setFilter] = useState<LibraryFilter>(
        route.params?.filter ?? 'playlists',
    );
    const [sort, setSort] = useState<LibrarySort>('recent');

    const routeFilter = route.params?.filter;
    useEffect(() => {
        if (
            routeFilter &&
            LIST_FILTERS.some(item => item.key === routeFilter)
        ) {
            setFilter(routeFilter);
        }
    }, [routeFilter]);

    const localPlaylists = useLocalPlaylists();
    const starredPlaylists = useStarredPlaylists();
    const albums = useLocalCollections('albums');
    const artists = useLocalCollections('artists');
    const favorites = useFavoriteMusic();
    const history = useHistory();
    const activity = usePlaylistActivity();
    const albumAddedAt = useLocalCollectionAddedAt('albums');
    const artistAddedAt = useLocalCollectionAddedAt('artists');

    // Rang de la dernière écoute : 0 = morceau le plus récent de l'historique
    const ranks = useMemo(() => {
        const track = new Map<string, number>();
        const album = new Map<string, number>();
        const artist = new Map<string, number>();
        history.forEach((item, index) => {
            const key = mediaKey(item);
            if (!track.has(key)) {
                track.set(key, index);
            }
            const albumName = firstNonBlank(item.album);
            if (albumName && !album.has(albumName)) {
                album.set(albumName, index);
            }
            const artistName = firstNonBlank(item.artist);
            if (artistName && !artist.has(artistName)) {
                artist.set(artistName, index);
            }
        });
        return { track, album, artist };
    }, [history]);

    const recentRank = useCallback(
        (map: Map<string, number>, key: string | undefined): number => {
            if (!key) {
                return Number.NEGATIVE_INFINITY;
            }
            const rank = map.get(key);
            // rang 0 = plus récent → clé de tri haute
            return rank === undefined
                ? Number.NEGATIVE_INFINITY
                : Number.MAX_SAFE_INTEGER - rank;
        },
        [],
    );

    const items = useMemo<LibraryItem[]>(() => {
        if (filter === 'playlists') {
            const list: LibraryItem[] = [];
            for (const item of localPlaylists) {
                const title =
                    item.kind === 'favorite'
                        ? t('media.favoritePlaylist')
                        : item.title.trim() || t('media.unknownTitle');
                let lastPlayed = activity[item.id] ?? 0;
                if (item.kind === 'favorite') {
                    let best = Number.POSITIVE_INFINITY;
                    for (const track of favorites) {
                        const rank = ranks.track.get(mediaKey(track));
                        if (rank !== undefined && rank < best) {
                            best = rank;
                        }
                    }
                    if (best !== Number.POSITIVE_INFINITY) {
                        lastPlayed = Number.MAX_SAFE_INTEGER - best;
                    }
                }
                list.push({
                    kind: 'localPlaylist',
                    key: `local-${item.id}`,
                    item,
                    sort: {
                        recent: item.createdAt ?? 0,
                        alpha: title,
                        creator: t('library.creatorYou'),
                        lastPlayed,
                    },
                });
            }
            for (const item of starredPlaylists) {
                const title =
                    firstNonBlank(item.title) ?? t('media.unknownTitle');
                const platform = localizedPlatform(
                    item.platform,
                    t('media.localPlatform'),
                );
                list.push({
                    kind: 'starredPlaylist',
                    key: `starred-${item.platform}-${item.id}`,
                    item,
                    sort: {
                        recent: item.createdAt ?? 0,
                        alpha: title,
                        creator: firstNonBlank(item.artist) ?? platform,
                        lastPlayed: Number.NEGATIVE_INFINITY,
                    },
                });
            }
            return list;
        }
        if (filter === 'albums') {
            return albums.map(row => ({
                kind: 'album' as const,
                key: row.key,
                item: row,
                sort: {
                    recent: albumAddedAt.get(row.key) ?? 0,
                    alpha: firstNonBlank(row.album) ?? '',
                    creator:
                        firstNonBlank(row.albumArtist) ??
                        t('media.unknownArtist'),
                    lastPlayed: recentRank(
                        ranks.album,
                        firstNonBlank(row.album),
                    ),
                },
            }));
        }
        if (filter === 'artists') {
            return artists.map(row => ({
                kind: 'artist' as const,
                key: row.artist,
                item: row,
                sort: {
                    recent: artistAddedAt.get(row.artist) ?? 0,
                    alpha: firstNonBlank(row.artist) ?? '',
                    creator: firstNonBlank(row.artist) ?? '',
                    lastPlayed: recentRank(
                        ranks.artist,
                        firstNonBlank(row.artist),
                    ),
                },
            }));
        }
        return favorites.map((item, index) => {
            const rank = ranks.track.get(mediaKey(item));
            return {
                kind: 'liked' as const,
                key: mediaKey(item),
                item,
                sort: {
                    // ordre d'ajout de la playlist (première = plus récente par défaut)
                    recent: favorites.length - index,
                    alpha: firstNonBlank(item.title) ?? '',
                    creator:
                        firstNonBlank(item.artist) ?? t('media.unknownArtist'),
                    lastPlayed:
                        rank === undefined
                            ? Number.NEGATIVE_INFINITY
                            : Number.MAX_SAFE_INTEGER - rank,
                },
            };
        });
    }, [
        activity,
        albumAddedAt,
        albums,
        artistAddedAt,
        artists,
        favorites,
        filter,
        localPlaylists,
        ranks,
        recentRank,
        starredPlaylists,
        t,
    ]);

    const sorted = useMemo(
        () => [...items].sort((a, b) => compareItems(a, b, sort)),
        [items, sort],
    );

    const openRow = useCallback(
        (row: LibraryItem) => {
            if (row.kind === 'localPlaylist') {
                navigation.navigate('PlaylistDetail', { id: row.item.id });
                return;
            }
            if (row.kind === 'starredPlaylist') {
                const ticket = stash(row.item as PlaylistItemBase);
                navigation.navigate('PluginPlaylistDetail', { ticket });
                return;
            }
            if (row.kind === 'album') {
                const title =
                    firstNonBlank(row.item.album) ?? t('media.unknownAlbum');
                navigation.navigate('LocalCollectionDetail', {
                    view: 'albums',
                    collectionKey: row.item.key,
                    title,
                });
                return;
            }
            if (row.kind === 'artist') {
                const title =
                    firstNonBlank(row.item.artist) ?? t('media.unknownArtist');
                navigation.navigate('LocalCollectionDetail', {
                    view: 'artists',
                    collectionKey: row.item.artist,
                    title,
                });
                return;
            }
            const list = favorites as readonly MusicItem[];
            const item = row.item;
            player.replaceQueueAndPlay(item, list).catch(() => {
                showToast(t('feedback.operationFailed'), { type: 'error' });
            });
        },
        [favorites, navigation, t],
    );

    const openMore = useCallback((item: MusicItem) => {
        showMusicItemOptionsPanel({
            item,
            source: { kind: 'generic' },
        });
    }, []);

    const openLocalMusic = () => navigation.navigate('LocalMusic');

    const emptyCopy = (() => {
        if (filter === 'albums') {
            return {
                icon: 'disc-3' as IconName,
                title: t('library.empty.albumsTitle'),
                description: t('library.empty.albumsDescription'),
                action:
                    Platform.OS === 'android'
                        ? {
                              label: t('library.openLocalMusic'),
                              icon: 'folder-open' as IconName,
                              onPress: openLocalMusic,
                          }
                        : undefined,
            };
        }
        if (filter === 'artists') {
            return {
                icon: 'user-round' as IconName,
                title: t('library.empty.artistsTitle'),
                description: t('library.empty.artistsDescription'),
                action:
                    Platform.OS === 'android'
                        ? {
                              label: t('library.openLocalMusic'),
                              icon: 'folder-open' as IconName,
                              onPress: openLocalMusic,
                          }
                        : undefined,
            };
        }
        if (filter === 'liked') {
            return {
                icon: 'heart' as IconName,
                title: t('library.empty.likedTitle'),
                description: t('library.empty.likedDescription'),
                action: undefined,
            };
        }
        return {
            icon: 'list-music' as IconName,
            title: t('library.empty.playlistsTitle'),
            description: t('library.empty.playlistsDescription'),
            action: {
                label: t('library.empty.createPlaylist'),
                icon: 'plus' as IconName,
                onPress: createPlaylist,
            },
        };
    })();

    return (
        <Screen edges={[]}>
            <AppBar
                title={t('library.title')}
                leading={fromTab ? undefined : back}
                actions={[
                    ...(filter === 'playlists'
                        ? [
                              {
                                  icon: 'plus' as const,
                                  label: t('library.empty.createPlaylist'),
                                  onPress: createPlaylist,
                              },
                          ]
                        : []),
                    {
                        icon: 'folder-open',
                        label: t('library.openLocalMusic'),
                        onPress: openLocalMusic,
                    },
                ]}
                contentWidth="list"
            />
            <View style={styles.filtersOuter}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={gutter ? [styles.filtersExtra, gutter] : undefined}
                    contentContainerStyle={styles.filtersContent}
                >
                    {LIST_FILTERS.map(item => (
                        <FilterPill
                            key={item.key}
                            label={t(item.labelKey)}
                            icon={item.icon}
                            selected={filter === item.key}
                            onPress={() => setFilter(item.key)}
                        />
                    ))}
                    <View
                        style={[
                            styles.filterDivider,
                            { backgroundColor: colors.border },
                        ]}
                    />
                    <FilterPill
                        label={t('library.filters.downloaded')}
                        icon="download"
                        onPress={() => navigation.navigate('DownloadManager')}
                        accessibilityLabel={t('library.a11y.openDownloads')}
                    />
                    <FilterPill
                        label={t('library.filters.history')}
                        icon="history"
                        onPress={() => navigation.navigate('History')}
                        accessibilityLabel={t('library.a11y.openHistory')}
                    />
                </ScrollView>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={gutter ? [styles.filtersExtra, gutter] : undefined}
                    contentContainerStyle={styles.sortContent}
                >
                    <Text
                        size="xs"
                        color="textDisabled"
                        weight="bold"
                        style={styles.sortLabel}
                    >
                        {t('library.sort.label')}
                    </Text>
                    {SORTS.map(item => {
                        const label = t(item.labelKey);
                        return (
                            <SortChip
                                key={item.key}
                                label={label}
                                selected={sort === item.key}
                                onPress={() => setSort(item.key)}
                                accessibilityLabel={t('library.a11y.sortBy', {
                                    label,
                                })}
                            />
                        );
                    })}
                </ScrollView>
            </View>
            {sorted.length === 0 ? (
                <ScrollView
                    contentContainerStyle={[styles.emptyContent, column]}
                >
                    <ContentUnavailable
                        icon={emptyCopy.icon}
                        title={emptyCopy.title}
                        description={emptyCopy.description}
                        action={
                            emptyCopy.action
                                ? {
                                      label: emptyCopy.action.label,
                                      icon: emptyCopy.action.icon,
                                      onPress: emptyCopy.action.onPress,
                                  }
                                : undefined
                        }
                        style={styles.emptyBox}
                    />
                </ScrollView>
            ) : (
                <ScrollView
                    contentContainerStyle={[styles.listContent, column]}
                    showsVerticalScrollIndicator={false}
                >
                    {sorted.map(row => (
                        <LibraryRow
                            key={row.key}
                            row={row}
                            onPress={() => openRow(row)}
                            onMore={
                                row.kind === 'liked'
                                    ? () => openMore(row.item)
                                    : undefined
                            }
                        />
                    ))}
                </ScrollView>
            )}
        </Screen>
    );
}

const styles = StyleSheet.create({
    filtersOuter: {
        gap: space.xs,
        paddingBottom: space.sm,
    },
    filtersExtra: {
        paddingHorizontal: 0,
    },
    filtersContent: {
        paddingHorizontal: space.lg,
        paddingTop: space.sm,
        paddingBottom: space.xs,
        gap: space.sm,
        alignItems: 'center',
    },
    filterDivider: {
        width: 1,
        height: 22,
        marginHorizontal: space.xs,
    },
    sortContent: {
        paddingHorizontal: space.lg,
        alignItems: 'center',
        gap: space.lg,
    },
    sortLabel: {
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    sortChip: {
        paddingTop: space.xs,
        alignItems: 'center',
        minHeight: 36,
        justifyContent: 'center',
    },
    sortUnderline: {
        height: 2,
        width: '100%',
        borderRadius: 1,
        marginTop: 3,
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        minHeight: 36,
        paddingHorizontal: space.md,
        borderRadius: radius.full,
        borderWidth: StyleSheet.hairlineWidth,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
        minHeight: 64,
    },
    rowText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    listContent: {
        paddingBottom: space.xl,
    },
    emptyContent: {
        flexGrow: 1,
    },
    emptyBox: {
        flex: 1,
        paddingVertical: space['3xl'],
    },
});
