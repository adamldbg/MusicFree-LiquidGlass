/**
 * Icône lecture/pause avec morphing : les barres de pause se replient en
 * tournant pendant que le triangle de lecture se déplie (ressort doux).
 * Budget de mouvement respecté : sans micro-interaction, bascule instantanée.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { budgetDuration, spring } from '@/design';
import { useMotionBudget } from '@/hooks/useMotionBudget';

interface MorphPlayPauseProps {
    /** Vrai quand la lecture est active (pause affichée) */
    playing: boolean;
    size: number;
    color: string;
}

export function MorphPlayPause({ playing, size, color }: MorphPlayPauseProps) {
    const budget = useMotionBudget();
    const morph = useSharedValue(playing ? 1 : 0);

    useEffect(() => {
        if (!budget.micro) {
            morph.value = playing ? 1 : 0;
            return;
        }
        morph.value = withSpring(playing ? 1 : 0, {
            ...spring.snap,
            duration: budgetDuration(spring.snap.duration, budget, 120),
            dampingRatio: 0.72,
        });
    }, [playing, budget, morph]);

    const pauseStyle = useAnimatedStyle(() => ({
        opacity: Math.max(0, 1 - morph.value * 1.35),
        transform: [
            { rotate: `${morph.value * 70}deg` },
            { scale: 1 - morph.value * 0.45 },
        ],
    }));

    const playStyle = useAnimatedStyle(() => ({
        opacity: Math.min(1, Math.max(0, morph.value * 1.5 - 0.25)),
        transform: [
            { rotate: `${(1 - morph.value) * -80}deg` },
            { scale: 0.55 + morph.value * 0.45 },
        ],
    }));

    // Le morphing ne doit pas être un simple fondu : les deux formes tournent
    // en sens opposés et se croisent au centre.
    return (
        <View style={[styles.stack, { width: size, height: size }]}>
            <Animated.View style={[styles.layer, playStyle]}>
                <Icon name="play" size={size} color={color} />
            </Animated.View>
            <Animated.View style={[styles.layer, pauseStyle]}>
                <Icon name="pause" size={size} color={color} />
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    stack: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    layer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
