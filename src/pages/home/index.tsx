import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/layout/Screen';
import { layout, space } from '@/design';
import { useContentColumn } from '@/hooks/useContentColumn';

import { HomeDiscover } from './components/HomeDiscover';

/**
 * Accueil Adtify (façon Spotify Desktop) : contenu scrollable, sans barre d'onglets
 * ni lecteur locaux (la coque globale s'en charge). Le tiroir reste accessible
 * depuis l'en-tête sur téléphone.
 */
export default function HomeScreen() {
    const insets = useSafeAreaInsets();
    const column = useContentColumn('list');
    return (
        <Screen edges={['top']}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={[
                    styles.content,
                    column,
                    { paddingBottom: insets.bottom + space['2xl'] },
                ]}
                showsVerticalScrollIndicator={false}
            >
                <View style={column ? undefined : styles.fill}>
                    <HomeDiscover />
                </View>
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    scroll: {
        flex: 1,
    },
    content: {
        width: '100%',
        maxWidth: layout.listMaxWidth + layout.gutter.tablet * 2,
        alignSelf: 'center',
        paddingTop: space.xs,
        paddingBottom: space['2xl'],
    },
    fill: {
        width: '100%',
    },
});
