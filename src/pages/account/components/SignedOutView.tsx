/**
 * Vue « non connecté » : mode local clairement expliqué si la configuration
 * cloud manque ; sinon formulaire de connexion / inscription / mot de passe
 * oublié, confirmation d'e-mail en attente et boutons Google / Apple (affichés
 * avec la mention « non configuré » quand les identifiants OAuth manquent).
 */
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion/PressableScale';
import { Reveal } from '@/components/motion/Reveal';
import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import {
    cloud,
    TERMS_VERSION,
    useCloud,
    validateSignInForm,
    validateSignUpForm,
} from '@/core/cloud';
import { radius, space, useColors } from '@/design';
import { useT } from '@/i18n';

import { CloudCard } from './CloudCard';
import { CloudConfigCard } from './CloudConfigCard';

import type { PlainKey } from '@/i18n';

type Mode = 'signIn' | 'signUp' | 'forgot';

function errorOf(errorKey: string): PlainKey {
    return errorKey as PlainKey;
}

export function SignedOutView() {
    const t = useT();
    const colors = useColors();
    const state = useCloud();
    const [mode, setMode] = useState<Mode>('signIn');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [formError, setFormError] = useState<PlainKey | null>(null);

    // Préremplit l'adresse en attente de confirmation
    useEffect(() => {
        if (state.pendingEmail) {
            setEmail(current => current || state.pendingEmail || '');
        }
    }, [state.pendingEmail]);

    const notify = useCallback(
        (errorKey?: string, infoKey?: string) => {
            if (errorKey) {
                showToast(t(errorOf(errorKey)), { type: 'error' });
            } else if (infoKey) {
                showToast(t(infoKey as PlainKey), { type: 'success' });
            }
        },
        [t],
    );

    const submit = useCallback(async () => {
        setFormError(null);
        if (mode === 'signIn') {
            const invalid = validateSignInForm({ email, password });
            if (invalid) {
                setFormError(invalid);
                return;
            }
            const result = await cloud.signIn({
                email,
                password,
                staySignedIn: state.staySignedIn,
            });
            notify(result.ok ? undefined : result.errorKey, cloud.getState().infoKey);
            if (result.ok) {
                setPassword('');
            }
            return;
        }
        if (mode === 'signUp') {
            const invalid = validateSignUpForm({
                email,
                password,
                confirmPassword,
                displayName,
                acceptedTerms,
            });
            if (invalid) {
                setFormError(invalid);
                return;
            }
            const result = await cloud.signUp({
                email,
                password,
                displayName,
                acceptedTerms,
            });
            notify(result.ok ? undefined : result.errorKey, cloud.getState().infoKey);
            if (result.ok) {
                setPassword('');
                setConfirmPassword('');
            }
            return;
        }
        const result = await cloud.requestPasswordReset(email);
        notify(result.ok ? undefined : result.errorKey, cloud.getState().infoKey);
    }, [
        mode,
        email,
        password,
        confirmPassword,
        displayName,
        acceptedTerms,
        state.staySignedIn,
        notify,
    ]);

    const resend = useCallback(async () => {
        const target = state.pendingEmail ?? email;
        if (!target) {
            return;
        }
        const result = await cloud.resendConfirmation(target);
        notify(result.ok ? undefined : result.errorKey, cloud.getState().infoKey);
    }, [state.pendingEmail, email, notify]);

    const provider = useCallback(
        async (which: 'google' | 'apple') => {
            const result = await cloud.signInWithProvider(which);
            if (!result.ok) {
                notify(result.errorKey);
            }
        },
        [notify],
    );

    const toggleStaySignedIn = useCallback(
        (value: boolean) => {
            void cloud.setStaySignedIn(value);
        },
        [],
    );

    // ——— Mode local : configuration manquante ———
    if (!state.configured) {
        return (
            <View style={styles.root}>
                <Reveal delay={0}>
                    <CloudCard
                        icon="info"
                        title={t('cloud.localNotice.title')}
                        subtitle={t('cloud.status.localMode')}
                    >
                        <Text size="sm" color="textSecondary" lineHeight="normal">
                            {t('cloud.localNotice.body')}
                        </Text>
                    </CloudCard>
                </Reveal>
                <Reveal delay={70}>
                    <CloudConfigCard defaultExpanded />
                </Reveal>
            </View>
        );
    }

    // ——— Confirmation d'e-mail en attente ———
    const pendingCard = state.pendingConfirmation ? (
        <Reveal delay={0}>
            <CloudCard icon="message-circle" title={t('cloud.signedOut.pendingTitle')}>
                <Text size="sm" color="textSecondary" lineHeight="normal">
                    {t('cloud.signedOut.pendingBody', {
                        email: state.pendingEmail ?? email,
                    })}
                </Text>
                <Button
                    size="sm"
                    variant="outline"
                    tone="neutral"
                    icon="refresh-cw"
                    loading={state.busy}
                    onPress={() => {
                        void resend();
                    }}
                >
                    {t('cloud.signedOut.resend')}
                </Button>
            </CloudCard>
        </Reveal>
    ) : null;

    // ——— Mot de passe oublié ———
    if (mode === 'forgot') {
        return (
            <View style={styles.root}>
                <Reveal delay={0}>
                    <CloudCard
                        icon="link"
                        title={t('cloud.signedOut.forgotHeading')}
                        subtitle={t('cloud.signedOut.forgotHint')}
                    >
                        <Input
                            value={email}
                            onChangeText={setEmail}
                            placeholder={t('cloud.signedOut.emailPlaceholder')}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="email-address"
                            leadingIcon="user-round"
                            clearable
                            accessibilityLabel={t('cloud.signedOut.email')}
                        />
                        <Button
                            icon="refresh-cw"
                            loading={state.busy}
                            disabled={state.busy}
                            onPress={() => {
                                void submit();
                            }}
                        >
                            {t('cloud.signedOut.sendReset')}
                        </Button>
                        <Button
                            variant="ghost"
                            tone="neutral"
                            icon="chevron-left"
                            disabled={state.busy}
                            onPress={() => setMode('signIn')}
                        >
                            {t('cloud.signedOut.backToSignIn')}
                        </Button>
                    </CloudCard>
                </Reveal>
            </View>
        );
    }

    return (
        <View style={styles.root}>
            {pendingCard}
            <Reveal delay={40}>
                <CloudCard
                    icon="user-round"
                    title={t('cloud.signedOut.heading')}
                    subtitle={t('cloud.signedOut.subheading')}
                >
                    <View
                        style={[
                            styles.tabs,
                            { backgroundColor: colors.surfaceVariant },
                        ]}
                    >
                        {(['signIn', 'signUp'] as const).map(tab => {
                            const active = mode === tab;
                            return (
                                <PressableScale
                                    key={tab}
                                    onPress={() => {
                                        setMode(tab);
                                        setFormError(null);
                                    }}
                                    pressedScale={0.98}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: active }}
                                    accessibilityLabel={
                                        tab === 'signIn'
                                            ? t('cloud.signedOut.tabSignIn')
                                            : t('cloud.signedOut.tabSignUp')
                                    }
                                    style={[
                                        styles.tab,
                                        active && {
                                            backgroundColor: colors.primary,
                                        },
                                    ]}
                                >
                                    <Text
                                        size="sm"
                                        weight="bold"
                                        color={active ? 'onPrimary' : 'textSecondary'}
                                    >
                                        {tab === 'signIn'
                                            ? t('cloud.signedOut.tabSignIn')
                                            : t('cloud.signedOut.tabSignUp')}
                                    </Text>
                                </PressableScale>
                            );
                        })}
                    </View>

                    {mode === 'signUp' ? (
                        <Input
                            value={displayName}
                            onChangeText={setDisplayName}
                            placeholder={t('cloud.signedOut.displayNamePlaceholder')}
                            maxLength={80}
                            autoComplete="name"
                            clearable
                            accessibilityLabel={t('cloud.signedOut.displayName')}
                        />
                    ) : null}
                    <Input
                        value={email}
                        onChangeText={setEmail}
                        placeholder={t('cloud.signedOut.emailPlaceholder')}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        autoComplete="email"
                        leadingIcon="user-round"
                        clearable
                        accessibilityLabel={t('cloud.signedOut.email')}
                    />
                    <Input
                        value={password}
                        onChangeText={setPassword}
                        placeholder={
                            mode === 'signUp'
                                ? t('cloud.signedOut.passwordPlaceholder')
                                : t('cloud.signedOut.password')
                        }
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                        accessibilityLabel={t('cloud.signedOut.password')}
                        onSubmitEditing={() => {
                            if (mode === 'signIn') {
                                void submit();
                            }
                        }}
                    />
                    {mode === 'signUp' ? (
                        <Input
                            value={confirmPassword}
                            onChangeText={setConfirmPassword}
                            placeholder={t('cloud.signedOut.confirmPassword')}
                            secureTextEntry
                            autoCapitalize="none"
                            autoCorrect={false}
                            accessibilityLabel={t('cloud.signedOut.confirmPassword')}
                        />
                    ) : null}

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

                    {mode === 'signUp' ? (
                        <Pressable
                            onPress={() => setAcceptedTerms(value => !value)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: acceptedTerms }}
                            accessibilityLabel={t('cloud.signedOut.terms', {
                                version: TERMS_VERSION,
                            })}
                            style={styles.termsRow}
                        >
                            <Checkbox checked={acceptedTerms} />
                            <Text
                                size="sm"
                                color="textSecondary"
                                lineHeight="normal"
                                style={styles.flex}
                            >
                                {t('cloud.signedOut.terms', {
                                    version: TERMS_VERSION,
                                })}
                            </Text>
                        </Pressable>
                    ) : null}

                    <View style={styles.switchRow}>
                        <View style={styles.flex}>
                            <Text size="sm" weight="bold">
                                {t('cloud.signedOut.staySignedIn')}
                            </Text>
                            <Text size="xs" color="textSecondary" lineHeight="normal">
                                {t('cloud.signedOut.staySignedInHint')}
                            </Text>
                        </View>
                        <Switch
                            checked={state.staySignedIn}
                            onChange={toggleStaySignedIn}
                            accessibilityLabel={t('cloud.signedOut.staySignedIn')}
                        />
                    </View>

                    <Button
                        icon={mode === 'signIn' ? 'log-out' : 'check'}
                        loading={state.busy}
                        disabled={state.busy}
                        onPress={() => {
                            void submit();
                        }}
                    >
                        {mode === 'signIn'
                            ? t('cloud.signedOut.submitSignIn')
                            : t('cloud.signedOut.submitSignUp')}
                    </Button>

                    {mode === 'signIn' ? (
                        <PressableScale
                            onPress={() => {
                                setMode('forgot');
                                setFormError(null);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={t('cloud.signedOut.forgot')}
                            style={styles.link}
                        >
                            <Text size="sm" color="primary" weight="bold">
                                {t('cloud.signedOut.forgot')}
                            </Text>
                        </PressableScale>
                    ) : null}
                </CloudCard>
            </Reveal>

            <Reveal delay={90}>
                <CloudCard icon="link" title={t('cloud.signedOut.otherMethods')}>
                    <Button
                        variant="outline"
                        tone="neutral"
                        icon="user-round"
                        disabled={!state.oauthProviders.includes('google') || state.busy}
                        onPress={() => {
                            void provider('google');
                        }}
                    >
                        {t('cloud.signedOut.google')}
                    </Button>
                    <Button
                        variant="outline"
                        tone="neutral"
                        icon="user-round"
                        disabled={!state.oauthProviders.includes('apple') || state.busy}
                        onPress={() => {
                            void provider('apple');
                        }}
                    >
                        {t('cloud.signedOut.apple')}
                    </Button>
                    {state.oauthProviders.length === 0 ? (
                        <Text size="xs" color="textSecondary" lineHeight="normal">
                            {t('cloud.signedOut.providerNeedsConfig')}
                        </Text>
                    ) : null}
                    <Text size="xs" color="textDisabled" lineHeight="normal">
                        {t('cloud.signedOut.providersHint')}
                    </Text>
                </CloudCard>
            </Reveal>

            {state.configured ? (
                <Reveal delay={130}>
                    <CloudConfigCard />
                </Reveal>
            ) : null}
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
    tabs: {
        flexDirection: 'row',
        borderRadius: radius.full,
        padding: 4,
        gap: 4,
    },
    tab: {
        flex: 1,
        minHeight: 38,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space.sm,
    },
    errorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
    },
    termsRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space.sm,
    },
    switchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
    },
    link: {
        alignItems: 'center',
        minHeight: 36,
        justifyContent: 'center',
    },
});
