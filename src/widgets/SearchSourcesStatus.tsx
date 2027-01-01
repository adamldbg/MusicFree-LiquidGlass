import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radius, space, useColors } from '@/design';
import { useT } from '@/i18n';

import type { CatalogProviderInfo } from '@/core/search';

/**
 * États honnêtes des catalogues : prêt / compte requis / non pris en charge / clé API requise.
 * Aucun résultat fictif n'est affiché pour une source indisponible.
 */
export function SearchSourcesStatus({
    infos,
    compact = false,
}: {
    infos: readonly CatalogProviderInfo[];
    compact?: boolean;
}) {
    const t = useT();
    const colors = useColors();
    return (
        <View style={styles.root}>
            <Text size="md" weight="bold" style={styles.title}>
                {t('search.providersTitle')}
            </Text>
            {infos.map(info => {
                const ready = info.status === 'ready';
                return (
                    <View
                        key={info.id}
                        style={[
                            styles.row,
                            compact ? styles.rowCompact : null,
                            {
                                backgroundColor: colors.surface,
                                borderColor: colors.border,
                            },
                        ]}
                    >
                        <View
                            style={[
                                styles.iconWell,
                                { backgroundColor: colors.surfaceVariant },
                            ]}
                        >
                            <Icon
                                name={ready ? 'check' : 'triangle-alert'}
                                size="sm"
                                color={ready ? 'primary' : 'textSecondary'}
                            />
                        </View>
                        <View style={styles.body}>
                            <Text
                                size="sm"
                                weight="medium"
                                color={ready ? 'primary' : 'textSecondary'}
                                numberOfLines={1}
                            >
                                {info.label} ·{' '}
                                {t(`search.providerStatus.${info.status}`)}
                            </Text>
                            <Text
                                size="xs"
                                color="textSecondary"
                                numberOfLines={compact ? 2 : 4}
                            >
                                {info.detail}
                            </Text>
                        </View>
                    </View>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        paddingHorizontal: space.lg,
        paddingTop: space.md,
        paddingBottom: space.lg,
        gap: space.xs,
    },
    title: {
        marginBottom: 2,
    },
    row: {
        flexDirection: 'row',
        gap: space.sm,
        padding: space.sm,
        borderRadius: radius.md,
        borderWidth: StyleSheet.hairlineWidth,
    },
    rowCompact: {
        paddingVertical: 6,
    },
    iconWell: {
        width: 28,
        height: 28,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
    body: {
        flex: 1,
        minWidth: 0,
        gap: 1,
    },
});
