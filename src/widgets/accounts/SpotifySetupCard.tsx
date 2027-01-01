import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { accounts, SPOTIFY_DASHBOARD_URL, useAccounts } from '@/core/accounts';
import { space, useColors } from '@/design';
import { useT } from '@/i18n';

/**
 * Configuration développeur Spotify : identifiant client public (non secret) et
 * URL de redirection à déclarer dans le tableau de bord Spotify. Les jetons ne
 * passent jamais par cet écran ni par la configuration.
 */
export function SpotifySetupCard({ onSaved }: { onSaved?: () => void }) {
    const t = useT();
    const colors = useColors();
    const state = useAccounts();
    const [input, setInput] = useState(state.spotifyClientId);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setInput(state.spotifyClientId);
    }, [state.spotifyClientId]);

    const save = async () => {
        setSaving(true);
        try {
            await accounts.setSpotifyClientId(input);
            showToast(t('accounts.spotify.setup.saved'), { type: 'success' });
            onSaved?.();
        } catch (error) {
            showToast(
                error instanceof Error
                    ? error.message
                    : t('accounts.spotify.setup.saveError'),
                { type: 'error' },
            );
        } finally {
            setSaving(false);
        }
    };

    const copyRedirect = async () => {
        try {
            await Clipboard.setStringAsync(state.spotifyRedirectUri);
            showToast(t('accounts.spotify.setup.copied'), {
                type: 'success',
            });
        } catch {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        }
    };

    const openDashboard = () => {
        Linking.openURL(SPOTIFY_DASHBOARD_URL).catch(() => {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        });
    };

    const dirty = input.trim() !== state.spotifyClientId;

    return (
        <GlassSurface variant="card" style={styles.card}>
            <View style={styles.header}>
                <Icon name="settings" size="md" color="primary" />
                <Text size="lg" weight="bold">
                    {t('accounts.spotify.setup.title')}
                </Text>
            </View>
            <Text size="sm" color="textSecondary" lineHeight="normal">
                {t('accounts.spotify.setup.description')}
            </Text>

            <Text size="sm" weight="medium" style={styles.label}>
                {t('accounts.spotify.setup.clientIdLabel')}
            </Text>
            <Input
                value={input}
                onChangeText={setInput}
                placeholder={t('accounts.spotify.setup.clientIdPlaceholder')}
                autoCapitalize="none"
                autoCorrect={false}
                clearable
                accessibilityLabel={t('accounts.spotify.setup.clientIdLabel')}
            />
            <Text size="xs" color="textSecondary" lineHeight="normal">
                {t('accounts.spotify.setup.clientIdHint')}
            </Text>

            <Text size="sm" weight="medium" style={styles.label}>
                {t('accounts.spotify.setup.redirectLabel')}
            </Text>
            <View
                style={[
                    styles.uriRow,
                    {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceVariant,
                    },
                ]}
            >
                <Text
                    size="sm"
                    numberOfLines={2}
                    style={styles.uriText}
                    selectable
                >
                    {state.spotifyRedirectUri}
                </Text>
                <IconButton
                    icon="copy"
                    size="sm"
                    tone="textSecondary"
                    accessibilityLabel={t('accounts.spotify.setup.copy')}
                    onPress={copyRedirect}
                />
            </View>
            <Text size="xs" color="textSecondary" lineHeight="normal">
                {t('accounts.spotify.setup.redirectDescription')}
            </Text>

            <View style={styles.actions}>
                <Button
                    onPress={save}
                    loading={saving}
                    disabled={!dirty || input.trim().length === 0}
                    size="sm"
                >
                    {t('accounts.spotify.setup.save')}
                </Button>
                <Button
                    variant="outline"
                    tone="neutral"
                    size="sm"
                    icon="external-link"
                    onPress={openDashboard}
                >
                    {t('accounts.spotify.setup.dashboard')}
                </Button>
            </View>
        </GlassSurface>
    );
}

const styles = StyleSheet.create({
    card: {
        padding: space.lg,
        gap: space.sm,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
    },
    label: {
        marginTop: space.sm,
    },
    uriRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        borderWidth: 1,
        borderRadius: 12,
        paddingLeft: space.md,
        paddingRight: space.xs,
        paddingVertical: space.xs,
    },
    uriText: {
        flex: 1,
    },
    actions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.sm,
        marginTop: space.sm,
    },
});
