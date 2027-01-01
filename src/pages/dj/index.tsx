import { useNavigation } from '@react-navigation/native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { useHistory } from '@/core/history';
import {
    player,
    useCurrentMusic,
    usePlaybackState,
    PlaybackState,
} from '@/core/player';
import { FAVORITE_PLAYLIST_ID } from '@/core/playlist';
import { layout, radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { firstNonBlank } from '@/utils/text';

/**
 * Écran « Votre DJ » : entrée réelle depuis la barre latérale / l'accueil.
 * Aucune recommandation n'est fabriquée ici : l'écran dit clairement que la
 * génération arrive à la phase suivante, et propose uniquement des actions réelles
 * (reprendre le dernier morceau, ouvrir les titres aimés).
 */
export default function DjScreen() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const back = useBackAction();
    const insets = useSafeAreaInsets();
    const column = useContentColumn('list');
    const history = useHistory();
    const current = useCurrentMusic();
    const state = usePlaybackState();
    const last = history[0];
    const lastTitle = last
        ? firstNonBlank(last.title) ?? t('media.unknownTitle')
        : '';
    const lastArtist = last
        ? firstNonBlank(last.artist) ?? t('media.unknownArtist')
        : '';

    const resume = () => {
        if (!last) {
            return;
        }
        const sameAsCurrent =
            current != null &&
            current.platform === last.platform &&
            current.id === last.id;
        const playing =
            state === PlaybackState.Playing ||
            state === PlaybackState.Buffering ||
            state === PlaybackState.Loading;
        if (sameAsCurrent && !playing) {
            player.play().catch(() => {});
        } else if (!sameAsCurrent) {
            player.play(last).catch(() => {});
        }
    };

    return (
        <Screen edges={[]}>
            <AppBar title={t('dj.title')} leading={back} contentWidth="list" />
            <ScrollView
                contentContainerStyle={[
                    styles.content,
                    column,
                    { paddingBottom: insets.bottom + space.xl },
                ]}
            >
                <View
                    style={[
                        styles.hero,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                        },
                    ]}
                >
                    <View
                        style={[
                            styles.heroIcon,
                            { backgroundColor: colors.primarySoft },
                        ]}
                    >
                        <Icon name="sparkles" size="2xl" color="primary" />
                    </View>
                    <Text size="xl" weight="bold" lineHeight="tight">
                        {t('dj.emptyTitle')}
                    </Text>
                    <Text color="textSecondary" style={styles.body}>
                        {t('dj.body')}
                    </Text>
                </View>

                {last ? (
                    <Pressable
                        onPress={resume}
                        accessibilityRole="button"
                        accessibilityLabel={t('dj.resume')}
                        style={[
                            styles.resumeCard,
                            {
                                backgroundColor: colors.card,
                                borderColor: colors.border,
                            },
                        ]}
                    >
                        <MediaCover
                            source={firstNonBlank(last.artwork)}
                            fallbackIcon="disc-3"
                            size={52}
                            radius={radius.md}
                        />
                        <View style={styles.resumeText}>
                            <Text
                                size="xs"
                                color="textSecondary"
                                numberOfLines={1}
                            >
                                {t('home.resumeHint')}
                            </Text>
                            <Text size="md" weight="bold" numberOfLines={1}>
                                {lastTitle}
                            </Text>
                            <Text
                                size="sm"
                                color="textSecondary"
                                numberOfLines={1}
                            >
                                {lastArtist}
                            </Text>
                        </View>
                        <View
                            style={[
                                styles.playBubble,
                                { backgroundColor: colors.primary },
                            ]}
                        >
                            <Icon name="play" size="sm" color="onPrimary" />
                        </View>
                    </Pressable>
                ) : null}

                <View style={styles.actions}>
                    {last ? (
                        <Button
                            variant="filled"
                            tone="primary"
                            size="lg"
                            icon="play"
                            onPress={resume}
                        >
                            {t('dj.resume')}
                        </Button>
                    ) : null}
                    <Button
                        variant="outline"
                        tone="neutral"
                        size="lg"
                        icon="heart"
                        onPress={() =>
                            navigation.navigate('PlaylistDetail', {
                                id: FAVORITE_PLAYLIST_ID,
                            })
                        }
                    >
                        {t('dj.openLiked')}
                    </Button>
                </View>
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
        maxWidth: layout.listContentMaxWidth,
        alignSelf: 'center',
    },
    hero: {
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        padding: space.xl,
        gap: space.md,
        alignItems: 'flex-start',
    },
    heroIcon: {
        width: 56,
        height: 56,
        borderRadius: radius.xl,
        alignItems: 'center',
        justifyContent: 'center',
    },
    body: {
        flexShrink: 1,
    },
    resumeCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.md,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
    },
    resumeText: {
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
    actions: {
        gap: space.md,
    },
});
