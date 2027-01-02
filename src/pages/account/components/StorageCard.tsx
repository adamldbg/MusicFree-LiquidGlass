/** Espace de stockage utilisé (RPC get_storage_usage) : photo, données, compteurs. */
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { cloud, useCloud } from '@/core/cloud';
import { radius, space, useColors } from '@/design';
import { useT } from '@/i18n';

import { formatBytes } from '../lib/format';

import { CloudCard } from './CloudCard';

import type { StorageUsage } from '@/core/cloud';
import type { PlainKey } from '@/i18n';

export function StorageCard() {
    const t = useT();
    const colors = useColors();
    const state = useCloud();
    const [usage, setUsage] = useState<StorageUsage | null>(null);
    const [loading, setLoading] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const result = await cloud.getStorageUsage();
            if (result.ok) {
                setUsage(result.usage);
            } else {
                showToast(t(result.errorKey as PlainKey), { type: 'error' });
            }
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load();
    }, [load, state.user?.id]);

    const total = (usage?.avatarBytes ?? 0) + (usage?.dataBytes ?? 0);
    const quota = usage?.quotaBytes ?? 0;
    const ratio = quota > 0 ? Math.min(1, total / quota) : 0;

    return (
        <CloudCard icon="database" title={t('cloud.storage.title')}>
            {usage ? (
                <>
                    <View style={styles.totalRow}>
                        <Text size="2xl" weight="bold">
                            {formatBytes(total)}
                        </Text>
                        {quota > 0 ? (
                            <Text size="xs" color="textDisabled">
                                {`${t('cloud.storage.quota')} : ${formatBytes(quota)}`}
                            </Text>
                        ) : null}
                    </View>
                    <View
                        style={[
                            styles.barTrack,
                            { backgroundColor: colors.surfaceVariant },
                        ]}
                    >
                        <View
                            style={[
                                styles.barFill,
                                {
                                    backgroundColor: colors.primary,
                                    width: `${Math.max(ratio > 0 ? 2 : 0, Math.round(ratio * 100))}%`,
                                },
                            ]}
                        />
                    </View>
                    <View style={styles.lines}>
                        <View style={styles.line}>
                            <Text size="sm" color="textSecondary" style={styles.flex}>
                                {t('cloud.storage.avatar')}
                            </Text>
                            <Text size="sm" weight="bold">
                                {formatBytes(usage.avatarBytes)}
                            </Text>
                        </View>
                        <View style={styles.line}>
                            <Text size="sm" color="textSecondary" style={styles.flex}>
                                {t('cloud.storage.data')}
                            </Text>
                            <Text size="sm" weight="bold">
                                {formatBytes(usage.dataBytes)}
                            </Text>
                        </View>
                    </View>
                    <Text size="xs" color="textDisabled" lineHeight="normal">
                        {t('cloud.storage.counts', {
                            playlists: usage.counts.playlists,
                            tracks: usage.counts.tracks,
                            favorites: usage.counts.favorites,
                            history: usage.counts.history,
                        })}
                    </Text>
                </>
            ) : (
                <Text size="sm" color="textSecondary">
                    {t('common.loading')}
                </Text>
            )}
            <Button
                size="sm"
                variant="ghost"
                tone="neutral"
                icon="refresh-cw"
                loading={loading}
                onPress={() => {
                    void load();
                }}
            >
                {t('cloud.storage.refresh')}
            </Button>
        </CloudCard>
    );
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
        minWidth: 0,
    },
    totalRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: space.sm,
    },
    barTrack: {
        height: 8,
        borderRadius: radius.full,
        overflow: 'hidden',
    },
    barFill: {
        height: 8,
        borderRadius: radius.full,
    },
    lines: {
        gap: space.xs,
    },
    line: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
    },
});
