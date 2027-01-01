import { useEffect, useMemo, useState } from 'react';

import { useDownloadedList } from '@/core/download';
import { useHistory } from '@/core/history';
import { useLocalMusicList } from '@/core/localMusic';
import { playlist, useFavoriteMusic, useLocalPlaylists } from '@/core/playlist';

import type { DjLibraryInput } from '@/core/dj';
import type { LocalPlaylistDetail } from '@/core/playlist';
import type { MusicItem } from '@/types';

interface DjLibraryState {
    library: DjLibraryInput;
    loading: boolean;
}

/**
 * Assemble les données locales réelles pour Votre DJ : favoris, historique,
 * playlists personnelles (détails chargés sans les modifier), musique locale
 * et téléchargements. Aucune donnée inventée.
 */
export function useDjLibrary(): DjLibraryState {
    const liked = useFavoriteMusic();
    const history = useHistory();
    const localMusic = useLocalMusicList();
    const localPlaylists = useLocalPlaylists();
    const downloadedEntries = useDownloadedList();
    const [details, setDetails] = useState<
        Readonly<Record<string, LocalPlaylistDetail>>
    >({});
    const userIds = useMemo(
        () =>
            localPlaylists
                .filter(item => item.kind === 'user')
                .map(item => item.id),
        [localPlaylists],
    );
    const userIdsKey = JSON.stringify(userIds);
    const [loading, setLoading] = useState(userIds.length > 0);

    useEffect(() => {
        let cancelled = false;
        const ids = userIdsKey ? (JSON.parse(userIdsKey) as string[]) : [];
        if (ids.length === 0) {
            setDetails({});
            setLoading(false);
            return;
        }
        setLoading(true);
        Promise.all(
            ids.map(id =>
                playlist
                    .loadLocalPlaylist(id)
                    .then(detail => ({ id, detail }))
                    .catch(() => ({ id, detail: null })),
            ),
        ).then(results => {
            if (cancelled) {
                return;
            }
            const next: Record<string, LocalPlaylistDetail> = {};
            for (const { id, detail } of results) {
                if (detail) {
                    next[id] = detail;
                }
            }
            setDetails(next);
            setLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, [userIdsKey]);

    const library = useMemo<DjLibraryInput>(() => {
        return {
            liked,
            history,
            playlists: localPlaylists
                .filter(item => item.kind === 'user')
                .map(item => ({
                    id: item.id,
                    title: item.title,
                    items: details[item.id]?.musicList ?? [],
                })),
            local: localMusic,
            downloaded: downloadedEntries.map(entry => entry.item as MusicItem),
        };
    }, [
        liked,
        history,
        localPlaylists,
        localMusic,
        downloadedEntries,
        details,
    ]);

    return { library, loading };
}
