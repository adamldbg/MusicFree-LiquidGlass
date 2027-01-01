import { hsvToRgb } from '@/utils/color';

import type { GlassColorId } from '@/core/liquidGlass';

/** Ordre d'affichage des couleurs du verre dans l'éditeur */
export const COLOR_OPTIONS: readonly GlassColorId[] = [
    'black',
    'gray',
    'white',
    'blue',
    'purple',
    'custom',
];

function channelToHex(value: number): string {
    return Math.max(0, Math.min(255, Math.round(value)))
        .toString(16)
        .padStart(2, '0')
        .toUpperCase();
}

/** Teinte libre 0–360° → #RRGGBB (saturation / luminosité fixes, lisibles en verre) */
export function hueToHex(hue: number): string {
    const wrapped = ((Math.round(hue) % 360) + 360) % 360;
    const { r, g, b } = hsvToRgb(wrapped, 0.72, 0.72);
    return `#${channelToHex(r)}${channelToHex(g)}${channelToHex(b)}`;
}

/** #RRGGBB → teinte 0–359° (0 pour les gris) */
export function rgbToHue(hex: string): number {
    const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!match) {
        return 0;
    }
    const r = parseInt(match[1]!, 16) / 255;
    const g = parseInt(match[2]!, 16) / 255;
    const b = parseInt(match[3]!, 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    if (delta === 0) {
        return 0;
    }
    let hue: number;
    if (max === r) {
        hue = ((g - b) / delta) % 6;
    } else if (max === g) {
        hue = (b - r) / delta + 2;
    } else {
        hue = (r - g) / delta + 4;
    }
    return Math.round((((hue * 60 + 360) % 360) + 360) % 360) % 360;
}
