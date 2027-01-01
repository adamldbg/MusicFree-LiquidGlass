/**
 * Lecteur permanent fixe en bas de la coque : visible pendant toute la navigation.
 * Tout est branché sur le vrai moteur : lecture/pause, précédent/suivant, aléatoire,
 * répétition, progression interactive (seek), volume moteur, paroles, réglages audio,
 * appareils. Aucun rendu sans morceau courant.
 */
import { memo, useEffect, useRef, useState } from 'react';
import {
    Pressable,
    StyleSheet,
    View,
    useWindowDimensions,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showToast } from '@/components/overlay';
import { AnimatedArtwork } from '@/components/ui/AnimatedArtwork';
import { GlassDecor } from '@/components/ui/GlassSurface';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { PlayingIndicator } from '@/components/ui/PlayingIndicator';
import { SeekBar } from '@/components/ui/SeekBar';
import { Slider } from '@/components/ui/Slider';
import { Text } from '@/components/ui/Text';
import { audioEffect } from '@/core/audioEffect';
import { useConfig } from '@/core/config';
import {
    PlaybackState,
    RepeatMode,
    player,
    useCanSkipInQueue,
    useCurrentMusic,
    useHasCurrentMusic,
    usePlaybackState,
    useProgress,
    useRepeatMode,
    useShuffleEnabled,
} from '@/core/player';
import {
    borderWidth,
    budgetDuration,
    radius,
    space,
    useColors,
    useGlassTokens,
} from '@/design';
import { useMotionBudget } from '@/hooks/useMotionBudget';
import { useT } from '@/i18n';
import { navigationRef } from '@/infra/navigation';
import { firstNonBlank } from '@/utils/text';
import { formatDuration } from '@/utils/time';
import { showEqualizerPanel } from '@/widgets/overlays/EqualizerPanel';

import type { MusicItem } from '@/types';

/** Seuil de largeur pour la disposition 3 colonnes (téléphone paysage / tablette) */
const WIDE_PLAYER_MIN_WIDTH = 640;
/** Délai de stabilisation du seek optimiste (ms) */
const SEEK_SETTLE_MS = 1200;

function openPlayer() {
    if (navigationRef.isReady()) {
        navigationRef.navigate('MusicDetail');
    }
}

function openLyrics() {
    if (navigationRef.isReady()) {
        navigationRef.navigate('MusicDetail', { view: 'lyric' });
    }
}

function openDevices() {
    if (navigationRef.isReady()) {
        navigationRef.navigate('Devices');
    }
}

/** Barre de progression interactive : seek réel + temps écoulé / durée totale */
const PlayerProgress = memo(function PlayerProgressBase({
    style,
}: {
    style?: StyleProp<ViewStyle>;
}) {
    const t = useT();
    const { position, duration, buffered } = useProgress();
    const [optimistic, setOptimistic] = useState<number | null>(null);
    const [preview, setPreview] = useState<number | null>(null);
    const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (optimistic != null && Math.abs(position - optimistic) < 1) {
            setOptimistic(null);
        }
    }, [position, optimistic]);
    useEffect(
        () => () => {
            if (settleTimer.current) {
                clearTimeout(settleTimer.current);
            }
        },
        [],
    );

    const value = optimistic ?? position;
    return (
        <View style={style}>
            <SeekBar
                value={value}
                max={duration}
                buffered={buffered}
                accessibilityLabel={t('playerBar.progressA11y')}
                onSeekChange={setPreview}
                onSeekEnd={v => {
                    setOptimistic(v);
                    setPreview(null);
                    if (settleTimer.current) {
                        clearTimeout(settleTimer.current);
                    }
                    settleTimer.current = setTimeout(() => {
                        settleTimer.current = null;
                        setOptimistic(null);
                    }, SEEK_SETTLE_MS);
                    player.seekTo(v).catch(() => setOptimistic(null));
                }}
                onSeekCancel={() => setPreview(null)}
                hitHeight={28}
                thumbSize={10}
                activeThumbSize={14}
                thumb="active"
            />
            <View style={styles.times} pointerEvents="none">
                <Text size="xs" color="textSecondary" style={styles.time}>
                    {formatDuration(preview ?? value)}
                </Text>
                <Text size="xs" color="textSecondary" style={styles.time}>
                    {formatDuration(duration)}
                </Text>
            </View>
        </View>
    );
});

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Bouton lecture principal : pastille orange Adtify.
 * Retour visuel : ressort au toucher, fondu croisé play/pause, halo bref au
 * changement d'état. Coupé par le budget de mouvement (réduire / appareil faible).
 */
function PlayButton({
    inPlayback,
    busy,
    size,
    onPress,
    accessibilityLabel,
}: {
    inPlayback: boolean;
    busy: boolean;
    size: number;
    onPress: () => void;
    accessibilityLabel: string;
}) {
    const colors = useColors();
    const budget = useMotionBudget();
    const scale = useSharedValue(1);
    const progress = useSharedValue(inPlayback ? 1 : 0);
    const halo = useSharedValue(0);

    useEffect(() => {
        if (!budget.micro) {
            progress.value = inPlayback ? 1 : 0;
            return;
        }
        progress.value = withTiming(inPlayback ? 1 : 0, {
            duration: budgetDuration(170, budget, 60),
        });
        halo.value = 0.45;
        halo.value = withTiming(0, {
            duration: budgetDuration(380, budget, 100),
        });
    }, [inPlayback, budget, progress, halo]);

    const rootStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));
    const haloStyle = useAnimatedStyle(() => ({
        opacity: halo.value,
        transform: [{ scale: 1 + (1 - halo.value) * 0.35 }],
    }));
    const playIconStyle = useAnimatedStyle(() => ({
        opacity: 1 - progress.value,
        transform: [{ scale: 0.65 + 0.35 * (1 - progress.value) }],
    }));
    const pauseIconStyle = useAnimatedStyle(() => ({
        opacity: progress.value,
        transform: [{ scale: 0.65 + 0.35 * progress.value }],
    }));

    return (
        <AnimatedPressable
            onPress={onPress}
            onPressIn={() => {
                if (budget.micro) {
                    scale.value = withSpring(0.88, {
                        damping: 14,
                        stiffness: 320,
                    });
                }
            }}
            onPressOut={() => {
                if (budget.micro) {
                    scale.value = withSpring(1, {
                        damping: 11,
                        stiffness: 260,
                    });
                }
            }}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ busy }}
            style={[
                styles.playBtn,
                {
                    width: size,
                    height: size,
                    borderRadius: radius.full,
                    backgroundColor: colors.primary,
                },
                rootStyle,
            ]}
        >
            {budget.micro ? (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.playHalo,
                        {
                            width: size,
                            height: size,
                            borderRadius: radius.full,
                            borderColor: colors.primary,
                        },
                        haloStyle,
                    ]}
                />
            ) : null}
            <View style={styles.playIconStack}>
                <Animated.View style={[styles.playIcon, playIconStyle]}>
                    <Icon name="play" size={size * 0.5} color="onPrimary" />
                </Animated.View>
                <Animated.View style={[styles.playIcon, pauseIconStyle]}>
                    <Icon name="pause" size={size * 0.5} color="onPrimary" />
                </Animated.View>
            </View>
        </AnimatedPressable>
    );
}

/** Slider de volume branché sur le moteur (core/audioEffect → audioEngine.setVolume) */
function VolumeSlider({
    value,
    onChange,
    onCommit,
    style,
}: {
    value: number;
    /** Aperçu local pendant le glissement (pas d'appel moteur) */
    onChange: (value: number) => void;
    /** Valeur finale au relâchement : appliquée au moteur et persistée */
    onCommit: (value: number) => void;
    style?: ViewStyle;
}) {
    const t = useT();
    const colors = useColors();
    return (
        <Slider
            value={value}
            min={0}
            max={1}
            step={0.01}
            accessibilityLabel={t('playerBar.volume')}
            accessibilityValueText={`${Math.round(value * 100)} %`}
            fillColor={colors.primary}
            trackColor={colors.surfaceVariant}
            thumbColor={colors.text}
            thumbSize={10}
            activeThumbSize={14}
            hitHeight={32}
            onChange={onChange}
            onChangeEnd={onCommit}
            style={style}
        />
    );
}

/** Contenu du lecteur : suppose un morceau courant */
function PlayerBar({ bottomInset }: { bottomInset: boolean }) {
    const t = useT();
    const colors = useColors();
    const tokens = useGlassTokens();
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const wide = width >= WIDE_PLAYER_MIN_WIDTH;
    const current = useCurrentMusic() as MusicItem;
    const state = usePlaybackState();
    const repeatMode = useRepeatMode();
    const shuffleEnabled = useShuffleEnabled();
    const canSkip = useCanSkipInQueue();
    const storedVolume = useConfig('player.volume') ?? 1;
    const [volume, setVolume] = useState(storedVolume);
    const [volumeOpen, setVolumeOpen] = useState(false);

    // Le moteur est la vérité du volume : on resynchronise l'état local si la config change
    useEffect(() => {
        setVolume(storedVolume);
    }, [storedVolume]);

    const inPlayback =
        state === PlaybackState.Playing ||
        state === PlaybackState.Buffering ||
        state === PlaybackState.Loading;
    const busy =
        state === PlaybackState.Buffering || state === PlaybackState.Loading;
    const title = firstNonBlank(current.title) ?? t('media.unknownTitle');
    const artist =
        firstNonBlank(current.artist) ??
        firstNonBlank(current.album) ??
        t('media.unknownArtist');
    const repeatSingle = repeatMode === RepeatMode.Single;
    const percent = Math.round(volume * 100);

    const commitVolume = (next: number) => {
        const clamped = Math.min(1, Math.max(0, next));
        setVolume(clamped);
        audioEffect.setVolume(clamped).catch(() => {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        });
    };

    const togglePlay = () => {
        if (inPlayback) {
            player.pause().catch(() => {});
        } else {
            player.play().catch(() => {});
        }
    };
    const skipNext = () => {
        player.skipToNext().catch(() => {});
    };
    const skipPrev = () => {
        player.skipToPrevious().catch(() => {});
    };

    const bgStyle = {
        backgroundColor: colors.surface,
        borderTopColor: colors.border,
        borderTopWidth: tokens.enabled
            ? tokens.borderWidth
            : borderWidth.hairline,
        paddingBottom: bottomInset ? insets.bottom : 0,
        paddingLeft: insets.left,
        paddingRight: insets.right,
    };

    const cover = (
        <AnimatedArtwork
            source={current.artwork}
            fallbackIcon="disc-3"
            size={wide ? 52 : 44}
            radius={radius.md}
            playing={inPlayback}
        />
    );

    if (wide) {
        return (
            <View style={[styles.wideRoot, bgStyle]}>
                {tokens.enabled ? (
                    <GlassDecor tokens={tokens} animated />
                ) : null}
                <View style={styles.wideLeft}>
                    <Pressable
                        onPress={openPlayer}
                        accessibilityRole="button"
                        accessibilityLabel={t('playerBar.openPlayer')}
                        style={styles.trackBtn}
                    >
                        {cover}
                        <View style={styles.textCol}>
                            <View style={styles.titleRow}>
                                <Text
                                    size="md"
                                    weight="bold"
                                    numberOfLines={1}
                                    style={styles.titleText}
                                >
                                    {title}
                                </Text>
                                {inPlayback ? (
                                    <PlayingIndicator
                                        animating
                                        color="primary"
                                    />
                                ) : null}
                            </View>
                            <Text
                                size="sm"
                                color="textSecondary"
                                numberOfLines={1}
                            >
                                {artist}
                            </Text>
                        </View>
                    </Pressable>
                </View>
                <View style={styles.wideCenter}>
                    <View style={styles.controlsRow}>
                        <IconButton
                            icon="shuffle"
                            size="md"
                            tone={shuffleEnabled ? 'primary' : 'textSecondary'}
                            checked={shuffleEnabled}
                            accessibilityLabel={
                                shuffleEnabled
                                    ? t('playerBar.shuffleOn')
                                    : t('playerBar.shuffle')
                            }
                            onPress={() =>
                                player.toggleShuffle().catch(() => {})
                            }
                        />
                        <IconButton
                            icon="skip-back"
                            size="lg"
                            tone="text"
                            disabled={!canSkip}
                            accessibilityLabel={t('playerBar.previous')}
                            onPress={skipPrev}
                        />
                        <PlayButton
                            inPlayback={inPlayback}
                            busy={busy}
                            size={44}
                            onPress={togglePlay}
                            accessibilityLabel={
                                inPlayback
                                    ? t('playerBar.pause')
                                    : t('playerBar.play')
                            }
                        />
                        <IconButton
                            icon="skip-forward"
                            size="lg"
                            tone="text"
                            disabled={!canSkip}
                            accessibilityLabel={t('playerBar.next')}
                            onPress={skipNext}
                        />
                        <IconButton
                            icon={repeatSingle ? 'repeat-1' : 'repeat'}
                            size="md"
                            tone={repeatSingle ? 'primary' : 'textSecondary'}
                            accessibilityLabel={
                                repeatSingle
                                    ? t('playerBar.repeatSingle')
                                    : t('playerBar.repeatQueue')
                            }
                            onPress={() =>
                                player.toggleRepeatMode().catch(() => {})
                            }
                        />
                    </View>
                    <PlayerProgress style={styles.wideProgress} />
                </View>
                <View style={styles.wideRight}>
                    <View style={styles.volumeBox}>
                        <IconButton
                            icon={volume === 0 ? 'volume-x' : 'volume-2'}
                            size="sm"
                            compact
                            tone="textSecondary"
                            accessibilityLabel={t('playerBar.volume')}
                            onPress={() => commitVolume(volume === 0 ? 1 : 0)}
                        />
                        <VolumeSlider
                            value={volume}
                            onChange={setVolume}
                            onCommit={commitVolume}
                            style={styles.volumeSlider}
                        />
                    </View>
                    <IconButton
                        icon="captions"
                        size="md"
                        tone="textSecondary"
                        accessibilityLabel={t('playerBar.lyrics')}
                        onPress={openLyrics}
                    />
                    <IconButton
                        icon="sliders-vertical"
                        size="md"
                        tone="textSecondary"
                        accessibilityLabel={t('playerBar.audioSettings')}
                        onPress={() => showEqualizerPanel()}
                    />
                    <IconButton
                        icon="monitor-speaker"
                        size="md"
                        tone="textSecondary"
                        accessibilityLabel={t('playerBar.devices')}
                        onPress={openDevices}
                    />
                </View>
            </View>
        );
    }

    return (
        <View style={[styles.phoneRoot, bgStyle]}>
            {tokens.enabled ? <GlassDecor tokens={tokens} animated /> : null}
            <PlayerProgress style={styles.phoneProgress} />
            <View style={styles.phoneMain}>
                <Pressable
                    onPress={openPlayer}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('playerBar.openPlayer')} : ${t(
                        'playerBar.current',
                        { title, artist },
                    )}`}
                    style={styles.trackBtn}
                >
                    {cover}
                    <View style={styles.textCol}>
                        <View style={styles.titleRow}>
                            <Text
                                size="sm"
                                weight="bold"
                                numberOfLines={1}
                                style={styles.titleText}
                            >
                                {title}
                            </Text>
                            {inPlayback ? (
                                <PlayingIndicator animating color="primary" />
                            ) : null}
                        </View>
                        <Text size="xs" color="textSecondary" numberOfLines={1}>
                            {artist}
                        </Text>
                    </View>
                </Pressable>
                <IconButton
                    icon="skip-back"
                    size="md"
                    tone="text"
                    disabled={!canSkip}
                    accessibilityLabel={t('playerBar.previous')}
                    onPress={skipPrev}
                />
                <PlayButton
                    inPlayback={inPlayback}
                    busy={busy}
                    size={40}
                    onPress={togglePlay}
                    accessibilityLabel={
                        inPlayback ? t('playerBar.pause') : t('playerBar.play')
                    }
                />
                <IconButton
                    icon="skip-forward"
                    size="md"
                    tone="text"
                    disabled={!canSkip}
                    accessibilityLabel={t('playerBar.next')}
                    onPress={skipNext}
                />
            </View>
            {volumeOpen ? (
                <View style={styles.volumeRow}>
                    <Icon
                        name={volume === 0 ? 'volume-x' : 'volume-2'}
                        size="sm"
                        color="textSecondary"
                    />
                    <VolumeSlider
                        value={volume}
                        onChange={setVolume}
                        onCommit={commitVolume}
                        style={styles.volumeSliderPhone}
                    />
                    <Text
                        size="xs"
                        color="textSecondary"
                        style={styles.volumePercent}
                    >
                        {`${percent} %`}
                    </Text>
                </View>
            ) : null}
            <View style={styles.phoneControls}>
                <IconButton
                    icon="shuffle"
                    size="sm"
                    compact
                    tone={shuffleEnabled ? 'primary' : 'textSecondary'}
                    checked={shuffleEnabled}
                    accessibilityLabel={
                        shuffleEnabled
                            ? t('playerBar.shuffleOn')
                            : t('playerBar.shuffle')
                    }
                    onPress={() => player.toggleShuffle().catch(() => {})}
                />
                <IconButton
                    icon={repeatSingle ? 'repeat-1' : 'repeat'}
                    size="sm"
                    compact
                    tone={repeatSingle ? 'primary' : 'textSecondary'}
                    accessibilityLabel={
                        repeatSingle
                            ? t('playerBar.repeatSingle')
                            : t('playerBar.repeatQueue')
                    }
                    onPress={() => player.toggleRepeatMode().catch(() => {})}
                />
                <View style={styles.controlsSpacer} />
                <IconButton
                    icon="captions"
                    size="sm"
                    compact
                    tone="textSecondary"
                    accessibilityLabel={t('playerBar.lyrics')}
                    onPress={openLyrics}
                />
                <IconButton
                    icon="sliders-vertical"
                    size="sm"
                    compact
                    tone="textSecondary"
                    accessibilityLabel={t('playerBar.audioSettings')}
                    onPress={() => showEqualizerPanel()}
                />
                <IconButton
                    icon="monitor-speaker"
                    size="sm"
                    compact
                    tone="textSecondary"
                    accessibilityLabel={t('playerBar.devices')}
                    onPress={openDevices}
                />
                <IconButton
                    icon={volume === 0 ? 'volume-x' : 'volume-2'}
                    size="sm"
                    compact
                    tone={volumeOpen ? 'primary' : 'textSecondary'}
                    checked={volumeOpen}
                    accessibilityLabel={t('playerBar.volume')}
                    onPress={() => setVolumeOpen(open => !open)}
                />
            </View>
        </View>
    );
}

/**
 * Lecteur permanent : ne s'affiche que lorsqu'un morceau est chargé (état réel du lecteur).
 * `bottomInset` = true quand le lecteur est l'élément le plus bas (grand écran / écran hors onglets).
 */
export function PermanentPlayer({
    bottomInset = true,
}: {
    bottomInset?: boolean;
}) {
    const hasCurrent = useHasCurrentMusic();
    if (!hasCurrent) {
        return null;
    }
    return <PlayerBar bottomInset={bottomInset} />;
}

const styles = StyleSheet.create({
    wideRoot: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.lg,
        minHeight: 84,
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
        borderTopWidth: borderWidth.hairline,
        overflow: 'hidden',
    },
    wideLeft: {
        flex: 1.2,
        minWidth: 0,
    },
    wideCenter: {
        flex: 2,
        maxWidth: 620,
        alignItems: 'stretch',
        gap: 2,
    },
    wideRight: {
        flex: 1.2,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: space.xs,
        minWidth: 0,
    },
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs,
    },
    wideProgress: {
        paddingHorizontal: space.sm,
    },
    volumeBox: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 1,
        minWidth: 0,
    },
    volumeSlider: {
        width: 96,
    },
    phoneRoot: {
        borderTopWidth: borderWidth.hairline,
        overflow: 'hidden',
    },
    phoneProgress: {
        paddingHorizontal: space.lg,
    },
    phoneMain: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        paddingHorizontal: space.sm,
        paddingBottom: 2,
    },
    trackBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minWidth: 0,
        paddingHorizontal: space.xs,
        paddingVertical: space.xs,
        borderRadius: radius.md,
    },
    textCol: {
        flex: 1,
        minWidth: 0,
        gap: 1,
    },
    playBtn: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    playHalo: {
        position: 'absolute',
        borderWidth: 2,
    },
    playIconStack: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    playIcon: {
        position: 'absolute',
        alignItems: 'center',
        justifyContent: 'center',
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        minWidth: 0,
    },
    titleText: {
        flexShrink: 1,
    },
    phoneControls: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: space.sm,
        paddingBottom: 2,
    },
    controlsSpacer: {
        flex: 1,
    },
    volumeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingHorizontal: space.lg,
        paddingBottom: space.xs,
    },
    volumeSliderPhone: {
        flex: 1,
    },
    volumePercent: {
        minWidth: 40,
        textAlign: 'right',
        fontVariant: ['tabular-nums'],
    },
    times: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: -2,
    },
    time: {
        fontVariant: ['tabular-nums'],
    },
});
