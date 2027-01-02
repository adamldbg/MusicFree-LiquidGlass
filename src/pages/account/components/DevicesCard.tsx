/** Appareils connectés : liste réelle (table devices) et révocation des sessions. */
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { cloud, useCloud } from '@/core/cloud';
import { radius, space, useColors } from '@/design';
import { useT } from '@/i18n';

import { formatIsoDate } from '../lib/format';

import { CloudCard } from './CloudCard';

import type { CloudDevice } from '@/core/cloud';
import type { PlainKey } from '@/i18n';

export function DevicesCard() {
    const t = useT();
    const colors = useColors();
    const state = useCloud();
    const [devices, setDevices] = useState<CloudDevice[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [revoking, setRevoking] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const result = await cloud.listDevices();
            if (result.ok) {
                setDevices(result.devices);
            } else {
                setDevices([]);
                showToast(t(result.errorKey as PlainKey), { type: 'error' });
            }
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load();
    }, [load, state.user?.id]);

    const revoke = useCallback(
        async (deviceId: string) => {
            setRevoking(deviceId);
            try {
                const result = await cloud.revokeDevice(deviceId);
                if (result.ok) {
                    showToast(t('cloud.info.deviceRevoked'), { type: 'success' });
                } else {
                    showToast(t(result.errorKey as PlainKey), { type: 'error' });
                }
                await load();
            } finally {
                setRevoking(null);
            }
        },
        [load, t],
    );

    const revokeOthers = useCallback(async () => {
        setRevoking('others');
        try {
            const result = await cloud.revokeOtherDevices();
            if (result.ok) {
                showToast(t('cloud.info.devicesRevoked'), { type: 'success' });
            } else {
                showToast(t(result.errorKey as PlainKey), { type: 'error' });
            }
            await load();
        } finally {
            setRevoking(null);
        }
    }, [load, t]);

    const hasOthers = (devices ?? []).some(
        device => !device.current && !device.revokedAt,
    );

    return (
        <CloudCard
            icon="monitor-speaker"
            title={t('cloud.devices.title')}
            subtitle={t('cloud.devices.overview')}
        >
            {devices === null && loading ? (
                <Text size="sm" color="textSecondary">
                    {t('common.loading')}
                </Text>
            ) : null}
            {devices !== null && devices.length === 0 ? (
                <Text size="sm" color="textSecondary">
                    {t('cloud.devices.empty')}
                </Text>
            ) : null}
            {(devices ?? []).map(device => {
                const revoked = Boolean(device.revokedAt);
                const lastSeen = formatIsoDate(device.lastSeenAt);
                const subtitle = [
                    [device.platform, device.osVersion].filter(Boolean).join(' '),
                    device.appVersion ? `v${device.appVersion}` : '',
                ]
                    .filter(Boolean)
                    .join(' · ');
                return (
                    <View
                        key={device.id}
                        style={[
                            styles.row,
                            {
                                backgroundColor: colors.surfaceVariant,
                                opacity: revoked ? 0.55 : 1,
                            },
                        ]}
                    >
                        <View
                            style={[
                                styles.rowIcon,
                                {
                                    backgroundColor: device.current
                                        ? colors.primarySoft
                                        : colors.surface,
                                },
                            ]}
                        >
                            <Icon
                                name="monitor-speaker"
                                size="sm"
                                color={device.current ? 'primary' : 'textSecondary'}
                            />
                        </View>
                        <View style={styles.rowText}>
                            <View style={styles.rowTitle}>
                                <Text size="sm" weight="bold" numberOfLines={1}>
                                    {device.deviceName || t('cloud.devices.thisDevice')}
                                </Text>
                                {device.current ? (
                                    <View
                                        style={[
                                            styles.tag,
                                            { backgroundColor: colors.primarySoft },
                                        ]}
                                    >
                                        <Text size="xs" weight="bold" color="primary">
                                            {t('cloud.devices.current')}
                                        </Text>
                                    </View>
                                ) : null}
                                {revoked ? (
                                    <View
                                        style={[
                                            styles.tag,
                                            { backgroundColor: colors.surface },
                                        ]}
                                    >
                                        <Text size="xs" weight="bold" color="textDisabled">
                                            {t('cloud.devices.revoked')}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>
                            {subtitle ? (
                                <Text size="xs" color="textSecondary" numberOfLines={1}>
                                    {subtitle}
                                </Text>
                            ) : null}
                            {lastSeen ? (
                                <Text size="xs" color="textDisabled">
                                    {t('cloud.devices.lastSeen', { date: lastSeen })}
                                </Text>
                            ) : null}
                        </View>
                        {!revoked && !device.current ? (
                            <Button
                                size="sm"
                                variant="outline"
                                tone="danger"
                                loading={revoking === device.id}
                                disabled={revoking !== null}
                                onPress={() => {
                                    void revoke(device.id);
                                }}
                            >
                                {t('cloud.devices.revoke')}
                            </Button>
                        ) : null}
                    </View>
                );
            })}
            <View style={styles.actions}>
                <Button
                    size="sm"
                    variant="ghost"
                    tone="neutral"
                    icon="refresh-cw"
                    loading={loading}
                    disabled={revoking !== null}
                    onPress={() => {
                        void load();
                    }}
                    style={styles.flex}
                >
                    {t('cloud.devices.refresh')}
                </Button>
                {hasOthers ? (
                    <Button
                        size="sm"
                        variant="outline"
                        tone="danger"
                        icon="log-out"
                        loading={revoking === 'others'}
                        disabled={revoking !== null || loading}
                        onPress={() => {
                            void revokeOthers();
                        }}
                        style={styles.flex}
                    >
                        {t('cloud.devices.revokeOthers')}
                    </Button>
                ) : null}
            </View>
            <Text size="xs" color="textDisabled" lineHeight="normal">
                {t('cloud.devices.hint')}
            </Text>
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
        gap: space.sm,
        padding: space.sm,
        borderRadius: radius.lg,
    },
    rowIcon: {
        width: 36,
        height: 36,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
    rowText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    rowTitle: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: space.xs,
    },
    tag: {
        paddingHorizontal: space.xs,
        paddingVertical: 2,
        borderRadius: radius.full,
    },
    actions: {
        flexDirection: 'row',
        gap: space.sm,
    },
});
