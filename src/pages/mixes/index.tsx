import { useMemo } from 'react';
import {
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { isDownloadSupported, useDownloadedList } from '@/core/download';
import { useHistory } from '@/core/history';
import { useLocalMusicList } from '@/core/localMusic';
import { player } from '@/core/player';
import { useFavoriteMusic } from '@/core/playlist';
import { layout, radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { firstNonBlank } from '@/utils/text';

import type { IconName } from '@/components/ui/icons.generated';
import type { MusicItem } from '@/types';

interface MixDefinition {
    key: string;
    title: string;
    icon: IconName;
    items: readonly MusicItem[];
}

function MixCard({ mix, onPlay }: { mix: MixDefinition; onPlay: () => void }) {
    const t = useT();
    const colors = useColors();
    const cover = mix.items
        .map(item => firstNonBlank(item.artwork))
        .find(Boolean);
    return (
        <Pressable
            onPress={onPlay}
            accessibilityRole="button"
            accessibilityLabel={`${t('mixes.playA11y', {
                name: mix.title,
            })}, ${t('media.songCount', { count: mix.items.length })}`}
            style={({ pressed }) => [
                styles.card,
                {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.85 : 1,
                },
            ]}
        >
            <MediaCover
                source={cover}
                fallbackIcon={mix.icon}
                size={56}
                radius={radius.md}
            />
            <View style={styles.cardText}>
                <Text size="md" weight="bold" numberOfLines={1}>
                    {mix.title}
                </Text>
                <Text size="sm" color="textSecondary" numberOfLines={1}>
                    {t('media.songCount', { count: mix.items.length })}
                </Text>
            </View>
            <View
                style={[styles.playBubble, { backgroundColor: colors.primary }]}
            >
                <Icon name="play" size="sm" color="onPrimary" />
            </View>
        </Pressable>
    );
}

/**
 * « Mix personnalisés » : files construites à partir de données réelles de la
 * bibliothèque (titres aimés, historique, musique locale, téléchargements).
 * Aucun algorithme de recommandation n'est simulé.
 */
export default function MixesScreen() {
    const t = useT();
    const back = useBackAction();
    const insets = useSafeAreaInsets();
    const column = useContentColumn('list');
    const favorites = useFavoriteMusic();
    const history = useHistory();
    const local = useLocalMusicList();
    const downloaded = useDownloadedList();

    const mixes = useMemo<MixDefinition[]>(() => {
        const list: MixDefinition[] = [];
        if (favorites.length > 0) {
            list.push({
                key: 'liked',
                title: t('mixes.liked'),
                icon: 'heart',
                items: [...favorites],
            });
        }
        if (history.length > 0) {
            list.push({
                key: 'recent',
                title: t('mixes.recent'),
                icon: 'history',
                items: [...history],
            });
        }
        if (Platform.OS === 'android' && local.length > 0) {
            list.push({
                key: 'local',
                title: t('mixes.local'),
                icon: 'folder-open',
                items: [...local],
            });
        }
        if (isDownloadSupported && downloaded.length > 0) {
            list.push({
                key: 'downloads',
                title: t('mixes.downloads'),
                icon: 'download',
                items: downloaded.map(entry => entry.item as MusicItem),
            });
        }
        return list;
    }, [downloaded, favorites, history, local, t]);

    const playMix = (mix: MixDefinition) => {
        player.playAll(mix.items).catch(() => {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        });
    };

    return (
        <Screen edges={[]}>
            <AppBar
                title={t('mixes.title')}
                leading={back}
                contentWidth="list"
            />
            <ScrollView
                contentContainerStyle={[
                    styles.content,
                    column,
                    { paddingBottom: insets.bottom + space.xl },
                ]}
            >
                <Text size="sm" color="textSecondary">
                    {t('mixes.subtitle')}
                </Text>
                {mixes.length === 0 ? (
                    <ContentUnavailable
                        icon="audio-lines"
                        title={t('mixes.emptyTitle')}
                        description={t('mixes.emptyDescription')}
                        style={styles.empty}
                    />
                ) : (
                    mixes.map(mix => (
                        <MixCard
                            key={mix.key}
                            mix={mix}
                            onPlay={() => playMix(mix)}
                        />
                    ))
                )}
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: layout.screenGutter,
        paddingTop: space.lg,
        gap: space.md,
        width: '100%',
        maxWidth: layout.listContentMaxWidth,
        alignSelf: 'center',
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.md,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
    },
    cardText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    playBubble: {
        width: 40,
        height: 40,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
    empty: {
        paddingVertical: space['2xl'],
    },
});
