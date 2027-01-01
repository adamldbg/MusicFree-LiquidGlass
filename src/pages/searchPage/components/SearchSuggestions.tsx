import { useNavigation } from '@react-navigation/native';
import { useMemo } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { ListItem } from '@/components/ui/ListItem';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { useLocalCollections, useLocalMusicList } from '@/core/localMusic';
import { player } from '@/core/player';
import { FAVORITE_PLAYLIST_ID, useLocalPlaylists } from '@/core/playlist';
import { radius, space } from '@/design';
import { useT } from '@/i18n';
import { firstNonBlank } from '@/utils/text';
import { useLocalMusicCover } from '@/widgets/hooks/useLocalMusicCover';

import { useSearchHistory } from '../lib/history';

import type { LocalCollection } from '@/core/localMusic';
import type { LocalPlaylist } from '@/core/playlist';
import type { MediaRef, MusicItem } from '@/types';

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
}: {
    query: string;
    /** Soumettre une recherche (historique → résultats en ligne) */
    onSubmit: (query: string) => void;
}) {
    const t = useT();
    const navigation = useNavigation();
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

    const nothing =
        historyMatches.length === 0 &&
        playlistMatches.length === 0 &&
        albumMatches.length === 0 &&
        artistMatches.length === 0 &&
        localTracks.length === 0;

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
});
