/**
 * Visualiseur audio : barres d'égaliseur animées pendant la lecture.
 * Boucle uniquement si le budget de mouvement l'autorise ; sinon les barres
 * restent à leur hauteur de repos. Transform scaleY uniquement (thread UI).
 */
import { memo, useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withRepeat,
    withSequence,
    withTiming,
} from 'react-native-reanimated';

import { useMotionBudget } from '@/hooks/useMotionBudget';

interface AudioVisualizerProps {
    playing: boolean;
    color: string;
    /** Nombre de barres (défaut 5 pour les emplacements compacts) */
    barCount?: number;
    /** Hauteur maximale (px) */
    height?: number;
    barWidth?: number;
    gap?: number;
    style?: StyleProp<ViewStyle>;
}

/** Motif déterministe : durées et phases différentes, jamais aléatoires au rendu */
const BAR_MOTIF = [
    { duration: 460, delay: 0, rest: 0.34, peak: 0.86 },
    { duration: 380, delay: 90, rest: 0.55, peak: 1 },
    { duration: 520, delay: 40, rest: 0.42, peak: 0.92 },
    { duration: 420, delay: 160, rest: 0.62, peak: 0.96 },
    { duration: 480, delay: 70, rest: 0.38, peak: 0.84 },
    { duration: 400, delay: 130, rest: 0.5, peak: 0.9 },
    { duration: 540, delay: 20, rest: 0.44, peak: 0.8 },
    { duration: 360, delay: 110, rest: 0.58, peak: 0.95 },
] as const;

function Bar({
    animating,
    color,
    height,
    width,
    duration,
    delay,
    rest,
    peak,
}: {
    animating: boolean;
    color: string;
    height: number;
    width: number;
    duration: number;
    delay: number;
    rest: number;
    peak: number;
}) {
    const level = useSharedValue(rest);

    useEffect(() => {
        if (!animating) {
            cancelAnimation(level);
            level.value = withTiming(rest, { duration: 180 });
            return;
        }
        level.value = withDelay(
            delay,
            withRepeat(
                withSequence(
                    withTiming(peak, {
                        duration,
                        easing: Easing.inOut(Easing.ease),
                    }),
                    withTiming(Math.max(0.18, rest * 0.6), {
                        duration,
                        easing: Easing.inOut(Easing.ease),
                    }),
                ),
                -1,
                false,
            ),
        );
        return () => cancelAnimation(level);
    }, [animating, duration, delay, rest, peak, level]);

    const style = useAnimatedStyle(() => ({
        transform: [{ scaleY: level.value }],
    }));

    return (
        <Animated.View
            style={[
                styles.bar,
                {
                    width,
                    height,
                    borderRadius: width / 2,
                    backgroundColor: color,
                },
                style,
            ]}
        />
    );
}

export const AudioVisualizer = memo(function AudioVisualizerBase({
    playing,
    color,
    barCount = 5,
    height = 16,
    barWidth = 2.5,
    gap = 2.5,
    style,
}: AudioVisualizerProps) {
    const budget = useMotionBudget();
    const animating = playing && budget.continuous;
    const count = Math.max(1, Math.min(barCount, BAR_MOTIF.length));
    return (
        <View
            style={[styles.row, { height, gap }, style]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            {Array.from({ length: count }, (_, index) => {
                const motif = BAR_MOTIF[index] ?? BAR_MOTIF[0];
                return (
                    <Bar
                        key={index}
                        animating={animating}
                        color={color}
                        height={height}
                        width={barWidth}
                        duration={motif.duration}
                        delay={motif.delay}
                        rest={motif.rest}
                        peak={motif.peak}
                    />
                );
            })}
        </View>
    );
});

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'flex-end',
    },
    bar: {
        transformOrigin: 'bottom',
    },
});
