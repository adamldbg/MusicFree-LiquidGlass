/** Profil : photo (Supabase Storage), nom affiché, pseudo, date d'inscription. */
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { Image } from '@/components/ui/Image';
import { Input } from '@/components/ui/Input';
import { Text } from '@/components/ui/Text';
import {
    cloud,
    useCloud,
    validateDisplayName,
    validateNickname,
} from '@/core/cloud';
import { radius, space, useColors } from '@/design';
import { useT } from '@/i18n';

import { pickAvatar } from '../lib/avatarFile';
import { formatIsoDate } from '../lib/format';

import { CloudCard } from './CloudCard';

import type { PlainKey } from '@/i18n';

export function ProfileCard() {
    const t = useT();
    const colors = useColors();
    const state = useCloud();
    const user = state.user;
    const [displayName, setDisplayName] = useState(user?.displayName ?? '');
    const [nickname, setNickname] = useState(user?.nickname ?? '');
    const [photoBusy, setPhotoBusy] = useState<'pick' | 'remove' | null>(null);
    const [profileBusy, setProfileBusy] = useState(false);

    const saveProfile = useCallback(async () => {
        const invalid =
            validateDisplayName(displayName) ?? validateNickname(nickname);
        if (invalid) {
            showToast(t(invalid as PlainKey), { type: 'error' });
            return;
        }
        setProfileBusy(true);
        try {
            const result = await cloud.updateProfile({ displayName, nickname });
            showToast(
                t((result.ok ? 'cloud.info.profileSaved' : result.errorKey) as PlainKey),
                { type: result.ok ? 'success' : 'error' },
            );
        } finally {
            setProfileBusy(false);
        }
    }, [displayName, nickname, t]);

    const changePhoto = useCallback(async () => {
        setPhotoBusy('pick');
        try {
            const picked = await pickAvatar();
            if (picked.kind === 'canceled') {
                return;
            }
            if (picked.kind === 'error') {
                showToast(t(picked.errorKey as PlainKey), { type: 'error' });
                return;
            }
            const result = await cloud.uploadAvatar({
                base64: picked.base64,
                mime: picked.mime,
            });
            showToast(
                t((result.ok ? 'cloud.info.avatarUpdated' : result.errorKey) as PlainKey),
                { type: result.ok ? 'success' : 'error' },
            );
        } catch {
            showToast(t('cloud.errors.avatarType'), { type: 'error' });
        } finally {
            setPhotoBusy(null);
        }
    }, [t]);

    const removePhoto = useCallback(async () => {
        setPhotoBusy('remove');
        try {
            const result = await cloud.removeAvatar();
            showToast(
                t((result.ok ? 'cloud.info.avatarRemoved' : result.errorKey) as PlainKey),
                { type: result.ok ? 'success' : 'error' },
            );
        } finally {
            setPhotoBusy(null);
        }
    }, [t]);

    if (!user) {
        return null;
    }
    const initial = (user.displayName || user.email || '?')
        .trim()
        .charAt(0)
        .toUpperCase();
    const memberSince = formatIsoDate(user.createdAt);

    return (
        <CloudCard icon="user-round" title={t('cloud.profile.title')}>
            <View style={styles.identity}>
                <View
                    style={[
                        styles.avatar,
                        { backgroundColor: colors.primarySoft },
                    ]}
                >
                    {user.avatarUrl ? (
                        <Image
                            source={user.avatarUrl}
                            style={styles.avatarImage}
                            accessibilityLabel={t('cloud.profile.title')}
                        />
                    ) : (
                        <Text size="2xl" weight="bold" color="primary">
                            {initial}
                        </Text>
                    )}
                </View>
                <View style={styles.identityText}>
                    <Text size="md" weight="bold" numberOfLines={1}>
                        {user.displayName || t('cloud.profile.displayNamePlaceholder')}
                    </Text>
                    <Text size="sm" color="textSecondary" numberOfLines={1}>
                        {user.email}
                    </Text>
                    {memberSince ? (
                        <Text size="xs" color="textDisabled">
                            {t('cloud.profile.memberSince', { date: memberSince })}
                        </Text>
                    ) : null}
                </View>
            </View>

            <View style={styles.photoActions}>
                <Button
                    size="sm"
                    variant="outline"
                    tone="neutral"
                    icon="image"
                    loading={photoBusy === 'pick'}
                    disabled={photoBusy !== null}
                    onPress={() => {
                        void changePhoto();
                    }}
                    style={styles.flex}
                >
                    {t('cloud.profile.changePhoto')}
                </Button>
                {user.avatarUrl ? (
                    <Button
                        size="sm"
                        variant="outline"
                        tone="danger"
                        icon="trash-2"
                        loading={photoBusy === 'remove'}
                        disabled={photoBusy !== null}
                        onPress={() => {
                            void removePhoto();
                        }}
                    >
                        {t('cloud.profile.removePhoto')}
                    </Button>
                ) : null}
            </View>
            <Text size="xs" color="textDisabled" lineHeight="normal">
                {t('cloud.profile.photoHint')}
            </Text>

            <View style={styles.field}>
                <Text size="xs" color="textSecondary" weight="bold">
                    {t('cloud.profile.displayName')}
                </Text>
                <Input
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder={t('cloud.profile.displayNamePlaceholder')}
                    maxLength={80}
                    clearable
                    accessibilityLabel={t('cloud.profile.displayName')}
                />
            </View>
            <View style={styles.field}>
                <Text size="xs" color="textSecondary" weight="bold">
                    {t('cloud.profile.nickname')}
                </Text>
                <Input
                    value={nickname}
                    onChangeText={setNickname}
                    placeholder={t('cloud.profile.nicknamePlaceholder')}
                    maxLength={40}
                    clearable
                    accessibilityLabel={t('cloud.profile.nickname')}
                />
            </View>
            <Button
                icon="check"
                loading={profileBusy}
                disabled={profileBusy || state.busy}
                onPress={() => {
                    void saveProfile();
                }}
            >
                {t('cloud.profile.save')}
            </Button>
        </CloudCard>
    );
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
        minWidth: 0,
    },
    identity: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
    },
    avatar: {
        width: 64,
        height: 64,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    avatarImage: {
        width: 64,
        height: 64,
        borderRadius: radius.full,
    },
    identityText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    photoActions: {
        flexDirection: 'row',
        gap: space.sm,
    },
    field: {
        gap: space.xs,
    },
});
