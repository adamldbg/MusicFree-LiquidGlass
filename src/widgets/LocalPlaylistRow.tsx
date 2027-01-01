import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { ListItem } from '@/components/ui/ListItem';
import { MediaCover } from '@/components/ui/MediaCover';
import { Text } from '@/components/ui/Text';
import { layout, radius, useColors } from '@/design';
import { useT } from '@/i18n';

import type { LocalPlaylist } from '@/core/playlist';

interface LocalPlaylistRowProps {
    item: LocalPlaylist;
    onPress?: () => void;
}

/**
 * Ligne de playlist locale : vignette (ou icône de repli) + nom + nombre de morceaux.
 * La playlist « J'aime » utilise un cœur dans un carré arrondi gris, comme la maquette.
 */
export function LocalPlaylistRow({ item, onPress }: LocalPlaylistRowProps) {
    const t = useT();
    const colors = useColors();

    const isFavorite = item.kind === 'favorite';
    const title = isFavorite
        ? t('media.favoritePlaylist')
        : item.title.trim() || t('media.unknownTitle');
    const subtitle = t('media.songCount', { count: item.musicCount });

    return (
        <ListItem
            onPress={onPress}
            accessibilityLabel={`${title}, ${subtitle}`}
            leading={
                isFavorite ? (
                    <View
                        style={[
                            styles.favoriteWell,
                            { backgroundColor: colors.surfaceVariant },
                        ]}
                    >
                        <Icon name="heart" size="lg" color="textSecondary" />
                    </View>
                ) : (
                    <MediaCover
                        source={item.artwork}
                        fallbackIcon="list-music"
                        size={layout.mediaThumbnail}
                    />
                )
            }
            title={
                <Text
                    size="md"
                    weight={isFavorite ? 'medium' : 'regular'}
                    numberOfLines={1}
                >
                    {title}
                </Text>
            }
            subtitle={
                <Text size="sm" color="textSecondary" numberOfLines={1}>
                    {subtitle}
                </Text>
            }
        />
    );
}

const styles = StyleSheet.create({
    favoriteWell: {
        width: layout.mediaThumbnail,
        height: layout.mediaThumbnail,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
