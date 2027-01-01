import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Text } from '@/components/ui/Text';
import { layout, radius, space, useColors } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useT } from '@/i18n';
import { useProfileName } from '@/widgets/hooks/useProfileName';
import { showProfilePanel } from '@/widgets/overlays/ProfilePanel';

/**
 * Écran « Amis » : entrée réelle de la barre latérale. Le partage n'existe pas
 * encore (phase ultérieure) : état vide clair, sans fausses données. Le pseudo
 * local réel est affiché et modifiable.
 */
export default function FriendsScreen() {
    const t = useT();
    const colors = useColors();
    const back = useBackAction();
    const insets = useSafeAreaInsets();
    const column = useContentColumn('reading');
    const profileName = useProfileName();
    const initial = profileName.trim().charAt(0).toUpperCase() || '?';

    return (
        <Screen edges={[]}>
            <AppBar
                title={t('friends.title')}
                leading={back}
                contentWidth="reading"
            />
            <ScrollView
                contentContainerStyle={[
                    styles.content,
                    column,
                    { paddingBottom: insets.bottom + space.xl },
                ]}
            >
                <View
                    style={[
                        styles.profileCard,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                        },
                    ]}
                >
                    <View
                        style={[
                            styles.avatar,
                            { backgroundColor: colors.surfaceVariant },
                        ]}
                    >
                        <Text size="xl" weight="bold" color="primary">
                            {initial}
                        </Text>
                    </View>
                    <View style={styles.profileText}>
                        <Text size="sm" color="textSecondary">
                            {t('profile.editTitle')}
                        </Text>
                        <Text size="lg" weight="bold" numberOfLines={1}>
                            {profileName}
                        </Text>
                    </View>
                    <Button
                        variant="outline"
                        tone="neutral"
                        size="sm"
                        icon="pencil"
                        onPress={() => showProfilePanel()}
                    >
                        {t('common.edit')}
                    </Button>
                </View>
                <ContentUnavailable
                    icon="users"
                    title={t('friends.emptyTitle')}
                    description={t('friends.body')}
                    style={styles.empty}
                />
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: layout.screenGutter,
        paddingTop: space.lg,
        gap: space.lg,
        width: '100%',
        maxWidth: layout.readingMaxWidth,
        alignSelf: 'center',
    },
    profileCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        padding: space.md,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
    },
    profileText: {
        flex: 1,
        minWidth: 0,
    },
    empty: {
        paddingVertical: space['2xl'],
    },
});
