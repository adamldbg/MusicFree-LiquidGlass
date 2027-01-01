import { createContext, useContext } from 'react';

import type { RefObject } from 'react';

/**
 * Référence vers le BlurTargetView racine de l'app (expo-blur).
 * Fournie par app/providers aux surcouches (dialog, panneaux, toasts) qui
 * vivent hors de la cible et peuvent donc utiliser un vrai flou d'arrière-plan.
 */
export const BlurTargetContext = createContext<RefObject<unknown> | null>(null);

export function useBlurTarget(): RefObject<unknown> | null {
    return useContext(BlurTargetContext);
}
