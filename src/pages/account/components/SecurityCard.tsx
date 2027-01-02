/** Sécurité : e-mail, changement d'adresse, changement de mot de passe, déconnexion. */
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import {
    cloud,
    useCloud,
    validateEmail,
    validatePasswordChange,
} from '@/core/cloud';
import { radius, space, useColors } from '@/design';
import { useT } from '@/i18n';

import { CloudCard } from './CloudCard';

import type { PlainKey } from '@/i18n';

export function SecurityCard() {
    const t = useT();
    const colors = useColors();
    const state = useCloud();
    const user = state.user;
    const [newEmail, setNewEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [busyAction, setBusyAction] = useState<
        'email' | 'password' | 'signOut' | 'signOutAll' | null
    >(null);

    const changeEmail = useCallback(async () => {
        const invalid = validateEmail(newEmail);
        if (invalid) {
            showToast(t(invalid as PlainKey), { type: 'error' });
            return;
        }
        setBusyAction('email');
        try {
            const result = await cloud.requestEmailChange(newEmail);
            showToast(
                t((result.ok ? 'cloud.info.emailChangeSent' : result.errorKey) as PlainKey),
                { type: result.ok ? 'success' : 'error' },
            );
            if (result.ok) {
                setNewEmail('');
            }
        } finally {
            setBusyAction(null);
        }
    }, [newEmail, t]);

    const changePassword = useCallback(async () => {
        const invalid = validatePasswordChange({ password, confirmPassword });
        if (invalid) {
            showToast(t(invalid as PlainKey), { type: 'error' });
            return;
        }
        setBusyAction('password');
        try {
            const result = await cloud.updatePassword({
                password,
                confirmPassword,
            });
            showToast(
                t((result.ok ? 'cloud.info.passwordUpdated' : result.errorKey) as PlainKey),
                { type: result.ok ? 'success' : 'error' },
            );
            if (result.ok) {
                setPassword('');
                setConfirmPassword('');
            }
        } finally {
            setBusyAction(null);
        }
    }, [password, confirmPassword, t]);

    const signOut = useCallback(
        async (global: boolean) => {
            setBusyAction(global ? 'signOutAll' : 'signOut');
            try {
                const result = await cloud.signOut({ global });
                if (result.ok) {
                    showToast(t('cloud.info.signedOut'), { type: 'success' });
                } else {
                    showToast(t(result.errorKey as PlainKey), { type: 'error' });
                }
            } finally {
                setBusyAction(null);
            }
        },
        [t],
    );

    if (!user) {
        return null;
    }

    return (
        <CloudCard icon="settings" title={t('cloud.security.title')}>
            <View
                style={[
                    styles.emailBox,
                    { backgroundColor: colors.surfaceVariant },
                ]}
            >
                <View style={styles.emailText}>
                    <Text size="xs" color="textSecondary" weight="bold">
                        {t('cloud.security.email')}
                    </Text>
                    <Text size="md" weight="bold" numberOfLines={1}>
                        {user.email}
                    </Text>
                </View>
                <View
                    style={[
                        styles.verifiedBadge,
                        {
                            backgroundColor: user.emailConfirmed
                                ? colors.primarySoft
                                : colors.surface,
                        },
                    ]}
                >
                    <Icon
                        name={user.emailConfirmed ? 'circle-check' : 'triangle-alert'}
                        size="xs"
                        color={user.emailConfirmed ? 'primary' : 'danger'}
                    />
                    <Text
                        size="xs"
                        weight="bold"
                        color={user.emailConfirmed ? 'primary' : 'danger'}
                    >
                        {user.emailConfirmed
                            ? t('cloud.profile.emailVerified')
                            : t('cloud.profile.emailNotVerified')}
                    </Text>
                </View>
            </View>
            {state.pendingEmail ? (
                <Text size="sm" color="primary" lineHeight="normal">
                    {t('cloud.security.pendingEmail', { email: state.pendingEmail })}
                </Text>
            ) : null}

            <Text size="sm" weight="bold">
                {t('cloud.security.changeEmail')}
            </Text>
            <Input
                value={newEmail}
                onChangeText={setNewEmail}
                placeholder={t('cloud.security.newEmailPlaceholder')}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                clearable
                accessibilityLabel={t('cloud.security.changeEmail')}
            />
            <Button
                size="sm"
                variant="outline"
                tone="neutral"
                icon="message-circle"
                loading={busyAction === 'email'}
                disabled={busyAction !== null}
                onPress={() => {
                    void changeEmail();
                }}
            >
                {t('cloud.security.sendEmailChange')}
            </Button>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Text size="sm" weight="bold">
                {t('cloud.security.changePassword')}
            </Text>
            <Input
                value={password}
                onChangeText={setPassword}
                placeholder={t('cloud.security.newPassword')}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel={t('cloud.security.newPassword')}
            />
            <Input
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder={t('cloud.security.confirmPassword')}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel={t('cloud.security.confirmPassword')}
            />
            <Button
                size="sm"
                variant="outline"
                tone="neutral"
                icon="check"
                loading={busyAction === 'password'}
                disabled={busyAction !== null}
                onPress={() => {
                    void changePassword();
                }}
            >
                {t('cloud.security.updatePassword')}
            </Button>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Button
                variant="outline"
                tone="neutral"
                icon="log-out"
                loading={busyAction === 'signOut'}
                disabled={busyAction !== null}
                onPress={() => {
                    void signOut(false);
                }}
            >
                {t('cloud.security.signOut')}
            </Button>
            <Button
                variant="ghost"
                tone="danger"
                icon="log-out"
                loading={busyAction === 'signOutAll'}
                disabled={busyAction !== null}
                onPress={() => {
                    void signOut(true);
                }}
            >
                {t('cloud.security.signOutAll')}
            </Button>
            <Text size="xs" color="textDisabled" lineHeight="normal">
                {t('cloud.security.signOutAllHint')}
            </Text>
        </CloudCard>
    );
}

const styles = StyleSheet.create({
    emailBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        padding: space.md,
        borderRadius: radius.lg,
    },
    emailText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    verifiedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: space.sm,
        paddingVertical: 4,
        borderRadius: radius.full,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
    },
});
