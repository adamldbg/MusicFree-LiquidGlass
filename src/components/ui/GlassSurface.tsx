import { memo, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

interface GlassSurfaceProps {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    intensity?: number;
}

/** Shared translucent Liquid Glass surface for cards, search and player controls. */
export const GlassSurface = memo(function GlassSurface({
    children,
    style,
    intensity = 38,
}: GlassSurfaceProps) {
    return (
        <View style={[styles.surface, style]}>
            <BlurView intensity={intensity} tint="dark" pointerEvents="none" style={StyleSheet.absoluteFill} />
            <View pointerEvents="none" style={styles.tint} />
            <View pointerEvents="none" style={styles.sheen} />
            {children}
        </View>
    );
});

const styles = StyleSheet.create({
    surface: {
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 20,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: 'rgba(255,255,255,0.2)',
        backgroundColor: 'rgba(255,255,255,0.055)',
    },
    tint: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(255,255,255,0.025)',
    },
    sheen: {
        position: 'absolute',
        top: 0,
        left: 12,
        right: 12,
        height: 1,
        backgroundColor: 'rgba(255,255,255,0.24)',
    },
});
