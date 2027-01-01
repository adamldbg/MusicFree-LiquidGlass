/**
 * Pochette animée : fondu croisé au changement de morceau, respiration très
 * légère pendant la lecture, parallaxe optionnelle. Toutes les boucles sont
 * coupées par le budget de mouvement (appareil faible / réduire les animations).
 * Les transformations restent sur transform/opacity (thread UI, pas de relayout).
 */
import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';

import { radius as radiusTokens } from '@/design';
import { budgetDuration } from '@/design/motionBudget';
import { useMotionBudget } from '@/hooks/useMotionBudget';

import { MediaCover } from './MediaCover';

import type { IconName } from './icons.generated';

interface AnimatedArtworkProps {
    source?: string;
    fallbackIcon: IconName;
    size?: number;
    radius?: number;
    round?: boolean;
    transition?: number;
    /** Lecture en cours : active la respiration (si budget continu) */
    playing?: boolean;
    /** Désactive la respiration (petites pochettes de liste) */
    breathing?: boolean;
    /** Décalage de parallaxe (px) piloté par un parent (scroll / geste) */
    parallaxY?: SharedValue<number>;
    style?: StyleProp<ViewStyle>;
}

const CROSSFADE_MS = 220;
const BREATH_SCALE = 1.018;
const BREATH_HALF_MS = 2600;

export const AnimatedArtwork = memo(function AnimatedArtworkBase({
    source,
    fallbackIcon,
    size,
    radius,
    round = false,
    transition,
    playing = false,
    breathing = true,
    parallaxY,
    style,
}: AnimatedArtworkProps) {
    const budget = useMotionBudget();
    const uri = typeof source === 'string' ? source.trim() : undefined;
    const normalised = uri && uri.length > 0 ? uri : undefined;

    const [display, setDisplay] = useState<string | undefined>(normalised);
    const [previous, setPrevious] = useState<string | undefined>(undefined);
    const fade = useSharedValue(1);
    const breath = useSharedValue(1);
    const cleanupRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Fondu croisé au changement de pochette : l'ancienne reste dessous,
    // la nouvelle apparaît par-dessus en opacité + micro-échelle.
    useEffect(() => {
        if (normalised === display) {
            return;
        }
        if (cleanupRef.current) {
            clearTimeout(cleanupRef.current);
            cleanupRef.current = null;
        }
        if (!budget.micro) {
            cancelAnimation(fade);
            fade.value = 1;
            setPrevious(undefined);
            setDisplay(normalised);
            return;
        }
        setPrevious(display);
        setDisplay(normalised);
        fade.value = 0;
        fade.value = withTiming(1, {
            duration: budgetDuration(CROSSFADE_MS, budget, 80),
            easing: Easing.out(Easing.cubic),
        });
        cleanupRef.current = setTimeout(() => {
            setPrevious(undefined);
            cleanupRef.current = null;
        }, budgetDuration(CROSSFADE_MS + 120, budget, 120));
    }, [normalised, display, budget, fade]);

    useEffect(
        () => () => {
            if (cleanupRef.current) {
                clearTimeout(cleanupRef.current);
            }
        },
        [],
    );

    // Respiration : boucle douce uniquement si le budget l'autorise
    useEffect(() => {
        const canBreathe =
            playing && breathing && budget.continuous && budget.level !== 'off';
        if (canBreathe) {
            breath.value = withRepeat(
                withSequence(
                    withTiming(BREATH_SCALE, {
                        duration: BREATH_HALF_MS,
                        easing: Easing.inOut(Easing.ease),
                    }),
                    withTiming(1, {
                        duration: BREATH_HALF_MS,
                        easing: Easing.inOut(Easing.ease),
                    }),
                ),
                -1,
                false,
            );
        } else {
            cancelAnimation(breath);
            breath.value = budget.micro
                ? withTiming(1, { duration: budgetDuration(180, budget, 60) })
                : 1;
        }
        return () => cancelAnimation(breath);
    }, [playing, breathing, budget, breath]);

    const currentStyle = useAnimatedStyle(() => ({
        opacity: fade.value,
        transform: [
            { scale: (0.975 + 0.025 * fade.value) * breath.value },
            {
                translateY:
                    parallaxY && budget.parallax ? parallaxY.value * -0.05 : 0,
            },
        ],
    }));

    const shape = size == null ? styles.fill : { width: size, height: size };
    return (
        <View style={[shape, styles.clip, style]}>
            {previous !== undefined ? (
                <View style={StyleSheet.absoluteFill}>
                    <MediaCover
                        source={previous}
                        fallbackIcon={fallbackIcon}
                        size={size}
                        radius={radius ?? radiusTokens.md}
                        round={round}
                        transition={transition}
                    />
                </View>
            ) : null}
            <Animated.View style={[StyleSheet.absoluteFill, currentStyle]}>
                <MediaCover
                    source={display}
                    fallbackIcon={fallbackIcon}
                    size={size}
                    radius={radius ?? radiusTokens.md}
                    round={round}
                    transition={transition}
                />
            </Animated.View>
        </View>
    );
});

const styles = StyleSheet.create({
    fill: { width: '100%', aspectRatio: 1 },
    clip: { overflow: 'hidden' },
});
