/** Vue « nouveau mot de passe » après ouverture d'un lien de réinitialisation. */
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Reveal } from '@/components/motion/Reveal';
import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { cloud, useCloud, validatePasswordChange } from '@/core/cloud';
import { space } from '@/design';
import { useT } from '@/i18n';

import { CloudCard } from './CloudCard';

import type { PlainKey } from '@/i18n';

export function RecoveryView() {
    const t = useT();
    const state = useCloud();
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [formError, setFormError] = useState<PlainKey | null>(null);

    const submit = useCallback(async () => {
        setFormError(null);
        const invalid = validatePasswordChange({ password, confirmPassword });
        if (invalid) {
            setFormError(invalid);
            return;
        }
        const result = await cloud.updatePassword({ password, confirmPassword });
        if (result.ok) {
            showToast(t('cloud.info.passwordUpdated'), { type: 'success' });
        } else {
            showToast(t(result.errorKey as PlainKey), { type: 'error' });
        }
    }, [password, confirmPassword, t]);

    const cancel = useCallback(async () => {
        await cloud.signOut();
    }, []);

    return (
        <View style={styles.root}>
            <Reveal delay={0}>
                <CloudCard
                    icon="link"
                    title={t('cloud.recovery.title')}
                    subtitle={t('cloud.recovery.body', {
                        email: state.user?.email ?? state.pendingEmail ?? '',
                    })}
                >
                    <Input
                        value={password}
                        onChangeText={setPassword}
                        placeholder={t('cloud.recovery.newPassword')}
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                        accessibilityLabel={t('cloud.recovery.newPassword')}
                    />
                    <Input
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        placeholder={t('cloud.recovery.confirmPassword')}
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                        accessibilityLabel={t('cloud.recovery.confirmPassword')}
                    />
                    {formError ? (
                        <View style={styles.errorRow}>
                            <Icon name="triangle-alert" size="xs" color="danger" />
                            <Text
                                size="sm"
                                color="danger"
                                lineHeight="normal"
                                style={styles.flex}
                            >
                                {t(formError)}
                            </Text>
                        </View>
                    ) : null}
                    <Button
                        icon="check"
                        loading={state.busy}
                        disabled={state.busy}
                        onPress={() => {
                            void submit();
                        }}
                    >
                        {t('cloud.recovery.submit')}
                    </Button>
                    <Button
                        variant="ghost"
                        tone="neutral"
                        disabled={state.busy}
                        onPress={() => {
                            void cancel();
                        }}
                    >
                        {t('cloud.recovery.cancel')}
                    </Button>
                </CloudCard>
            </Reveal>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        gap: space.lg,
    },
    flex: {
        flex: 1,
        minWidth: 0,
    },
    errorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
    },
});
