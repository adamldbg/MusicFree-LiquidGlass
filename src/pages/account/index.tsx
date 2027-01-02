/**
 * Écran « Mon compte » (Liquid Glass) : comptes Adtify réels via Supabase
 * (Auth + Postgres RLS + Storage), appareils connectés, synchronisation,
 * stockage, export RGPD et suppression définitive.
 * Sans configuration cloud, l'écran explique le mode local et propose la
 * configuration : aucune connexion n'est simulée.
 */
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { useCloud } from '@/core/cloud';
import { space } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';

import { RecoveryView } from './components/RecoveryView';
import { SignedInView } from './components/SignedInView';
import { SignedOutView } from './components/SignedOutView';

import type { PlainKey } from '@/i18n';

export default function AccountScreen() {
    const t = useT();
    const back = useBackAction();
    const column = useContentColumn('reading');
    const state = useCloud();
    const lastShown = useRef<string | undefined>(undefined);

    // Retour de lien (confirmation, réinitialisation) : message clair une fois
    useEffect(() => {
        const key = state.infoKey ?? state.lastErrorKey;
        if (!key || key === lastShown.current) {
            return;
        }
        if (state.busy) {
            return;
        }
        const type = state.lastErrorKey === key ? 'error' : 'success';
        if (type === 'success' && state.recoveryMode) {
            return;
        }
        lastShown.current = key;
        showToast(t(key as PlainKey), { type });
    }, [state.infoKey, state.lastErrorKey, state.busy, state.recoveryMode, t]);

    return (
        <Screen edges={[]}>
            <AppBar title={t('cloud.title')} leading={back} contentWidth="reading" />
            <ScrollView
                contentContainerStyle={[styles.content, column]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {state.recoveryMode ? (
                    <RecoveryView />
                ) : state.status === 'signedIn' ? (
                    <SignedInView />
                ) : (
                    <SignedOutView />
                )}
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: space.lg,
        paddingTop: space.md,
        paddingBottom: space['3xl'],
        gap: space.lg,
        width: '100%',
        alignSelf: 'center',
    },
});
