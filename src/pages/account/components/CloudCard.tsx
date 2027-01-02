/** Carte Liquid Glass de l'écran « Mon compte » (titre + icône + contenu). */
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radius, space, useColors } from '@/design';

import type { IconName } from '@/components/ui/icons.generated';
import type { ReactNode } from 'react';

interface CloudCardProps {
    icon: IconName;
    title: string;
    subtitle?: string;
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
}

export function CloudCard({ icon, title, subtitle, children, style }: CloudCardProps) {
    const colors = useColors();
    return (
        <GlassSurface variant="panel" animatedShimmer style={[styles.card, style]}>
            <View style={styles.header}>
                <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                    <Icon name={icon} size="sm" color="primary" />
                </View>
                <View style={styles.headerText}>
                    <Text size="lg" weight="bold" lineHeight="tight">
                        {title}
                    </Text>
                    {subtitle ? (
                        <Text size="sm" color="textSecondary" lineHeight="normal">
                            {subtitle}
                        </Text>
                    ) : null}
                </View>
            </View>
            <View style={styles.body}>{children}</View>
        </GlassSurface>
    );
}

const styles = StyleSheet.create({
    card: {
        padding: space.lg,
        borderRadius: radius.xl,
        gap: space.md,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space.sm,
    },
    badge: {
        width: 34,
        height: 34,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    body: {
        gap: space.md,
    },
});
