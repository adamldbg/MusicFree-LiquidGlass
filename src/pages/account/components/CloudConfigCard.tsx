/**
 * Configuration cloud (Supabase) : URL du projet + clé anon/publishable,
 * fournisseurs OAuth optionnels. Les valeurs sont enregistrées dans l'app
 * (MMKV) et priment sur les variables Expo du build. Aucune clé secrète
 * n'est acceptée : une clé service_role est refusée avec un message clair.
 */
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion/PressableScale';
import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { cloud, useCloud } from '@/core/cloud';
import { space } from '@/design';
import { useT } from '@/i18n';

import { CloudCard } from './CloudCard';

interface CloudConfigCardProps {
    /** Ouvre directement le formulaire (écran non configuré) */
    defaultExpanded?: boolean;
}

export function CloudConfigCard({ defaultExpanded = false }: CloudConfigCardProps) {
    const t = useT();
    const state = useCloud();
    const [open, setOpen] = useState(defaultExpanded || !state.configured);
    const [url, setUrl] = useState(state.supabaseUrl ?? '');
    const [anonKey, setAnonKey] = useState('');
    const [providers, setProviders] = useState(state.oauthProviders.join(','));
    const [busy, setBusy] = useState<'save' | 'clear' | null>(null);

    const save = useCallback(async () => {
        setBusy('save');
        try {
            const result = await cloud.updateRuntimeConfig({
                url,
                anonKey,
                oauthProviders: providers,
            });
            if (result.ok) {
                setAnonKey('');
                showToast(
                    t((state.infoKey ?? 'cloud.info.configSaved') as 'cloud.info.configSaved'),
                    { type: 'success' },
                );
            } else {
                showToast(
                    t(result.errorKey as 'cloud.errors.configUrl'),
                    { type: 'error' },
                );
            }
        } finally {
            setBusy(null);
        }
    }, [url, anonKey, providers, t, state.infoKey]);

    const clear = useCallback(async () => {
        setBusy('clear');
        try {
            await cloud.clearRuntimeConfig();
            setAnonKey('');
            showToast(t('cloud.info.configCleared'), { type: 'success' });
        } finally {
            setBusy(null);
        }
    }, [t]);

    const sourceText =
        state.configSource === 'env'
            ? t('cloud.config.sourceEnv')
            : state.configSource === 'runtime'
            ? t('cloud.config.sourceRuntime')
            : null;

    return (
        <CloudCard
            icon="database"
            title={t('cloud.config.title')}
            subtitle={t('cloud.config.subtitle')}
        >
            {sourceText ? (
                <View style={styles.statusRow}>
                    <Icon name="circle-check" size="xs" color="primary" />
                    <Text size="sm" color="primary" style={styles.flex} lineHeight="normal">
                        {sourceText}
                    </Text>
                </View>
            ) : null}

            {!defaultExpanded ? (
                <PressableScale
                    onPress={() => setOpen(value => !value)}
                    accessibilityRole="button"
                    accessibilityLabel={t('cloud.config.title')}
                    style={styles.toggle}
                >
                    <Text size="sm" weight="bold" color="primary" style={styles.flex}>
                        {open ? t('common.close') : t('cloud.signedOut.changeConfig')}
                    </Text>
                    <Icon
                        name={open ? 'chevron-up' : 'chevron-down'}
                        size="sm"
                        color="primary"
                    />
                </PressableScale>
            ) : null}

            {open ? (
                <View style={styles.form}>
                    <View style={styles.field}>
                        <Text size="xs" color="textSecondary" weight="bold">
                            {t('cloud.config.urlLabel')}
                        </Text>
                        <Input
                            value={url}
                            onChangeText={setUrl}
                            placeholder={t('cloud.config.urlPlaceholder')}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="url"
                            clearable
                            accessibilityLabel={t('cloud.config.urlLabel')}
                        />
                    </View>
                    <View style={styles.field}>
                        <Text size="xs" color="textSecondary" weight="bold">
                            {t('cloud.config.keyLabel')}
                        </Text>
                        <Input
                            value={anonKey}
                            onChangeText={setAnonKey}
                            placeholder={t('cloud.config.keyPlaceholder')}
                            autoCapitalize="none"
                            autoCorrect={false}
                            clearable
                            accessibilityLabel={t('cloud.config.keyLabel')}
                        />
                    </View>
                    <View style={styles.field}>
                        <Text size="xs" color="textSecondary" weight="bold">
                            {t('cloud.config.providersLabel')}
                        </Text>
                        <Input
                            value={providers}
                            onChangeText={setProviders}
                            placeholder={t('cloud.config.providersPlaceholder')}
                            autoCapitalize="none"
                            autoCorrect={false}
                            clearable
                            accessibilityLabel={t('cloud.config.providersLabel')}
                        />
                    </View>
                    <Button
                        icon="check"
                        loading={busy === 'save'}
                        disabled={busy !== null}
                        onPress={() => {
                            void save();
                        }}
                    >
                        {t('cloud.config.save')}
                    </Button>
                    {state.configSource === 'runtime' ? (
                        <Button
                            variant="outline"
                            tone="neutral"
                            icon="trash-2"
                            loading={busy === 'clear'}
                            disabled={busy !== null}
                            onPress={() => {
                                void clear();
                            }}
                        >
                            {t('cloud.config.clear')}
                        </Button>
                    ) : null}
                </View>
            ) : null}

            <Text size="xs" color="textSecondary" lineHeight="normal">
                {t('cloud.localNotice.sqlHint')}
            </Text>
        </CloudCard>
    );
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
        minWidth: 0,
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
    },
    toggle: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        minHeight: 36,
    },
    form: {
        gap: space.sm,
    },
    field: {
        gap: space.xs,
    },
});
