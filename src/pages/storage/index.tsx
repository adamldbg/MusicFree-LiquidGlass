import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useConfig } from '@/core/config';
import {
    download,
    useDownloadedList,
    useDownloadSummary,
} from '@/core/download';
import { borderWidth, radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { formatFileSize } from '@/utils/number';
import { deleteDownloadedWithConfirmation } from '@/widgets/hooks/deleteDownloaded';

/**
 * Écran Stockage : espace réellement occupé par les téléchargements, nombre
 * de fichiers, dossier d'accueil et suppression de tous les fichiers avec
 * confirmation. Les totaux viennent de la bibliothèque des téléchargements.
 */
export default function StorageScreen() {
    const t = useT();
    const colors = useColors();
    const back = useBackAction();
    const insets = useSafeAreaInsets();
    const column = useContentColumn('reading');
    const downloaded = useDownloadedList();
    const summary = useDownloadSummary();
    // S'abonne au dossier configuré pour refléter un changement de réglage
    useConfig('basic.downloadPath');
    const dir = download.getDownloadDir();

    const count = downloaded.length;
    const totalBytes = downloaded.reduce(
        (sum, entry) => sum + entry.file.sizeBytes,
        0,
    );
    const active = summary.inProgress + summary.queued;

    const removeAll = () => {
        deleteDownloadedWithConfirmation(downloaded, {
            title: t('storage.deleteConfirmTitle'),
            message: t('storage.deleteConfirmMessage', { count }),
        }).catch(() => undefined);
    };

    return (
        <Screen edges={[]}>
            <AppBar
                title={t('storage.title')}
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
                        styles.usageCard,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                        },
                    ]}
                >
                    <View
                        style={[
                            styles.usageIcon,
                            { backgroundColor: colors.surfaceVariant },
                        ]}
                    >
                        <Icon name="database" size="lg" color="textSecondary" />
                    </View>
                    <View style={styles.usageText}>
                        <Text size="sm" color="textSecondary">
                            {t('storage.used')}
                        </Text>
                        <Text size="2xl" weight="bold" lineHeight="tight">
                            {formatFileSize(totalBytes)}
                        </Text>
                        <Text size="sm" color="textSecondary">
                            {t('storage.files', { count })}
                        </Text>
                    </View>
                </View>

                {active > 0 ? (
                    <Text size="sm" color="textSecondary" style={styles.active}>
                        {t('storage.activeHint', { count: active })}
                    </Text>
                ) : null}

                <View
                    style={[
                        styles.pathCard,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                        },
                    ]}
                >
                    <Text size="xs" color="textSecondary">
                        {t('storage.pathLabel')}
                    </Text>
                    <Text size="sm" numberOfLines={2} selectable>
                        {dir}
                    </Text>
                </View>

                {count === 0 ? (
                    <ContentUnavailable
                        icon="download"
                        title={t('storage.emptyTitle')}
                        description={t('storage.emptyDescription')}
                        style={styles.empty}
                    />
                ) : (
                    <>
                        <Button
                            variant="outline"
                            tone="danger"
                            icon="trash-2"
                            onPress={removeAll}
                            style={styles.deleteBtn}
                            accessibilityLabel={t('storage.deleteAllA11y')}
                        >
                            {t('storage.deleteAll')}
                        </Button>
                        <Text
                            size="xs"
                            color="textSecondary"
                            style={styles.note}
                        >
                            {t('storage.deleteNote')}
                        </Text>
                    </>
                )}
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: space.lg,
        paddingTop: space.lg,
        gap: space.md,
    },
    usageCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.lg,
        borderRadius: radius.lg,
        borderWidth: borderWidth.hairline,
    },
    usageIcon: {
        width: 52,
        height: 52,
        borderRadius: radius.lg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    usageText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    active: {
        paddingHorizontal: space.xs,
    },
    pathCard: {
        padding: space.md,
        borderRadius: radius.md,
        borderWidth: borderWidth.hairline,
        gap: space.xs,
    },
    empty: {
        paddingVertical: space['2xl'],
    },
    deleteBtn: {
        marginTop: space.sm,
    },
    note: {
        paddingHorizontal: space.xs,
    },
});
