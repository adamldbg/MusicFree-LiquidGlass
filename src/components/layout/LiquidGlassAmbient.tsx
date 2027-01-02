import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';

import { planGlassMotion, useGlassTokens } from '@/design';
import { useMotionBudget } from '@/hooks/useMotionBudget';

/**
 * Halos colorés derrière le verre (accent + teinte). Ils donnent de la matière
 * au flou et distinguent les préréglages (Neon, Aurora, Purple…) même sans
 * pochette ni fond d'écran. Désactivés en Classic Adtify.
 *
 * Motion v1.6.2 : les halos dérivent lentement (transform/opacity sur le thread
 * UI), coupés par « Réduire les animations », la préférence système, l'appareil
 * faible ou « reflets animés » désactivé. Sans mouvement, ils restent fixes.
 */
export function LiquidGlassAmbient({
    style,
}: {
    style?: StyleProp<ViewStyle>;
}) {
    const tokens = useGlassTokens();
    const budget = useMotionBudget();
    const plan = planGlassMotion(tokens, budget);
    const drift = useSharedValue(0);

    useEffect(() => {
        if (!plan.ambient) {
            cancelAnimation(drift);
            drift.value = 0;
            return;
        }
        drift.value = 0;
        drift.value = withRepeat(
            withTiming(1, {
                duration: plan.ambientDurationMs,
                easing: Easing.inOut(Easing.sin),
            }),
            -1,
            true,
        );
        return () => cancelAnimation(drift);
    }, [plan.ambient, plan.ambientDurationMs, drift]);

    const topStyle = useAnimatedStyle(() => ({
        opacity: plan.ambient ? 1 - 0.28 * drift.value : 1,
        transform: [
            { translateX: -plan.driftPx * drift.value },
            { translateY: plan.driftPx * 0.6 * drift.value },
            { scale: 1 + (plan.ambient ? 0.07 : 0) * drift.value },
        ],
    }));
    const bottomStyle = useAnimatedStyle(() => ({
        opacity: plan.ambient ? 0.78 + 0.22 * drift.value : 1,
        transform: [
            { translateX: plan.driftPx * 0.8 * drift.value },
            { translateY: -plan.driftPx * 0.5 * drift.value },
            { scale: 1 + (plan.ambient ? 0.08 : 0) * drift.value },
        ],
    }));

    if (!tokens.enabled) {
        return null;
    }
    return (
        <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.root, style]}
        >
            <Animated.View style={[styles.blob, styles.topRight, topStyle]}>
                <LinearGradient
                    colors={[tokens.ambient[0], 'rgba(0,0,0,0)']}
                    start={{ x: 1, y: 0 }}
                    end={{ x: 0.2, y: 1 }}
                    style={StyleSheet.absoluteFill}
                />
            </Animated.View>
            <Animated.View
                style={[styles.blob, styles.bottomLeft, bottomStyle]}
            >
                <LinearGradient
                    colors={[tokens.ambient[1], 'rgba(0,0,0,0)']}
                    start={{ x: 0, y: 1 }}
                    end={{ x: 0.8, y: 0.2 }}
                    style={StyleSheet.absoluteFill}
                />
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        overflow: 'hidden',
    },
    blob: {
        position: 'absolute',
        borderRadius: 999,
    },
    topRight: {
        width: 420,
        height: 420,
        top: -170,
        right: -130,
    },
    bottomLeft: {
        width: 480,
        height: 480,
        bottom: -190,
        left: -160,
    },
});
