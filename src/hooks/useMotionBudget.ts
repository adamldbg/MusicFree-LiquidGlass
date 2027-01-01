import { useMemo } from 'react';
import { Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';
import { useReducedMotion } from 'react-native-reanimated';

import { useLiquidGlassSettings } from '@/design/liquidGlass';
import { resolveMotionBudget, type MotionBudget } from '@/design/motionBudget';

/** Mémoire totale lue une seule fois, avec repli sûr (web / tests / natif absent) */
let cachedTotalMemory: number | null | undefined;
function readTotalMemory(): number | null {
    if (cachedTotalMemory !== undefined) {
        return cachedTotalMemory;
    }
    if (Platform.OS === 'web') {
        cachedTotalMemory = null;
        return null;
    }
    try {
        const value = DeviceInfo.getTotalMemory();
        cachedTotalMemory =
            typeof value === 'number' && Number.isFinite(value) && value > 0
                ? value
                : null;
    } catch {
        cachedTotalMemory = null;
    }
    return cachedTotalMemory;
}

/**
 * Budget de mouvement réactif : combine le réglage Liquid Glass
 * (`reduceMotion`, `animationIntensity`), la préférence système et la mémoire
 * de l'appareil. Les composants l'utilisent pour couper les boucles coûteuses
 * sur appareil faible ou quand l'utilisateur réduit les animations.
 */
function useMotionBudget(): MotionBudget {
    const settings = useLiquidGlassSettings();
    const systemReducedMotion = useReducedMotion();
    const budget = useMemo(
        () =>
            resolveMotionBudget({
                reduceMotion: settings.reduceMotion,
                systemReducedMotion: Boolean(systemReducedMotion),
                animationIntensity: settings.animationIntensity,
                totalMemoryBytes: readTotalMemory(),
                platform: Platform.OS,
            }),
        [
            settings.reduceMotion,
            settings.animationIntensity,
            systemReducedMotion,
        ],
    );
    return budget;
}

export { useMotionBudget };
