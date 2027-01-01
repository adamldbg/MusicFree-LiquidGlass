import {
    useNavigation,
    useRoute,
    type RouteProp,
} from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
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
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Icon } from '@/components/ui/Icon';
import { ListItem } from '@/components/ui/ListItem';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { useDownloadedList, type DownloadedEntry } from '@/core/download';
import { useLocalCollections, type LocalCollection } from '@/core/localMusic';
import { player } from '@/core/player';
import {
    useLocalPlaylists,
    useStarredPlaylists,
    type LocalPlaylist,
    type StarredPlaylist,
} from '@/core/playlist';
import { borderWidth, layout, radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn, useGutterExtra } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { stash } from '@/infra/stash';
import { localizedPlatform } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';
import { BottomTabBar } from '@/widgets/BottomTabBar';
import { CollectionCover } from '@/widgets/CollectionCover';
import { MusicBar } from '@/widgets/MusicBar';

import type { IconName } from '@/components/ui/icons.generated';
import type { MusicItem, PlaylistItemBase } from '@/types';

export type LibraryParams = { fromTab?: boolean } | undefined;

type FilterKey = 'playlists' | 'albums' | 'artists' | 'downloaded';

const FILTERS: readonly {
    key: FilterKey;
    labelKey:
        | 'library.filters.playlists'
        | 'library.filters.albums'
        | 'library.filters.artists'
        | 'library.filters.downloaded';
    icon: IconName;
}[] = [
    {
        key: 'playlists',
        labelKey: 'library.filters.playlists',
        icon: 'list-music',
    },
    { key: 'albums', labelKey: 'library.filters.albums', icon: 'disc-3' },
    { key: 'artists', labelKey: 'library.filters.artists', icon: 'user-round' },
    {
        key: 'downloaded',
        labelKey: 'library.filters.downloaded',
        icon: 'download',
    },
];

type LibraryRow =
    | { kind: 'localPlaylist'; key: string; item: LocalPlaylist }
    | { kind: 'starredPlaylist'; key: string; item: StarredPlaylist }
    | {
          kind: 'album';
          key: string;
          item: Extract<LocalCollection, { kind: 'album' }>;
      }
    | {
          kind: 'artist';
          key: string;
          item: Extract<LocalCollection, { kind: 'artist' }>;
      }
    | { kind: 'downloaded'; key: string; item: DownloadedEntry };

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function FilterPill({
    label,
    icon,
    selected,
    onPress,
}: {
    label: string;
    icon: IconName;
    selected: boolean;
    onPress: () => void;
}) {
    const colors = useColors();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.96);
    return (
        <AnimatedPressable
            onPress={onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            style={[
                styles.pill,
                {
                    backgroundColor: selected
                        ? colors.primary
                        : colors.surfaceVariant,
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

function LibraryRowView({
    row,
    onPress,
}: {
    row: LibraryRow;
    onPress: () => void;
}) {
    const t = useT();
    const colors = useColors();
    const COVER_SIZE = 52;

    if (row.kind === 'album') {
        const album = firstNonBlank(row.item.album) ?? t('media.unknownAlbum');
        const artist =
            firstNonBlank(row.item.albumArtist) ?? t('media.unknownArtist');
        return (
            <ListItem
                onPress={onPress}
                accessibilityLabel={`${t(
                    'library.types.album',
                )}, ${album}, ${artist}, ${t('media.songCount', {
                    count: row.item.count,
                })}`}
                leading={
                    <CollectionCover
                        coverRef={row.item.coverRef}
                        fallbackIcon="disc-3"
                        size={COVER_SIZE}
                    />
                }
                title={
                    <Text size="md" weight="bold" numberOfLines={1}>
                        {album}
                    </Text>
                }
                subtitle={
                    <Text size="sm" color="textSecondary" numberOfLines={1}>
                        {`${t('library.types.album')} · ${artist} · ${t(
                            'media.songCount',
                            { count: row.item.count },
                        )}`}
                    </Text>
                }
            />
        );
    }

    if (row.kind === 'artist') {
        const name = firstNonBlank(row.item.artist) ?? t('media.unknownArtist');
        return (
            <ListItem
                onPress={onPress}
                accessibilityLabel={`${t('library.types.artist')}, ${name}, ${t(
                    'media.songCount',
                    { count: row.item.count },
                )}`}
                leading={
                    <CollectionCover
                        coverRef={row.item.coverRef}
                        fallbackIcon="user-round"
                        size={COVER_SIZE}
                        round
                    />
                }
                title={
                    <Text size="md" weight="bold" numberOfLines={1}>
                        {name}
                    </Text>
                }
                subtitle={
                    <Text size="sm" color="textSecondary" numberOfLines={1}>
                        {`${t('library.types.artist')} · ${t(
                            'media.songCount',
                            { count: row.item.count },
                        )}`}
                    </Text>
                }
            />
        );
    }

    if (row.kind === 'downloaded') {
        const item = row.item.item as MusicItem;
        const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
        const artist = firstNonBlank(item.artist) ?? t('media.unknownArtist');
        return (
            <ListItem
                onPress={onPress}
                accessibilityLabel={`${title}, ${artist}, ${t(
                    'library.types.downloaded',
                )}`}
                leading={
                    <MediaCover
                        source={firstNonBlank(item.artwork)}
                        fallbackIcon="download"
                        size={COVER_SIZE}
                        radius={radius.lg}
                    />
                }
                title={
                    <Text size="md" weight="bold" numberOfLines={1}>
                        {title}
                    </Text>
                }
                subtitle={
                    <Text size="sm" color="textSecondary" numberOfLines={1}>
                        {`${t('library.types.downloaded')} · ${artist}`}
                    </Text>
                }
            />
        );
    }

    if (row.kind === 'starredPlaylist') {
        const item = row.item;
        const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
        const platform = localizedPlatform(
            item.platform,
            t('media.localPlatform'),
        );
        const count =
            typeof item.worksNum === 'number' && Number.isFinite(item.worksNum)
                ? t('media.songCount', { count: item.worksNum })
                : undefined;
        return (
            <ListItem
                onPress={onPress}
                accessibilityLabel={[
                    t('library.types.remotePlaylist'),
                    title,
                    platform,
                    count,
                ]
                    .filter(Boolean)
                    .join(', ')}
                leading={
                    <MediaCover
                        source={firstNonBlank(item.artwork, item.coverImg)}
                        fallbackIcon="list-music"
                        size={COVER_SIZE}
                        radius={radius.lg}
                    />
                }
                title={
                    <Text size="md" weight="bold" numberOfLines={1}>
                        {title}
                    </Text>
                }
                subtitle={
                    <Text size="sm" color="textSecondary" numberOfLines={1}>
                        {[t('library.types.remotePlaylist'), platform, count]
                            .filter(Boolean)
                            .join(' · ')}
                    </Text>
                }
            />
        );
    }

    const item = row.item;
    const isFavorite = item.kind === 'favorite';
    const title = isFavorite
        ? t('media.favoritePlaylist')
        : item.title.trim() || t('media.unknownTitle');
    return (
        <ListItem
            onPress={onPress}
            accessibilityLabel={`${title}, ${t('library.types.playlist')}, ${t(
                'media.songCount',
                { count: item.musicCount },
            )}`}
            leading={
                isFavorite ? (
                    <View
                        style={[
                            styles.favoriteWell,
                            { backgroundColor: colors.surfaceVariant },
                        ]}
                    >
                        <Icon name="heart" size="lg" color="textSecondary" />
                    </View>
                ) : (
                    <MediaCover
                        source={item.artwork}
                        fallbackIcon="list-music"
                        size={COVER_SIZE}
                        radius={radius.lg}
                    />
                )
            }
            title={
                <Text size="md" weight="bold" numberOfLines={1}>
                    {title}
                </Text>
            }
            subtitle={
                <Text size="sm" color="textSecondary" numberOfLines={1}>
                    {`${t('library.types.playlist')} · ${t('media.songCount', {
                        count: item.musicCount,
                    })}`}
                </Text>
            }
        />
    );
}

/**
 * Bibliothèque : filtres en pastilles (Playlists, Albums, Artistes, Téléchargés)
 * et liste de lignes avec pochette, nom et type. Les albums / artistes viennent
 * de la musique locale analysée ; un raccourci ouvre l'écran de musique locale
 * pour lancer l'analyse ou gérer les permissions.
 */
export default function LibraryScreen() {
    const t = useT();
    const navigation = useNavigation();
    const back = useBackAction();
    const route = useRoute<RouteProp<{ Library: LibraryParams }, 'Library'>>();
    const fromTab = route.params?.fromTab === true;
    const column = useContentColumn('list');
    const gutter = useGutterExtra();
    const [filter, setFilter] = useState<FilterKey>('playlists');

    const localPlaylists = useLocalPlaylists();
    const starredPlaylists = useStarredPlaylists();
    const albums = useLocalCollections('albums');
    const artists = useLocalCollections('artists');
    const downloaded = useDownloadedList();

    const rows = useMemo<LibraryRow[]>(() => {
        if (filter === 'playlists') {
            return [
                ...localPlaylists.map(row => ({
                    kind: 'localPlaylist' as const,
                    key: `local-${row.id}`,
                    item: row,
                })),
                ...starredPlaylists.map(row => ({
                    kind: 'starredPlaylist' as const,
                    key: `starred-${row.platform}-${row.id}`,
                    item: row,
                })),
            ];
        }
        if (filter === 'albums') {
            return albums.map(row => ({
                kind: 'album' as const,
                key: row.key,
                item: row,
            }));
        }
        if (filter === 'artists') {
            return artists.map(row => ({
                kind: 'artist' as const,
                key: row.artist,
                item: row,
            }));
        }
        return downloaded.map(row => ({
            kind: 'downloaded' as const,
            key: row.mediaKey,
            item: row,
        }));
    }, [filter, localPlaylists, starredPlaylists, albums, artists, downloaded]);

    const openRow = (row: LibraryRow) => {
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
        const list = downloaded.map(entry => entry.item as MusicItem);
        player
            .replaceQueueAndPlay(row.item.item as MusicItem, list)
            .catch(() => {});
    };

    const openLocalMusic = () => navigation.navigate('LocalMusic');

    const emptyCopy = (() => {
        if (filter === 'albums') {
            return {
                icon: 'disc-3' as IconName,
                title: t('library.empty.albumsTitle'),
                description: t('library.empty.albumsDescription'),
                action: Platform.OS === 'android' ? openLocalMusic : undefined,
            };
        }
        if (filter === 'artists') {
            return {
                icon: 'user-round' as IconName,
                title: t('library.empty.artistsTitle'),
                description: t('library.empty.artistsDescription'),
                action: Platform.OS === 'android' ? openLocalMusic : undefined,
            };
        }
        if (filter === 'downloaded') {
            return {
                icon: 'download' as IconName,
                title: t('library.empty.downloadedTitle'),
                description: t('library.empty.downloadedDescription'),
                action: undefined,
            };
        }
        return {
            icon: 'list-music' as IconName,
            title: t('library.empty.playlistsTitle'),
            description: t('library.empty.playlistsDescription'),
            action: undefined,
        };
    })();

    return (
        <Screen edges={[]}>
            <AppBar
                title={t('library.title')}
                leading={fromTab ? undefined : back}
                actions={[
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
                    {FILTERS.map(item => (
                        <FilterPill
                            key={item.key}
                            label={t(item.labelKey)}
                            icon={item.icon}
                            selected={filter === item.key}
                            onPress={() => setFilter(item.key)}
                        />
                    ))}
                </ScrollView>
            </View>
            {rows.length === 0 ? (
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
                                      label: t('library.openLocalMusic'),
                                      icon: 'folder-open',
                                      onPress: emptyCopy.action,
                                  }
                                : undefined
                        }
                        style={styles.emptyBox}
                    />
                </ScrollView>
            ) : (
                <FlashList
                    data={rows}
                    keyExtractor={row => row.key}
                    extraData={`${filter}-${rows.length}`}
                    contentContainerStyle={[styles.listContent, column]}
                    showsVerticalScrollIndicator={false}
                    renderItem={({ item }) => (
                        <LibraryRowView
                            row={item}
                            onPress={() => openRow(item)}
                        />
                    )}
                />
            )}
            <MusicBar bottomInset={false} />
            <BottomTabBar active="library" />
        </Screen>
    );
}

const styles = StyleSheet.create({
    filtersOuter: {
        borderBottomWidth: borderWidth.hairline,
        borderBottomColor: 'transparent',
    },
    filtersExtra: {
        paddingHorizontal: 0,
    },
    filtersContent: {
        paddingHorizontal: layout.screenGutter,
        paddingTop: space.md,
        paddingBottom: space.sm,
        gap: space.sm,
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        minHeight: 36,
        paddingHorizontal: space.lg,
        borderRadius: radius.full,
    },
    favoriteWell: {
        width: 52,
        height: 52,
        borderRadius: radius.lg,
        alignItems: 'center',
        justifyContent: 'center',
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
