import { useCallback, useMemo } from 'react';

import { ContentColumn } from '@/components/layout/ContentColumn';
import { MediaList } from '@/components/ui/MediaList';
import { useDownloadedList } from '@/core/download';
import { player } from '@/core/player';
import { useT } from '@/i18n';
import { useCurrentMusicKey } from '@/widgets/hooks/useCurrentMusicKey';
import { PlayAllBar } from '@/widgets/PlayAllBar';

import { DownloadedRow } from './DownloadedRow';

import type { DownloadedEntry } from '@/core/download';
import type { MusicItem } from '@/types';
import type { StyleProp, ViewStyle } from 'react-native';

interface CompletedDownloadPaneProps {
    contentContainerStyle?: StyleProp<ViewStyle>;
}

/**
 * « Terminés » : fichiers réellement téléchargés sur l'appareil.
 * Chaque ligne donne la qualité, la taille, le badge « Téléchargé » et permet
 * de supprimer le fichier local avec confirmation.
 */
export function CompletedDownloadPane({
    contentContainerStyle,
}: CompletedDownloadPaneProps) {
    const currentKey = useCurrentMusicKey();
    const t = useT();
    const completed = useDownloadedList();
    const musicList = useMemo(
        () => completed.map(entry => entry.item as MusicItem),
        [completed],
    );

    const playEntry = useCallback(
        (entry: DownloadedEntry) => {
            const item = entry.item as MusicItem;
            player.replaceQueueAndPlay(item, [...musicList]).catch(() => {});
        },
        [musicList],
    );

    const renderRow = useCallback(
        ({ item }: { item: DownloadedEntry }) => (
            <DownloadedRow entry={item} onPlay={playEntry} />
        ),
        [playEntry],
    );

    return (
        <MediaList
            locateCurrent
            locateKey={currentKey}
            data={completed}
            keyExtractor={keyOf}
            renderItem={renderRow}
            empty={{
                icon: 'download',
                title: t('downloadManager.empty.completed'),
            }}
            ListHeaderComponent={
                musicList.length > 0 ? (
                    <ContentColumn kind="list">
                        <PlayAllBar musicList={musicList} />
                    </ContentColumn>
                ) : null
            }
            contentContainerStyle={contentContainerStyle}
        />
    );
}

const keyOf = (entry: DownloadedEntry) => entry.mediaKey;
