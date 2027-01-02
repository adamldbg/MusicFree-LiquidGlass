import type { DeezerStatus } from './types';

/**
 * État vérifié du portail développeur Deezer (source : réponses officielles de
 * l'équipe Deezer sur developercommunity, 30 novembre 2026 et 29 décembre 2026).
 *
 * Deezer n'accepte plus de nouvelles inscriptions d'applications API depuis le
 * 30 novembre 2026 et indique que la plateforme est en cours de réévaluation.
 * Deezer annonce aussi couper l'accès public non authentifié en janvier 2027.
 * Aucun identifiant d'application ne peut donc être obtenu pour un nouveau
 * développeur : la connexion Deezer reste inactive et l'interface l'explique.
 * Aucun appel réseau Deezer n'est effectué et aucune connexion n'est simulée.
 * Aucun mot de passe Deezer n'est jamais demandé dans l'application.
 */
export const DEEZER_STATUS: DeezerStatus = Object.freeze({
    available: false,
    registrationsPaused: true,
    pausedSince: '2026-11-30',
    reason: 'registrations_paused',
    dashboardUrl: 'https://developers.deezer.com/',
});

export function getDeezerStatus(): DeezerStatus {
    return DEEZER_STATUS;
}

/**
 * Contrat d'un futur connecteur Deezer (OAuth Deezer ou équivalent quand le
 * portail rouvrira). Le jour où Deezer rouvre les inscriptions :
 * 1. passer `available` à true dans DEEZER_STATUS ;
 * 2. enregistrer un connecteur réel via `registerDeezerConnector(...)` ;
 * 3. l'écran de bienvenue et les Paramètres → Comptes s'activent sans
 *    changement d'interface (le bouton appelle `startDeezerLogin`).
 * Aucun secret ne doit être embarqué dans l'application.
 */
export interface DeezerConnector {
    readonly startLogin: () => Promise<void>;
    readonly disconnect: () => Promise<void>;
}

/** Le connecteur réel n'existe pas encore : aucune simulation possible. */
let connector: DeezerConnector | null = null;

export function registerDeezerConnector(next: DeezerConnector | null): void {
    connector = next;
}

export function getDeezerConnector(): DeezerConnector | null {
    return connector;
}

/** Vrai seulement si Deezer est ouvert ET qu'un connecteur réel est branché. */
export function isDeezerLoginAvailable(): boolean {
    return DEEZER_STATUS.available && connector !== null;
}

/** Erreur honnête : connexion Deezer pas encore disponible, rien n'est simulé. */
export class DeezerUnavailableError extends Error {
    readonly code = 'deezer_unavailable' as const;

    constructor(message = 'Connexion Deezer pas encore disponible') {
        super(message);
        this.name = 'DeezerUnavailableError';
    }
}

/**
 * Point d'entrée unique pour la connexion Deezer. Tant que Deezer n'a pas
 * rouvert et qu'aucun connecteur réel n'est enregistré, lève une erreur claire
 * au lieu de simuler une connexion ou d'ouvrir un formulaire trompeur.
 */
export async function startDeezerLogin(): Promise<void> {
    if (!isDeezerLoginAvailable() || connector === null) {
        throw new DeezerUnavailableError();
    }
    await connector.startLogin();
}

/** Déconnexion Deezer : sans connecteur, il n'y a rien à effacer. */
export async function disconnectDeezer(): Promise<void> {
    if (connector === null) {
        return;
    }
    await connector.disconnect();
}
