import { memo, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidth, radius, useColors } from '@/design';

interface GlassSurfaceProps {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    /** Conservé pour compatibilité : la surface est désormais opaque (plus de flou). */
    intensity?: number;
}

/**
 * Carte sombre arrondie commune (ancienne surface « Liquid Glass »).
 * Fond gris très foncé, contour fin plus clair, sans flou : cohérent avec le
 * nouveau thème sombre (#0E0E0E / #1C1C1C / #2A2A2A) sur téléphone et tablette.
 */
export const GlassSurface = memo(function GlassSurface({
    children,
    style,
}: GlassSurfaceProps) {
    const colors = useColors();
    return (
        <View
            style={[
                styles.surface,
                { backgroundColor: colors.surface, borderColor: colors.border },
                style,
            ]}
        >
            {children}
        </View>
    );
});

const styles = StyleSheet.create({
    surface: {
        position: 'relative',
        overflow: 'hidden',
        borderRadius: radius.xl,
        borderWidth: borderWidth.hairline,
    },
});
