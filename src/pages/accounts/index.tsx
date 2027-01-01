import { useNavigation } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { accounts, SPOTIFY_DASHBOARD_URL, useAccounts } from '@/core/accounts';
import { space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { SpotifySetupCard } from '@/widgets/accounts/SpotifySetupCard';

/** Paramètres → Comptes : Spotify réel (PKCE) et état honnête de Deezer. */
export default function AccountsScreen() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const back = useBackAction();
    const column = useContentColumn('reading');
    const state = useAccounts();
    const [busyAction, setBusyAction] = useState<
        'connect' | 'disconnect' | null
    >(null);
    const [showSetup, setShowSetup] = useState(false);

    const connect = useCallback(async () => {
        setBusyAction('connect');
        try {
            await accounts.startSpotifyLogin();
        } catch (error) {
            showToast(
                error instanceof Error
                    ? error.message
                    : t('accounts.spotify.connectFailed'),
                { type: 'error' },
            );
        } finally {
            setBusyAction(null);
        }
    }, [t]);

    const disconnect = useCallback(async () => {
        setBusyAction('disconnect');
        try {
            await accounts.disconnectSpotify();
            showToast(t('accounts.spotify.disconnected'), {
                type: 'success',
            });
        } catch (error) {
            showToast(
                error instanceof Error
                    ? error.message
                    : t('feedback.operationFailed'),
                { type: 'error' },
            );
        } finally {
            setBusyAction(null);
        }
    }, [t]);

    const openDashboard = () => {
        Linking.openURL(SPOTIFY_DASHBOARD_URL).catch(() => {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        });
    };

    const openDeezerPortal = () => {
        Linking.openURL(state.deezer.dashboardUrl).catch(() => {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        });
    };

    return (
        <Screen edges={[]}>
            <AppBar title={t('accounts.title')} leading={back} />
            <ScrollView
                contentContainerStyle={[styles.content, column]}
                showsVerticalScrollIndicator={false}
            >
                <GlassSurface variant="panel" style={styles.card}>
                    <View style={styles.cardHeader}>
                        <View
                            style={[
                                styles.badge,
                                { backgroundColor: colors.primarySoft },
                            ]}
                        >
                            <Icon
                                name="audio-lines"
                                size="md"
                                color="primary"
                            />
                        </View>
                        <View style={styles.cardTitle}>
                            <Text size="lg" weight="bold">
                                {t('accounts.spotify.title')}
                            </Text>
                            <Text
                                size="sm"
                                color={
                                    state.spotifyConnected
                                        ? 'primary'
                                        : 'textSecondary'
                                }
                            >
                                {state.spotifyConnected
                                    ? t('accounts.spotify.connectedAs', {
                                          name:
                                              state.spotifyProfile
                                                  ?.displayName ??
                                              t('accounts.spotify.connected'),
                                      })
                                    : t('accounts.spotify.notConnected')}
                            </Text>
                        </View>
                    </View>

                    {state.spotifyNeedsReauth ? (
                        <View
                            style={[
                                styles.warning,
                                {
                                    borderColor: colors.danger,
                                    backgroundColor: colors.surfaceVariant,
                                },
                            ]}
                        >
                            <Icon
                                name="triangle-alert"
                                size="sm"
                                color="danger"
                            />
                            <Text
                                size="sm"
                                color="textSecondary"
                                lineHeight="normal"
                                style={styles.flex}
                            >
                                {t('accounts.spotify.needsReauth')}
                            </Text>
                        </View>
                    ) : null}
                    {state.spotifyLastError ? (
                        <Text size="sm" color="danger" lineHeight="normal">
                            {state.spotifyLastError}
                        </Text>
                    ) : null}

                    {state.spotifyConnected ? (
                        <View style={styles.actions}>
                            <Button
                                size="sm"
                                icon="import"
                                onPress={() =>
                                    navigation.navigate('SpotifyImport')
                                }
                            >
                                {t('accounts.spotify.importPlaylists')}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                tone="danger"
                                icon="log-out"
                                loading={busyAction === 'disconnect'}
                                disabled={busyAction !== null}
                                onPress={() => {
                                    void disconnect();
                                }}
                            >
                                {t('accounts.spotify.disconnect')}
                            </Button>
                        </View>
                    ) : (
                        <View style={styles.actions}>
                            <Button
                                size="sm"
                                icon="link"
                                loading={
                                    busyAction === 'connect' ||
                                    state.spotifyBusy
                                }
                                disabled={
                                    !state.spotifyConfigured ||
                                    busyAction !== null
                                }
                                onPress={() => {
                                    void connect();
                                }}
                            >
                                {t('accounts.spotify.connect')}
                            </Button>
                            {!state.spotifyConfigured ? (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    tone="neutral"
                                    icon="settings"
                                    onPress={() => setShowSetup(true)}
                                >
                                    {t('accounts.spotify.configure')}
                                </Button>
                            ) : null}
                            <Button
                                size="sm"
                                variant="outline"
                                tone="neutral"
                                icon="import"
                                onPress={() =>
                                    navigation.navigate('SpotifyImport')
                                }
                            >
                                {t('accounts.spotify.importPlaylists')}
                            </Button>
                        </View>
                    )}

                    {!state.spotifyConfigured ? (
                        <Text
                            size="sm"
                            color="textSecondary"
                            lineHeight="normal"
                        >
                            {t('accounts.spotify.notConfigured')}
                        </Text>
                    ) : null}
                    <Text size="xs" color="textDisabled" lineHeight="normal">
                        {t('accounts.spotify.privacyNote')}
                    </Text>

                    <Button
                        size="sm"
                        variant="ghost"
                        tone="neutral"
                        icon={showSetup ? 'chevron-up' : 'chevron-down'}
                        onPress={() => setShowSetup(open => !open)}
                    >
                        {t('accounts.spotify.setup.toggle')}
                    </Button>
                    {showSetup || !state.spotifyConfigured ? (
                        <SpotifySetupCard />
                    ) : null}
                    <Button
                        size="sm"
                        variant="ghost"
                        tone="neutral"
                        icon="external-link"
                        onPress={openDashboard}
                    >
                        {t('accounts.spotify.openDashboard')}
                    </Button>
                </GlassSurface>

                <GlassSurface variant="panel" style={styles.card}>
                    <View style={styles.cardHeader}>
                        <View
                            style={[
                                styles.badge,
                                { backgroundColor: colors.surfaceVariant },
                            ]}
                        >
                            <Icon name="link" size="md" color="textDisabled" />
                        </View>
                        <View style={styles.cardTitle}>
                            <Text size="lg" weight="bold">
                                {t('accounts.deezer.title')}
                            </Text>
                            <Text size="sm" color="textSecondary">
                                {t('accounts.deezer.status')}
                            </Text>
                        </View>
                    </View>
                    <Text size="sm" color="textSecondary" lineHeight="normal">
                        {t('accounts.deezer.unavailableBody')}
                    </Text>
                    <Text size="xs" color="textDisabled" lineHeight="normal">
                        {t('accounts.deezer.pausedSince')}
                    </Text>
                    <View style={styles.actions}>
                        <Button
                            size="sm"
                            icon="link"
                            disabled
                            onPress={() => undefined}
                        >
                            {t('accounts.deezer.connectDisabled')}
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            tone="neutral"
                            icon="external-link"
                            onPress={openDeezerPortal}
                        >
                            {t('accounts.deezer.portal')}
                        </Button>
                    </View>
                </GlassSurface>
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: space.lg,
        paddingTop: space.md,
        paddingBottom: space['2xl'],
        gap: space.lg,
        width: '100%',
        alignSelf: 'center',
    },
    card: {
        padding: space.lg,
        gap: space.md,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
    },
    badge: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardTitle: {
        flex: 1,
        gap: 2,
    },
    warning: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space.sm,
        borderWidth: 1,
        borderRadius: 12,
        padding: space.sm,
    },
    flex: {
        flex: 1,
    },
    actions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.sm,
    },
});
