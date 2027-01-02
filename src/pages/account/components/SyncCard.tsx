/**
 * Synchronisation : choix des familles de données sauvegardées dans le compte
 * (table user_preferences) + option de désactivation de l'historique d'écoute.
 * Les réglages sont enregistrés dès le basculement ; la synchronisation
 * automatique complète est branchée à l'étape suivante (mention honnête).
 */
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { cloud, useCloud } from '@/core/cloud';
import { space } from '@/design';
import { useT } from '@/i18n';

import { CloudCard } from './CloudCard';

import type { CloudPreferences, CloudSyncPrefs } from '@/core/cloud';
import type { PlainKey } from '@/i18n';

type SyncKey = keyof CloudSyncPrefs;

const SYNC_ROWS: ReadonlyArray<{ key: SyncKey; labelKey: PlainKey }> = [
    { key: 'playlists', labelKey: 'cloud.sync.playlists' },
    { key: 'appearance', labelKey: 'cloud.sync.appearance' },
    { key: 'settings', labelKey: 'cloud.sync.settings' },
    { key: 'history', labelKey: 'cloud.sync.history' },
    { key: 'library', labelKey: 'cloud.sync.library' },
    { key: 'audio', labelKey: 'cloud.sync.audio' },
];

export function SyncCard() {
    const t = useT();
    const state = useCloud();
    const [prefs, setPrefs] = useState<CloudPreferences | null>(null);
    const [saving, setSaving] = useState<SyncKey | 'history' | null>(null);

    const load = useCallback(async () => {
        const result = await cloud.getPreferences();
        if (result.ok) {
            setPrefs(result.preferences);
        } else {
            showToast(t(result.errorKey as PlainKey), { type: 'error' });
        }
    }, [t]);

    useEffect(() => {
        void load();
    }, [load, state.user?.id]);

    const toggleSync = useCallback(
        async (key: SyncKey, value: boolean) => {
            setSaving(key);
            try {
                const result = await cloud.saveSyncPrefs({ [key]: value });
                if (result.ok) {
                    setPrefs(current =>
                        current
                            ? {
                                  ...current,
                                  sync: { ...current.sync, [key]: value },
                              }
                            : current,
                    );
                    showToast(t('cloud.info.syncSaved'), { type: 'success' });
                } else {
                    showToast(t(result.errorKey as PlainKey), { type: 'error' });
                }
            } finally {
                setSaving(null);
            }
        },
        [t],
    );

    const toggleHistory = useCallback(
        async (value: boolean) => {
            setSaving('history');
            try {
                const result = await cloud.setHistoryEnabled(value);
                if (result.ok) {
                    setPrefs(current =>
                        current ? { ...current, historyEnabled: value } : current,
                    );
                    showToast(t('cloud.info.prefsSaved'), { type: 'success' });
                } else {
                    showToast(t(result.errorKey as PlainKey), { type: 'error' });
                }
            } finally {
                setSaving(null);
            }
        },
        [t],
    );

    return (
        <CloudCard
            icon="cloud-download"
            title={t('cloud.sync.title')}
            subtitle={t('cloud.sync.hint')}
        >
            {SYNC_ROWS.map(row => {
                const checked = prefs ? prefs.sync[row.key] : true;
                return (
                    <View key={row.key} style={styles.row}>
                        <Text size="sm" style={styles.flex} numberOfLines={2}>
                            {t(row.labelKey)}
                        </Text>
                        <Switch
                            checked={checked}
                            disabled={prefs === null || saving !== null}
                            onChange={value => {
                                void toggleSync(row.key, value);
                            }}
                            accessibilityLabel={t(row.labelKey)}
                        />
                    </View>
                );
            })}
            <View style={styles.row}>
                <View style={styles.flex}>
                    <Text size="sm" weight="bold">
                        {t('cloud.sync.historyEnabled')}
                    </Text>
                    <Text size="xs" color="textSecondary" lineHeight="normal">
                        {t('cloud.sync.historyEnabledHint')}
                    </Text>
                </View>
                <Switch
                    checked={prefs ? prefs.historyEnabled : true}
                    disabled={prefs === null || saving !== null}
                    onChange={value => {
                        void toggleHistory(value);
                    }}
                    accessibilityLabel={t('cloud.sync.historyEnabled')}
                />
            </View>
        </CloudCard>
    );
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
        minWidth: 0,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 40,
    },
});
