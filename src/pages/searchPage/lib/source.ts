import { PROVIDER_LABEL, PROVIDER_PLATFORM } from '@/core/search';

import type { SearchType } from '../lib/searchTypes';
import type { Plugin } from '@/core/plugin';
import type { CatalogProviderId, CatalogSearchResult } from '@/core/search';
import type { MediaItemByType, SearchResult } from '@/types';

/**
 * Source de recherche unifiée : plugin installé OU catalogue intégré réel
 * (Deezer public, Apple Music/iTunes public, Spotify connecté).
 */
export interface SearchSource {
    readonly key: string;
    readonly platform: string;
    readonly title: string;
    readonly hash: string;
    /** Défini pour un catalogue intégré (ouverture via CatalogDetail). */
    readonly providerId?: CatalogProviderId;
    supports(type: SearchType): boolean;
    search<T extends SearchType>(
        query: string,
        page: number,
        type: T,
    ): Promise<SearchResult<T>>;
}

export function pluginToSearchSource(plugin: Plugin): SearchSource {
    return {
        key: `plugin:${plugin.platform}`,
        platform: plugin.platform,
        title: plugin.platform,
        hash: plugin.hash,
        supports: type =>
            plugin.supportedSearchTypes === undefined ||
            plugin.supportedSearchTypes.includes(type),
        search: (query, page, type) => plugin.methods.search(query, page, type),
    };
}

export function catalogToSearchSource(
    provider: CatalogProviderId,
    search: (
        provider: CatalogProviderId,
        type: SearchType,
        query: string,
        page: number,
    ) => Promise<CatalogSearchResult>,
    supports: (provider: CatalogProviderId, type: SearchType) => boolean,
): SearchSource {
    return {
        key: `catalog:${provider}`,
        platform: PROVIDER_PLATFORM[provider],
        title: PROVIDER_LABEL[provider],
        hash: 'builtin-v1',
        providerId: provider,
        supports: type => supports(provider, type),
        search: async (query, page, type) => {
            const result = await search(provider, type, query, page);
            return {
                data: result.data as MediaItemByType[typeof type][],
                isEnd: result.isEnd,
            };
        },
    };
}
