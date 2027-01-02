/** Vue connectée : profil, sécurité, appareils, synchronisation, stockage, données. */
import { StyleSheet, View } from 'react-native';

import { Reveal } from '@/components/motion/Reveal';
import { Text } from '@/components/ui/Text';
import { useCloud } from '@/core/cloud';
import { space, useColors } from '@/design';
import { useT } from '@/i18n';

import { CloudConfigCard } from './CloudConfigCard';
import { DataCard } from './DataCard';
import { DevicesCard } from './DevicesCard';
import { ProfileCard } from './ProfileCard';
import { SecurityCard } from './SecurityCard';
import { StorageCard } from './StorageCard';
import { SyncCard } from './SyncCard';

export function SignedInView() {
    const t = useT();
    const colors = useColors();
    const state = useCloud();
    const name =
        state.user?.displayName || state.user?.nickname || state.user?.email || '';

    return (
        <View style={styles.root}>
            <Reveal delay={0}>
                <View
                    style={[
                        styles.banner,
                        {
                            backgroundColor: colors.primarySoft,
                            borderColor: colors.border,
                        },
                    ]}
                >
                    <Text size="sm" weight="bold" color="primary" numberOfLines={1}>
                        {t('cloud.status.signedInAs', { name })}
                    </Text>
                    <Text size="xs" color="textSecondary" lineHeight="normal">
                        {t('cloud.subtitle')}
                    </Text>
                </View>
            </Reveal>
            <Reveal delay={40}>
                <ProfileCard />
            </Reveal>
            <Reveal delay={70}>
                <SecurityCard />
            </Reveal>
            <Reveal delay={100}>
                <DevicesCard />
            </Reveal>
            <Reveal delay={130}>
                <SyncCard />
            </Reveal>
            <Reveal delay={160}>
                <StorageCard />
            </Reveal>
            <Reveal delay={190}>
                <DataCard />
            </Reveal>
            <Reveal delay={220}>
                <CloudConfigCard />
            </Reveal>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        gap: space.lg,
    },
    banner: {
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: 16,
        paddingHorizontal: space.md,
        paddingVertical: space.sm,
        gap: 2,
    },
});
