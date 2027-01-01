import { type DrawerContentComponentProps } from '@react-navigation/drawer';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radius, space, useColors } from '@/design';
import { SidebarContent } from '@/widgets/SidebarContent';

import type { DevStackParamList } from './routes';
import type { NavigationProp } from '@react-navigation/native';

type DevRoute = Extract<keyof DevStackParamList, `Dev${string}`>;

const DEV_ROUTES: readonly { route: DevRoute; label: string }[] = [
    { route: 'DevAudioProbe', label: 'Test audio' },
    { route: 'DevPlayerProbe', label: 'Test lecteur' },
    { route: 'DevPlaylistProbe', label: 'Test playlists' },
    { route: 'DevComponentGallery', label: 'Galerie de composants' },
    { route: 'DevTagProbe', label: 'Test étiquettes' },
    { route: 'DevLocalMusicProbe', label: 'Scan musique locale' },
    { route: 'DevReorderableListProbe', label: 'Réorganisation par glisser' },
    { route: 'DevSkiaListSpike', label: 'Liste Skia (essai)' },
    { route: 'DevSkiaRowCompare', label: 'Comparaison lignes Skia' },
    { route: 'DevSkiaMediaListProbe', label: 'Liste médias Skia' },
    { route: 'DevDownloadProbe', label: 'Test téléchargement' },
];

function DevSection({ go }: { go: (route: DevRoute) => void }) {
    const colors = useColors();
    const [expanded, setExpanded] = useState(false);
    return (
        <View>
            <Pressable
                onPress={() => setExpanded(value => !value)}
                accessibilityRole="button"
                accessibilityLabel="Outils de développement"
                accessibilityState={{ expanded }}
                style={styles.devRow}
            >
                <Icon name="code" size="sm" color="textDisabled" />
                <Text size="sm" color="textDisabled" style={styles.flex}>
                    Outils de développement
                </Text>
                <Icon
                    name={expanded ? 'chevron-down' : 'chevron-right'}
                    size="sm"
                    color="textDisabled"
                />
            </Pressable>
            {expanded
                ? DEV_ROUTES.map(item => (
                      <Pressable
                          key={item.route}
                          onPress={() => go(item.route)}
                          accessibilityRole="button"
                          accessibilityLabel={item.label}
                          style={({ pressed }) => [
                              styles.devSubRow,
                              pressed
                                  ? { backgroundColor: colors.ripple }
                                  : null,
                          ]}
                      >
                          <Text size="sm" color="textDisabled">
                              {item.label}
                          </Text>
                      </Pressable>
                  ))
                : null}
        </View>
    );
}

/**
 * Tiroir du téléphone : reprend exactement le contenu de la barre latérale
 * (navigation, playlists, profil, réglages, outils existants) et se ferme
 * quand on change d'écran.
 */
export function DrawerContent(props: DrawerContentComponentProps) {
    const colors = useColors();
    const rootNav =
        props.navigation.getParent<NavigationProp<DevStackParamList>>();
    const closeDrawer = props.navigation.closeDrawer;
    const goDev = (route: DevRoute) => {
        closeDrawer();
        rootNav?.navigate(route);
    };

    return (
        <View
            style={[styles.root, { backgroundColor: colors.surface }]}
            accessibilityViewIsModal
        >
            <SidebarContent
                fill
                onBeforeNavigate={closeDrawer}
                devSlot={__DEV__ ? <DevSection go={goDev} /> : undefined}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        overflow: 'hidden',
        borderTopRightRadius: radius.xl,
        borderBottomRightRadius: radius.xl,
    },
    flex: {
        flex: 1,
    },
    devRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 40,
        paddingHorizontal: space.lg,
    },
    devSubRow: {
        justifyContent: 'center',
        paddingLeft: space.lg + 16 + space.md,
        paddingRight: space.lg,
        minHeight: 40,
    },
});
