import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { accounts, useAccounts } from '@/core/accounts';
import {
    importSpotifyPlaylist,
    type ImportProgress,
    type ImportTrackOutcome,
} from '@/core/importPlaylists';
import { playlist } from '@/core/playlist';
import { pluginManager } from '@/core/plugin';
import { catalogSearch } from '@/core/search';
import { space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { SearchSourcesStatus } from '@/widgets/SearchSourcesStatus';

import type { SpotifyPlaylistSummary } from '@/core/accounts';
import type { MusicItem } from '@/types';

interface PlaylistImportResult {
    playlistId?: string;
    name: string;
    total: number;
    imported: number;
    duplicates: number;
    notFound: readonly ImportTrackOutcome[];
}

/** Limite le débit de recherche par plugin et par morceau. */
const PLUGIN_RESULTS_PER_QUERY = 8;

async function searchMusicEverywhere(query: string): Promise<MusicItem[]> {
    const plugins = pluginManager.getSearchablePlugins('music');
    const settled = await Promise.allSettled(
        plugins.map(plugin => plugin.methods.search(query, 1, 'music')),
    );
    const seen = new Set<string>();
    const items: MusicItem[] = [];
    for (const result of settled) {
        if (result.status !== 'fulfilled') {
            continue;
        }
        for (const item of result.value.data.slice(
            0,
            PLUGIN_RESULTS_PER_QUERY,
        )) {
            const key = `${item.platform}:${item.id}`;
            if (!seen.has(key)) {
                seen.add(key);
                items.push(item);
            }
        }
    }
    if (items.length > 0) {
        return items;
    }
    // Aucun plugin source : repli honnête sur le catalogue public Deezer
    // (extraits 30 s réels, identifiés par leur plateforme d'origine).
    try {
        const fallback = await catalogSearch.search(
            'deezer',
            'music',
            query,
            1,
        );
        for (const item of fallback.data) {
            if ('title' in item && 'platform' in item && 'id' in item) {
                const track = item as MusicItem;
                const key = `${track.platform}:${track.id}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    items.push(track);
                }
            }
        }
        return items;
    } catch (error) {
        if (plugins.length === 0) {
            throw error instanceof Error ? error : new Error(String(error));
        }
        return items;
    }
}

/** Import réel des playlists Spotify sélectionnées vers la bibliothèque locale. */
export default function SpotifyImportScreen() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const back = useBackAction();
    const column = useContentColumn('reading');
    const state = useAccounts();
    const [playlists, setPlaylists] = useState<SpotifyPlaylistSummary[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [selected, setSelected] = useState<Record<string, boolean>>({});
    const [running, setRunning] = useState(false);
    const [progress, setProgress] = useState<{
        playlistName: string;
        processed: number;
        total: number;
        imported: number;
        duplicates: number;
        notFound: number;
    } | null>(null);
    const [results, setResults] = useState<PlaylistImportResult[]>([]);
    const [aborted, setAborted] = useState(false);
    const [fatalError, setFatalError] = useState<string | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const loadedRef = useRef(false);

    const load = useCallback(async () => {
        if (!state.spotifyConnected) {
            return;
        }
        setLoading(true);
        setLoadError(null);
        try {
            const list = await accounts.listSpotifyPlaylists();
            setPlaylists(list);
        } catch (error) {
            setLoadError(
                error instanceof Error ? error.message : String(error),
            );
        } finally {
            setLoading(false);
        }
    }, [state.spotifyConnected]);

    useEffect(() => {
        if (state.spotifyConnected && !loadedRef.current) {
            loadedRef.current = true;
            void load();
        }
    }, [state.spotifyConnected, load]);

    const selectedIds = useMemo(
        () => playlists.filter(item => selected[item.id]).map(item => item.id),
        [playlists, selected],
    );

    const toggle = (id: string) => {
        setSelected(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const startImport = async () => {
        if (running || selectedIds.length === 0) {
            return;
        }
        setFatalError(null);
        setResults([]);
        setAborted(false);
        setRunning(true);
        const controller = new AbortController();
        abortRef.current = controller;
        const gathered: PlaylistImportResult[] = [];
        try {
            for (const id of selectedIds) {
                if (controller.signal.aborted) {
                    break;
                }
                const summary = playlists.find(item => item.id === id);
                if (!summary) {
                    continue;
                }
                setProgress({
                    playlistName: summary.name,
                    processed: 0,
                    total: summary.trackCount,
                    imported: 0,
                    duplicates: 0,
                    notFound: 0,
                });
                const tracks = await accounts.listSpotifyPlaylistTracks(id);
                const result = await importSpotifyPlaylist({
                    title: summary.name,
                    description: 'Importé depuis Spotify',
                    tracks,
                    signal: controller.signal,
                    deps: {
                        searchMusic: searchMusicEverywhere,
                        createPlaylist: input =>
                            playlist.createLocalPlaylist(input),
                        addMusic: async (playlistId, items) => {
                            const outcome =
                                await playlist.addMusicToLocalPlaylist(
                                    playlistId,
                                    items,
                                );
                            return {
                                added: outcome.added,
                                duplicates: outcome.duplicates,
                            };
                        },
                    },
                    onProgress: (p: ImportProgress) => {
                        setProgress({
                            playlistName: summary.name,
                            processed: p.processed,
                            total: p.total,
                            imported: p.imported,
                            duplicates: p.duplicates,
                            notFound: p.notFound,
                        });
                    },
                });
                if (
                    result.playlistId ||
                    result.imported > 0 ||
                    result.duplicates > 0 ||
                    result.notFound.length > 0
                ) {
                    gathered.push({
                        ...(result.playlistId
                            ? { playlistId: result.playlistId }
                            : {}),
                        name: summary.name,
                        total: result.total,
                        imported: result.imported,
                        duplicates: result.duplicates,
                        notFound: result.notFound,
                    });
                    setResults([...gathered]);
                }
                if (result.aborted) {
                    setAborted(true);
                    break;
                }
            }
        } catch (error) {
            setFatalError(
                error instanceof Error ? error.message : String(error),
            );
        } finally {
            abortRef.current = null;
            setRunning(false);
        }
    };

    const cancel = () => {
        abortRef.current?.abort();
    };

    const totalImported = results.reduce((sum, item) => sum + item.imported, 0);
    const totalDuplicates = results.reduce(
        (sum, item) => sum + item.duplicates,
        0,
    );
    const allNotFound = results.flatMap(item => item.notFound);
    const hasPlugins = pluginManager.getSearchablePlugins('music').length > 0;
    const profile = state.spotifyProfile;
    const otherProviderInfos = catalogSearch
        .getProviderInfos(state.spotifyConnected)
        .filter(info => info.id !== 'spotify');

    if (!state.spotifyConnected) {
        return (
            <Screen edges={[]}>
                <AppBar title={t('spotifyImport.title')} leading={back} />
                <ScrollView contentContainerStyle={[styles.content, column]}>
                    <GlassSurface variant="panel" style={styles.card}>
                        <Text size="lg" weight="bold">
                            {t('spotifyImport.notConnectedTitle')}
                        </Text>
                        <Text
                            size="sm"
                            color="textSecondary"
                            lineHeight="normal"
                        >
                            {t('spotifyImport.notConnectedBody')}
                        </Text>
                        <Button
                            icon="user-round"
                            onPress={() => navigation.navigate('Accounts')}
                        >
                            {t('spotifyImport.goToAccounts')}
                        </Button>
                    </GlassSurface>
                    <SearchSourcesStatus infos={otherProviderInfos} compact />
                </ScrollView>
            </Screen>
        );
    }

    return (
        <Screen edges={[]}>
            <AppBar title={t('spotifyImport.title')} leading={back} />
            <ScrollView
                contentContainerStyle={[styles.content, column]}
                showsVerticalScrollIndicator={false}
            >
                <GlassSurface variant="panel" style={styles.card}>
                    <View style={styles.platformRow}>
                        <MediaCover
                            source={profile?.imageUrl}
                            fallbackIcon="user-round"
                            size={52}
                            round
                        />
                        <View style={styles.flex}>
                            <Text size="lg" weight="bold">
                                {t('spotifyImport.platformTitle')}
                            </Text>
                            <Text size="sm" color="primary" numberOfLines={1}>
                                {t('spotifyImport.connectedAs', {
                                    name:
                                        profile?.displayName ??
                                        t('accounts.spotify.connected'),
                                })}
                            </Text>
                        </View>
                        <Button
                            size="sm"
                            variant="outline"
                            tone="neutral"
                            icon="refresh-cw"
                            disabled={loading || running}
                            onPress={() => {
                                void load();
                            }}
                        >
                            {t('spotifyImport.retry')}
                        </Button>
                    </View>
                    <Text size="sm" color="textSecondary" lineHeight="normal">
                        {hasPlugins
                            ? t('spotifyImport.hint')
                            : t('spotifyImport.previewFallbackNote')}
                    </Text>
                    {loading ? (
                        <Text size="sm" color="textSecondary">
                            {t('spotifyImport.loading')}
                        </Text>
                    ) : null}
                    {loadError ? (
                        <View style={styles.errorRow}>
                            <Text size="sm" color="danger" style={styles.flex}>
                                {loadError}
                            </Text>
                            <Button
                                size="sm"
                                variant="outline"
                                tone="neutral"
                                onPress={() => {
                                    void load();
                                }}
                            >
                                {t('spotifyImport.retry')}
                            </Button>
                        </View>
                    ) : null}
                    {!loading && !loadError && playlists.length === 0 ? (
                        <Text size="sm" color="textSecondary">
                            {t('spotifyImport.empty')}
                        </Text>
                    ) : null}
                    {playlists.map(item => {
                        const checked = selected[item.id] === true;
                        return (
                            <Pressable
                                key={item.id}
                                onPress={() => toggle(item.id)}
                                disabled={running}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked }}
                                accessibilityLabel={item.name}
                                style={[
                                    styles.row,
                                    {
                                        borderColor: checked
                                            ? colors.primary
                                            : colors.border,
                                        backgroundColor: checked
                                            ? colors.primarySoft
                                            : colors.surfaceVariant,
                                    },
                                ]}
                            >
                                <MediaCover
                                    source={item.imageUrl}
                                    fallbackIcon="list-music"
                                    size={44}
                                    radius={10}
                                />
                                <View style={styles.flex}>
                                    <Text
                                        size="sm"
                                        weight="bold"
                                        numberOfLines={1}
                                    >
                                        {item.name}
                                    </Text>
                                    <Text
                                        size="xs"
                                        color="textSecondary"
                                        numberOfLines={1}
                                    >
                                        {`${t('spotifyImport.trackCount', {
                                            count: item.trackCount,
                                        })}${
                                            item.ownerName
                                                ? ` · ${item.ownerName}`
                                                : ''
                                        }`}
                                    </Text>
                                </View>
                                <Icon
                                    name={checked ? 'check' : 'plus'}
                                    size="md"
                                    color={
                                        checked ? 'primary' : 'textSecondary'
                                    }
                                />
                            </Pressable>
                        );
                    })}
                    <View style={styles.actionsRow}>
                        <Button
                            icon="import"
                            loading={running}
                            disabled={
                                selectedIds.length === 0 || loading || running
                            }
                            onPress={() => {
                                void startImport();
                            }}
                        >
                            {t('spotifyImport.importButton', {
                                count: selectedIds.length,
                            })}
                        </Button>
                        {running ? (
                            <Button
                                variant="outline"
                                tone="danger"
                                onPress={cancel}
                            >
                                {t('spotifyImport.cancel')}
                            </Button>
                        ) : null}
                    </View>
                </GlassSurface>

                {fatalError ? (
                    <GlassSurface variant="card" style={styles.card}>
                        <Text size="sm" color="danger" lineHeight="normal">
                            {fatalError}
                        </Text>
                    </GlassSurface>
                ) : null}

                {progress ? (
                    <GlassSurface variant="panel" style={styles.card}>
                        <Text size="md" weight="bold">
                            {progress.playlistName}
                        </Text>
                        <View
                            style={[
                                styles.progressTrack,
                                { backgroundColor: colors.surfaceVariant },
                            ]}
                        >
                            <View
                                style={[
                                    styles.progressFill,
                                    {
                                        backgroundColor: colors.primary,
                                        width: `${
                                            progress.total > 0
                                                ? Math.min(
                                                      100,
                                                      Math.round(
                                                          (progress.processed /
                                                              progress.total) *
                                                              100,
                                                      ),
                                                  )
                                                : 0
                                        }%`,
                                    },
                                ]}
                            />
                        </View>
                        <Text size="sm" color="textSecondary">
                            {t('spotifyImport.progress', {
                                processed: progress.processed,
                                total: progress.total,
                            })}
                        </Text>
                        <Text size="sm" color="textSecondary">
                            {t('spotifyImport.counters', {
                                imported: progress.imported,
                                duplicates: progress.duplicates,
                                notFound: progress.notFound,
                            })}
                        </Text>
                    </GlassSurface>
                ) : null}

                {results.length > 0 || aborted ? (
                    <GlassSurface variant="panel" style={styles.card}>
                        <Text size="lg" weight="bold">
                            {aborted
                                ? t('spotifyImport.abortedTitle')
                                : t('spotifyImport.resultTitle')}
                        </Text>
                        <Text size="sm" color="textSecondary">
                            {t('spotifyImport.counters', {
                                imported: totalImported,
                                duplicates: totalDuplicates,
                                notFound: allNotFound.length,
                            })}
                        </Text>
                        {results.map(item => (
                            <View
                                key={item.playlistId}
                                style={[
                                    styles.resultRow,
                                    { borderColor: colors.border },
                                ]}
                            >
                                <View style={styles.flex}>
                                    <Text
                                        size="sm"
                                        weight="bold"
                                        numberOfLines={1}
                                    >
                                        {item.name}
                                    </Text>
                                    <Text size="xs" color="textSecondary">
                                        {t('spotifyImport.resultLine', {
                                            imported: item.imported,
                                            duplicates: item.duplicates,
                                            notFound: item.notFound.length,
                                        })}
                                    </Text>
                                    {!item.playlistId ? (
                                        <Text size="xs" color="danger">
                                            {t('spotifyImport.notCreated')}
                                        </Text>
                                    ) : null}
                                </View>
                                {item.playlistId ? (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        tone="primary"
                                        onPress={() =>
                                            navigation.navigate(
                                                'PlaylistDetail',
                                                {
                                                    id: item.playlistId as string,
                                                },
                                            )
                                        }
                                    >
                                        {t('spotifyImport.openPlaylist')}
                                    </Button>
                                ) : null}
                            </View>
                        ))}
                        {allNotFound.length > 0 ? (
                            <View style={styles.notFoundBox}>
                                <Text size="sm" weight="bold">
                                    {t('spotifyImport.notFoundTitle', {
                                        count: allNotFound.length,
                                    })}
                                </Text>
                                {allNotFound
                                    .slice(0, 50)
                                    .map((outcome, index) => (
                                        <Text
                                            key={`${
                                                outcome.source.id ??
                                                outcome.source.name
                                            }-${index}`}
                                            size="xs"
                                            color="textSecondary"
                                            numberOfLines={1}
                                        >
                                            {`• ${outcome.source.name}${
                                                outcome.source.artists.length >
                                                0
                                                    ? ` — ${outcome.source.artists.join(
                                                          ', ',
                                                      )}`
                                                    : ''
                                            }`}
                                        </Text>
                                    ))}
                            </View>
                        ) : null}
                    </GlassSurface>
                ) : null}
                <SearchSourcesStatus infos={otherProviderInfos} compact />
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: space.lg,
        paddingTop: space.md,
        paddingBottom: space['2xl'],
        gap: space.lg,
        width: '100%',
        alignSelf: 'center',
    },
    card: {
        padding: space.lg,
        gap: space.sm,
    },
    flex: {
        flex: 1,
        minWidth: 0,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        borderWidth: 1,
        borderRadius: 14,
        padding: space.sm,
    },
    platformRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
    },
    actionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.sm,
        marginTop: space.xs,
    },
    errorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
    },
    progressTrack: {
        height: 8,
        borderRadius: 4,
        overflow: 'hidden',
    },
    progressFill: {
        height: 8,
        borderRadius: 4,
    },
    resultRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        borderWidth: 1,
        borderRadius: 12,
        padding: space.sm,
    },
    notFoundBox: {
        gap: 4,
        marginTop: space.xs,
    },
});
