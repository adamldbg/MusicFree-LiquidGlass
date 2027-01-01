import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { useIsCurrentMusic } from '@/core/player';
import { space } from '@/design';
import { useT } from '@/i18n';
import { formatFileSize } from '@/utils/number';
import { firstNonBlank } from '@/utils/text';
import { deleteDownloadedWithConfirmation } from '@/widgets/hooks/deleteDownloaded';

import type { DownloadedEntry } from '@/core/download';

interface DownloadedRowProps {
    entry: DownloadedEntry;
    onPlay: (entry: DownloadedEntry) => void;
}

/**
 * Ligne « Terminé » : morceau réellement présent sur l'appareil, avec sa
 * qualité, sa taille, le badge « Téléchargé » et la suppression du fichier
 * local (confirmation obligatoire).
 */
export function DownloadedRow({ entry, onPlay }: DownloadedRowProps) {
    const t = useT();
    const { item, file } = entry;
    const isCurrent = useIsCurrentMusic(item);
    const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
    const artist = firstNonBlank(item.artist) ?? t('media.unknownArtist');
    const album = firstNonBlank(item.album);
    const subtitle = [artist, album].filter(Boolean).join(' - ');
    const detail = `${t(
        `media.quality.${file.resolvedQuality}`,
    )} · ${formatFileSize(file.sizeBytes)}`;

    const remove = useCallback(() => {
        deleteDownloadedWithConfirmation([entry], {
            title: t('downloadManager.deleteConfirm.title'),
            message: t('downloadManager.deleteConfirm.message', { title }),
        }).catch(() => undefined);
    }, [entry, t, title]);

    return (
        <ListItem
            selected={isCurrent}
            leading={
                <MediaCover
                    source={firstNonBlank(item.artwork)}
                    size={48}
                    fallbackIcon="disc-3"
                />
            }
            title={
                <Text size="md" numberOfLines={1}>
                    {title}
                </Text>
            }
            subtitle={
                <View style={styles.detail}>
                    <Text size="sm" color="textSecondary" numberOfLines={1}>
                        {subtitle}
                    </Text>
                    <View style={styles.metaRow}>
                        <Text size="xs" color="textSecondary" numberOfLines={1}>
                            {detail}
                        </Text>
                        <Icon name="circle-check" size="xs" color="success" />
                        <Text size="xs" color="success" numberOfLines={1}>
                            {t('musicDetail.tools.downloaded')}
                        </Text>
                    </View>
                </View>
            }
            trailing={
                <IconButton
                    icon="trash-2"
                    size="sm"
                    edgeAlign="end"
                    tone="textSecondary"
                    accessibilityLabel={t(
                        'downloadManager.a11y.deleteDownloaded',
                        { title },
                    )}
                    onPress={remove}
                />
            }
            accessibilityLabel={`${title}, ${subtitle}, ${detail}, ${t(
                'musicDetail.tools.downloaded',
            )}`}
            onPress={() => onPlay(entry)}
        />
    );
}

const styles = StyleSheet.create({
    detail: {
        gap: space.xs,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
    },
});
