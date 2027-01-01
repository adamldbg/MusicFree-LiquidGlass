import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useCurrentMusic } from '@/core/player';
import { layout, radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { deviceModel, os, osVersion } from '@/infra/device';
import { firstNonBlank } from '@/utils/text';

/**
 * Écran « Appareils de lecture » (phase 12 pour la connexion multi-appareils).
 * Réel dès maintenant : montre l'appareil courant et l'état de lecture effectif.
 * Aucun autre appareil n'existe : état vide clair, pas de liste simulée.
 */
export default function DevicesScreen() {
    const t = useT();
    const colors = useColors();
    const back = useBackAction();
    const insets = useSafeAreaInsets();
    const column = useContentColumn('reading');
    const current = useCurrentMusic();
    const currentTitle = current
        ? firstNonBlank(current.title) ?? t('media.unknownTitle')
        : '';
    const currentArtist = current
        ? firstNonBlank(current.artist) ?? t('media.unknownArtist')
        : '';

    return (
        <Screen edges={[]}>
            <AppBar
                title={t('devices.title')}
                leading={back}
                contentWidth="reading"
            />
            <ScrollView
                contentContainerStyle={[
                    styles.content,
                    column,
                    { paddingBottom: insets.bottom + space.xl },
                ]}
            >
                <View
                    style={[
                        styles.deviceCard,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                        },
                    ]}
                >
                    <View
                        style={[
                            styles.deviceIcon,
                            { backgroundColor: colors.primarySoft },
                        ]}
                    >
                        <Icon
                            name="monitor-speaker"
                            size="lg"
                            color="primary"
                        />
                    </View>
                    <View style={styles.deviceText}>
                        <Text size="xs" color="primary" weight="bold">
                            {t('devices.thisDevice')}
                        </Text>
                        <Text size="md" weight="bold" numberOfLines={1}>
                            {deviceModel}
                        </Text>
                        <Text size="sm" color="textSecondary" numberOfLines={1}>
                            {`${os} ${osVersion}`}
                        </Text>
                        <Text
                            size="sm"
                            color={current ? 'text' : 'textSecondary'}
                            numberOfLines={2}
                        >
                            {current
                                ? `${t(
                                      'devices.thisDeviceActive',
                                  )} · ${currentTitle} — ${currentArtist}`
                                : t('devices.noMusic')}
                        </Text>
                    </View>
                </View>
                <ContentUnavailable
                    icon="monitor-speaker"
                    title={t('devices.otherTitle')}
                    description={t('devices.otherBody')}
                    style={styles.empty}
                />
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: layout.screenGutter,
        paddingTop: space.lg,
        gap: space.lg,
        width: '100%',
        maxWidth: layout.readingMaxWidth,
        alignSelf: 'center',
    },
    deviceCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.md,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
    },
    deviceIcon: {
        width: 48,
        height: 48,
        borderRadius: radius.xl,
        alignItems: 'center',
        justifyContent: 'center',
    },
    deviceText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    empty: {
        paddingVertical: space['2xl'],
    },
});
