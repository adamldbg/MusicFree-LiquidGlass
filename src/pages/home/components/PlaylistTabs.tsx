import { useNavigation } from '@react-navigation/native';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { Tabs } from '@/components/ui/Tabs';
import { layout, space } from '@/design';
import { useT } from '@/i18n';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
import { promptImportMediaFromPlugins } from '@/widgets/overlays/importMedia';

export type PlaylistTab = 'local' | 'starred';

/** En-tête de la section playlists : onglets segmentés « Ma musique / Favoris » + créer + menu ⋮. */
export function PlaylistTabs({
    tab,
    onTab,
    onCreate,
}: {
    tab: PlaylistTab;
    onTab: (tab: PlaylistTab) => void;
    onCreate: () => void;
}) {
    const t = useT();
    const navigation = useNavigation();
    const openOverflowMenu = useCallback(() => {
        showActionSheetPanel({
            items: [
                {
                    icon: 'list-checks',
                    label: t('home.playlists.batchManage'),
                    onPress: () =>
                        navigation.navigate('PlaylistEditor', { tab }),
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
    }, [t, tab, navigation]);
    return (
        <View style={styles.head}>
            <Tabs
                align="start"
                variant="segmented"
                items={[
                    { key: 'local', label: t('home.playlists.local') },
                    { key: 'starred', label: t('home.playlists.starred') },
                ]}
                value={tab}
                onChange={onTab}
            />
            <View style={styles.actions}>
                <IconButton
                    icon="plus"
                    tone="textSecondary"
                    accessibilityLabel={t('home.a11y.createPlaylist')}
                    onPress={onCreate}
                />
                <IconButton
                    icon="ellipsis-vertical"
                    tone="textSecondary"
                    accessibilityLabel={t('common.more')}
                    onPress={openOverflowMenu}
                />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    head: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginHorizontal: layout.screenGutter,
        gap: space.sm,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
    },
});
