import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    cancelAnimation,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withSpring,
    withTiming,
} from 'react-native-reanimated';

import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { accounts, useAccounts } from '@/core/accounts';
import { radius, space, useColors, useGlassTokens } from '@/design';
import { useContentColumn } from '@/hooks/useContentColumn';
import { useMotionBudget } from '@/hooks/useMotionBudget';
import { useT } from '@/i18n';
import { SpotifySetupCard } from '@/widgets/accounts/SpotifySetupCard';

import type { IconName } from '@/components/ui/icons.generated';
import type { ComponentRef } from 'react';

interface Point {
    icon: IconName;
    titleKey:
        | 'welcome.points.library.title'
        | 'welcome.points.dj.title'
        | 'welcome.points.privacy.title';
    descKey:
        | 'welcome.points.library.desc'
        | 'welcome.points.dj.desc'
        | 'welcome.points.privacy.desc';
}

const POINTS: readonly Point[] = [
    {
        icon: 'list-music',
        titleKey: 'welcome.points.library.title',
        descKey: 'welcome.points.library.desc',
    },
    {
        icon: 'sparkles',
        titleKey: 'welcome.points.dj.title',
        descKey: 'welcome.points.dj.desc',
    },
    {
        icon: 'check',
        titleKey: 'welcome.points.privacy.title',
        descKey: 'welcome.points.privacy.desc',
    },
];

/** Logo Adtify animé : marque orange, ondes et barres d'égaliseur. */
function AnimatedLogo() {
    const colors = useColors();
    const tokens = useGlassTokens();
    const budget = useMotionBudget();
    const intro = useSharedValue(0);
    const pulse = useSharedValue(0);
    const wave = useSharedValue(0);

    useEffect(() => {
        if (budget.transitions) {
            intro.value = withSpring(1, { damping: 12, stiffness: 140 });
        } else {
            intro.value = 1;
        }
    }, [budget.transitions, intro]);

    useEffect(() => {
        if (!budget.continuous) {
            pulse.value = 0;
            wave.value = 0;
            return;
        }
        pulse.value = withRepeat(
            withSequence(
                withTiming(1, {
                    duration: 1600,
                    easing: Easing.inOut(Easing.ease),
                }),
                withTiming(0, {
                    duration: 1600,
                    easing: Easing.inOut(Easing.ease),
                }),
            ),
            -1,
            false,
        );
        wave.value = withRepeat(
            withTiming(1, { duration: 2800, easing: Easing.linear }),
            -1,
            false,
        );
        return () => {
            cancelAnimation(pulse);
            cancelAnimation(wave);
        };
    }, [budget.continuous, pulse, wave]);

    const markStyle = useAnimatedStyle(() => ({
        opacity: intro.value,
        transform: [{ scale: 0.7 + intro.value * 0.3 + pulse.value * 0.035 }],
    }));
    const ringStyle = useAnimatedStyle(() => ({
        opacity: intro.value * (0.35 - pulse.value * 0.2),
        transform: [{ scale: 1 + pulse.value * 0.35 }],
    }));
    const barsStyle = useAnimatedStyle(() => ({
        opacity: intro.value,
        transform: [{ rotate: `${wave.value * 360}deg` }],
    }));

    return (
        <View style={styles.logoWrap} accessibilityElementsHidden>
            <Animated.View
                style={[
                    styles.logoRing,
                    { borderColor: colors.primary },
                    ringStyle,
                ]}
            />
            <Animated.View
                style={[
                    styles.logoMark,
                    {
                        backgroundColor: colors.primary,
                        shadowColor: tokens.glow || colors.primary,
                    },
                    markStyle,
                ]}
            >
                <Icon name="audio-lines" size={38} color="onPrimary" />
            </Animated.View>
            <Animated.View style={[styles.logoOrbit, barsStyle]}>
                <View
                    style={[
                        styles.orbitDot,
                        { backgroundColor: colors.primary },
                    ]}
                />
            </Animated.View>
        </View>
    );
}

/** Écran de bienvenue : 3 points courts, comptes réels ou continuer sans compte. */
export default function WelcomeScreen() {
    const t = useT();
    const colors = useColors();
    const navigation = useNavigation();
    const state = useAccounts();
    const column = useContentColumn('reading');
    const [notice, setNotice] = useState<'spotify' | 'deezer' | null>(null);
    const [configOpen, setConfigOpen] = useState(false);
    const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

    const finish = useCallback(() => {
        accounts.completeOnboarding();
        navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
    }, [navigation]);

    const startSpotify = async () => {
        if (!state.spotifyConfigured) {
            setNotice('spotify');
            setConfigOpen(false);
            return;
        }
        try {
            await accounts.startSpotifyLogin();
        } catch (error) {
            showToast(
                error instanceof Error
                    ? error.message
                    : t('accounts.spotify.connectFailed'),
                { type: 'error' },
            );
        }
    };

    const openConfig = () => {
        setConfigOpen(true);
        setNotice(null);
        setTimeout(
            () => scrollRef.current?.scrollToEnd({ animated: true }),
            80,
        );
    };

    return (
        <Screen background="background">
            <ScrollView
                ref={scrollRef}
                contentContainerStyle={[
                    styles.content,
                    column,
                    { paddingBottom: space['2xl'] },
                ]}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.hero}>
                    <AnimatedLogo />
                    <Text
                        size="2xl"
                        weight="bold"
                        lineHeight="tight"
                        accessibilityRole="header"
                    >
                        {t('welcome.title')}
                    </Text>
                    <Text size="md" color="textSecondary" lineHeight="normal">
                        {t('welcome.subtitle')}
                    </Text>
                </View>

                <GlassSurface variant="panel" style={styles.points}>
                    {POINTS.map(point => (
                        <View key={point.titleKey} style={styles.point}>
                            <View
                                style={[
                                    styles.pointIcon,
                                    {
                                        backgroundColor: colors.primarySoft,
                                    },
                                ]}
                            >
                                <Icon
                                    name={point.icon}
                                    size="md"
                                    color="primary"
                                />
                            </View>
                            <View style={styles.pointText}>
                                <Text size="md" weight="bold">
                                    {t(point.titleKey)}
                                </Text>
                                <Text
                                    size="sm"
                                    color="textSecondary"
                                    lineHeight="normal"
                                >
                                    {t(point.descKey)}
                                </Text>
                            </View>
                        </View>
                    ))}
                </GlassSurface>

                <View style={styles.actions}>
                    <Button
                        size="lg"
                        icon="link"
                        onPress={() => {
                            void startSpotify();
                        }}
                        loading={state.spotifyBusy}
                    >
                        {t('welcome.spotify')}
                    </Button>
                    <Pressable
                        disabled
                        accessibilityRole="button"
                        accessibilityLabel={t('welcome.deezer')}
                        accessibilityState={{ disabled: true }}
                        style={[
                            styles.deezerDisabled,
                            {
                                borderColor: colors.border,
                                backgroundColor: colors.surfaceVariant,
                            },
                        ]}
                    >
                        <Icon name="link" size="md" color="textDisabled" />
                        <Text size="md" weight="bold" color="textDisabled">
                            {t('welcome.deezer')}
                        </Text>
                    </Pressable>
                    <Text
                        size="xs"
                        color="textSecondary"
                        lineHeight="normal"
                        style={styles.deezerNote}
                    >
                        {t('accounts.deezer.unavailableShort')}
                    </Text>
                    <Pressable
                        onPress={finish}
                        accessibilityRole="button"
                        accessibilityLabel={t('welcome.continueWithout')}
                        style={styles.skip}
                    >
                        <Text size="sm" color="textSecondary" weight="medium">
                            {t('welcome.continueWithout')}
                        </Text>
                    </Pressable>
                </View>

                {notice === 'spotify' ? (
                    <GlassSurface variant="card" style={styles.notice}>
                        <Text size="lg" weight="bold">
                            {t('welcome.notice.spotifyTitle')}
                        </Text>
                        <Text
                            size="sm"
                            color="textSecondary"
                            lineHeight="normal"
                        >
                            {t('welcome.notice.spotifyBody')}
                        </Text>
                        <Text
                            size="sm"
                            color="textSecondary"
                            lineHeight="normal"
                            selectable
                        >
                            {`${t('accounts.spotify.setup.redirectLabel')} : ${
                                state.spotifyRedirectUri
                            }`}
                        </Text>
                        <View style={styles.noticeActions}>
                            <Button
                                size="sm"
                                variant="outline"
                                tone="neutral"
                                icon="settings"
                                onPress={openConfig}
                            >
                                {t('welcome.notice.configButton')}
                            </Button>
                            <Button size="sm" onPress={finish}>
                                {t('welcome.continueWithout')}
                            </Button>
                        </View>
                    </GlassSurface>
                ) : null}

                {configOpen ? (
                    <SpotifySetupCard
                        onSaved={() => {
                            setConfigOpen(false);
                            showToast(t('welcome.notice.spotifyConfigured'), {
                                type: 'success',
                            });
                        }}
                    />
                ) : null}

                <Text
                    size="xs"
                    color="textDisabled"
                    lineHeight="normal"
                    style={styles.footer}
                >
                    {t('welcome.footer')}
                </Text>
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: space.lg,
        paddingTop: space.xl,
        gap: space.lg,
        width: '100%',
        alignSelf: 'center',
    },
    hero: {
        alignItems: 'center',
        gap: space.sm,
        paddingTop: space.md,
    },
    logoWrap: {
        width: 116,
        height: 116,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: space.sm,
    },
    logoMark: {
        width: 84,
        height: 84,
        borderRadius: radius.xl,
        alignItems: 'center',
        justifyContent: 'center',
        shadowOpacity: 0.55,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
    },
    logoRing: {
        position: 'absolute',
        width: 104,
        height: 104,
        borderRadius: radius.full,
        borderWidth: 1.5,
    },
    logoOrbit: {
        position: 'absolute',
        width: 116,
        height: 116,
    },
    orbitDot: {
        position: 'absolute',
        top: 2,
        left: 54,
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    points: {
        padding: space.lg,
        gap: space.md,
    },
    point: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space.md,
    },
    pointIcon: {
        width: 40,
        height: 40,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pointText: {
        flex: 1,
        gap: 2,
    },
    actions: {
        gap: space.sm,
    },
    deezerDisabled: {
        minHeight: 52,
        borderRadius: radius.xl,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs,
        opacity: 0.7,
    },
    deezerNote: {
        textAlign: 'center',
        paddingHorizontal: space.sm,
    },
    skip: {
        alignSelf: 'center',
        paddingVertical: space.md,
        paddingHorizontal: space.lg,
    },
    notice: {
        padding: space.lg,
        gap: space.sm,
    },
    noticeActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: space.sm,
        marginTop: space.xs,
    },
    footer: {
        textAlign: 'center',
        marginTop: space.sm,
    },
});
