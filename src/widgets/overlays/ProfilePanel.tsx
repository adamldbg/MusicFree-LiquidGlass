/**
 * Panneau « Profil » : modifier le pseudo local (config `profile.nickname`).
 * Enregistrement réel dans la config MMKV ; vide = nom neutre par défaut.
 */
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { definePanel, showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import { config } from '@/core/config';
import { space } from '@/design';
import { useT } from '@/i18n';

import type { OverlayProps } from '@/components/overlay';

/** Longueur maximale du pseudo (alignée sur la règle de config) */
const NICKNAME_MAX_LENGTH = 40;

function ProfilePanelView({ close }: OverlayProps<void, void>) {
    const t = useT();
    const navigation = useNavigation();
    const [value, setValue] = useState(
        () => config.get('profile.nickname') ?? '',
    );

    const save = () => {
        const next = value.trim().slice(0, NICKNAME_MAX_LENGTH);
        config.set('profile.nickname', next);
        showToast(t('profile.saved'), { type: 'success' });
        close();
    };

    return (
        <View style={styles.root}>
            <Text size="xl" weight="bold" lineHeight="tight">
                {t('profile.editTitle')}
            </Text>
            <Text color="textSecondary" style={styles.message}>
                {t('profile.editMessage')}
            </Text>
            <Button
                size="sm"
                variant="outline"
                tone="neutral"
                icon="user-round"
                style={styles.accountButton}
                onPress={() => {
                    close();
                    navigation.navigate('Account');
                }}
            >
                {t('profile.account')}
            </Button>
            <Input
                value={value}
                onChangeText={setValue}
                placeholder={t('profile.nicknamePlaceholder')}
                autoFocus
                clearable
                maxLength={NICKNAME_MAX_LENGTH}
                accessibilityLabel={t('profile.nicknamePlaceholder')}
                onSubmitEditing={save}
                style={styles.input}
            />
            <View style={styles.actions}>
                <Button
                    variant="filled"
                    tone="neutral"
                    style={styles.actionBtn}
                    onPress={() => close()}
                >
                    {t('common.cancel')}
                </Button>
                <Button
                    variant="filled"
                    tone="primary"
                    style={styles.actionBtn}
                    onPress={save}
                >
                    {t('common.save')}
                </Button>
            </View>
        </View>
    );
}

export const showProfilePanel = definePanel<void, void>(ProfilePanelView);

const styles = StyleSheet.create({
    root: {
        paddingHorizontal: space.lg,
    },
    message: {
        marginTop: space.xs,
    },
    accountButton: {
        marginTop: space.md,
    },
    input: {
        marginTop: space.lg,
    },
    actions: {
        flexDirection: 'row',
        gap: space.md,
        marginTop: space.xl,
    },
    actionBtn: {
        flex: 1,
    },
});
