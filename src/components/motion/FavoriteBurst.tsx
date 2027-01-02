/**
 * Petite explosion lumineuse au moment d'ajouter un favori : 8 étincelles
 * rayonnantes qui s'éloignent et s'effacent en ~420 ms. Déclenchée uniquement
 * quand `trigger` devient vrai (pas au premier rendu), coupée si le budget de
 * mouvement interdit les micro-interactions.
 */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

import { budgetDuration } from '@/design/motionBudget';
import { easing } from '@/design/tokens/motion';
import { useMotionBudget } from '@/hooks/useMotionBudget';

const PARTICLE_COUNT = 8;
const BURST_MS = 420;

interface FavoriteBurstProps {
    /** Vrai quand l'élément vient d'être ajouté aux favoris */
    trigger: boolean;
    color: string;
    /** Rayon de l'explosion (px) */
    radius?: number;
    /** Taille de l'enveloppe (px) */
    size?: number;
    style?: StyleProp<ViewStyle>;
}

function Particle({
    index,
    color,
    radius,
    size,
    durationMs,
}: {
    index: number;
    color: string;
    radius: number;
    size: number;
    durationMs: number;
}) {
    const progress = useSharedValue(0);
    useEffect(() => {
        progress.value = withTiming(1, {
            duration: durationMs,
            easing: easing.out,
        });
    }, [progress, durationMs]);

    const angle = (index / PARTICLE_COUNT) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const dot = index % 2 === 0 ? 4 : 3;

    const style = useAnimatedStyle(() => {
        const p = progress.value;
        return {
            opacity: 1 - p,
            transform: [
                { translateX: dx * radius * p },
                { translateY: dy * radius * p },
                { scale: 1 - 0.55 * p },
            ],
        };
    });

    return (
        <Animated.View
            pointerEvents="none"
            style={[
                styles.particle,
                {
                    width: dot,
                    height: dot,
                    borderRadius: dot / 2,
                    marginLeft: -dot / 2,
                    marginTop: -dot / 2,
                    backgroundColor: color,
                    left: size / 2,
                    top: size / 2,
                },
                style,
            ]}
        />
    );
}

export function FavoriteBurst({
    trigger,
    color,
    radius = 22,
    size = 44,
    style,
}: FavoriteBurstProps) {
    const budget = useMotionBudget();
    const previous = useRef(trigger);
    const [fireKey, setFireKey] = useState(0);

    useEffect(() => {
        if (trigger && !previous.current && budget.micro) {
            setFireKey(k => k + 1);
        }
        previous.current = trigger;
    }, [trigger, budget.micro]);

    if (!budget.micro || fireKey === 0) {
        return null;
    }

    const durationMs = budgetDuration(BURST_MS, budget, 160);
    return (
        <View
            pointerEvents="none"
            style={[
                styles.host,
                {
                    width: size,
                    height: size,
                    marginLeft: -size / 2,
                    marginTop: -size / 2,
                },
                style,
            ]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            {Array.from({ length: PARTICLE_COUNT }, (_, index) => (
                <Particle
                    key={`${fireKey}-${index}`}
                    index={index}
                    color={color}
                    radius={radius}
                    size={size}
                    durationMs={durationMs}
                />
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    host: {
        position: 'absolute',
        left: '50%',
        top: '50%',
    },
    particle: {
        position: 'absolute',
    },
});
