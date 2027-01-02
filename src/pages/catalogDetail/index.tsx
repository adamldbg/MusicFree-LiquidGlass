/**
 * Détail d'une collection de catalogue intégré (album / artiste / playlist Deezer,
 * Apple Music ou Spotify connecté). Affiche uniquement les morceaux réels renvoyés
 * par l'API ; la lecture lance l'extrait réel quand il existe, sinon l'explique.
 */
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    View,
    useWindowDimensions,
} from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { MediaCover } from '@/components/ui/MediaCover';
import { MediaList } from '@/components/ui/MediaList';
import { Text } from '@/components/ui/Text';
import { player } from '@/core/player';
import { catalogSearch } from '@/core/search';
import { radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useT } from '@/i18n';
import { mediaKey } from '@/utils/media';
import { MusicRow } from '@/widgets/MusicRow';
import { showAddToPlaylistPanel } from '@/widgets/overlays/AddToPlaylistPanel';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';

import type { CatalogCollection } from '@/core/search';
import type { MusicItem } from '@/types';

export interface CatalogDetailParams {
    provider: 'spotify' | 'deezer' | 'apple';
    type: 'album' | 'artist' | 'playlist';
    id: string;
    title: string;
    subtitle?: string;
    artwork?: string;
}

export default function CatalogDetailPage() {
    const t = useT();
    const colors = useColors();
    const back = useBackAction();
    const { width } = useWindowDimensions();
    const route =
        useRoute<
            RouteProp<{ CatalogDetail: CatalogDetailParams }, 'CatalogDetail'>
        >();
    const { provider, type, id, title, subtitle, artwork } = route.params;

    const [collection, setCollection] = useState<CatalogCollection>();
    const [error, setError] = useState<string>();
    const [loading, setLoading] = useState(true);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(undefined);
        setCollection(undefined);
        catalogSearch
            .getCollection(provider, type, id)
            .then(result => {
                if (!cancelled) {
                    setCollection(result);
                    setLoading(false);
                }
            })
            .catch((err: unknown) => {
                if (!cancelled) {
                    setError(
                        err instanceof Error && err.message
                            ? err.message
                            : t('feedback.loadFailed'),
                    );
                    setLoading(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [provider, type, id, reloadKey, t]);

    const retry = useCallback(() => setReloadKey(key => key + 1), []);

    const tracks = useMemo(() => collection?.tracks ?? [], [collection]);
    const handlePlay = useCallback(
        (item: MusicItem) => {
            if (!item.url) {
                showToast(t('search.previewUnavailable'), { type: 'info' });
                return;
            }
            player.replaceQueueAndPlay(item, tracks).catch(() => {});
        },
        [t, tracks],
    );
    const openItemMenu = useCallback((item: MusicItem) => {
        showMusicItemOptionsPanel({ item, source: { kind: 'generic' } });
    }, []);
    const addAllToPlaylist = useCallback(() => {
        if (tracks.length > 0) {
            showAddToPlaylistPanel({
                items: tracks,
                suggestedPlaylistName: collection?.title || title,
            });
        }
    }, [tracks, collection?.title, title]);
    const renderItem = useCallback(
        ({ item }: { item: MusicItem }) => (
            <MusicRow
                item={item}
                onPress={handlePlay}
                onMore={openItemMenu}
                showCover
            />
        ),
        [handlePlay, openItemMenu],
    );

    const header = (
        <View style={styles.header}>
            <MediaCover
                source={collection?.artwork || artwork}
                fallbackIcon={type === 'artist' ? 'user-round' : 'disc-3'}
                size={Math.min(160, width * 0.36)}
                round={type === 'artist'}
                radius={radius.lg}
            />
            <View style={styles.headerText}>
                <Text size="xl" weight="bold" numberOfLines={2}>
                    {collection?.title || title}
                </Text>
                <Text size="sm" color="textSecondary" numberOfLines={2}>
                    {collection?.subtitle || subtitle || ''}
                </Text>
                <Text size="xs" color="textSecondary">
                    {t('media.songCount', { count: tracks.length })} ·{' '}
                    {provider === 'apple'
                        ? 'Apple Music'
                        : provider === 'deezer'
                        ? 'Deezer'
                        : 'Spotify'}
                </Text>
            </View>
        </View>
    );

    return (
        <Screen edges={[]}>
            <AppBar
                leading={back}
                center={
                    <Text size="lg" weight="bold" numberOfLines={1}>
                        {title}
                    </Text>
                }
                actions={
                    tracks.length > 0
                        ? [
                              {
                                  icon: 'folder-plus',
                                  label: t(
                                      'musicCollectionDetail.addToPlaylist',
                                  ),
                                  onPress: addAllToPlaylist,
                              },
                          ]
                        : undefined
                }
            />
            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator color={colors.primary} />
                </View>
            ) : error ? (
                <ContentUnavailable
                    icon="triangle-alert"
                    title={t('feedback.loadFailed')}
                    description={error}
                    action={{ label: t('common.retry'), onPress: retry }}
                    style={styles.center}
                />
            ) : tracks.length === 0 ? (
                <ContentUnavailable
                    icon="search"
                    title={t('search.noResults')}
                    description={t('search.collectionEmpty')}
                    style={styles.center}
                />
            ) : (
                <MediaList
                    data={tracks}
                    renderItem={renderItem}
                    keyExtractor={mediaKey}
                    ListHeaderComponent={header}
                    empty={{ icon: 'search', title: t('search.noResults') }}
                />
            )}
        </Screen>
    );
}

const styles = StyleSheet.create({
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.lg,
        paddingHorizontal: space.lg,
        paddingTop: space.md,
        paddingBottom: space.lg,
    },
    headerText: {
        flex: 1,
        minWidth: 0,
        gap: 4,
    },
});
