import { Pressable, StyleSheet } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

import { usePressAnimation } from '@/components/hooks/usePressAnimation';
import {
    budgetDuration,
    radius,
    space,
    useColors,
    useGlassTokens,
} from '@/design';
import { useMotionBudget } from '@/hooks/useMotionBudget';

import { GlassDecor } from './GlassSurface';
import { MediaCover } from './MediaCover';
import { Text } from './Text';

import type { IconName } from './icons.generated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** 封面格尺寸（组件专属几何，无对应 token） */
const COVER = 80;

interface MediaCardProps {
    /** 封面 uri；空 / 失败时以 fallbackIcon 兜底 */
    source?: string;
    /** 缺封面兜底图标（专辑 disc-3、歌单 list-music…） */
    fallbackIcon: IconName;
    title: string;
    subtitle?: string;
    onPress: () => void;
    /** 撑满父容器宽度（网格列用；封面转为随列宽的正方形）；默认 false = 固定宽度的横滚单元 */
    fill?: boolean;
    accessibilityLabel?: string;
}

/**
 * 竖排封面卡：方形封面 + 标题（+副标题）
 * 默认固定宽度（横滚轮播单元）；fill=true 撑满父容器宽度（两列网格）
 * 纯 UI，播放 / 导航由调用方经 onPress 注入
 */
export function MediaCard({
    source,
    fallbackIcon,
    title,
    subtitle,
    onPress,
    fill,
    accessibilityLabel,
}: MediaCardProps) {
    const colors = useColors();
    const tokens = useGlassTokens();
    const budget = useMotionBudget();
    const glow = useSharedValue(0);
    const { animatedStyle, onPressIn, onPressOut } = usePressAnimation(0.96);
    const glowStyle = useAnimatedStyle(() => ({
        opacity: glow.value,
        transform: [{ scale: 0.97 + 0.03 * glow.value }],
    }));
    const fadeGlow = (next: number) => {
        if (!budget.micro || !tokens.enabled) {
            return;
        }
        glow.value = withTiming(next, {
            duration: budgetDuration(next > 0 ? 120 : 260, budget, 50),
        });
    };
    const glassCard = tokens.enabled
        ? {
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: tokens.borderWidth,
              borderRadius: tokens.radius,
              padding: space.sm,
              overflow: 'hidden' as const,
              shadowColor: tokens.depthShadow,
              shadowOpacity: 0.4,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 4 },
              elevation: 2,
          }
        : null;
    return (
        <AnimatedPressable
            onPress={onPress}
            onPressIn={() => {
                onPressIn();
                fadeGlow(1);
            }}
            onPressOut={() => {
                onPressOut();
                fadeGlow(0);
            }}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? title}
            style={[
                fill ? styles.cellFill : styles.cell,
                glassCard,
                animatedStyle,
            ]}
        >
            {tokens.enabled ? (
                <>
                    <GlassDecor tokens={tokens} />
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            StyleSheet.absoluteFill,
                            styles.glow,
                            {
                                borderColor: colors.primary,
                                borderRadius: tokens.radius,
                            },
                            glowStyle,
                        ]}
                    />
                </>
            ) : null}
            <MediaCover
                source={source}
                fallbackIcon={fallbackIcon}
                size={fill ? undefined : COVER}
                radius={radius.lg}
            />
            <Text
                size={fill ? 'md' : 'sm'}
                weight="medium"
                numberOfLines={2}
                style={fill ? styles.titleFill : undefined}
            >
                {title}
            </Text>
            {subtitle ? (
                <Text
                    size={fill ? 'sm' : 'xs'}
                    color="textSecondary"
                    numberOfLines={1}
                >
                    {subtitle}
                </Text>
            ) : null}
        </AnimatedPressable>
    );
}

const styles = StyleSheet.create({
    cell: {
        width: COVER,
        gap: space.sm,
    },
    cellFill: {
        width: '100%',
        gap: space.sm,
    },
    // fill 网格等高：标题固定两行（几何专属，无对应 token）；副标题有则占一行、无则不占（同网格统一）
    titleFill: {
        minHeight: 40,
    },
    glow: {
        borderWidth: 1,
        backgroundColor: 'rgba(250, 99, 38, 0.06)',
    },
});
