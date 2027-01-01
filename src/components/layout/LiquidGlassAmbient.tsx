import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useGlassTokens } from '@/design';

/**
 * Halos colorés derrière le verre (accent + teinte). Ils donnent de la matière
 * au flou et distinguent les préréglages (Neon, Aurora, Purple…) même sans
 * pochette ni fond d'écran. Désactivés en Classic Adtify.
 */
export function LiquidGlassAmbient({
    style,
}: {
    style?: StyleProp<ViewStyle>;
}) {
    const tokens = useGlassTokens();
    if (!tokens.enabled) {
        return null;
    }
    return (
        <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.root, style]}
        >
            <LinearGradient
                colors={[tokens.ambient[0], 'rgba(0,0,0,0)']}
                start={{ x: 1, y: 0 }}
                end={{ x: 0.2, y: 1 }}
                style={[styles.blob, styles.topRight]}
            />
            <LinearGradient
                colors={[tokens.ambient[1], 'rgba(0,0,0,0)']}
                start={{ x: 0, y: 1 }}
                end={{ x: 0.8, y: 0.2 }}
                style={[styles.blob, styles.bottomLeft]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        overflow: 'hidden',
    },
    blob: {
        position: 'absolute',
        borderRadius: 999,
    },
    topRight: {
        width: 420,
        height: 420,
        top: -170,
        right: -130,
    },
    bottomLeft: {
        width: 480,
        height: 480,
        bottom: -190,
        left: -160,
    },
});
