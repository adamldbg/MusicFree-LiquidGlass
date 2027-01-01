import type { DeezerStatus } from './types';

/**
 * État vérifié du portail développeur Deezer (source : réponses officielles de
 * l'équipe Deezer sur developercommunity, 30 novembre 2026 et 29 décembre 2026).
 *
 * Deezer n'accepte plus de nouvelles inscriptions d'applications API depuis le
 * 30 novembre 2026 et indique que la plateforme est en cours de réévaluation.
 * Aucun identifiant d'application ne peut donc être obtenu pour un nouveau
 * développeur : la connexion Deezer reste inactive et l'interface l'explique.
 * Aucun appel réseau Deezer n'est effectué et aucune connexion n'est simulée.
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
