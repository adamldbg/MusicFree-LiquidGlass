import { StyleSheet, Text, View } from 'react-native';

import { GlassDecor } from '@/components/ui/GlassSurface';
import {
    buildGlassTokens,
    space,
    type GlassTokens,
    type LiquidGlassSettings,
} from '@/design';
import { useT } from '@/i18n';

/**
 * Aperçu temps réel de l'éditeur : mini sidebar, carte de playlist, bouton,
 * lecteur et fenêtre modale, tous dessinés avec les tokens du brouillon.
 * Aucun composant réel n'est monté : l'aperçu reste léger et instantané.
 */
export function GlassLivePreview({
    settings,
}: {
    settings: LiquidGlassSettings;
}) {
    const t = useT();
    const tokens = buildGlassTokens(settings, 'dark');
    const palette = previewPalette(tokens);
    const card = glassBox(tokens, 'card');
    const panel = glassBox(tokens, 'panel');
    const modal = glassBox(tokens, 'modal');

    return (
        <View
            style={[
                styles.stage,
                {
                    backgroundColor: palette.background,
                    borderColor: palette.border,
                    borderRadius: Math.max(12, tokens.radius + 4),
                },
            ]}
            accessibilityLabel={t('liquidGlass.preview.title')}
        >
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <View
                    style={[
                        styles.halo,
                        styles.haloTop,
                        { backgroundColor: tokens.ambient[0] },
                    ]}
                />
                <View
                    style={[
                        styles.halo,
                        styles.haloBottom,
                        { backgroundColor: tokens.ambient[1] },
                    ]}
                />
            </View>

            <View style={styles.body}>
                {/* Mini barre latérale */}
                <View style={[styles.sidebar, panel]}>
                    <GlassDecor tokens={tokens} animated />
                    <Text
                        style={[styles.sidebarBrand, { color: palette.accent }]}
                    >
                        A
                    </Text>
                    <Text
                        style={[
                            styles.sidebarItem,
                            styles.sidebarItemActive,
                            {
                                color: palette.accent,
                                backgroundColor: tokens.enabled
                                    ? palette.accentSoft
                                    : 'transparent',
                            },
                        ]}
                    >
                        {t('liquidGlass.preview.home')}
                    </Text>
                    <Text
                        style={[
                            styles.sidebarItem,
                            { color: palette.secondary },
                        ]}
                    >
                        {t('liquidGlass.preview.search')}
                    </Text>
                    <Text
                        style={[
                            styles.sidebarItem,
                            { color: palette.secondary },
                        ]}
                    >
                        {t('liquidGlass.preview.library')}
                    </Text>
                    <View
                        style={[
                            styles.sidebarDivider,
                            { backgroundColor: palette.border },
                        ]}
                    />
                    <View
                        style={[
                            styles.sidebarCover,
                            { backgroundColor: palette.accentSoft },
                        ]}
                    />
                    <View
                        style={[
                            styles.sidebarLine,
                            { backgroundColor: palette.secondary },
                        ]}
                    />
                    <View
                        style={[
                            styles.sidebarLineShort,
                            { backgroundColor: palette.border },
                        ]}
                    />
                </View>

                {/* Colonne principale */}
                <View style={styles.main}>
                    <View style={styles.mainTopRow}>
                        <View style={[styles.playlistCard, card]}>
                            <GlassDecor tokens={tokens} animated />
                            <View
                                style={[
                                    styles.cover,
                                    {
                                        backgroundColor: palette.accentSoft,
                                        borderColor: palette.border,
                                    },
                                ]}
                            >
                                <View
                                    style={[
                                        styles.coverDisc,
                                        { backgroundColor: palette.accent },
                                    ]}
                                />
                            </View>
                            <View style={styles.flex}>
                                <Text
                                    numberOfLines={1}
                                    style={[
                                        styles.cardTitle,
                                        { color: palette.text },
                                    ]}
                                >
                                    {t('liquidGlass.preview.playlist')}
                                </Text>
                                <Text
                                    numberOfLines={1}
                                    style={[
                                        styles.cardSubtitle,
                                        { color: palette.secondary },
                                    ]}
                                >
                                    {t('liquidGlass.preview.playlistSubtitle')}
                                </Text>
                                <View
                                    style={[
                                        styles.button,
                                        {
                                            backgroundColor: tokens.accent,
                                            borderRadius: Math.min(
                                                tokens.radius,
                                                12,
                                            ),
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.buttonText,
                                            { color: tokens.onAccent },
                                        ]}
                                    >
                                        ▶ {t('liquidGlass.preview.play')}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {/* Fenêtre modale */}
                        <View style={[styles.modal, modal]}>
                            <GlassDecor tokens={tokens} animated />
                            <View
                                style={[
                                    styles.modalDot,
                                    { backgroundColor: tokens.accent },
                                ]}
                            />
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.modalTitle,
                                    { color: palette.text },
                                ]}
                            >
                                {t('liquidGlass.preview.modalTitle')}
                            </Text>
                            <Text
                                numberOfLines={2}
                                style={[
                                    styles.modalBody,
                                    { color: palette.secondary },
                                ]}
                            >
                                {t('liquidGlass.preview.modalBody')}
                            </Text>
                            <View style={styles.modalActions}>
                                <View
                                    style={[
                                        styles.modalButton,
                                        {
                                            borderColor: palette.border,
                                            borderRadius: Math.min(
                                                tokens.radius,
                                                8,
                                            ),
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.modalButtonText,
                                            { color: palette.secondary },
                                        ]}
                                    >
                                        {t('common.cancel')}
                                    </Text>
                                </View>
                                <View
                                    style={[
                                        styles.modalButton,
                                        {
                                            backgroundColor: tokens.accent,
                                            borderColor: tokens.accent,
                                            borderRadius: Math.min(
                                                tokens.radius,
                                                8,
                                            ),
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.modalButtonText,
                                            { color: tokens.onAccent },
                                        ]}
                                    >
                                        {t('common.confirm')}
                                    </Text>
                                </View>
                            </View>
                        </View>
                    </View>

                    {/* Lecteur */}
                    <View style={[styles.player, panel]}>
                        <GlassDecor tokens={tokens} animated />
                        <View
                            style={[
                                styles.playerCover,
                                { backgroundColor: palette.accentSoft },
                            ]}
                        />
                        <View style={styles.flex}>
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.playerTitle,
                                    { color: palette.text },
                                ]}
                            >
                                {t('liquidGlass.preview.nowPlaying')}
                            </Text>
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.playerArtist,
                                    { color: palette.secondary },
                                ]}
                            >
                                {t('liquidGlass.preview.artist')}
                            </Text>
                            <View
                                style={[
                                    styles.progressTrack,
                                    { backgroundColor: palette.border },
                                ]}
                            >
                                <View
                                    style={[
                                        styles.progressFill,
                                        { backgroundColor: tokens.accent },
                                    ]}
                                />
                            </View>
                        </View>
                        <View
                            style={[
                                styles.playerPlay,
                                { backgroundColor: tokens.accent },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.playerPlayText,
                                    { color: tokens.onAccent },
                                ]}
                            >
                                ▶
                            </Text>
                        </View>
                        <View
                            style={[
                                styles.playerControl,
                                { backgroundColor: palette.secondary },
                            ]}
                        />
                        <View
                            style={[
                                styles.playerControl,
                                { backgroundColor: palette.secondary },
                            ]}
                        />
                    </View>
                </View>
            </View>
        </View>
    );
}

function previewPalette(tokens: GlassTokens) {
    const background = tokens.isLight ? '#F3F4F8' : '#121212';
    const text = tokens.isLight ? '#1F1F1F' : '#F5F5F5';
    const secondary = tokens.isLight
        ? 'rgba(31,31,31,0.68)'
        : 'rgba(245,245,245,0.68)';
    const border = tokens.enabled
        ? tokens.border
        : tokens.isLight
        ? 'rgba(0,0,0,0.12)'
        : 'rgba(255,255,255,0.12)';
    return {
        background,
        text,
        secondary,
        border,
        accent: tokens.enabled ? tokens.accent : '#FA6326',
        accentSoft: tokens.enabled
            ? `${tokens.accent}33`
            : 'rgba(250,99,38,0.2)',
    };
}

function glassBox(tokens: GlassTokens, kind: 'card' | 'panel' | 'modal') {
    if (!tokens.enabled) {
        return {
            backgroundColor: kind === 'panel' ? '#181818' : '#1E1E1E',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: StyleSheet.hairlineWidth,
            borderRadius: 12,
        };
    }
    return {
        backgroundColor:
            kind === 'panel'
                ? tokens.surface
                : kind === 'modal'
                ? tokens.overlaySurface
                : tokens.card,
        borderColor: tokens.border,
        borderWidth: tokens.borderWidth,
        borderRadius: tokens.radius,
        overflow: 'hidden' as const,
        shadowColor: tokens.depthShadow,
        shadowOpacity: 0.4,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 3,
    };
}

const styles = StyleSheet.create({
    stage: {
        borderWidth: 1,
        padding: space.md,
        overflow: 'hidden',
        minHeight: 290,
    },
    halo: {
        position: 'absolute',
        width: 220,
        height: 220,
        borderRadius: 999,
        opacity: 0.9,
    },
    haloTop: {
        top: -110,
        right: -80,
    },
    haloBottom: {
        bottom: -120,
        left: -70,
    },
    body: {
        flexDirection: 'row',
        gap: space.sm,
        minHeight: 258,
    },
    sidebar: {
        width: 76,
        padding: space.sm,
        gap: 6,
    },
    sidebarBrand: {
        fontSize: 18,
        fontWeight: '800',
        marginBottom: 2,
    },
    sidebarItem: {
        fontSize: 8,
        fontWeight: '600',
        paddingVertical: 4,
        paddingHorizontal: 4,
        borderRadius: 6,
        overflow: 'hidden',
    },
    sidebarItemActive: {
        fontWeight: '800',
    },
    sidebarDivider: {
        height: StyleSheet.hairlineWidth,
        marginVertical: 2,
    },
    sidebarCover: {
        width: 22,
        height: 22,
        borderRadius: 6,
        marginTop: 2,
    },
    sidebarLine: {
        height: 4,
        borderRadius: 2,
        width: 44,
        opacity: 0.6,
    },
    sidebarLineShort: {
        height: 4,
        borderRadius: 2,
        width: 30,
    },
    main: {
        flex: 1,
        gap: space.sm,
        minWidth: 0,
    },
    mainTopRow: {
        flex: 1,
        flexDirection: 'row',
        gap: space.sm,
        minHeight: 168,
    },
    playlistCard: {
        flex: 1,
        padding: space.sm,
        gap: space.sm,
        minWidth: 0,
    },
    cover: {
        height: 58,
        borderRadius: 10,
        borderWidth: StyleSheet.hairlineWidth,
        alignItems: 'center',
        justifyContent: 'center',
    },
    coverDisc: {
        width: 24,
        height: 24,
        borderRadius: 12,
        opacity: 0.9,
    },
    flex: {
        flex: 1,
        minWidth: 0,
        gap: 4,
    },
    cardTitle: {
        fontSize: 12,
        fontWeight: '700',
    },
    cardSubtitle: {
        fontSize: 9,
    },
    button: {
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 5,
        marginTop: 2,
    },
    buttonText: {
        fontSize: 9,
        fontWeight: '800',
    },
    modal: {
        width: 128,
        padding: space.sm,
        gap: 4,
        alignSelf: 'flex-start',
    },
    modalDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    modalTitle: {
        fontSize: 10,
        fontWeight: '800',
    },
    modalBody: {
        fontSize: 8,
        lineHeight: 11,
    },
    modalActions: {
        flexDirection: 'row',
        gap: 4,
        marginTop: 2,
    },
    modalButton: {
        flex: 1,
        borderWidth: StyleSheet.hairlineWidth,
        paddingVertical: 3,
        alignItems: 'center',
    },
    modalButtonText: {
        fontSize: 7,
        fontWeight: '700',
    },
    player: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        padding: space.sm,
        minHeight: 58,
    },
    playerCover: {
        width: 34,
        height: 34,
        borderRadius: 8,
    },
    playerTitle: {
        fontSize: 10,
        fontWeight: '700',
    },
    playerArtist: {
        fontSize: 8,
    },
    progressTrack: {
        height: 3,
        borderRadius: 2,
        marginTop: 3,
        overflow: 'hidden',
    },
    progressFill: {
        width: '46%',
        height: 3,
    },
    playerPlay: {
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },
    playerPlayText: {
        fontSize: 9,
        fontWeight: '800',
    },
    playerControl: {
        width: 12,
        height: 12,
        borderRadius: 6,
        opacity: 0.65,
    },
});
