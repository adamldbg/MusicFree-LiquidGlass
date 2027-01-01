/**
 * État de navigation partagé entre la coque (AppShell) et la barre latérale :
 * route active + onglets principaux. La coque met l'atome à jour à chaque changement d'état.
 */
import { atom } from 'jotai';

export type MainTab = 'home' | 'search' | 'library' | 'settings';

/** Route racine → onglet principal (undefined = écran hors onglets) */
export const MAIN_TAB_ROUTES: Readonly<Record<string, MainTab | undefined>> = {
    Home: 'home',
    // Accueil est enveloppé dans un navigateur tiroir : la route focalisée est HomeContent
    HomeContent: 'home',
    SearchPage: 'search',
    Library: 'library',
    Settings: 'settings',
};

/** Nom de la route racine courante (mis à jour par AppShell) */
export const activeRouteAtom = atom<string>('Home');
