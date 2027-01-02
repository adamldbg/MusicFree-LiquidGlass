/**
 * Contenu de la barre latérale Adtify (façon Spotify Desktop) :
 * logo + nom, navigation (Accueil, Rechercher, Bibliothèque, Amis, Votre DJ),
 * « Vos playlists » (créer / ouvrir / modifier / supprimer), outils existants,
 * et en bas profil (pseudo) + bouton réglages.
 * Utilisé en barre fixe sur grand écran et en tiroir sur téléphone.
 */
import { StackActions } from '@react-navigation/native';
import { useAtomValue } from 'jotai';
import { type ReactNode } from 'react';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    View,
    useWindowDimensions,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import appIconSource from '@/assets/images/app-icon.png';
import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import { GlassDecor } from '@/components/ui/GlassSurface';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Image } from '@/components/ui/Image';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { useLocalPlaylists, type LocalPlaylist } from '@/core/playlist';
import {
    borderWidth,
    layout,
    radius,
    space,
    useColors,
    useGlassTokens,
} from '@/design';
import { useT } from '@/i18n';
import { navigationRef } from '@/infra/navigation';
import { showLanguagePicker } from '@/widgets/overlays/languagePicker';
import { showProfilePanel } from '@/widgets/overlays/ProfilePanel';
import { showSleepTimerPanel } from '@/widgets/overlays/SleepTimerPanel';

import { usePlaylistActions } from './hooks/usePlaylistActions';
import { useProfileName } from './hooks/useProfileName';
import { useSleepTimerSummary } from './hooks/useSleepTimerSummary';
import { activeRouteAtom } from './navigationState';

import type { IconName } from '@/components/ui/icons.generated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type SidebarRoute =
    | 'Home'
    | 'SearchPage'
    | 'Library'
    | 'Friends'
    | 'Dj'
    | 'Features'
    | 'Settings'
    | 'PluginManager'
    | 'Appearance'
    | 'BackupRestore'
    | 'Account'
    | 'About';

interface NavEntry {
    route: 'Home' | 'SearchPage' | 'Library' | 'Friends' | 'Dj';
    icon: IconName;
    labelKey:
        | 'nav.home'
        | 'nav.search'
        | 'nav.library'
        | 'nav.friends'
        | 'nav.dj';
}

const NAV_ITEMS: readonly NavEntry[] = [
    { route: 'Home', icon: 'house', labelKey: 'nav.home' },
    { route: 'SearchPage', icon: 'search', labelKey: 'nav.search' },
    { route: 'Library', icon: 'list-music', labelKey: 'nav.library' },
    { route: 'Friends', icon: 'users', labelKey: 'nav.friends' },
    { route: 'Dj', icon: 'sparkles', labelKey: 'nav.dj' },
];

function navigate(route: SidebarRoute) {
    if (!navigationRef.isReady()) {
        return;
    }
    if (route === 'Home') {
        navigationRef.dispatch(StackActions.popTo('Home'));
        return;
    }
    if (route === 'SearchPage' || route === 'Library' || route === 'Settings') {
        navigationRef.dispatch(StackActions.popTo(route, { fromTab: true }));
        return;
    }
    navigationRef.navigate(route);
}

function isActive(route: SidebarRoute, current: string): boolean {
    if (route === 'Home') {
        return current === 'Home' || current === 'HomeContent';
    }
    return current === route;
}

function NavRow({
    entry,
    active,
    onPress,
}: {
    entry: NavEntry;
    active: boolean;
    onPress: () => void;
}) {
    const t = useT();
    const colors = useColors();
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.97);
    const label = t(entry.labelKey);
    return (
        <AnimatedPressable
            onPress={onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={label}
            style={[
                styles.navRow,
                active ? { backgroundColor: colors.surfaceVariant } : null,
                animatedStyle,
            ]}
        >
            <Icon
                name={entry.icon}
                size="lg"
                color={active ? 'primary' : 'textSecondary'}
            />
            <Text
                size="md"
                weight={active ? 'bold' : 'medium'}
                color={active ? 'primary' : 'text'}
                numberOfLines={1}
                style={styles.flex}
            >
                {label}
            </Text>
        </AnimatedPressable>
    );
}

function PlaylistRow({
    item,
    onOpen,
    onMenu,
}: {
    item: LocalPlaylist;
    onOpen: () => void;
    onMenu: () => void;
}) {
    const t = useT();
    const title = item.title.trim() || t('media.unknownTitle');
    return (
        <View style={styles.playlistRow}>
            <Pressable
                onPress={onOpen}
                onLongPress={onMenu}
                accessibilityRole="button"
                accessibilityLabel={`${t('home.openPlaylistA11y', {
                    name: title,
                })}, ${t('media.songCount', { count: item.musicCount })}`}
                style={styles.playlistMain}
            >
                <MediaCover
                    source={item.artwork}
                    fallbackIcon="list-music"
                    size={40}
                    radius={radius.md}
                />
                <View style={styles.flex}>
                    <Text size="sm" weight="medium" numberOfLines={1}>
                        {title}
                    </Text>
                    <Text size="xs" color="textSecondary" numberOfLines={1}>
                        {t('media.songCount', { count: item.musicCount })}
                    </Text>
                </View>
            </Pressable>
            <IconButton
                icon="ellipsis-vertical"
                size="sm"
                compact
                tone="textSecondary"
                accessibilityLabel={t('sidebar.playlistTools', { name: title })}
                onPress={onMenu}
            />
        </View>
    );
}

function SleepTimerRow({ onPress }: { onPress: () => void }) {
    const t = useT();
    const summary = useSleepTimerSummary();
    return (
        <ToolRow
            icon="clock"
            label={t('sleepTimerPanel.title')}
            value={summary}
            onPress={onPress}
        />
    );
}

function ToolRow({
    icon,
    label,
    value,
    onPress,
    danger,
}: {
    icon: IconName;
    label: string;
    value?: string;
    onPress: () => void;
    danger?: boolean;
}) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityValue={
                value !== undefined ? { text: value } : undefined
            }
            style={({ pressed }) => [
                styles.toolRow,
                pressed ? styles.pressed : null,
            ]}
        >
            <Icon
                name={icon}
                size="sm"
                color={danger ? 'danger' : 'textSecondary'}
            />
            <Text
                size="sm"
                color={danger ? 'danger' : 'textSecondary'}
                numberOfLines={1}
                style={styles.flex}
            >
                {label}
            </Text>
            {value ? (
                <Text size="xs" color="textDisabled" numberOfLines={1}>
                    {value}
                </Text>
            ) : null}
        </Pressable>
    );
}

export function SidebarContent({
    onBeforeNavigate,
    devSlot,
    fill = false,
}: {
    /** Appelé avant chaque navigation (ferme le tiroir sur téléphone) */
    onBeforeNavigate?: () => void;
    /** Outils de développement (__DEV__), fournis par l'hôte tiroir */
    devSlot?: ReactNode;
    /** Barre fixe : occupe toute la largeur du conteneur (pas de largeur propre) */
    fill?: boolean;
}) {
    const t = useT();
    const colors = useColors();
    const tokens = useGlassTokens();
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const active = useAtomValue(activeRouteAtom);
    const playlists = useLocalPlaylists();
    const profileName = useProfileName();
    const { createPlaylist, openPlaylistMenu } = usePlaylistActions();
    const userPlaylists = playlists.filter(item => item.kind === 'user');

    const go = (route: SidebarRoute) => {
        onBeforeNavigate?.();
        navigate(route);
    };
    const openPlaylist = (item: LocalPlaylist) => {
        onBeforeNavigate?.();
        if (navigationRef.isReady()) {
            navigationRef.navigate('PlaylistDetail', { id: item.id });
        }
    };

    const initial = profileName.trim().charAt(0).toUpperCase() || '?';

    return (
        <View
            style={[
                styles.root,
                {
                    backgroundColor: colors.surface,
                    paddingTop: insets.top,
                    paddingLeft: insets.left,
                    width: fill ? '100%' : Math.min(300, width * 0.84),
                    borderRightColor: colors.border,
                    borderRightWidth:
                        !fill && tokens.enabled ? tokens.borderWidth : 0,
                },
            ]}
        >
            {tokens.enabled ? <GlassDecor tokens={tokens} animated /> : null}
            <View style={styles.brand}>
                <Image
                    source={appIconSource}
                    style={styles.brandIcon}
                    contentFit="contain"
                    pointerEvents="none"
                />
                <Text size="2xl" weight="bold">
                    Adtify
                </Text>
            </View>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View
                    accessibilityRole="menu"
                    accessibilityLabel={t('sidebar.navA11y')}
                    style={styles.nav}
                >
                    {NAV_ITEMS.map(entry => (
                        <NavRow
                            key={entry.route}
                            entry={entry}
                            active={isActive(entry.route, active)}
                            onPress={() => go(entry.route)}
                        />
                    ))}
                </View>

                <View style={styles.section}>
                    <View style={styles.sectionHead}>
                        <Text
                            size="sm"
                            weight="bold"
                            color="textSecondary"
                            style={styles.flex}
                        >
                            {t('sidebar.yourPlaylists')}
                        </Text>
                        <IconButton
                            icon="plus"
                            size="sm"
                            compact
                            tone="textSecondary"
                            accessibilityLabel={t('home.createPlaylistA11y')}
                            onPress={createPlaylist}
                        />
                    </View>
                    {userPlaylists.length === 0 ? (
                        <Text
                            size="sm"
                            color="textDisabled"
                            style={styles.playlistEmpty}
                        >
                            {t('sidebar.noPlaylists')}
                        </Text>
                    ) : (
                        userPlaylists.map(item => (
                            <PlaylistRow
                                key={item.id}
                                item={item}
                                onOpen={() => openPlaylist(item)}
                                onMenu={() => openPlaylistMenu(item)}
                            />
                        ))
                    )}
                </View>

                <View style={styles.section}>
                    <Text
                        size="sm"
                        weight="bold"
                        color="textSecondary"
                        style={styles.sectionTitle}
                    >
                        {t('sidebar.tools')}
                    </Text>
                    <ToolRow
                        icon="sparkles"
                        label={t('features.title')}
                        onPress={() => go('Features')}
                    />
                    <ToolRow
                        icon="puzzle"
                        label={t('pluginManager.title')}
                        onPress={() => go('PluginManager')}
                    />
                    <ToolRow
                        icon="palette"
                        label={t('home.drawer.theme')}
                        onPress={() => go('Appearance')}
                    />
                    <ToolRow
                        icon="languages"
                        label={t('home.drawer.language')}
                        onPress={() => showLanguagePicker()}
                    />
                    <SleepTimerRow onPress={() => showSleepTimerPanel()} />
                    <ToolRow
                        icon="database"
                        label={t('home.drawer.backupRestore')}
                        onPress={() => go('BackupRestore')}
                    />
                    <ToolRow
                        icon="info"
                        label={t('common.about')}
                        onPress={() => go('About')}
                    />
                    {devSlot}
                </View>
            </ScrollView>
            <View
                style={[
                    styles.footer,
                    {
                        borderTopColor: colors.border,
                    },
                ]}
            >
                <Pressable
                    onPress={() => showProfilePanel()}
                    accessibilityRole="button"
                    accessibilityLabel={t('profile.a11yProfile', {
                        name: profileName,
                    })}
                    style={styles.profileBtn}
                >
                    <View
                        style={[
                            styles.avatar,
                            { backgroundColor: colors.surfaceVariant },
                        ]}
                    >
                        <Text size="md" weight="bold" color="primary">
                            {initial}
                        </Text>
                    </View>
                    <View style={styles.flex}>
                        <Text size="xs" color="textSecondary" numberOfLines={1}>
                            {t('profile.editTitle')}
                        </Text>
                        <Text size="md" weight="bold" numberOfLines={1}>
                            {profileName}
                        </Text>
                    </View>
                </Pressable>
                <IconButton
                    icon="user-round"
                    size="md"
                    tone="textSecondary"
                    accessibilityLabel={t('profile.accountA11y')}
                    onPress={() => go('Account')}
                />
                <IconButton
                    icon="settings"
                    size="md"
                    tone="textSecondary"
                    accessibilityLabel={t('sidebar.settings')}
                    onPress={() => go('Settings')}
                />
            </View>
        </View>
    );
}

/** Barre fixe grand écran (tablette paysage / desktop) */
export function Sidebar() {
    const colors = useColors();
    const tokens = useGlassTokens();
    return (
        <View
            style={[
                styles.fixed,
                {
                    borderRightColor: colors.border,
                    borderRightWidth: tokens.enabled
                        ? tokens.borderWidth
                        : borderWidth.hairline,
                },
            ]}
        >
            <SidebarContent fill />
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        overflow: 'hidden',
    },
    fixed: {
        width: 264,
        borderRightWidth: borderWidth.hairline,
    },
    flex: {
        flex: 1,
        minWidth: 0,
    },
    brand: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingHorizontal: layout.screenGutter,
        paddingTop: space.md,
        paddingBottom: space.md,
    },
    brandIcon: {
        width: 32,
        height: 32,
        borderRadius: radius.md,
    },
    scroll: {
        flex: 1,
    },
    scrollContent: {
        paddingBottom: space.lg,
    },
    nav: {
        paddingHorizontal: space.sm,
        gap: 2,
    },
    navRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 46,
        paddingHorizontal: space.sm,
        borderRadius: radius.md,
    },
    section: {
        marginTop: space.lg,
    },
    sectionHead: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: layout.screenGutter,
        paddingRight: space.sm,
        minHeight: 34,
    },
    sectionTitle: {
        paddingLeft: layout.screenGutter,
        paddingRight: layout.screenGutter,
        marginBottom: space.xs,
    },
    playlistRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: space.md,
        paddingRight: space.xs,
    },
    playlistMain: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: 52,
        minWidth: 0,
    },
    playlistEmpty: {
        paddingHorizontal: layout.screenGutter,
        paddingVertical: space.xs,
    },
    toolRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 40,
        paddingHorizontal: layout.screenGutter,
    },
    pressed: {
        opacity: 0.6,
    },
    footer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        borderTopWidth: borderWidth.hairline,
        paddingLeft: space.md,
        paddingRight: space.xs,
        minHeight: 64,
    },
    profileBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minWidth: 0,
        paddingVertical: space.sm,
    },
    avatar: {
        width: 36,
        height: 36,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
