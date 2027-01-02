import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withTiming,
} from 'react-native-reanimated';

import { AnimatedArtwork } from '@/components/ui/AnimatedArtwork';
import { PlaybackState, usePlaybackState } from '@/core/player';
import { radius, useColors } from '@/design';
import { useMotionBudget } from '@/hooks/useMotionBudget';

/**
 * 播放页的大封面方块：浮起阴影 + 圆角，背后有一层跟随播放状态呼吸的同色光晕
 * （阅读中变亮、暂停后熄灭；纯 opacity/scale，关闭减少动画即静止）
 * 封面模式与横屏并排共用同一块，免得两处各写一份阴影、日后视觉漂移
 * 尺寸由调用方按可用空间算好传入（本组件不测量）
 */
export function PlayerCoverArt({
    artwork,
    size,
}: {
    artwork?: string;
    size: number;
}) {
    const colors = useColors();
    const budget = useMotionBudget();
    const playback = usePlaybackState();
    const playing = playback === PlaybackState.Playing;
    const glow = useSharedValue(0);
    const active = playing && budget.continuous;

    useEffect(() => {
        if (!active) {
            cancelAnimation(glow);
            glow.value = budget.micro
                ? withTiming(playing ? 0.4 : 0, { duration: 240 })
                : 0;
            return;
        }
        glow.value = withRepeat(
            withSequence(
                withTiming(1, {
                    duration: 2400,
                    easing: Easing.inOut(Easing.ease),
                }),
                withTiming(0.15, {
                    duration: 2400,
                    easing: Easing.inOut(Easing.ease),
                }),
            ),
            -1,
            false,
        );
        return () => cancelAnimation(glow);
    }, [active, playing, budget.micro, glow]);

    const glowStyle = useAnimatedStyle(() => ({
        opacity: active ? 0.16 + glow.value * 0.22 : glow.value * 0.3,
        transform: [{ scale: 0.97 + (active ? glow.value * 0.04 : 0) }],
    }));

    // 写成「非正数才画」而非 size <= 0：两者在 NaN 上不同（NaN 两个比较都 false），
    // 而 CoverStage 原来的 `size > 0 ? … : null` 对 NaN 是不画。宽高吃到 NaN 会一路传进 expo-image
    if (!(size > 0)) {
        return null;
    }
    return (
        <View
            style={[
                styles.art,
                {
                    width: size,
                    height: size,
                    backgroundColor: colors.surfaceVariant,
                    shadowColor: colors.shadow,
                },
            ]}
        >
            {budget.micro ? (
                <Animated.View
                    pointerEvents="none"
                    style={[
                        styles.glow,
                        {
                            backgroundColor: colors.coverAccent,
                            borderRadius: radius['2xl'],
                            shadowColor: colors.coverAccent,
                        },
                        glowStyle,
                    ]}
                />
            ) : null}
            <AnimatedArtwork
                source={artwork}
                fallbackIcon="disc-3"
                size={size}
                radius={radius['2xl']}
                transition={0}
                playing={playing}
                breathing
            />
        </View>
    );
}

const styles = StyleSheet.create({
    // 大封面浮起阴影（几何字面量，无对应 token）；宽高运行时按可用空间定
    art: {
        borderRadius: radius['2xl'],
        elevation: 12,
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.4,
        shadowRadius: 26,
    },
    glow: {
        position: 'absolute',
        top: -12,
        left: -12,
        right: -12,
        bottom: -12,
        shadowOpacity: 0.85,
        shadowRadius: 28,
        shadowOffset: { width: 0, height: 0 },
        elevation: 0,
    },
});
