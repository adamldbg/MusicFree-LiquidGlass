// reanimated 的 Easing（worklet 版）：easing 用于 reanimated withTiming，必须是 worklet；
// react-native 的 Easing 不是 worklet，传给 withTiming 会「easing function is not a worklet」报错
import { Easing } from 'react-native-reanimated';

/** 动画时长（ms） */
export const duration = {
    /** 按压反馈：100–150 ms（animate-expo） */
    press: 120,
    fast: 150,
    base: 250,
    slow: 400,
} as const;

/**
 * 缓动曲线（animate-expo / emil-design-eng）
 * - out : 入场、退出（强 ease-out）
 * - inOut : 屏幕上的移动 / 变形
 * - sheet : panneaux et feuilles (iOS-like)
 * - standard : courbe historique, conservée pour ne rien casser
 */
export const easing = {
    out: Easing.bezier(0.23, 1, 0.32, 1),
    inOut: Easing.bezier(0.77, 0, 0.175, 1),
    sheet: Easing.bezier(0.32, 0.72, 0, 1),
    standard: Easing.bezier(0.2, 0, 0, 1),
    decelerate: Easing.out(Easing.cubic),
    accelerate: Easing.in(Easing.cubic),
} as const;

/** Ressorts Reanimated 4 (durée + ratio d'amortissement) */
export const spring = {
    /** État final sans dépassement (style Apple) */
    settle: { duration: 380, dampingRatio: 1 },
    /** Retour après glissement / pression relâchée */
    snap: { duration: 320, dampingRatio: 0.8 },
    /** Feuille / tiroir */
    sheet: { duration: 300, dampingRatio: 0.8 },
} as const;

/** 按压缩放幅度 */
export const pressScale = {
    /** Button 三变体：文字控件缩放不宜过大，避免文字抖动 */
    subtle: 0.97,
    /** IconButton：纯图标可更明显、触感更跳 */
    compact: 0.9,
} as const;
