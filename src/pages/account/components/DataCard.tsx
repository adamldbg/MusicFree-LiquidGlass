/**
 * Mes données : export RGPD (JSON : profil, préférences, playlists, favoris,
 * historique, appareils, consentements) et suppression définitive du compte
 * via la RPC sécurisée delete_my_account, avec confirmation par mot à taper.
 */
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { cloud, useCloud } from '@/core/cloud';
import { radius, space, useColors } from '@/design';
import { useT } from '@/i18n';

import { shareExportJson } from '../lib/exportFile';

import { CloudCard } from './CloudCard';

import type { PlainKey } from '@/i18n';

export function DataCard() {
    const t = useT();
    const colors = useColors();
    const state = useCloud();
    const [exportBusy, setExportBusy] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleteWord, setDeleteWord] = useState('');
    const [deleteBusy, setDeleteBusy] = useState(false);

    const confirmWord = t('cloud.data.deleteConfirmWord');

    const exportData = useCallback(async () => {
        setExportBusy(true);
        try {
            const result = await cloud.exportMyData();
            if (!result.ok) {
                showToast(t(result.errorKey as PlainKey), { type: 'error' });
                return;
            }
            await shareExportJson(result.json);
            showToast(t('cloud.info.exportSaved'), { type: 'success' });
        } catch {
            showToast(t('cloud.errors.unknown'), { type: 'error' });
        } finally {
            setExportBusy(false);
        }
    }, [t]);

    const deleteAccount = useCallback(async () => {
        if (deleteWord.trim().toUpperCase() !== confirmWord.toUpperCase()) {
            return;
        }
        setDeleteBusy(true);
        try {
            const result = await cloud.deleteAccount();
            if (result.ok) {
                showToast(t('cloud.info.accountDeleted'), { type: 'success' });
                setDeleteOpen(false);
                setDeleteWord('');
            } else {
                showToast(t(result.errorKey as PlainKey), { type: 'error' });
            }
        } finally {
            setDeleteBusy(false);
        }
    }, [deleteWord, confirmWord, t]);

    const canDelete =
        deleteWord.trim().toUpperCase() === confirmWord.toUpperCase() &&
        !deleteBusy &&
        !state.busy;

    return (
        <CloudCard icon="download" title={t('cloud.data.title')}>
            <Text size="sm" color="textSecondary" lineHeight="normal">
                {t('cloud.data.exportHint')}
            </Text>
            <Button
                variant="outline"
                tone="neutral"
                icon="download"
                loading={exportBusy}
                disabled={exportBusy}
                onPress={() => {
                    void exportData();
                }}
            >
                {t('cloud.data.export')}
            </Button>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Text size="sm" weight="bold" color="danger">
                {t('cloud.data.deleteTitle')}
            </Text>
            <Text size="sm" color="textSecondary" lineHeight="normal">
                {t('cloud.data.deleteHint')}
            </Text>
            {!deleteOpen ? (
                <Button
                    variant="outline"
                    tone="danger"
                    icon="trash-2"
                    disabled={state.busy}
                    onPress={() => setDeleteOpen(true)}
                >
                    {t('cloud.data.deleteStart')}
                </Button>
            ) : (
                <View
                    style={[
                        styles.confirmBox,
                        {
                            backgroundColor: colors.surfaceVariant,
                            borderColor: colors.danger,
                        },
                    ]}
                >
                    <Text size="sm" color="danger" lineHeight="normal">
                        {t('cloud.data.deleteConfirmHint', { word: confirmWord })}
                    </Text>
                    <Input
                        value={deleteWord}
                        onChangeText={setDeleteWord}
                        placeholder={t('cloud.data.deleteConfirmPlaceholder')}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        clearable
                        accessibilityLabel={t('cloud.data.deleteConfirmPlaceholder')}
                    />
                    <View style={styles.confirmActions}>
                        <Button
                            size="sm"
                            variant="filled"
                            tone="neutral"
                            disabled={deleteBusy}
                            onPress={() => {
                                setDeleteOpen(false);
                                setDeleteWord('');
                            }}
                            style={styles.flex}
                        >
                            {t('cloud.data.deleteCancel')}
                        </Button>
                        <Button
                            size="sm"
                            variant="filled"
                            tone="danger"
                            icon="trash-2"
                            loading={deleteBusy}
                            disabled={!canDelete}
                            onPress={() => {
                                void deleteAccount();
                            }}
                            style={styles.flex}
                        >
                            {t('cloud.data.deleteConfirm')}
                        </Button>
                    </View>
                </View>
            )}
        </CloudCard>
    );
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
        minWidth: 0,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
    },
    confirmBox: {
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space.md,
        gap: space.sm,
    },
    confirmActions: {
        flexDirection: 'row',
        gap: space.sm,
    },
});
