/**
 * Coque de l'application : barre latérale fixe sur grand écran, navigation basse
 * simplifiée sur téléphone, et lecteur permanent en bas visible pendant toute la navigation.
 * Les écrans (pile racine) sont rendus dans la zone principale.
 */
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiquidGlassAmbient } from '@/components/layout/LiquidGlassAmbient';
import { useHasCurrentMusic } from '@/core/player';
import { useColors, useGlassTokens } from '@/design';
import { useLayoutClass } from '@/hooks/useLayoutClass';
import { navigationRef } from '@/infra/navigation';
import { atomStore } from '@/utils/atomStore';
import { BottomTabBar } from '@/widgets/BottomTabBar';
import {
    activeRouteAtom,
    MAIN_TAB_ROUTES,
    type MainTab,
} from '@/widgets/navigationState';
import { PermanentPlayer } from '@/widgets/PermanentPlayer';
import { Sidebar } from '@/widgets/SidebarContent';

function routeNameNow(): string {
    if (!navigationRef.isReady()) {
        return 'Home';
    }
    return navigationRef.getCurrentRoute()?.name ?? 'Home';
}

export function AppShell({ children }: { children: ReactNode }) {
    const colors = useColors();
    const tokens = useGlassTokens();
    const insets = useSafeAreaInsets();
    const layoutClass = useLayoutClass();
    const wide = layoutClass === 'tabletLandscape';
    const hasCurrent = useHasCurrentMusic();
    const [routeName, setRouteName] = useState<string>(routeNameNow);

    useEffect(() => {
        const sync = () => {
            const next = routeNameNow();
            setRouteName(prev => (prev === next ? prev : next));
            atomStore.set(activeRouteAtom, next);
        };
        sync();
        return navigationRef.addListener('state', sync);
    }, []);

    // L'accueil de bienvenue est plein écran : ni lecteur permanent ni barre d'onglets.
    if (routeName === 'Welcome') {
        return (
            <View style={[styles.root, { backgroundColor: colors.background }]}>
                <View style={styles.main}>{children}</View>
            </View>
        );
    }

    const tab: MainTab | undefined = MAIN_TAB_ROUTES[routeName];
    const showTabBar = !wide && tab !== undefined;
    const playerBottomInset = !showTabBar;

    return (
        <View style={[styles.root, { backgroundColor: colors.background }]}>
            <LiquidGlassAmbient />
            <View style={styles.body}>
                {wide ? <Sidebar /> : null}
                <View style={styles.main}>{children}</View>
            </View>
            <PermanentPlayer bottomInset={playerBottomInset} />
            {showTabBar ? <BottomTabBar active={tab} /> : null}
            {!hasCurrent && !showTabBar ? (
                <View
                    style={{
                        height: insets.bottom,
                        backgroundColor: colors.surface,
                        borderTopWidth: tokens.enabled ? tokens.borderWidth : 0,
                        borderTopColor: colors.border,
                    }}
                />
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
    },
    body: {
        flex: 1,
        flexDirection: 'row',
        minHeight: 0,
    },
    main: {
        flex: 1,
        minWidth: 0,
    },
});
