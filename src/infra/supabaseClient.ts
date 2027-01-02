/**
 * Fabrique du client Supabase (seul endroit du dépôt qui importe la librairie).
 * Utilisée par app/container ; les tests de core/cloud injectent un faux client.
 */
import { createClient } from '@supabase/supabase-js';

import type { KeyValueStore } from './secureCloudStore';

export interface SupabaseClientOptions {
    persistSession: boolean;
    storage: KeyValueStore;
}

/** Crée le client Supabase avec le stockage de session fourni */
export function createSupabaseClient(
    config: { url: string; anonKey: string },
    options: SupabaseClientOptions,
): ReturnType<typeof createClient> {
    return createClient(config.url, config.anonKey, {
        auth: {
            storage: options.storage,
            persistSession: options.persistSession,
            autoRefreshToken: options.persistSession,
            // Les liens de retour sont analysés par core/cloud (deep link mobile)
            detectSessionInUrl: false,
            flowType: 'pkce',
        },
    });
}
