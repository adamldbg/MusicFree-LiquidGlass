/**
 * Surface pressable avec retour tactile immédiat : mise à l'échelle au
 * press-in (100–150 ms, ease-out fort), relâchement plus doux. Sur le web, un
 * léger grossissement au survol est ajouté ; jamais sur mobile. Coupé par le
 * budget de mouvement (réduire les animations / appareil faible).
 */
import { useCallback, useRef, type ReactNode } from 'react';
import {
    Platform,
    Pressable,
    type GestureResponderEvent,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';

import { budgetDuration, duration, easing, spring } from '@/design';
import { useMotionBudget } from '@/hooks/useMotionBudget';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface PressableScaleProps {
    children: ReactNode;
    onPress?: () => void;
    onLongPress?: () => void;
    disabled?: boolean;
    /** Échelle au press-in (0.97 par défaut) */
    pressedScale?: number;
    /** Échelle au survol web (désactivée si absente) */
    hoverScale?: number;
    style?: StyleProp<ViewStyle>;
    accessibilityRole?: 'button' | 'link' | 'tab' | 'radio' | 'checkbox';
    accessibilityLabel?: string;
    accessibilityState?: { disabled?: boolean; selected?: boolean };
    hitSlop?: number;
    testID?: string;
}

export function PressableScale({
    children,
    onPress,
    onLongPress,
    disabled = false,
    pressedScale = 0.97,
    hoverScale,
    style,
    accessibilityRole = 'button',
    accessibilityLabel,
    accessibilityState,
    hitSlop,
    testID,
}: PressableScaleProps) {
    const budget = useMotionBudget();
    const pressed = useSharedValue(0);
    const hovered = useSharedValue(0);
    const pressedRef = useRef(false);

    const onPressIn = useCallback(() => {
        pressedRef.current = true;
        if (!budget.micro) {
            return;
        }
        pressed.value = withTiming(1, {
            duration: budgetDuration(duration.press, budget, 40),
            easing: easing.out,
        });
    }, [budget, pressed]);

    const onPressOut = useCallback(() => {
        pressedRef.current = false;
        if (!budget.micro) {
            return;
        }
        pressed.value = withSpring(0, budgetSpring(budget));
    }, [budget, pressed]);

    const onHoverIn = useCallback(() => {
        if (
            Platform.OS !== 'web' ||
            hoverScale == null ||
            disabled ||
            !budget.micro
        ) {
            return;
        }
        hovered.value = withTiming(1, {
            duration: budgetDuration(duration.press, budget, 40),
            easing: easing.out,
        });
    }, [budget, disabled, hoverScale, hovered]);

    const onHoverOut = useCallback(() => {
        if (Platform.OS !== 'web') {
            return;
        }
        hovered.value = withTiming(0, {
            duration: budgetDuration(duration.press, budget, 40),
            easing: easing.out,
        });
    }, [budget, hovered]);

    const animatedStyle = useAnimatedStyle(() => {
        const hoverLift =
            hoverScale != null ? (hoverScale - 1) * hovered.value : 0;
        const pressDrop = (1 - pressedScale) * pressed.value;
        return {
            transform: [{ scale: 1 + hoverLift - pressDrop }],
        };
    }, [hoverScale, pressedScale]);

    const handlePress = useCallback(
        (_event: GestureResponderEvent) => {
            if (!disabled) {
                onPress?.();
            }
        },
        [disabled, onPress],
    );

    return (
        <AnimatedPressable
            onPress={onPress ? handlePress : undefined}
            onLongPress={disabled ? undefined : onLongPress}
            onPressIn={disabled ? undefined : onPressIn}
            onPressOut={disabled ? undefined : onPressOut}
            onHoverIn={Platform.OS === 'web' ? onHoverIn : undefined}
            onHoverOut={Platform.OS === 'web' ? onHoverOut : undefined}
            disabled={disabled}
            hitSlop={hitSlop}
            accessibilityRole={accessibilityRole}
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ disabled, ...accessibilityState }}
            testID={testID}
            style={[style, animatedStyle]}
        >
            {children}
        </AnimatedPressable>
    );
}

function budgetSpring(budget: ReturnType<typeof useMotionBudget>) {
    if (!budget.micro) {
        return { duration: 0 };
    }
    return {
        ...spring.snap,
        duration: budgetDuration(spring.snap.duration, budget, 120),
    };
}
