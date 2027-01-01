/**
 * Sources de recherche disponibles : catalogues intégrés réels d'abord
 * (Spotify si connecté, Deezer public, Apple Music public), puis plugins source.
 */
import { useMemo } from 'react';

import { useAccounts } from '@/core/accounts';
import { useSearchablePlugins } from '@/core/plugin';
import {
    catalogSearch,
    PROVIDER_LABEL,
    PROVIDER_PLATFORM,
} from '@/core/search';

import { catalogToSearchSource, pluginToSearchSource } from '../lib/source';

import type { SearchType } from '../lib/searchTypes';
import type { SearchSource } from '../lib/source';
import type { CatalogProviderId, CatalogProviderInfo } from '@/core/search';

const BUILTIN_PROVIDERS: CatalogProviderId[] = ['spotify', 'deezer', 'apple'];

export function useSearchSources(type: SearchType): {
    sources: SearchSource[];
    providerInfos: CatalogProviderInfo[];
} {
    const { spotifyConnected } = useAccounts();
    const plugins = useSearchablePlugins(type);

    const providerInfos = useMemo(
        () => catalogSearch.getProviderInfos(spotifyConnected),
        [spotifyConnected],
    );

    const sources = useMemo<SearchSource[]>(() => {
        const builtin = BUILTIN_PROVIDERS.filter(
            provider =>
                (provider !== 'spotify' || spotifyConnected) &&
                catalogSearch.supports(provider, type),
        ).map(provider =>
            catalogToSearchSource(
                provider,
                (id, t, query, page) =>
                    catalogSearch.search(id, t, query, page),
                (id, t) => catalogSearch.supports(id, t),
            ),
        );
        return [...builtin, ...plugins.map(pluginToSearchSource)];
    }, [plugins, spotifyConnected, type]);

    return { sources, providerInfos };
}

export { PROVIDER_LABEL, PROVIDER_PLATFORM };
