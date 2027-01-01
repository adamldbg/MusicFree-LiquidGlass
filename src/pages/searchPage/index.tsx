/**
 * 搜索页壳：编辑态（输入 + 历史）↔ 结果态（真实结果列表）
 * 会话态用本页私有 atoms（store）；提交 = 存历史 + 落 submittedQuery + 转结果态
 */
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useAtom } from 'jotai';
import { useCallback, useEffect } from 'react';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { Input } from '@/components/ui/Input';
import { useBackAction } from '@/hooks/useBackAction';
import { useT } from '@/i18n';
import { SearchSourcesStatus } from '@/widgets/SearchSourcesStatus';

import { SearchHistorySection } from './components/SearchHistorySection';
import { SearchResultsPane } from './components/SearchResultsPane';
import { SearchSuggestions } from './components/SearchSuggestions';
import { useSearchSources } from './hooks/useSearchSources';
import { addSearchHistory } from './lib/history';
import { draftQueryAtom, phaseAtom, submittedQueryAtom } from './store';

/** 搜索页 */
export default function SearchPage() {
    const t = useT();
    const back = useBackAction();
    const route =
        useRoute<
            RouteProp<
                { SearchPage: { fromTab?: boolean } | undefined },
                'SearchPage'
            >
        >();
    const fromTab = route.params?.fromTab === true;
    const [draftQuery, setDraftQuery] = useAtom(draftQueryAtom);
    const [phase, setPhase] = useAtom(phaseAtom);
    const [submittedQuery, setSubmittedQuery] = useAtom(submittedQueryAtom);
    const { providerInfos } = useSearchSources('music');

    // 页面卸载时重置会话态，下次进入从空编辑态开始
    useEffect(
        () => () => {
            setDraftQuery('');
            setPhase('editing');
            setSubmittedQuery('');
        },
        [setDraftQuery, setPhase, setSubmittedQuery],
    );

    const submit = useCallback(
        (raw: string) => {
            const q = raw.trim();
            if (!q) {
                return;
            }
            addSearchHistory(q);
            setDraftQuery(q);
            setSubmittedQuery(q);
            setPhase('result');
            Keyboard.dismiss();
        },
        [setDraftQuery, setSubmittedQuery, setPhase],
    );

    return (
        <Screen edges={[]}>
            <AppBar
                leading={fromTab ? undefined : back}
                center={
                    <Input
                        value={draftQuery}
                        onChangeText={setDraftQuery}
                        onFocus={() => setPhase('editing')}
                        onClear={() => setPhase('editing')}
                        size="md"
                        leadingIcon="search"
                        clearable
                        autoFocus
                        returnKeyType="search"
                        onSubmitEditing={() => submit(draftQuery)}
                        placeholder={t('search.prompt')}
                        accessibilityLabel={t('search.a11y.searchField')}
                    />
                }
                actions={[
                    {
                        label: t('common.search'),
                        onPress: () => submit(draftQuery),
                        disabled: draftQuery.trim().length === 0,
                    },
                ]}
            />
            {phase === 'editing' ? (
                draftQuery.trim().length > 0 ? (
                    <SearchSuggestions
                        query={draftQuery}
                        onSubmit={submit}
                        providerInfos={providerInfos}
                    />
                ) : (
                    <View style={styles.editingEmpty}>
                        <SearchHistorySection onPick={submit} />
                        <ScrollView
                            style={styles.statusScroll}
                            keyboardShouldPersistTaps="handled"
                        >
                            <SearchSourcesStatus
                                infos={providerInfos}
                                compact
                            />
                        </ScrollView>
                    </View>
                )
            ) : (
                <SearchResultsPane query={submittedQuery} />
            )}
        </Screen>
    );
}

const styles = StyleSheet.create({
    editingEmpty: {
        flex: 1,
    },
    statusScroll: {
        flexGrow: 0,
        maxHeight: '55%',
    },
});
