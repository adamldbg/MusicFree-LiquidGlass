import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import {
    memo,
    useEffect,
    useState,
    type ReactNode,
    type RefObject,
} from 'react';
import {
    Pressable,
    StyleSheet,
    View,
    type StyleProp,
    type ViewInstance,
    type ViewStyle,
} from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';

import {
    borderWidth,
    planGlassMotion,
    radius,
    useColors,
    useGlassTokens,
    type GlassTokens,
} from '@/design';
import { useMotionBudget } from '@/hooks/useMotionBudget';

type GlassVariant = 'card' | 'panel' | 'control' | 'none';

interface GlassSurfaceProps {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    /** Conservé pour compatibilité : piloté désormais par les réglages Liquid Glass */
    intensity?: number;
    variant?: GlassVariant;
    /** Cible de flou (uniquement pour les surcouches hors de la cible racine) */
    blurTarget?: RefObject<ViewInstance | null> | RefObject<unknown> | null;
    /** Active le reflet animé (désactivé par défaut sur les longues listes) */
    animatedShimmer?: boolean;
    /** Ajoute l'effet lumineux au survol / à l'appui */
    interactive?: boolean;
    accessibilityLabel?: string;
}

/**
 * Surface Liquid Glass : fond translucide teinté, flou réel quand une cible est
 * fournie (surcouches), dégradés subtils, reflets, contour vitré et ombre douce.
 * Si le flou n'est pas disponible (web / cible absente), le rendu reste propre :
 * teinte translucide + dégradé + contour, sans dépendre du flou.
 * En Classic Adtify (verre désactivé), retrouve la carte sombre opaque d'origine.
 */
export const GlassSurface = memo(function GlassSurface({
    children,
    style,
    variant = 'card',
    blurTarget,
    animatedShimmer = false,
    interactive = false,
    accessibilityLabel,
}: GlassSurfaceProps) {
    const colors = useColors();
    const tokens = useGlassTokens();
    const budget = useMotionBudget();
    const plan = planGlassMotion(tokens, budget);
    const [active, setActive] = useState(false);
    // Lueur d'appui (teinte accent) pilotée sur le thread UI
    const press = useSharedValue(0);
    const pressGlowStyle = useAnimatedStyle(() => ({
        opacity: press.value,
    }));
    const pressDuration = Math.max(
        60,
        Math.round(220 * tokens.motion.durationFactor),
    );
    const handlePressIn = () => {
        setActive(true);
        if (!plan.pressGlow) {
            press.value = 0;
            return;
        }
        press.value = withTiming(1, {
            duration: pressDuration,
            easing: Easing.out(Easing.cubic),
        });
    };
    const handlePressOut = () => {
        setActive(false);
        if (!plan.pressGlow) {
            press.value = 0;
            return;
        }
        press.value = withTiming(0, {
            duration: pressDuration,
            easing: Easing.out(Easing.cubic),
        });
    };

    const base = classicBaseColor(variant, colors);
    const dynamic: ViewStyle = tokens.enabled
        ? {
              backgroundColor:
                  variant === 'panel'
                      ? colors.surface
                      : variant === 'control'
                      ? colors.surfaceVariant
                      : variant === 'none'
                      ? 'transparent'
                      : colors.card,
              borderColor:
                  active && tokens.motion.hoverGlow
                      ? tokens.glow
                      : colors.border,
              borderWidth: tokens.borderWidth,
              borderRadius: tokens.radius,
              shadowColor: tokens.depthShadow,
              shadowOpacity: tokens.motion.hoverGlow && active ? 0.85 : 0.45,
              shadowRadius: tokens.motion.hoverGlow && active ? 14 : 8,
              shadowOffset: { width: 0, height: 4 },
              elevation: active && tokens.motion.hoverGlow ? 6 : 2,
          }
        : {
              backgroundColor: base,
              borderColor: colors.border,
              borderWidth: borderWidth.hairline,
              borderRadius: radius.xl,
          };

    const content = (
        <>
            {tokens.enabled &&
            blurTarget &&
            tokens.blurEnabled &&
            variant !== 'none' ? (
                <BlurView
                    blurTarget={blurTarget as RefObject<ViewInstance | null>}
                    blurMethod="dimezisBlurViewSdk31Plus"
                    intensity={tokens.blurIntensity}
                    tint={tokens.isLight ? 'light' : 'dark'}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                />
            ) : null}
            {tokens.enabled && variant !== 'none' ? (
                <GlassDecor tokens={tokens} animated={animatedShimmer} />
            ) : null}
            {tokens.enabled && plan.pressGlow && variant !== 'none' ? (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: tokens.glow },
                        pressGlowStyle,
                    ]}
                />
            ) : null}
            {children}
        </>
    );

    if (interactive) {
        return (
            <Pressable
                onHoverIn={() => tokens.motion.hoverGlow && setActive(true)}
                onHoverOut={() => setActive(false)}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel}
                style={[styles.surface, dynamic, style]}
            >
                {content}
            </Pressable>
        );
    }

    return <View style={[styles.surface, dynamic, style]}>{content}</View>;
});

function classicBaseColor(
    variant: GlassVariant,
    colors: ReturnType<typeof useColors>,
): string {
    if (variant === 'panel') {
        return colors.surface;
    }
    if (variant === 'control') {
        return colors.surfaceVariant;
    }
    if (variant === 'none') {
        return 'transparent';
    }
    return colors.card;
}

/**
 * Couche décorative du verre : dégradé de lumière en haut, reflet diagonal,
 * liseré lumineux supérieur. Aucune interaction, aucun texte.
 */
export const GlassDecor = memo(function GlassDecor({
    tokens,
    animated = false,
    style,
}: {
    tokens: GlassTokens;
    animated?: boolean;
    style?: StyleProp<ViewStyle>;
}) {
    const budget = useMotionBudget();
    const plan = planGlassMotion(tokens, budget);
    const progress = useSharedValue(0);
    const breathe = useSharedValue(0);
    const shimmerOn = plan.shimmer && animated;
    const breatheOn = plan.ambient && animated;

    useEffect(() => {
        if (!shimmerOn) {
            cancelAnimation(progress);
            progress.value = 0;
            return;
        }
        progress.value = 0;
        progress.value = withRepeat(
            withTiming(1, {
                duration: plan.shimmerDurationMs,
                easing: Easing.linear,
            }),
            -1,
            false,
        );
        return () => cancelAnimation(progress);
    }, [shimmerOn, progress, plan.shimmerDurationMs]);

    // Liseré supérieur qui respire doucement (surfaces vitrées animées)
    useEffect(() => {
        if (!breatheOn) {
            cancelAnimation(breathe);
            breathe.value = 0;
            return;
        }
        breathe.value = 0;
        breathe.value = withRepeat(
            withTiming(1, {
                duration: plan.ambientDurationMs,
                easing: Easing.inOut(Easing.sin),
            }),
            -1,
            true,
        );
        return () => cancelAnimation(breathe);
    }, [breatheOn, breathe, plan.ambientDurationMs]);

    const shimmerStyle = useAnimatedStyle(() => ({
        opacity: tokens.sheenOpacity * (shimmerOn ? 1 : 0.55),
        transform: [
            { translateX: -140 + progress.value * 520 },
            { rotate: '-18deg' },
        ],
    }));
    const topEdgeStyle = useAnimatedStyle(() => ({
        opacity: breatheOn ? 0.6 + 0.4 * breathe.value : 1,
    }));

    if (!tokens.enabled) {
        return null;
    }

    return (
        <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.decor, style]}
        >
            <LinearGradient
                colors={[...tokens.gradient]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 0.55 }}
                style={StyleSheet.absoluteFill}
            />
            {tokens.sheenOpacity > 0 ? (
                <Animated.View
                    style={[styles.reflectionBand, shimmerStyle]}
                    pointerEvents="none"
                >
                    <LinearGradient
                        colors={[...tokens.reflectionGradient]}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={StyleSheet.absoluteFill}
                    />
                </Animated.View>
            ) : null}
            <Animated.View
                style={[
                    styles.topEdge,
                    { backgroundColor: tokens.highlight },
                    topEdgeStyle,
                ]}
            />
        </View>
    );
});

/** Couche de flou réelle pour les surcouches (hors cible racine) */
export function GlassBlurLayer({
    blurTarget,
    tokens,
}: {
    blurTarget: RefObject<ViewInstance | null> | RefObject<unknown> | null;
    tokens?: GlassTokens;
}) {
    const fallback = useGlassTokens();
    const active = tokens ?? fallback;
    if (!blurTarget || !active.blurEnabled) {
        return (
            <View
                pointerEvents="none"
                style={[
                    StyleSheet.absoluteFill,
                    {
                        backgroundColor: active.enabled
                            ? active.tintStrong
                            : 'transparent',
                        opacity: active.enabled
                            ? Math.min(0.55, 0.2 + active.transparency * 0.3)
                            : 0,
                    },
                ]}
            />
        );
    }
    return (
        <BlurView
            blurTarget={blurTarget as RefObject<ViewInstance | null>}
            blurMethod="dimezisBlurViewSdk31Plus"
            intensity={active.blurIntensity}
            tint={active.isLight ? 'light' : 'dark'}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
        />
    );
}

const styles = StyleSheet.create({
    surface: {
        position: 'relative',
        overflow: 'hidden',
    },
    decor: {
        overflow: 'hidden',
    },
    reflectionBand: {
        position: 'absolute',
        top: -120,
        bottom: -120,
        width: 120,
    },
    topEdge: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: StyleSheet.hairlineWidth * 2,
    },
});
