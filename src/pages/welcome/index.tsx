/**
 * Écran de bienvenue et de connexion premium (v1.6.0).
 * - Fond sombre avec aurore animée et effets Liquid Glass (or, violet, magenta),
 *   logo Adtify animé à l'apparition (vagues + « a » + triangle lecture).
 * - Boutons Spotify (OAuth PKCE réel déjà en place) et Deezer (couleurs Deezer,
 *   message honnête : connexion pas encore disponible, aucune simulation).
 * - « Continuer sans compte » bien visible, jamais bloquant : l'écran n'est
 *   montré qu'avant le premier choix ; Paramètres → Comptes reste l'accès.
 * - Transition immersive après connexion Spotify réussie.
 * - Adapté téléphone / tablette / ordinateur (deux colonnes sur grand écran).
 * - Respecte le budget de mouvement (réduire les animations, appareil faible).
 */
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    Linking,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text as RNText,
    View,
    useWindowDimensions,
    type StyleProp,
    type TextStyle,
    type ViewStyle,
} from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withRepeat,
    withSequence,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import AdtifyLogo from '@/assets/branding/adtify-icon.svg';
import DeezerMark from '@/assets/branding/deezer-mark.svg';
import SpotifyMark from '@/assets/branding/spotify-mark.svg';
import { PressableScale } from '@/components/motion/PressableScale';
import { Reveal } from '@/components/motion/Reveal';
import { showToast } from '@/components/overlay';
import { Icon } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import { accounts, DeezerUnavailableError, useAccounts } from '@/core/accounts';
import { useCloud } from '@/core/cloud';
import { budgetDuration, easing, spring } from '@/design';
import { useMotionBudget } from '@/hooks/useMotionBudget';
import { useT } from '@/i18n';
import { SpotifySetupCard } from '@/widgets/accounts/SpotifySetupCard';

import type { IconName } from '@/components/ui/icons.generated';
import type { ComponentRef, ReactNode } from 'react';

/** Palette de marque (fond sombre fixe, indépendant du thème clair/sombre) */
const BRAND = {
    bg: '#08040F',
    bgTop: '#0A0514',
    violetDeep: '#5B1FCB',
    violet: '#8B2BF0',
    magenta: '#FF4FD8',
    pink: '#FF5FC8',
    spotify: '#1DB954',
    deezer: '#A238FF',
    white: '#FFFFFF',
    muted: 'rgba(255,255,255,0.68)',
    faint: 'rgba(255,255,255,0.46)',
    glass: 'rgba(255,255,255,0.055)',
    glassStrong: 'rgba(255,255,255,0.09)',
    glassBorder: 'rgba(255,255,255,0.13)',
    onAccentDark: '#0B160F',
} as const;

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

const WIDE_BREAKPOINT = 860;

/** Texte brandé : couleurs libres hors tokens du thème (écran sombre fixe) */
function BrandText({
    children,
    style,
    numberOfLines,
    selectable,
}: {
    children: ReactNode;
    style: StyleProp<TextStyle>;
    numberOfLines?: number;
    selectable?: boolean;
}) {
    return (
        <RNText
            allowFontScaling={false}
            numberOfLines={numberOfLines}
            selectable={selectable}
            style={style}
        >
            {children}
        </RNText>
    );
}

/** Aurore animée : trois halos violet / magenta qui respirent lentement */
function AuroraBackground() {
    const budget = useMotionBudget();
    const { width, height } = useWindowDimensions();
    const drift = useSharedValue(0);
    const active = budget.continuous;

    useEffect(() => {
        if (!active) {
            cancelAnimation(drift);
            drift.value = 0;
            return;
        }
        drift.value = 0;
        drift.value = withRepeat(
            withSequence(
                withTiming(1, {
                    duration: 7200,
                    easing: Easing.inOut(Easing.ease),
                }),
                withTiming(0, {
                    duration: 7200,
                    easing: Easing.inOut(Easing.ease),
                }),
            ),
            -1,
            false,
        );
        return () => cancelAnimation(drift);
    }, [active, drift]);

    const blobA = useAnimatedStyle(() => ({
        transform: [
            { translateX: drift.value * 34 },
            { translateY: drift.value * -26 },
            { scale: 1 + drift.value * 0.08 },
        ],
    }));
    const blobB = useAnimatedStyle(() => ({
        transform: [
            { translateX: drift.value * -30 },
            { translateY: drift.value * 28 },
            { scale: 1.04 - drift.value * 0.06 },
        ],
    }));
    const blobC = useAnimatedStyle(() => ({
        opacity: 0.5 + drift.value * 0.2,
        transform: [{ scale: 0.96 + drift.value * 0.1 }],
    }));

    const big = Math.max(width, height);

    return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <LinearGradient
                colors={[BRAND.bgTop, BRAND.bg, '#05020A']}
                locations={[0, 0.55, 1]}
                style={StyleSheet.absoluteFill}
            />
            <Animated.View
                style={[
                    styles.blob,
                    {
                        width: big * 0.86,
                        height: big * 0.86,
                        borderRadius: big * 0.43,
                        top: -big * 0.34,
                        left: -big * 0.24,
                    },
                    blobA,
                ]}
            >
                <LinearGradient
                    colors={[
                        'rgba(139,43,240,0.52)',
                        'rgba(91,31,203,0.16)',
                        'rgba(91,31,203,0)',
                    ]}
                    start={{ x: 0.25, y: 0.2 }}
                    end={{ x: 0.85, y: 0.9 }}
                    style={styles.blobFill}
                />
            </Animated.View>
            <Animated.View
                style={[
                    styles.blob,
                    {
                        width: big * 0.72,
                        height: big * 0.72,
                        borderRadius: big * 0.36,
                        bottom: -big * 0.3,
                        right: -big * 0.22,
                    },
                    blobB,
                ]}
            >
                <LinearGradient
                    colors={[
                        'rgba(255,79,216,0.34)',
                        'rgba(139,43,240,0.16)',
                        'rgba(139,43,240,0)',
                    ]}
                    start={{ x: 0.7, y: 0.1 }}
                    end={{ x: 0.2, y: 0.9 }}
                    style={styles.blobFill}
                />
            </Animated.View>
            <Animated.View
                style={[
                    styles.blob,
                    {
                        width: big * 0.46,
                        height: big * 0.46,
                        borderRadius: big * 0.23,
                        top: height * 0.3,
                        left: width * 0.34,
                    },
                    blobC,
                ]}
            >
                <LinearGradient
                    colors={[
                        'rgba(91,31,203,0.22)',
                        'rgba(255,95,200,0.08)',
                        'rgba(255,95,200,0)',
                    ]}
                    style={styles.blobFill}
                />
            </Animated.View>
            {/* Voile de verre : assombrit le bas pour la lisibilité */}
            <LinearGradient
                colors={['rgba(5,2,10,0)', 'rgba(5,2,10,0.55)']}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
            />
        </View>
    );
}

/** Logo Adtify : apparition ressort, halo, anneau qui respire, flottement doux */
function AdtifyMark({ size }: { size: number }) {
    const budget = useMotionBudget();
    const enter = useSharedValue(budget.transitions ? 0 : 1);
    const pulse = useSharedValue(0);
    const float = useSharedValue(0);

    useEffect(() => {
        if (!budget.transitions) {
            enter.value = 1;
            return;
        }
        enter.value = withSpring(1, {
            ...spring.snap,
            duration: budgetDuration(620, budget, 260),
        });
        return () => cancelAnimation(enter);
    }, [budget, enter]);

    useEffect(() => {
        if (!budget.continuous) {
            cancelAnimation(pulse);
            cancelAnimation(float);
            pulse.value = 0;
            float.value = 0;
            return;
        }
        pulse.value = withRepeat(
            withSequence(
                withTiming(1, {
                    duration: 1900,
                    easing: Easing.out(Easing.quad),
                }),
                withTiming(0, { duration: 0 }),
            ),
            -1,
            false,
        );
        float.value = withRepeat(
            withSequence(
                withTiming(1, {
                    duration: 2600,
                    easing: Easing.inOut(Easing.ease),
                }),
                withTiming(0, {
                    duration: 2600,
                    easing: Easing.inOut(Easing.ease),
                }),
            ),
            -1,
            false,
        );
        return () => {
            cancelAnimation(pulse);
            cancelAnimation(float);
        };
    }, [budget.continuous, pulse, float]);

    const markStyle = useAnimatedStyle(() => ({
        opacity: enter.value,
        transform: [
            { translateY: -5 * float.value },
            { scale: (0.86 + 0.14 * enter.value) * (1 + 0.012 * float.value) },
        ],
    }));
    const glowStyle = useAnimatedStyle(() => ({
        opacity: 0.34 * enter.value + 0.16 * pulse.value,
        transform: [{ scale: 0.94 + 0.1 * pulse.value }],
    }));
    const ringStyle = useAnimatedStyle(() => ({
        opacity: (1 - pulse.value) * 0.5 * enter.value,
        transform: [{ scale: 0.92 + pulse.value * 0.38 }],
    }));

    const halo = size * 1.34;
    return (
        <View
            style={{ width: halo, height: halo }}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            <Animated.View
                pointerEvents="none"
                style={[
                    styles.logoGlow,
                    {
                        width: halo,
                        height: halo,
                        borderRadius: halo / 2,
                    },
                    glowStyle,
                ]}
            >
                <LinearGradient
                    colors={[
                        'rgba(139,43,240,0.75)',
                        'rgba(255,79,216,0.28)',
                        'rgba(255,79,216,0)',
                    ]}
                    style={styles.blobFill}
                />
            </Animated.View>
            <Animated.View
                pointerEvents="none"
                style={[
                    styles.logoRing,
                    {
                        width: halo * 0.84,
                        height: halo * 0.84,
                        borderRadius: halo * 0.42,
                        marginLeft: halo * 0.08,
                        marginTop: halo * 0.08,
                    },
                    ringStyle,
                ]}
            />
            <Animated.View
                style={[
                    styles.logoCenter,
                    { width: halo, height: halo },
                    markStyle,
                ]}
            >
                <AdtifyLogo width={size} height={size} />
            </Animated.View>
        </View>
    );
}

/** Bouton de connexion brandé : pression ressort, lueur au survol web */
function BrandButton({
    label,
    icon,
    backgroundColor,
    borderColor,
    textColor,
    glowColor,
    loading = false,
    onPress,
    accessibilityLabel,
}: {
    label: string;
    icon: ReactNode;
    backgroundColor: string;
    borderColor: string;
    textColor: string;
    glowColor: string;
    loading?: boolean;
    onPress: () => void;
    accessibilityLabel?: string;
}) {
    return (
        <PressableScale
            onPress={onPress}
            disabled={loading}
            pressedScale={0.975}
            style={[
                styles.brandButton,
                {
                    backgroundColor,
                    borderColor,
                    shadowColor: glowColor,
                },
            ]}
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityState={{ disabled: loading }}
        >
            <View style={styles.brandButtonIcon}>
                {loading ? <Spinner size="sm" color={textColor} /> : icon}
            </View>
            <BrandText
                style={[styles.brandButtonLabel, { color: textColor }]}
                numberOfLines={1}
            >
                {label}
            </BrandText>
        </PressableScale>
    );
}

/** Panneau de verre sombre (style Liquid Glass) */
function GlassPanel({
    children,
    style,
}: {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
}) {
    return (
        <View style={[styles.glassPanel, style]}>
            <LinearGradient
                colors={['rgba(255,255,255,0.10)', 'rgba(255,255,255,0.028)']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
            />
            <View pointerEvents="none" style={styles.glassTopEdge} />
            {children}
        </View>
    );
}

/** Transition immersive après une connexion Spotify réussie */
function ConnectionSuccessOverlay({
    name,
    onDone,
}: {
    name: string;
    onDone: () => void;
}) {
    const t = useT();
    const budget = useMotionBudget();
    const enter = useSharedValue(budget.micro ? 0 : 1);
    const burst = useSharedValue(budget.micro ? 0 : 1);
    const logoIn = useSharedValue(budget.transitions ? 0 : 1);

    useEffect(() => {
        if (budget.transitions) {
            enter.value = withTiming(1, {
                duration: budgetDuration(240, budget, 100),
                easing: easing.out,
            });
            logoIn.value = withDelay(
                60,
                withSpring(1, {
                    ...spring.snap,
                    duration: budgetDuration(520, budget, 220),
                }),
            );
        } else {
            enter.value = 1;
            logoIn.value = 1;
        }
        if (budget.micro) {
            burst.value = withDelay(
                140,
                withTiming(1, {
                    duration: budgetDuration(760, budget, 220),
                    easing: easing.out,
                }),
            );
        }
        const timer = setTimeout(onDone, budget.transitions ? 1350 : 450);
        return () => {
            clearTimeout(timer);
            cancelAnimation(enter);
            cancelAnimation(burst);
            cancelAnimation(logoIn);
        };
    }, [budget, enter, burst, logoIn, onDone]);

    const overlayStyle = useAnimatedStyle(() => ({ opacity: enter.value }));
    const logoStyle = useAnimatedStyle(() => ({
        opacity: logoIn.value,
        transform: [{ scale: 0.82 + logoIn.value * 0.18 }],
    }));
    const ringAStyle = useAnimatedStyle(() => ({
        opacity: (1 - burst.value) * 0.85,
        transform: [{ scale: 0.7 + burst.value * 1.05 }],
    }));
    const ringBStyle = useAnimatedStyle(() => ({
        opacity: (1 - burst.value) * 0.5,
        transform: [{ scale: 0.55 + burst.value * 1.45 }],
    }));
    const badgeStyle = useAnimatedStyle(() => ({
        opacity: logoIn.value,
        transform: [{ scale: 0.5 + logoIn.value * 0.5 }],
    }));

    return (
        <Animated.View
            style={[StyleSheet.absoluteFill, styles.successRoot, overlayStyle]}
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${t('welcome.connectingTitle')} — ${t(
                'welcome.connectingSubtitle',
                { name },
            )}`}
        >
            <View style={styles.successCenter}>
                <View style={styles.successMarkWrap}>
                    <Animated.View
                        pointerEvents="none"
                        style={[styles.successRing, ringAStyle]}
                    />
                    <Animated.View
                        pointerEvents="none"
                        style={[styles.successRing, ringBStyle]}
                    />
                    <Animated.View style={logoStyle}>
                        <AdtifyLogo width={112} height={112} />
                    </Animated.View>
                    <Animated.View style={[styles.successBadge, badgeStyle]}>
                        <Icon name="check" size="md" color="onPrimary" />
                    </Animated.View>
                </View>
                <BrandText style={styles.successTitle}>
                    {t('welcome.connectingTitle')}
                </BrandText>
                <BrandText style={styles.successSubtitle}>
                    {t('welcome.connectingSubtitle', { name })}
                </BrandText>
            </View>
        </Animated.View>
    );
}

/** Écran de bienvenue premium. */
export default function WelcomeScreen() {
    const t = useT();
    const navigation = useNavigation();
    const state = useAccounts();
    const cloud = useCloud();
    const { width } = useWindowDimensions();
    const wide = width >= WIDE_BREAKPOINT;
    const [notice, setNotice] = useState<'spotify' | 'deezer' | null>(null);
    const [configOpen, setConfigOpen] = useState(false);
    const [success, setSuccess] = useState(false);
    const finishedRef = useRef(false);
    const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

    const finish = useCallback(() => {
        if (finishedRef.current) {
            return;
        }
        finishedRef.current = true;
        accounts.completeOnboarding();
        navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
    }, [navigation]);

    // Retour OAuth réussi (ou compte déjà connecté) : transition immersive puis accueil.
    useEffect(() => {
        if (state.spotifyConnected && !finishedRef.current) {
            setSuccess(true);
        }
    }, [state.spotifyConnected]);

    // Erreur de connexion claire (identifiant absent, refus, state expiré…).
    useEffect(() => {
        if (state.spotifyLastError && !success) {
            showToast(state.spotifyLastError, { type: 'error' });
        }
    }, [state.spotifyLastError, success]);

    const scrollToEnd = useCallback(() => {
        setTimeout(
            () => scrollRef.current?.scrollToEnd({ animated: true }),
            90,
        );
    }, []);

    const startSpotify = useCallback(async () => {
        if (state.spotifyBusy) {
            return;
        }
        if (!state.spotifyConfigured) {
            setNotice('spotify');
            setConfigOpen(false);
            return;
        }
        setNotice(null);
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
    }, [state.spotifyBusy, state.spotifyConfigured, t]);

    const startDeezer = useCallback(async () => {
        setNotice('deezer');
        setConfigOpen(false);
        try {
            // Toujours indisponible aujourd'hui : lève une erreur honnête,
            // aucune simulation. S'activera quand un connecteur réel existera.
            await accounts.startDeezerLogin();
        } catch (error) {
            if (!(error instanceof DeezerUnavailableError)) {
                showToast(
                    error instanceof Error
                        ? error.message
                        : t('feedback.operationFailed'),
                    { type: 'error' },
                );
            }
        }
    }, [t]);

    const openConfig = useCallback(() => {
        setConfigOpen(true);
        setNotice('spotify');
        scrollToEnd();
    }, [scrollToEnd]);

    const openAccount = useCallback(() => {
        navigation.navigate('Account');
    }, [navigation]);

    const openDeezerPortal = useCallback(() => {
        Linking.openURL(state.deezer.dashboardUrl).catch(() => {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        });
    }, [state.deezer.dashboardUrl, t]);

    const logoSize = wide ? 156 : 118;

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" />
            <AuroraBackground />
            <SafeAreaView
                style={styles.safe}
                edges={['top', 'bottom', 'left', 'right']}
            >
                <ScrollView
                    ref={scrollRef}
                    contentContainerStyle={[
                        styles.content,
                        wide && styles.contentWide,
                    ]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={[styles.hero, wide && styles.heroWide]}>
                        <Reveal delay={0} duration={360}>
                            <AdtifyMark size={logoSize} />
                        </Reveal>
                        <Reveal
                            delay={90}
                            style={[
                                styles.heroText,
                                wide && styles.heroTextWide,
                            ]}
                        >
                            <BrandText
                                style={[styles.title, wide && styles.titleWide]}
                            >
                                {t('welcome.title')}
                            </BrandText>
                            <BrandText
                                style={[
                                    styles.tagline,
                                    wide && styles.taglineWide,
                                ]}
                            >
                                {t('welcome.tagline')}
                            </BrandText>
                            <BrandText
                                style={[
                                    styles.subtitle,
                                    wide && styles.subtitleWide,
                                ]}
                            >
                                {t('welcome.subtitle')}
                            </BrandText>
                        </Reveal>
                        <View style={styles.points}>
                            {POINTS.map((point, index) => (
                                <Reveal
                                    key={point.titleKey}
                                    delay={150 + index * 55}
                                    style={styles.pointReveal}
                                >
                                    <View
                                        style={styles.pointChip}
                                        accessible
                                        accessibilityLabel={`${t(
                                            point.titleKey,
                                        )} — ${t(point.descKey)}`}
                                    >
                                        <View style={styles.pointIcon}>
                                            <Icon
                                                name={point.icon}
                                                size="xs"
                                                color={BRAND.pink}
                                            />
                                        </View>
                                        <BrandText
                                            style={styles.pointLabel}
                                            numberOfLines={2}
                                        >
                                            {t(point.titleKey)}
                                        </BrandText>
                                    </View>
                                </Reveal>
                            ))}
                        </View>
                    </View>

                    <Reveal
                        delay={170}
                        style={[styles.panelWrap, wide && styles.panelWrapWide]}
                    >
                        <GlassPanel style={styles.panel}>
                            <BrandText style={styles.panelTitle}>
                                {t('welcome.actionsTitle')}
                            </BrandText>
                            <BrandText style={styles.panelSubtitle}>
                                {t('welcome.actionsSubtitle')}
                            </BrandText>

                            <View style={styles.actions}>
                                <BrandButton
                                    label={
                                        cloud.user
                                            ? t('welcome.accountConnected', {
                                                  name:
                                                      cloud.user.displayName ||
                                                      cloud.user.email,
                                              })
                                            : t('welcome.accountButton')
                                    }
                                    icon={
                                        <Icon
                                            name="user-round"
                                            size="md"
                                            color={BRAND.white}
                                        />
                                    }
                                    backgroundColor="#181818"
                                    borderColor="rgba(250,99,38,0.75)"
                                    textColor={BRAND.white}
                                    glowColor="#fa6326"
                                    accessibilityLabel={t(
                                        'welcome.accountButton',
                                    )}
                                    onPress={openAccount}
                                />
                                {!cloud.configured ? (
                                    <BrandText style={styles.accountNote}>
                                        {t('welcome.accountLocalNote')}
                                    </BrandText>
                                ) : null}
                                <BrandButton
                                    label={
                                        state.spotifyBusy
                                            ? t('welcome.spotifyBusy')
                                            : t('welcome.spotify')
                                    }
                                    icon={
                                        <SpotifyMark width={26} height={26} />
                                    }
                                    backgroundColor="#111413"
                                    borderColor="rgba(29,185,84,0.72)"
                                    textColor={BRAND.white}
                                    glowColor={BRAND.spotify}
                                    loading={state.spotifyBusy}
                                    accessibilityLabel={t('welcome.spotify')}
                                    onPress={() => {
                                        void startSpotify();
                                    }}
                                />
                                <BrandButton
                                    label={t('welcome.deezer')}
                                    icon={<DeezerMark width={26} height={26} />}
                                    backgroundColor={BRAND.deezer}
                                    borderColor="rgba(255,255,255,0.22)"
                                    textColor={BRAND.white}
                                    glowColor={BRAND.deezer}
                                    accessibilityLabel={t('welcome.deezer')}
                                    onPress={() => {
                                        void startDeezer();
                                    }}
                                />
                            </View>

                            {notice === 'deezer' ? (
                                <Reveal
                                    delay={0}
                                    distance={8}
                                    style={styles.noticeWrap}
                                >
                                    <View
                                        style={styles.notice}
                                        accessibilityLiveRegion="polite"
                                    >
                                        <View style={styles.noticeHeader}>
                                            <View style={styles.noticeBadge}>
                                                <Icon
                                                    name="info"
                                                    size="sm"
                                                    color={BRAND.pink}
                                                />
                                            </View>
                                            <BrandText
                                                style={styles.noticeTitle}
                                            >
                                                {t(
                                                    'welcome.deezerNotice.title',
                                                )}
                                            </BrandText>
                                        </View>
                                        <BrandText style={styles.noticeBody}>
                                            {t('welcome.deezerNotice.body')}
                                        </BrandText>
                                        <View style={styles.noticeActions}>
                                            <PressableScale
                                                onPress={openDeezerPortal}
                                                style={styles.ghostChip}
                                                accessibilityLabel={t(
                                                    'welcome.deezerNotice.portal',
                                                )}
                                            >
                                                <Icon
                                                    name="external-link"
                                                    size="xs"
                                                    color={BRAND.white}
                                                />
                                                <BrandText
                                                    style={
                                                        styles.ghostChipLabel
                                                    }
                                                >
                                                    {t(
                                                        'welcome.deezerNotice.portal',
                                                    )}
                                                </BrandText>
                                            </PressableScale>
                                            <PressableScale
                                                onPress={() => setNotice(null)}
                                                style={styles.ghostChip}
                                                accessibilityLabel={t(
                                                    'welcome.deezerNotice.close',
                                                )}
                                            >
                                                <BrandText
                                                    style={
                                                        styles.ghostChipLabel
                                                    }
                                                >
                                                    {t(
                                                        'welcome.deezerNotice.close',
                                                    )}
                                                </BrandText>
                                            </PressableScale>
                                        </View>
                                    </View>
                                </Reveal>
                            ) : null}

                            {notice === 'spotify' ? (
                                <Reveal
                                    delay={0}
                                    distance={8}
                                    style={styles.noticeWrap}
                                >
                                    <View style={styles.notice}>
                                        <View style={styles.noticeHeader}>
                                            <View style={styles.noticeBadge}>
                                                <Icon
                                                    name="settings"
                                                    size="sm"
                                                    color={BRAND.pink}
                                                />
                                            </View>
                                            <BrandText
                                                style={styles.noticeTitle}
                                            >
                                                {t(
                                                    'welcome.notice.spotifyTitle',
                                                )}
                                            </BrandText>
                                        </View>
                                        <BrandText style={styles.noticeBody}>
                                            {t('welcome.notice.spotifyBody')}
                                        </BrandText>
                                        <BrandText
                                            selectable
                                            style={styles.noticeUri}
                                        >
                                            {`${t(
                                                'accounts.spotify.setup.redirectLabel',
                                            )} : ${state.spotifyRedirectUri}`}
                                        </BrandText>
                                        <View style={styles.noticeActions}>
                                            <PressableScale
                                                onPress={openConfig}
                                                style={styles.ghostChip}
                                                accessibilityLabel={t(
                                                    'welcome.notice.configButton',
                                                )}
                                            >
                                                <Icon
                                                    name="settings"
                                                    size="xs"
                                                    color={BRAND.white}
                                                />
                                                <BrandText
                                                    style={
                                                        styles.ghostChipLabel
                                                    }
                                                >
                                                    {t(
                                                        'welcome.notice.configButton',
                                                    )}
                                                </BrandText>
                                            </PressableScale>
                                        </View>
                                    </View>
                                </Reveal>
                            ) : null}

                            {configOpen ? (
                                <Reveal
                                    delay={0}
                                    distance={8}
                                    style={styles.setupWrap}
                                >
                                    <SpotifySetupCard
                                        onSaved={() => {
                                            setConfigOpen(false);
                                            showToast(
                                                t(
                                                    'welcome.notice.spotifyConfigured',
                                                ),
                                                { type: 'success' },
                                            );
                                        }}
                                    />
                                </Reveal>
                            ) : null}

                            <View style={styles.divider}>
                                <View style={styles.dividerLine} />
                                <BrandText style={styles.dividerText}>
                                    {t('welcome.or')}
                                </BrandText>
                                <View style={styles.dividerLine} />
                            </View>

                            <PressableScale
                                onPress={finish}
                                pressedScale={0.98}
                                style={styles.skipButton}
                                accessibilityLabel={t(
                                    'welcome.continueWithout',
                                )}
                            >
                                <BrandText style={styles.skipLabel}>
                                    {t('welcome.continueWithout')}
                                </BrandText>
                                <Icon
                                    name="chevron-right"
                                    size="sm"
                                    color={BRAND.white}
                                />
                            </PressableScale>
                        </GlassPanel>

                        <BrandText style={styles.footer}>
                            {t('welcome.footer')}
                        </BrandText>
                    </Reveal>
                </ScrollView>
            </SafeAreaView>
            {success ? (
                <ConnectionSuccessOverlay
                    name={
                        state.spotifyProfile?.displayName ??
                        t('accounts.spotify.connected')
                    }
                    onDone={finish}
                />
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: BRAND.bg,
    },
    safe: {
        flex: 1,
    },
    blob: {
        position: 'absolute',
        overflow: 'hidden',
    },
    blobFill: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    content: {
        flexGrow: 1,
        width: '100%',
        maxWidth: 980,
        alignSelf: 'center',
        paddingHorizontal: 20,
        paddingTop: 18,
        paddingBottom: 28,
        gap: 26,
        justifyContent: 'center',
    },
    contentWide: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 48,
        paddingHorizontal: 40,
    },
    hero: {
        alignItems: 'center',
        gap: 6,
    },
    heroWide: {
        flex: 1,
        alignItems: 'flex-start',
        paddingRight: 8,
    },
    heroText: {
        alignItems: 'center',
        gap: 8,
        marginTop: -6,
        width: '100%',
    },
    heroTextWide: {
        alignItems: 'flex-start',
    },
    taglineWide: {
        textAlign: 'left',
    },
    subtitleWide: {
        textAlign: 'left',
    },
    title: {
        color: BRAND.white,
        fontSize: 30,
        lineHeight: 36,
        fontWeight: '800',
        textAlign: 'center',
        letterSpacing: -0.6,
    },
    titleWide: {
        fontSize: 40,
        lineHeight: 46,
        textAlign: 'left',
        letterSpacing: -1.1,
    },
    tagline: {
        color: BRAND.pink,
        fontSize: 16,
        lineHeight: 22,
        fontWeight: '700',
        textAlign: 'center',
        letterSpacing: 0.1,
    },
    subtitle: {
        color: BRAND.muted,
        fontSize: 14,
        lineHeight: 20,
        textAlign: 'center',
        maxWidth: 440,
    },
    points: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 8,
        marginTop: 12,
    },
    pointReveal: {
        maxWidth: '100%',
    },
    pointChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 8,
        paddingLeft: 8,
        paddingRight: 12,
        borderRadius: 999,
        backgroundColor: BRAND.glass,
        borderWidth: 1,
        borderColor: BRAND.glassBorder,
    },
    pointIcon: {
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,79,216,0.16)',
    },
    pointLabel: {
        color: 'rgba(255,255,255,0.86)',
        fontSize: 12,
        fontWeight: '600',
        flexShrink: 1,
    },
    panelWrap: {
        width: '100%',
        maxWidth: 460,
        alignSelf: 'center',
        gap: 14,
    },
    panelWrapWide: {
        width: 420,
        maxWidth: 420,
    },
    panel: {
        borderRadius: 26,
        borderWidth: 1,
        borderColor: BRAND.glassBorder,
        padding: 20,
        gap: 6,
        overflow: 'hidden',
        shadowColor: '#000000',
        shadowOpacity: 0.5,
        shadowRadius: 28,
        shadowOffset: { width: 0, height: 18 },
        elevation: 10,
    },
    glassPanel: {
        position: 'relative',
    },
    glassTopEdge: {
        position: 'absolute',
        top: 0,
        left: 24,
        right: 24,
        height: StyleSheet.hairlineWidth * 2,
        backgroundColor: 'rgba(255,255,255,0.35)',
        borderRadius: 999,
    },
    panelTitle: {
        color: BRAND.white,
        fontSize: 19,
        fontWeight: '700',
        lineHeight: 25,
        letterSpacing: -0.2,
    },
    panelSubtitle: {
        color: BRAND.muted,
        fontSize: 13,
        lineHeight: 18,
        marginBottom: 10,
    },
    actions: {
        gap: 10,
    },
    accountNote: {
        color: BRAND.muted,
        fontSize: 11.5,
        lineHeight: 16,
        textAlign: 'center',
        paddingHorizontal: 4,
    },
    brandButton: {
        minHeight: 56,
        borderRadius: 18,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 12,
        shadowOpacity: 0.28,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 4,
    },
    brandButtonIcon: {
        width: 30,
        height: 30,
        alignItems: 'center',
        justifyContent: 'center',
    },
    brandButtonLabel: {
        flex: 1,
        fontSize: 15,
        fontWeight: '700',
        letterSpacing: 0.1,
    },
    noticeWrap: {
        marginTop: 4,
    },
    notice: {
        borderRadius: 18,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        backgroundColor: 'rgba(255,255,255,0.045)',
        padding: 14,
        gap: 8,
    },
    noticeHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    noticeBadge: {
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,79,216,0.16)',
    },
    noticeTitle: {
        flex: 1,
        color: BRAND.white,
        fontSize: 14,
        fontWeight: '700',
        lineHeight: 19,
    },
    noticeBody: {
        color: BRAND.muted,
        fontSize: 12.5,
        lineHeight: 18,
    },
    noticeUri: {
        color: 'rgba(255,255,255,0.8)',
        fontSize: 12,
        lineHeight: 17,
        fontWeight: '600',
    },
    noticeActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 2,
    },
    ghostChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 999,
        backgroundColor: BRAND.glassStrong,
        borderWidth: 1,
        borderColor: BRAND.glassBorder,
    },
    ghostChipLabel: {
        color: BRAND.white,
        fontSize: 12,
        fontWeight: '600',
    },
    setupWrap: {
        marginTop: 4,
    },
    divider: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginVertical: 10,
    },
    dividerLine: {
        flex: 1,
        height: StyleSheet.hairlineWidth,
        backgroundColor: 'rgba(255,255,255,0.16)',
    },
    dividerText: {
        color: BRAND.faint,
        fontSize: 12,
        fontWeight: '600',
    },
    skipButton: {
        minHeight: 50,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
        backgroundColor: 'rgba(255,255,255,0.03)',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 16,
    },
    skipLabel: {
        color: BRAND.white,
        fontSize: 15,
        fontWeight: '700',
    },
    footer: {
        color: BRAND.faint,
        fontSize: 11.5,
        lineHeight: 16,
        textAlign: 'center',
        paddingHorizontal: 6,
    },
    logoGlow: {
        position: 'absolute',
        top: 0,
        left: 0,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    logoRing: {
        position: 'absolute',
        borderWidth: 1.5,
        borderColor: 'rgba(255,95,200,0.55)',
    },
    logoCenter: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    successRoot: {
        backgroundColor: 'rgba(8,4,15,0.96)',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 20,
    },
    successCenter: {
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 28,
    },
    successMarkWrap: {
        width: 190,
        height: 190,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    successRing: {
        position: 'absolute',
        width: 150,
        height: 150,
        borderRadius: 75,
        borderWidth: 2,
        borderColor: BRAND.pink,
    },
    successBadge: {
        position: 'absolute',
        right: 34,
        bottom: 34,
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#22C55E',
        borderWidth: 2,
        borderColor: BRAND.bg,
        elevation: 6,
    },
    successTitle: {
        color: BRAND.white,
        fontSize: 24,
        fontWeight: '800',
        letterSpacing: -0.4,
        textAlign: 'center',
    },
    successSubtitle: {
        color: BRAND.muted,
        fontSize: 14,
        lineHeight: 20,
        textAlign: 'center',
    },
});
