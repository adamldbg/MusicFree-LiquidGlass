import { useRoute, type RouteProp } from '@react-navigation/native';
import { useEffect } from 'react';

import { Screen } from '@/components/layout/Screen';
import { markPlaylistOpened } from '@/core/playlist';
import { MusicCollectionDetail } from '@/widgets/musicCollectionDetail/MusicCollectionDetail';

import { useLocalPlaylistSource } from './hooks/useLocalPlaylistSource';

/** 本地歌单详情页的路由参数：歌单 id（favorite 用 FAVORITE_PLAYLIST_ID）；本页 own、routes.ts 组装进路由表 */
export type PlaylistDetailParams = { id: string };

/** 本地歌单详情页：路由传歌单 id → 本地 source 组装 → 注入通用 MusicCollectionDetail widget */
export default function PlaylistDetailScreen() {
    const route =
        useRoute<
            RouteProp<
                { PlaylistDetail: PlaylistDetailParams },
                'PlaylistDetail'
            >
        >();
    const id = route.params.id;
    const source = useLocalPlaylistSource(id);
    // Activité réelle de la playlist : alimente le tri « Dernière écoute » de la bibliothèque
    useEffect(() => {
        markPlaylistOpened(id);
    }, [id]);
    return (
        <Screen edges={[]} statusBar={false}>
            <MusicCollectionDetail source={source} />
        </Screen>
    );
}
