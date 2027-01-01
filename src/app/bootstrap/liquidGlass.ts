import { liquidGlass } from '@/core/liquidGlass';
import { setLiquidGlassRuntime } from '@/design';

/** Synchronise les préférences Liquid Glass persistées vers le rendu, en temps réel */
function activateLiquidGlass(): void {
    const sync = () => {
        setLiquidGlassRuntime({ ...liquidGlass.getState().settings });
    };
    sync();
    liquidGlass.subscribe(sync);
}

export { activateLiquidGlass };
