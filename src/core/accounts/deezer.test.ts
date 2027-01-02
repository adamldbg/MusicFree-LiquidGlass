import {
    DEEZER_STATUS,
    DeezerUnavailableError,
    disconnectDeezer,
    getDeezerConnector,
    isDeezerLoginAvailable,
    registerDeezerConnector,
    startDeezerLogin,
} from './deezer';

import type { DeezerConnector } from './deezer';

describe('connecteur Deezer (pas de fausse connexion)', () => {
    afterEach(() => {
        registerDeezerConnector(null);
    });

    it('annonce Deezer indisponible et aucune connexion possible', () => {
        expect(DEEZER_STATUS.available).toBe(false);
        expect(DEEZER_STATUS.registrationsPaused).toBe(true);
        expect(isDeezerLoginAvailable()).toBe(false);
        expect(getDeezerConnector()).toBeNull();
    });

    it('lève une erreur honnête quand Deezer est indisponible', async () => {
        await expect(startDeezerLogin()).rejects.toBeInstanceOf(
            DeezerUnavailableError,
        );
    });

    it('un connecteur enregistré ne suffit pas tant que Deezer est fermé', async () => {
        const startLogin = jest.fn(async () => undefined);
        const disconnect = jest.fn(async () => undefined);
        const fake: DeezerConnector = { startLogin, disconnect };
        registerDeezerConnector(fake);
        expect(getDeezerConnector()).toBe(fake);
        expect(isDeezerLoginAvailable()).toBe(false);
        await expect(startDeezerLogin()).rejects.toBeInstanceOf(
            DeezerUnavailableError,
        );
        expect(startLogin).not.toHaveBeenCalled();
        // La déconnexion délègue au connecteur sans jamais simuler d'appel réseau.
        await disconnectDeezer();
        expect(disconnect).toHaveBeenCalledTimes(1);
    });

    it('la déconnexion sans connecteur ne fait rien', async () => {
        await expect(disconnectDeezer()).resolves.toBeUndefined();
    });
});
