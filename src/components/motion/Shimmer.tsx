/**
 * Reflet de chargement (squelettes) : bande lumineuse qui balaie le bloc.
 * Boucle uniquement si le budget de mouvement l'autorise (pas d'appareil
 * faible, pas de « réduire les animations ») ; sinon le bloc reste statique.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';

import { useMotionBudget } from '@/hooks/useMotionBudget';

interface ShimmerProps {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    /** Intensité du reflet 0..1 */
    intensity?: number;
}

const BAND_WIDTH = 96;
const SWEEP_MS = 1500;

export function Shimmer({ children, style, intensity = 0.1 }: ShimmerProps) {
    const budget = useMotionBudget();
    const progress = useSharedValue(0);
    const active = budget.continuous;

    useEffect(() => {
        if (!active) {
            cancelAnimation(progress);
            progress.value = 0;
            return;
        }
        progress.value = 0;
        progress.value = withRepeat(
            withTiming(1, { duration: SWEEP_MS, easing: Easing.linear }),
            -1,
            false,
        );
        return () => cancelAnimation(progress);
    }, [active, progress]);

    const bandStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: -BAND_WIDTH + progress.value * 460 }],
    }));

    const highlight = `rgba(255,255,255,${intensity})`;
    const clear = 'rgba(255,255,255,0)';

    return (
        <View style={[styles.wrap, style]}>
            {children}
            {active ? (
                <Animated.View
                    pointerEvents="none"
                    style={[styles.bandWrap, bandStyle]}
                >
                    <LinearGradient
                        colors={[clear, highlight, clear]}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={StyleSheet.absoluteFill}
                    />
                </Animated.View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        position: 'relative',
        overflow: 'hidden',
    },
    bandWrap: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        width: BAND_WIDTH,
        transform: [{ rotate: '18deg' }],
    },
});
