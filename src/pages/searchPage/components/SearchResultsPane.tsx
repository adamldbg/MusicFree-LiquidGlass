import { useNavigation } from '@react-navigation/native';
import {
    useCallback,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { TabView } from 'react-native-tab-view';

import { ChipRow } from '@/components/ui/ChipRow';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Tabs } from '@/components/ui/Tabs';
import { useLayoutClass } from '@/hooks/useLayoutClass';
import { useT } from '@/i18n';

import { useSearchSources } from '../hooks/useSearchSources';
import { SEARCH_TYPES } from '../lib/searchTypes';

import { SearchResults } from './SearchResults';
import { SourceDirectory } from './SourceDirectory';

import type { SearchType } from '../lib/searchTypes';
import type { TabItem } from '@/components/ui/Tabs';
import type {
    NavigationState,
    SceneRendererProps,
} from 'react-native-tab-view';

/** pager 路由：一条 = 一个支持当前类型的启用源 */
type SourceRoute = { key: string; title: string };

/**
 * 结果态编排：类型 Tab（点选）在上，源 pager（swipe + pill）在下
 * 来源 = catalogues intégrés réels (Spotify connecté, Deezer, Apple Music) + plugins source.
 * 切类型重配源列表并尽量保留当前源（不支持则回落首个）；源经 pager 惰性加载
 */
export function SearchResultsPane({ query }: { query: string }) {
    const t = useT();
    const navigation = useNavigation();
    const { width } = useWindowDimensions();
    const layoutClass = useLayoutClass();
    const [type, setType] = useState<SearchType>('music');
    // 记来源 key（稳定身份；下标随切类型失配）
    const [activeSourceKey, setActiveSourceKey] = useState<string>();

    const { sources } = useSearchSources(type);
    const routes = useMemo<SourceRoute[]>(
        () => sources.map(s => ({ key: s.key, title: s.title })),
        [sources],
    );
    const sourceByKey = useMemo(
        () => new Map(sources.map(s => [s.key, s])),
        [sources],
    );

    // 当前来源不在可用列表里（切类型 / 启停 / 增删更新）→ 回落到首个可用来源
    useEffect(() => {
        const fallback = routes[0]?.key;
        if (fallback && !routes.some(r => r.key === activeSourceKey)) {
            setActiveSourceKey(fallback);
        }
    }, [routes, activeSourceKey]);

    const index = Math.max(
        0,
        routes.findIndex(r => r.key === activeSourceKey),
    );

    const typeTabs: TabItem<SearchType>[] = SEARCH_TYPES.map(key => ({
        key,
        label: t(`media.type.${key}`),
    }));
    const sourceItems = useMemo(
        () => routes.map(r => ({ key: r.key, label: r.title })),
        [routes],
    );

    const handleIndexChange = useCallback(
        (next: number) => {
            const key = routes[next]?.key;
            if (key !== undefined) {
                setActiveSourceKey(key);
            }
        },
        [routes],
    );
    const renderScene = useCallback(
        ({ route }: SceneRendererProps & { route: SourceRoute }) => {
            const source = sourceByKey.get(route.key);
            return source ? (
                <SearchResults source={source} type={type} query={query} />
            ) : null;
        },
        [sourceByKey, type, query],
    );
    const renderTabBar = useCallback(
        (
            props: SceneRendererProps & {
                navigationState: NavigationState<SourceRoute>;
            },
        ) => {
            const { routes: r, index: i } = props.navigationState;
            const activeKey = r[i]?.key;
            return r.length > 1 && activeKey !== undefined ? (
                <ChipRow
                    items={sourceItems}
                    activeKey={activeKey}
                    onSelect={props.jumpTo}
                />
            ) : null;
        },
        [sourceItems],
    );

    const noSource = (
        <ContentUnavailable
            icon="search"
            title={t('search.noSource')}
            description={t('search.noSourceHint')}
            action={{
                label: t('search.manageSources'),
                onPress: () => navigation.navigate('Accounts'),
            }}
            style={styles.fill}
        />
    );

    // 平板横屏 + 多来源：来源目录常驻左栏，右栏 = 类型 Tab + 当前来源的结果
    const activeKey = routes[index]?.key;
    const activeSource = sourceByKey.get(activeKey ?? '');
    if (layoutClass === 'tabletLandscape' && routes.length > 1) {
        return (
            <View style={styles.wide}>
                <SourceDirectory
                    sources={sources}
                    activeKey={activeSource?.key}
                    onSelect={setActiveSourceKey}
                />
                <View style={styles.wideResults}>
                    <Tabs items={typeTabs} value={type} onChange={setType} />
                    {activeKey === undefined ? (
                        noSource
                    ) : (
                        <KeepAliveScenes
                            key={type}
                            routes={routes}
                            activeKey={activeKey}
                            renderScene={key => {
                                const source = sourceByKey.get(key);
                                return source ? (
                                    <SearchResults
                                        source={source}
                                        type={type}
                                        query={query}
                                    />
                                ) : null;
                            }}
                        />
                    )}
                </View>
            </View>
        );
    }

    return (
        <>
            <Tabs items={typeTabs} value={type} onChange={setType} />
            {routes.length === 0 ? (
                noSource
            ) : (
                <TabView
                    key={type}
                    style={styles.fill}
                    navigationState={{ index, routes }}
                    renderScene={renderScene}
                    renderTabBar={renderTabBar}
                    onIndexChange={handleIndexChange}
                    lazy
                    initialLayout={{ width }}
                />
            )}
        </>
    );
}

function KeepAliveScenes({
    routes,
    activeKey,
    renderScene,
}: {
    routes: readonly SourceRoute[];
    activeKey: string;
    renderScene: (key: string) => ReactNode;
}) {
    const [visited, setVisited] = useState<ReadonlySet<string>>(
        () => new Set([activeKey]),
    );
    useEffect(() => {
        setVisited(prev =>
            prev.has(activeKey) ? prev : new Set(prev).add(activeKey),
        );
    }, [activeKey]);
    return (
        <View style={styles.fill}>
            {routes
                .filter(route => visited.has(route.key))
                .map(route => {
                    const active = route.key === activeKey;
                    return (
                        <View
                            key={route.key}
                            style={[
                                styles.scene,
                                active ? styles.sceneShown : styles.sceneHidden,
                            ]}
                            pointerEvents={active ? 'auto' : 'none'}
                            accessibilityElementsHidden={!active}
                            importantForAccessibility={
                                active ? 'auto' : 'no-hide-descendants'
                            }
                        >
                            {renderScene(route.key)}
                        </View>
                    );
                })}
        </View>
    );
}

const styles = StyleSheet.create({
    scene: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    sceneShown: { opacity: 1, zIndex: 1 },
    sceneHidden: { opacity: 0, zIndex: 0 },
    wide: {
        flex: 1,
        flexDirection: 'row',
    },
    wideResults: {
        flex: 1,
        minWidth: 0,
    },
    fill: {
        flex: 1,
    },
});
