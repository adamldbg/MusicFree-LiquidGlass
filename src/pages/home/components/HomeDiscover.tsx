import { DrawerActions, useNavigation } from '@react-navigation/native';
import { useCallback, useMemo } from 'react';
import {
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
    useWindowDimensions,
} from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { isDownloadSupported } from '@/core/download';
import { useHistory } from '@/core/history';
import { useLocalCollections, useLocalMusicList } from '@/core/localMusic';
import {
    PlaybackState,
    player,
    useCurrentMusic,
    usePlaybackState,
} from '@/core/player';
import { FAVORITE_PLAYLIST_ID, useLocalPlaylists } from '@/core/playlist';
import { layout, radius, space, useColors } from '@/design';
import { useLayoutClass } from '@/hooks/useLayoutClass';
import { useT } from '@/i18n';
import { firstNonBlank } from '@/utils/text';
import { useLocalMusicCover } from '@/widgets/hooks/useLocalMusicCover';
import { usePlaylistActions } from '@/widgets/hooks/usePlaylistActions';
import { useProfileName } from '@/widgets/hooks/useProfileName';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
import { promptImportMediaFromPlugins } from '@/widgets/overlays/importMedia';
import { showProfilePanel } from '@/widgets/overlays/ProfilePanel';

import { HomeFeed } from './HomeFeed';
import { SearchEntry } from './SearchEntry';

import type { IconName } from '@/components/ui/icons.generated';
import type { MediaRef, MusicItem } from '@/types';

/** Nombre maximum de cartes playlist dans le rail horizontal */
const PLAYLIST_LIMIT = 12;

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
                    hitSlop={10}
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

function Shortcut({
    label,
    artwork,
    fallbackIcon,
    size,
    onPress,
}: {
    label: string;
    artwork?: string;
    fallbackIcon: IconName;
    size: number;
    onPress: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [
                styles.shortcut,
                { width: size + 12 },
                pressed ? styles.pressed : null,
            ]}
        >
            <MediaCover
                source={artwork}
                fallbackIcon={fallbackIcon}
                size={size}
                round
            />
            <Text
                size="xs"
                weight="medium"
                numberOfLines={2}
                style={styles.shortcutLabel}
            >
                {label}
            </Text>
        </Pressable>
    );
}

interface PlaylistCardData {
    key: string;
    id: string;
    title: string;
    description?: string;
    artwork?: string;
    count: number;
    fallbackIcon: IconName;
}

/**
 * Accueil immersif style Spotify Desktop : en-tête personnalisé (pseudo réel),
 * « Reprendre l'écoute » branché sur l'historique/le lecteur, carte « Votre DJ »,
 * raccourcis circulaires, « Vos playlists » et section « Explorer » (entrées existantes).
 */
export function HomeDiscover() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const layoutClass = useLayoutClass();
    const wideSidebar = layoutClass === 'tabletLandscape';
    const { width } = useWindowDimensions();
    const isPhone = layoutClass === 'phone' && width < 600;
    const profileName = useProfileName();
    const initial = profileName.trim().charAt(0).toUpperCase() || '?';
    const history = useHistory();
    const current = useCurrentMusic();
    const state = usePlaybackState();
    const localPlaylists = useLocalPlaylists();
    const localMusic = useLocalMusicList();
    const albums = useLocalCollections('albums');
    const artists = useLocalCollections('artists');
    const { createPlaylist } = usePlaylistActions();

    // Dernier morceau écouté : historique d'abord (vraie reprise), sinon morceau courant
    const lastItem: MusicItem | null = history[0] ?? current;
    const inPlayback =
        state === PlaybackState.Playing ||
        state === PlaybackState.Buffering ||
        state === PlaybackState.Loading;
    const lastIsCurrent =
        lastItem != null &&
        current != null &&
        current.platform === lastItem.platform &&
        current.id === lastItem.id;
    const lastTitle = lastItem
        ? firstNonBlank(lastItem.title) ?? t('media.unknownTitle')
        : '';
    const lastArtist = lastItem
        ? firstNonBlank(lastItem.artist) ??
          firstNonBlank(lastItem.album) ??
          t('media.unknownArtist')
        : '';

    const resume = useCallback(() => {
        if (!lastItem) {
            navigation.navigate('SearchPage', { fromTab: true });
            return;
        }
        if (lastIsCurrent && inPlayback) {
            player.pause().catch(() => {});
            return;
        }
        if (lastIsCurrent) {
            player.play().catch(() => {});
            return;
        }
        player.play(lastItem).catch(() => {});
    }, [inPlayback, lastIsCurrent, lastItem, navigation]);

    const openResumeCard = useCallback(() => {
        if (!lastItem) {
            return;
        }
        if (lastIsCurrent) {
            navigation.navigate('MusicDetail');
        } else {
            player.play(lastItem).catch(() => {});
        }
    }, [lastIsCurrent, lastItem, navigation]);

    const favorite = useMemo(
        () => localPlaylists.find(p => p.kind === 'favorite'),
        [localPlaylists],
    );

    const coverRefs = useMemo(() => {
        const album = albums[0];
        const artist = artists[0];
        return {
            album:
                album && 'coverRef' in album
                    ? (album.coverRef as MediaRef | undefined)
                    : undefined,
            artist:
                artist && 'coverRef' in artist
                    ? (artist.coverRef as MediaRef | undefined)
                    : undefined,
        };
    }, [albums, artists]);
    const albumArtwork = useLocalMusicCover(coverRefs.album);
    const artistArtwork = useLocalMusicCover(coverRefs.artist);

    const shortcutCoverArtwork = useMemo(() => {
        return localPlaylists
            .map(item => firstNonBlank(item.artwork))
            .find(Boolean);
    }, [localPlaylists]);

    const playlists = useMemo<PlaylistCardData[]>(() => {
        return localPlaylists.slice(0, PLAYLIST_LIMIT).map(item => ({
            key: item.id,
            id: item.id,
            title:
                item.kind === 'favorite'
                    ? t('media.favoritePlaylist')
                    : item.title.trim() || t('media.unknownTitle'),
            description: firstNonBlank(item.description),
            artwork: firstNonBlank(item.artwork),
            count: item.musicCount,
            fallbackIcon: item.kind === 'favorite' ? 'heart' : 'list-music',
        }));
    }, [localPlaylists, t]);

    const openPlaylistOverflow = useCallback(() => {
        showActionSheetPanel({
            items: [
                {
                    icon: 'list-checks',
                    label: t('home.playlists.batchManage'),
                    onPress: () =>
                        navigation.navigate('PlaylistEditor', {
                            tab: 'local',
                        }),
                },
                {
                    icon: 'import',
                    label: t('importMedia.music'),
                    separatorBefore: true,
                    onPress: () => promptImportMediaFromPlugins('music'),
                },
                {
                    icon: 'import',
                    label: t('importMedia.playlist'),
                    onPress: () => promptImportMediaFromPlugins('playlist'),
                },
            ],
        });
    }, [navigation, t]);

    const cardWidth = isPhone ? 148 : 168;
    const shortcutSize = isPhone ? 68 : 78;
    const gutter = layout.screenGutter;

    return (
        <View style={styles.root}>
            {/* En-tête immersif : menu (téléphone), profil, salutation, amis, réglages */}
            <View style={styles.header}>
                <View style={styles.headerRow}>
                    {!wideSidebar ? (
                        <IconButton
                            icon="menu"
                            tone="text"
                            accessibilityLabel={t('home.a11y.openDrawer')}
                            onPress={() =>
                                navigation.dispatch(DrawerActions.openDrawer())
                            }
                        />
                    ) : null}
                    <Pressable
                        onPress={() => showProfilePanel()}
                        accessibilityRole="button"
                        accessibilityLabel={t('profile.a11yOpen')}
                        style={[
                            styles.avatar,
                            { backgroundColor: colors.surfaceVariant },
                        ]}
                    >
                        <Text size="md" weight="bold" color="primary">
                            {initial}
                        </Text>
                    </Pressable>
                    <View style={styles.greeting}>
                        <Text
                            size={isPhone ? 'xl' : '2xl'}
                            weight="bold"
                            lineHeight="tight"
                            numberOfLines={1}
                        >
                            {t('home.greetingWithName', { name: profileName })}
                        </Text>
                        <Text size="sm" color="textSecondary" numberOfLines={1}>
                            {t('home.greetingSubtitle')}
                        </Text>
                    </View>
                    <IconButton
                        icon="users"
                        tone="textSecondary"
                        accessibilityLabel={t('home.friendsA11y')}
                        onPress={() => navigation.navigate('Friends')}
                    />
                    <IconButton
                        icon="settings"
                        tone="textSecondary"
                        accessibilityLabel={t('home.settingsA11y')}
                        onPress={() =>
                            navigation.navigate('Settings', { fromTab: true })
                        }
                    />
                </View>
                <View style={styles.searchEntry}>
                    <SearchEntry
                        onPress={() => navigation.navigate('SearchPage')}
                    />
                </View>
            </View>

            {/* Reprendre l'écoute */}
            <View style={styles.section}>
                <SectionHeading title={t('home.resumeTitle')} />
                {lastItem ? (
                    <Pressable
                        onPress={openResumeCard}
                        accessibilityRole="button"
                        accessibilityLabel={t('home.resumePlay', {
                            title: lastTitle,
                        })}
                        style={({ pressed }) => [
                            styles.resumeCard,
                            {
                                backgroundColor: colors.card,
                                borderColor: colors.border,
                                marginHorizontal: gutter,
                                opacity: pressed ? 0.92 : 1,
                            },
                        ]}
                    >
                        <MediaCover
                            source={firstNonBlank(lastItem.artwork)}
                            fallbackIcon="disc-3"
                            size={isPhone ? 76 : 92}
                            radius={radius.lg}
                        />
                        <View style={styles.resumeText}>
                            <Text
                                size="xs"
                                weight="bold"
                                color="primary"
                                numberOfLines={1}
                            >
                                {t('home.resumeHint')}
                            </Text>
                            <Text
                                size={isPhone ? 'lg' : 'xl'}
                                weight="bold"
                                numberOfLines={1}
                            >
                                {lastTitle}
                            </Text>
                            <Text
                                size="sm"
                                color="textSecondary"
                                numberOfLines={1}
                            >
                                {lastArtist}
                            </Text>
                        </View>
                        <Pressable
                            onPress={resume}
                            accessibilityRole="button"
                            accessibilityLabel={
                                lastIsCurrent && inPlayback
                                    ? t('playerBar.pause')
                                    : t('home.resumePlay', { title: lastTitle })
                            }
                            hitSlop={8}
                            style={[
                                styles.resumePlay,
                                { backgroundColor: colors.primary },
                            ]}
                        >
                            <Icon
                                name={
                                    lastIsCurrent && inPlayback
                                        ? 'pause'
                                        : 'play'
                                }
                                size="lg"
                                color="onPrimary"
                            />
                        </Pressable>
                    </Pressable>
                ) : (
                    <Pressable
                        onPress={resume}
                        accessibilityRole="button"
                        accessibilityLabel={t('home.resumeEmptyTitle')}
                        style={({ pressed }) => [
                            styles.resumeCard,
                            {
                                backgroundColor: colors.card,
                                borderColor: colors.border,
                                marginHorizontal: gutter,
                                opacity: pressed ? 0.92 : 1,
                            },
                        ]}
                    >
                        <View
                            style={[
                                styles.resumeEmptyIcon,
                                { backgroundColor: colors.surfaceVariant },
                            ]}
                        >
                            <Icon
                                name="history"
                                size="xl"
                                color="textSecondary"
                            />
                        </View>
                        <View style={styles.resumeText}>
                            <Text size="md" weight="bold">
                                {t('home.resumeEmptyTitle')}
                            </Text>
                            <Text size="sm" color="textSecondary">
                                {t('home.resumeEmptyHint')}
                            </Text>
                        </View>
                    </Pressable>
                )}
            </View>

            {/* Votre DJ */}
            <View style={styles.section}>
                <Pressable
                    onPress={() => navigation.navigate('Dj')}
                    accessibilityRole="button"
                    accessibilityLabel={t('home.djOpen')}
                    style={({ pressed }) => [
                        styles.djCard,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                            marginHorizontal: gutter,
                            opacity: pressed ? 0.92 : 1,
                        },
                    ]}
                >
                    <View
                        style={[
                            styles.djIcon,
                            { backgroundColor: colors.primarySoft },
                        ]}
                    >
                        <Icon name="sparkles" size="xl" color="primary" />
                    </View>
                    <View style={styles.resumeText}>
                        <Text size="lg" weight="bold" numberOfLines={1}>
                            {t('home.djTitle')}
                        </Text>
                        <Text size="sm" color="textSecondary" numberOfLines={2}>
                            {t('home.djSubtitle')}
                        </Text>
                    </View>
                    <Icon
                        name="chevron-right"
                        size="lg"
                        color="textSecondary"
                    />
                </Pressable>
            </View>

            {/* Sections musicales réelles (Tendances, sélection, genres, recommandations) */}
            <HomeFeed />

            {/* Raccourcis circulaires */}
            <View style={styles.section}>
                <SectionHeading title={t('home.shortcutsTitle')} />
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.shortcutsContent}
                >
                    <Shortcut
                        label={t('home.shortcutLiked')}
                        artwork={firstNonBlank(favorite?.artwork)}
                        fallbackIcon="heart"
                        size={shortcutSize}
                        onPress={() =>
                            navigation.navigate('PlaylistDetail', {
                                id: FAVORITE_PLAYLIST_ID,
                            })
                        }
                    />
                    <Shortcut
                        label={t('home.shortcutRecentPlaylists')}
                        artwork={shortcutCoverArtwork}
                        fallbackIcon="list-music"
                        size={shortcutSize}
                        onPress={() =>
                            navigation.navigate('Library', {
                                fromTab: true,
                                filter: 'playlists',
                            })
                        }
                    />
                    <Shortcut
                        label={t('home.shortcutAlbums')}
                        artwork={albumArtwork}
                        fallbackIcon="disc-3"
                        size={shortcutSize}
                        onPress={() =>
                            navigation.navigate('Library', {
                                fromTab: true,
                                filter: 'albums',
                            })
                        }
                    />
                    <Shortcut
                        label={t('home.shortcutArtists')}
                        artwork={artistArtwork}
                        fallbackIcon="user-round"
                        size={shortcutSize}
                        onPress={() =>
                            navigation.navigate('Library', {
                                fromTab: true,
                                filter: 'artists',
                            })
                        }
                    />
                    <Shortcut
                        label={t('home.shortcutMixes')}
                        artwork={shortcutCoverArtwork}
                        fallbackIcon="audio-lines"
                        size={shortcutSize}
                        onPress={() => navigation.navigate('Mixes')}
                    />
                </ScrollView>
            </View>

            {/* Vos playlists */}
            <View style={styles.section}>
                <View style={styles.playlistHeading}>
                    <View style={styles.playlistHeadingText}>
                        <Text size="xl" weight="bold" numberOfLines={1}>
                            {t('home.sections.playlists')}
                        </Text>
                    </View>
                    <IconButton
                        icon="plus"
                        tone="textSecondary"
                        accessibilityLabel={t('home.a11y.createPlaylist')}
                        onPress={createPlaylist}
                    />
                    <IconButton
                        icon="ellipsis-vertical"
                        tone="textSecondary"
                        accessibilityLabel={t('common.more')}
                        onPress={openPlaylistOverflow}
                    />
                </View>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.playlistRail}
                >
                    <Pressable
                        onPress={createPlaylist}
                        accessibilityRole="button"
                        accessibilityLabel={t('home.createPlaylistA11y')}
                        style={({ pressed }) => [
                            styles.playlistCard,
                            { width: cardWidth, opacity: pressed ? 0.9 : 1 },
                        ]}
                    >
                        <View
                            style={[
                                styles.createTile,
                                {
                                    width: cardWidth,
                                    height: cardWidth,
                                    backgroundColor: colors.card,
                                    borderColor: colors.border,
                                },
                            ]}
                        >
                            <Icon
                                name="plus"
                                size="2xl"
                                color="textSecondary"
                            />
                        </View>
                        <Text
                            size="md"
                            weight="bold"
                            numberOfLines={1}
                            style={styles.playlistTitle}
                        >
                            {t('home.playlists.createPlaylist')}
                        </Text>
                    </Pressable>
                    {playlists.length === 0 ? (
                        <View
                            style={[
                                styles.emptyPlaylists,
                                {
                                    width: cardWidth,
                                    height: cardWidth,
                                    backgroundColor: colors.card,
                                    borderColor: colors.border,
                                },
                            ]}
                        >
                            <Icon
                                name="list-music"
                                size="xl"
                                color="textDisabled"
                            />
                            <Text
                                size="xs"
                                color="textSecondary"
                                numberOfLines={2}
                                style={styles.emptyPlaylistsText}
                            >
                                {t('home.playlists.empty')}
                            </Text>
                        </View>
                    ) : (
                        playlists.map(item => (
                            <Pressable
                                key={item.key}
                                onPress={() =>
                                    navigation.navigate('PlaylistDetail', {
                                        id: item.id,
                                    })
                                }
                                accessibilityRole="button"
                                accessibilityLabel={t('home.openPlaylistA11y', {
                                    name: item.title,
                                })}
                                style={({ pressed }) => [
                                    styles.playlistCard,
                                    {
                                        width: cardWidth,
                                        opacity: pressed ? 0.9 : 1,
                                    },
                                ]}
                            >
                                <MediaCover
                                    source={item.artwork}
                                    fallbackIcon={item.fallbackIcon}
                                    size={cardWidth}
                                    radius={radius.lg}
                                />
                                <Text
                                    size="md"
                                    weight="bold"
                                    numberOfLines={1}
                                    style={styles.playlistTitle}
                                >
                                    {item.title}
                                </Text>
                                {item.description ? (
                                    <Text
                                        size="xs"
                                        color="textSecondary"
                                        numberOfLines={1}
                                    >
                                        {item.description}
                                    </Text>
                                ) : null}
                                <Text
                                    size="xs"
                                    color="textSecondary"
                                    numberOfLines={1}
                                >
                                    {t('media.songCount', {
                                        count: item.count,
                                    })}
                                </Text>
                            </Pressable>
                        ))
                    )}
                </ScrollView>
            </View>

            {/* Explorer : entrées existantes conservées */}
            <View style={styles.section}>
                <SectionHeading title={t('home.exploreTitle')} />
                <View
                    style={[styles.exploreGrid, { paddingHorizontal: gutter }]}
                >
                    {Platform.OS === 'android' ? (
                        <ExploreTile
                            icon="folder-open"
                            label={t('home.exploreLocal')}
                            onPress={() => navigation.navigate('LocalMusic')}
                        />
                    ) : null}
                    {isDownloadSupported ? (
                        <ExploreTile
                            icon="download"
                            label={t('home.exploreDownloads')}
                            onPress={() =>
                                navigation.navigate('DownloadManager')
                            }
                        />
                    ) : null}
                    <ExploreTile
                        icon="sparkles"
                        label={t('home.exploreFeatures')}
                        onPress={() => navigation.navigate('Features')}
                    />
                    <ExploreTile
                        icon="trophy"
                        label={t('home.exploreTopList')}
                        onPress={() => navigation.navigate('TopList')}
                    />
                    <ExploreTile
                        icon="flame"
                        label={t('home.exploreRecommend')}
                        onPress={() =>
                            navigation.navigate('RecommendPlaylists')
                        }
                    />
                </View>
            </View>

            {localMusic.length === 0 && albums.length === 0 ? (
                <View style={styles.footerSpace} />
            ) : null}
        </View>
    );
}

function ExploreTile({
    icon,
    label,
    onPress,
}: {
    icon: IconName;
    label: string;
    onPress: () => void;
}) {
    const colors = useColors();
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [
                styles.exploreTile,
                {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.88 : 1,
                },
            ]}
        >
            <Icon name={icon} size="md" color="primary" />
            <Text
                size="sm"
                weight="medium"
                numberOfLines={1}
                style={styles.flex}
            >
                {label}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    root: {
        gap: space.xl,
    },
    flex: {
        flex: 1,
        minWidth: 0,
    },
    header: {
        paddingHorizontal: space.sm,
        paddingTop: space.sm,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
    },
    searchEntry: {
        marginHorizontal: space.xs,
    },
    avatar: {
        width: 38,
        height: 38,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
    greeting: {
        flex: 1,
        minWidth: 0,
        paddingLeft: space.xs,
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
    pressed: {
        opacity: 0.85,
    },
    resumeCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.md,
        borderRadius: radius.xl,
        borderWidth: StyleSheet.hairlineWidth,
    },
    resumeText: {
        flex: 1,
        minWidth: 0,
        gap: 3,
    },
    resumePlay: {
        width: 48,
        height: 48,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
    resumeEmptyIcon: {
        width: 76,
        height: 76,
        borderRadius: radius.lg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    djCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.lg,
        borderRadius: radius.xl,
        borderWidth: StyleSheet.hairlineWidth,
    },
    djIcon: {
        width: 48,
        height: 48,
        borderRadius: radius.lg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    shortcutsContent: {
        paddingHorizontal: layout.screenGutter,
        gap: space.md,
    },
    shortcut: {
        alignItems: 'center',
        gap: space.xs,
    },
    shortcutLabel: {
        textAlign: 'center',
    },
    playlistHeading: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: layout.screenGutter,
        paddingRight: space.sm,
    },
    playlistHeadingText: {
        flex: 1,
        minWidth: 0,
    },
    playlistRail: {
        paddingHorizontal: layout.screenGutter,
        gap: space.md,
    },
    playlistCard: {
        gap: 2,
    },
    playlistTitle: {
        marginTop: space.xs,
    },
    createTile: {
        borderRadius: radius.lg,
        borderWidth: 1,
        borderStyle: 'dashed',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyPlaylists: {
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs,
        padding: space.md,
    },
    emptyPlaylistsText: {
        textAlign: 'center',
    },
    exploreGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.sm,
    },
    exploreTile: {
        flexGrow: 1,
        flexBasis: '46%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: 48,
        paddingHorizontal: space.md,
        borderRadius: radius.md,
        borderWidth: StyleSheet.hairlineWidth,
    },
    footerSpace: {
        height: space.md,
    },
});
