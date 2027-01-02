/**
 * Apparition douce d'un bloc (sections, cartes, titres) : opacité 0→1 et léger
 * déplacement vertical. Respecte le budget de mouvement : sans transitions
 * (réduire les animations) le bloc est affiché directement, sans mouvement.
 */
import { useEffect, type ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    cancelAnimation,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withTiming,
} from 'react-native-reanimated';

import { budgetDuration } from '@/design/motionBudget';
import { easing } from '@/design/tokens/motion';
import { useMotionBudget } from '@/hooks/useMotionBudget';

interface RevealProps {
    children: ReactNode;
    /** Délai de départ (ms) pour un léger décalage en cascade */
    delay?: number;
    /** Distance verticale initiale (px) */
    distance?: number;
    /** Durée de référence (ms) */
    duration?: number;
    style?: StyleProp<ViewStyle>;
}

export function Reveal({
    children,
    delay = 0,
    distance = 12,
    duration: baseDuration = 260,
    style,
}: RevealProps) {
    const budget = useMotionBudget();
    const progress = useSharedValue(0);
    const { level, transitions } = budget;

    useEffect(() => {
        if (level === 'off' || !transitions) {
            cancelAnimation(progress);
            progress.value = 1;
            return;
        }
        progress.value = 0;
        progress.value = withDelay(
            Math.max(0, delay),
            withTiming(1, {
                duration: budgetDuration(baseDuration, budget, 100),
                // ease-out fort : 0.23, 1, 0.32, 1 (animate-expo)
                easing: easing.out,
            }),
        );
        return () => cancelAnimation(progress);
    }, [budget, level, transitions, delay, baseDuration, progress]);

    const animatedStyle = useAnimatedStyle(() => ({
        opacity: progress.value,
        transform: [
            {
                translateY: transitions ? (1 - progress.value) * distance : 0,
            },
        ],
    }));

    return (
        <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    );
}
