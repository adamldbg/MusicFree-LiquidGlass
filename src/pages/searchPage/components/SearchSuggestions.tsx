import { useNavigation } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';

import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { useAccounts } from '@/core/accounts';
import { useLocalCollections, useLocalMusicList } from '@/core/localMusic';
import { player } from '@/core/player';
import { FAVORITE_PLAYLIST_ID, useLocalPlaylists } from '@/core/playlist';
import { catalogSearch, PROVIDER_LABEL } from '@/core/search';
import { radius, space, useColors } from '@/design';
import { useT } from '@/i18n';
import { firstNonBlank } from '@/utils/text';
import { useLocalMusicCover } from '@/widgets/hooks/useLocalMusicCover';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';
import { SearchSourcesStatus } from '@/widgets/SearchSourcesStatus';

import { useSearchHistory } from '../lib/history';

import type { SearchType } from '../lib/searchTypes';
import type { LocalCollection } from '@/core/localMusic';
import type { LocalPlaylist } from '@/core/playlist';
import type {
    CatalogProviderId,
    CatalogProviderInfo,
    CatalogSearchItem,
    CatalogSearchType,
} from '@/core/search';
import type {
    AlbumItemBase,
    ArtistItem,
    MediaRef,
    MusicItem,
    PlaylistItemBase,
} from '@/types';

const MAX_HISTORY = 4;
const MAX_TRACKS = 6;
const MAX_COLLECTIONS = 4;
const MAX_PLAYLISTS = 4;

function normalize(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function matches(query: string, ...values: (string | undefined)[]): boolean {
    const q = normalize(query);
    if (!q) {
        return false;
    }
    return values.some(value => value != null && normalize(value).includes(q));
}

function LocalTrackSuggestion({
    item,
    onPress,
}: {
    item: MusicItem;
    onPress: () => void;
}) {
    const t = useT();
    const artwork = useLocalMusicCover(item);
    const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
    const artist = firstNonBlank(item.artist) ?? t('media.unknownArtist');
    return (
        <ListItem
            onPress={onPress}
            accessibilityLabel={`${title}, ${artist}`}
            leading={
                <MediaCover
                    source={artwork ?? firstNonBlank(item.artwork)}
                    fallbackIcon="disc-3"
                    size={44}
                    radius={radius.md}
                />
            }
            title={
                <Text size="md" weight="medium" numberOfLines={1}>
                    {title}
                </Text>
            }
            subtitle={
                <Text size="sm" color="textSecondary" numberOfLines={1}>
                    {artist}
                </Text>
            }
            trailing={
                <IconButton
                    icon="ellipsis-vertical"
                    edgeAlign="end"
                    accessibilityLabel={t('musicRow.a11y.more', {
                        title,
                    })}
                    onPress={() =>
                        showMusicItemOptionsPanel({
                            item,
                            source: { kind: 'generic' },
                        })
                    }
                />
            }
        />
    );
}

function LocalCollectionSuggestion({
    view,
    item,
    onPress,
}: {
    view: 'albums' | 'artists';
    item: Extract<LocalCollection, { kind: 'album' | 'artist' }>;
    onPress: () => void;
}) {
    const t = useT();
    const coverRef =
        'coverRef' in item
            ? (item.coverRef as MediaRef | undefined)
            : undefined;
    const artwork = useLocalMusicCover(coverRef);
    const isAlbum = view === 'albums';
    const title = isAlbum
        ? firstNonBlank(
              (item as Extract<LocalCollection, { kind: 'album' }>).album,
          ) ?? t('media.unknownAlbum')
        : firstNonBlank(
              (item as Extract<LocalCollection, { kind: 'artist' }>).artist,
          ) ?? t('media.unknownArtist');
    const subtitle = isAlbum
        ? `${t('library.types.album')} · ${t('media.songCount', {
              count: item.count,
          })}`
        : `${t('library.types.artist')} · ${t('media.songCount', {
              count: item.count,
          })}`;
    return (
        <ListItem
            onPress={onPress}
            accessibilityLabel={`${title}, ${subtitle}`}
            leading={
                <MediaCover
                    source={artwork}
                    fallbackIcon={isAlbum ? 'disc-3' : 'user-round'}
                    size={44}
                    round={!isAlbum}
                />
            }
            title={
                <Text size="md" weight="medium" numberOfLines={1}>
                    {title}
                </Text>
            }
            subtitle={
                <Text size="sm" color="textSecondary" numberOfLines={1}>
                    {subtitle}
                </Text>
            }
        />
    );
}

function PlaylistSuggestion({
    item,
    onPress,
}: {
    item: LocalPlaylist;
    onPress: () => void;
}) {
    const t = useT();
    const title =
        item.kind === 'favorite'
            ? t('media.favoritePlaylist')
            : item.title.trim() || t('media.unknownTitle');
    const subtitle = t('media.songCount', { count: item.musicCount });
    return (
        <ListItem
            onPress={onPress}
            accessibilityLabel={`${title}, ${subtitle}`}
            leading={
                <MediaCover
                    source={item.artwork}
                    fallbackIcon={
                        item.kind === 'favorite' ? 'heart' : 'list-music'
                    }
                    size={44}
                    radius={radius.md}
                />
            }
            title={
                <Text size="md" weight="medium" numberOfLines={1}>
                    {title}
                </Text>
            }
            subtitle={
                <Text size="sm" color="textSecondary" numberOfLines={1}>
                    {subtitle}
                </Text>
            }
        />
    );
}

/**
 * Suggestions affichées pendant la saisie : historique correspondant + résultats
 * réels de la bibliothèque locale (playlists, titres, albums, artistes).
 */
export function SearchSuggestions({
    query,
    onSubmit,
    providerInfos,
}: {
    query: string;
    /** Soumettre une recherche (historique → résultats en ligne) */
    onSubmit: (query: string) => void;
    providerInfos: readonly CatalogProviderInfo[];
}) {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const { spotifyConnected } = useAccounts();
    const history = useSearchHistory();
    const playlists = useLocalPlaylists();
    const albums = useLocalCollections('albums');
    const artists = useLocalCollections('artists');
    const allLocalTracks = useLocalMusicList();

    const historyMatches = useMemo(
        () =>
            history.filter(term => matches(query, term)).slice(0, MAX_HISTORY),
        [history, query],
    );
    const playlistMatches = useMemo(
        () =>
            playlists
                .filter(item =>
                    matches(
                        query,
                        item.kind === 'favorite'
                            ? t('media.favoritePlaylist')
                            : item.title,
                        item.description,
                    ),
                )
                .slice(0, MAX_PLAYLISTS),
        [playlists, query, t],
    );
    const albumMatches = useMemo(
        () =>
            albums
                .filter(
                    item =>
                        item.kind === 'album' &&
                        matches(query, item.album, item.albumArtist),
                )
                .slice(0, MAX_COLLECTIONS),
        [albums, query],
    );
    const artistMatches = useMemo(
        () =>
            artists
                .filter(
                    item =>
                        item.kind === 'artist' && matches(query, item.artist),
                )
                .slice(0, MAX_COLLECTIONS),
        [artists, query],
    );

    // Titres locaux : uniquement sur Android (le scan local n'existe que là)
    const localTracks = useMemo(
        () =>
            Platform.OS === 'android'
                ? allLocalTracks
                      .filter(item =>
                          matches(query, item.title, item.artist, item.album),
                      )
                      .slice(0, MAX_TRACKS)
                : [],
        [allLocalTracks, query],
    );

    // ——— Suggestions en ligne réelles (Deezer/Apple publics + Spotify connecté) ———
    const [onlineGroups, setOnlineGroups] = useState<
        {
            key: string;
            provider: CatalogProviderId;
            type: SearchType;
            items: CatalogSearchItem[];
        }[]
    >([]);
    const [onlineLoading, setOnlineLoading] = useState(false);
    const [onlineDone, setOnlineDone] = useState(false);
    const [onlineError, setOnlineError] = useState<string>();
    const trimmedQuery = query.trim();
    useEffect(() => {
        if (trimmedQuery.length < 2) {
            setOnlineGroups([]);
            setOnlineError(undefined);
            setOnlineLoading(false);
            setOnlineDone(false);
            return;
        }
        let cancelled = false;
        setOnlineLoading(true);
        setOnlineError(undefined);
        const timer = setTimeout(() => {
            const providers: CatalogProviderId[] = [
                ...(spotifyConnected
                    ? (['spotify'] as CatalogProviderId[])
                    : []),
                'deezer',
                'apple',
            ];
            const types: SearchType[] = [
                'music',
                'artist',
                'album',
                'playlist',
            ];
            const tasks: {
                provider: CatalogProviderId;
                type: SearchType;
                promise: ReturnType<typeof catalogSearch.search>;
            }[] = [];
            for (const provider of providers) {
                for (const type of types) {
                    if (!catalogSearch.supports(provider, type)) {
                        continue;
                    }
                    tasks.push({
                        provider,
                        type,
                        promise: catalogSearch.search(
                            provider,
                            type as CatalogSearchType,
                            trimmedQuery,
                            1,
                        ),
                    });
                }
            }
            Promise.allSettled(tasks.map(task => task.promise)).then(
                results => {
                    if (cancelled) {
                        return;
                    }
                    const groups: typeof onlineGroups = [];
                    let failures = 0;
                    let lastError = '';
                    results.forEach((result, i) => {
                        const task = tasks[i];
                        if (!task) {
                            return;
                        }
                        if (result.status === 'rejected') {
                            failures += 1;
                            const reason: unknown = result.reason;
                            lastError =
                                reason instanceof Error
                                    ? reason.message
                                    : String(reason);
                            return;
                        }
                        const items = result.value.data.slice(0, 3);
                        if (items.length > 0) {
                            groups.push({
                                key: `${task.provider}:${task.type}`,
                                provider: task.provider,
                                type: task.type,
                                items,
                            });
                        }
                    });
                    // Erreur seulement si aucune source n'a répondu (ex. réseau coupé)
                    setOnlineError(
                        failures === tasks.length && failures > 0
                            ? lastError || t('search.onlineSearchFailed')
                            : undefined,
                    );
                    setOnlineGroups(groups);
                    setOnlineLoading(false);
                    setOnlineDone(true);
                },
            );
        }, 450);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [trimmedQuery, spotifyConnected, t]);

    const onlineTracks = useMemo<MusicItem[]>(() => {
        const tracks: MusicItem[] = [];
        for (const group of onlineGroups) {
            if (group.type !== 'music') {
                continue;
            }
            for (const item of group.items) {
                const track = item as MusicItem;
                if (track.url) {
                    tracks.push(track);
                }
            }
        }
        return tracks;
    }, [onlineGroups]);

    const openSuggestion = (
        group: {
            provider: CatalogProviderId;
            type: SearchType;
        },
        item: CatalogSearchItem,
    ) => {
        if (group.type === 'music') {
            const track = item as MusicItem;
            if (!track.url) {
                showToast(t('search.previewUnavailable'), { type: 'info' });
                return;
            }
            player.replaceQueueAndPlay(track, onlineTracks).catch(() => {});
            return;
        }
        const id = (item as { id?: string }).id;
        if (
            id &&
            (group.provider === 'spotify' ||
                group.provider === 'deezer' ||
                group.provider === 'apple')
        ) {
            const artistItem = item as ArtistItem;
            const mediaItem = item as AlbumItemBase | PlaylistItemBase;
            navigation.navigate('CatalogDetail', {
                provider: group.provider,
                type: group.type,
                id,
                title:
                    group.type === 'artist'
                        ? artistItem.name
                        : mediaItem.title ?? '',
                subtitle:
                    group.type === 'artist'
                        ? artistItem.description
                        : mediaItem.artist,
                artwork:
                    group.type === 'artist'
                        ? artistItem.avatar
                        : mediaItem.artwork,
            });
            return;
        }
        onSubmit(trimmedQuery);
    };

    const nothing =
        historyMatches.length === 0 &&
        playlistMatches.length === 0 &&
        albumMatches.length === 0 &&
        artistMatches.length === 0 &&
        localTracks.length === 0 &&
        onlineGroups.length === 0 &&
        !onlineLoading;

    const openCollection = (
        view: 'albums' | 'artists',
        item: Extract<LocalCollection, { kind: 'album' | 'artist' }>,
    ) => {
        if (view === 'albums') {
            navigation.navigate('LocalCollectionDetail', {
                view: 'albums',
                collectionKey: (
                    item as Extract<LocalCollection, { kind: 'album' }>
                ).key,
                title:
                    firstNonBlank(
                        (item as Extract<LocalCollection, { kind: 'album' }>)
                            .album,
                    ) ?? t('media.unknownAlbum'),
            });
        } else {
            const artist = (
                item as Extract<LocalCollection, { kind: 'artist' }>
            ).artist;
            navigation.navigate('LocalCollectionDetail', {
                view: 'artists',
                collectionKey: artist,
                title: firstNonBlank(artist) ?? t('media.unknownArtist'),
            });
        }
    };

    return (
        <ScrollView
            style={styles.root}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
        >
            <View style={styles.header}>
                <Text size="md" weight="bold">
                    {onlineLoading
                        ? t('search.onlineSearching')
                        : t('search.onlineSuggestionsTitle')}
                </Text>
                <Text size="xs" color="textSecondary">
                    {t('search.onlineSuggestionsHint')}
                </Text>
            </View>
            {onlineLoading ? (
                <ActivityIndicator
                    style={styles.onlineLoader}
                    size="small"
                    color={colors.primary}
                />
            ) : null}
            {onlineError ? (
                <Text size="sm" color="danger" style={styles.onlineError}>
                    {t('search.onlineSearchFailed')} : {onlineError}
                </Text>
            ) : null}
            {onlineGroups.map(group =>
                group.items.map(item => {
                    const music = item as MusicItem;
                    const artist = item as ArtistItem;
                    const media = item as AlbumItemBase | PlaylistItemBase;
                    const title =
                        group.type === 'music'
                            ? music.title
                            : group.type === 'artist'
                            ? artist.name
                            : media.title ?? '';
                    const subtitle = [
                        group.type === 'music'
                            ? music.artist
                            : group.type === 'artist'
                            ? t('media.type.artist')
                            : group.type === 'album'
                            ? media.artist
                            : media.artist,
                        PROVIDER_LABEL[group.provider],
                    ]
                        .filter(Boolean)
                        .join(' · ');
                    const artwork =
                        group.type === 'music'
                            ? music.artwork
                            : group.type === 'artist'
                            ? artist.avatar
                            : media.artwork;
                    const id =
                        (item as { id?: string }).id ?? `${group.key}:${title}`;
                    return (
                        <ListItem
                            key={`online-${group.key}-${id}`}
                            onPress={() => openSuggestion(group, item)}
                            accessibilityLabel={`${title}, ${subtitle}`}
                            leading={
                                <MediaCover
                                    source={artwork}
                                    fallbackIcon={
                                        group.type === 'artist'
                                            ? 'user-round'
                                            : group.type === 'playlist'
                                            ? 'list-music'
                                            : group.type === 'album'
                                            ? 'disc-3'
                                            : 'disc-3'
                                    }
                                    size={44}
                                    round={group.type === 'artist'}
                                    radius={radius.md}
                                />
                            }
                            title={
                                <Text
                                    size="md"
                                    weight="medium"
                                    numberOfLines={1}
                                >
                                    {title}
                                </Text>
                            }
                            subtitle={
                                <Text
                                    size="sm"
                                    color="textSecondary"
                                    numberOfLines={1}
                                >
                                    {subtitle}
                                </Text>
                            }
                            trailing={
                                group.type === 'music' ? (
                                    <IconButton
                                        icon="ellipsis-vertical"
                                        edgeAlign="end"
                                        accessibilityLabel={t(
                                            'musicRow.a11y.more',
                                            { title },
                                        )}
                                        onPress={() =>
                                            showMusicItemOptionsPanel({
                                                item: music,
                                                source: { kind: 'generic' },
                                            })
                                        }
                                    />
                                ) : undefined
                            }
                        />
                    );
                }),
            )}
            {onlineDone && onlineGroups.length === 0 && !onlineError ? (
                <Text size="sm" color="textSecondary" style={styles.empty}>
                    {t('search.noOnlineResults')}
                </Text>
            ) : null}

            <View style={styles.header}>
                <Text size="md" weight="bold">
                    {t('search.suggestionsTitle')}
                </Text>
                <Text size="xs" color="textSecondary">
                    {t('search.suggestionsHint')}
                </Text>
            </View>

            {historyMatches.map(term => (
                <ListItem
                    key={`history-${term}`}
                    onPress={() => onSubmit(term)}
                    accessibilityLabel={t('search.suggestionHistory', {
                        query: term,
                    })}
                    leading={
                        <View style={styles.iconWell}>
                            <Icon
                                name="history"
                                size="md"
                                color="textSecondary"
                            />
                        </View>
                    }
                    title={
                        <Text size="md" numberOfLines={1}>
                            {term}
                        </Text>
                    }
                    subtitle={
                        <Text size="xs" color="textSecondary" numberOfLines={1}>
                            {t('search.suggestionsTitle')}
                        </Text>
                    }
                />
            ))}

            {localTracks.map(item => (
                <LocalTrackSuggestion
                    key={`track-${item.platform}-${item.id}`}
                    item={item}
                    onPress={() => {
                        player
                            .replaceQueueAndPlay(item, localTracks)
                            .catch(() => {});
                    }}
                />
            ))}

            {playlistMatches.map(item => (
                <PlaylistSuggestion
                    key={`playlist-${item.id}`}
                    item={item}
                    onPress={() =>
                        navigation.navigate('PlaylistDetail', {
                            id:
                                item.kind === 'favorite'
                                    ? FAVORITE_PLAYLIST_ID
                                    : item.id,
                        })
                    }
                />
            ))}

            {albumMatches.map(item => (
                <LocalCollectionSuggestion
                    key={`album-${item.kind === 'album' ? item.key : ''}`}
                    view="albums"
                    item={item as Extract<LocalCollection, { kind: 'album' }>}
                    onPress={() =>
                        openCollection(
                            'albums',
                            item as Extract<LocalCollection, { kind: 'album' }>,
                        )
                    }
                />
            ))}

            {artistMatches.map(item => (
                <LocalCollectionSuggestion
                    key={`artist-${item.kind === 'artist' ? item.artist : ''}`}
                    view="artists"
                    item={item as Extract<LocalCollection, { kind: 'artist' }>}
                    onPress={() =>
                        openCollection(
                            'artists',
                            item as Extract<
                                LocalCollection,
                                { kind: 'artist' }
                            >,
                        )
                    }
                />
            ))}

            {nothing ? (
                <Text size="sm" color="textSecondary" style={styles.empty}>
                    {t('search.noSuggestions')}
                </Text>
            ) : null}
            <SearchSourcesStatus infos={providerInfos} compact />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
    },
    content: {
        paddingBottom: space.xl,
    },
    header: {
        paddingHorizontal: space.lg,
        paddingTop: space.sm,
        paddingBottom: space.xs,
        gap: 2,
    },
    iconWell: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    empty: {
        paddingHorizontal: space.lg,
        paddingVertical: space.lg,
    },
    onlineLoader: {
        alignSelf: 'flex-start',
        marginHorizontal: space.lg,
        marginVertical: space.xs,
    },
    onlineError: {
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
    },
});
