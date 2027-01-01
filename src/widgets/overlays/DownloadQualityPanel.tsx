/**
 * Panneau « Choisir la qualité » avant un téléchargement de morceau.
 *
 * Le protocole des plugins n'expose pas de liste de qualités : on interroge
 * réellement getMediaSource pour chaque palier (low/standard/high/super) et on ne
 * propose que les qualités qui renvoient un flux téléchargeable. Si une seule
 * qualité (ou aucune) répond, on le dit clairement et on télécharge le flux
 * par défaut, sans inventer de choix.
 */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { definePanel, showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { MediaCover } from '@/components/ui/MediaCover';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import {
    download,
    probeDownloadQualities,
    type EnqueueDownloadOptions,
} from '@/core/download';
import { mediaMeta } from '@/core/mediaMeta';
import { usePlugin } from '@/core/plugin';
import { space } from '@/design';
import { useT } from '@/i18n';
import { withTimeout } from '@/infra/timer';
import { firstNonBlank } from '@/utils/text';

import type { OverlayProps } from '@/components/overlay';
import type { MusicItem, QualityKey } from '@/types';

/** Budget de la sonde : au-delà on considère qu'aucune qualité n'est confirmée */
const PROBE_TIMEOUT_MS = 8000;

/** Ordre d'affichage des qualités (du plus léger au plus lourd) */
const QUALITY_ORDER: readonly QualityKey[] = [
    'low',
    'standard',
    'high',
    'super',
];

interface DownloadQualityInput {
    item: MusicItem;
}

type ProbePhase = 'checking' | 'ready';

function DownloadQualityPanelView({
    payload,
    close,
}: OverlayProps<DownloadQualityInput, void>) {
    const t = useT();
    const { item } = payload;
    const plugin = usePlugin(item.platform);
    const [phase, setPhase] = useState<ProbePhase>('checking');
    const [qualities, setQualities] = useState<readonly QualityKey[]>([]);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const hasSourceMethod =
        plugin?.supportedMethods.has('getMediaSource') ?? false;

    useEffect(() => {
        if (!plugin || !hasSourceMethod) {
            setQualities([]);
            setPhase('ready');
            return;
        }
        let cancelled = false;
        withTimeout(probeDownloadQualities(plugin, item), PROBE_TIMEOUT_MS)
            .then(found => {
                if (!cancelled && mounted.current) {
                    setQualities(found);
                }
            })
            .catch(() => {
                // 超时 / 插件异常：按「pas de qualité confirmée」处理，
                // 仍允许 tenter le flux par défaut sans prétendre à un choix
                if (!cancelled && mounted.current) {
                    setQualities([]);
                }
            })
            .finally(() => {
                if (!cancelled && mounted.current) {
                    setPhase('ready');
                }
            });
        return () => {
            cancelled = true;
        };
    }, [plugin, hasSourceMethod, item]);

    const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
    const artist = firstNonBlank(item.artist) ?? t('media.unknownArtist');
    const unavailable = !plugin || !hasSourceMethod;
    const multiple = qualities.length > 1;
    const orderedQualities = QUALITY_ORDER.filter(q => qualities.includes(q));

    const enqueue = (quality?: QualityKey) => {
        const ref = { platform: item.platform, id: item.id };
        if (mediaMeta.hasLocalFile(ref)) {
            showToast(t('feedback.download.alreadyDownloaded'), {
                type: 'info',
            });
            close();
            return;
        }
        if (download.getRecord(ref)) {
            showToast(t('feedback.download.inQueue'), { type: 'info' });
            close();
            return;
        }
        const options: EnqueueDownloadOptions | undefined = quality
            ? { quality }
            : undefined;
        if (download.enqueue([item], options) === 0) {
            showToast(t('feedback.operationFailed'), { type: 'error' });
            return;
        }
        showToast(t('feedback.download.addedToQueue'), { type: 'success' });
        close();
    };

    return (
        <View style={styles.root}>
            <Text size="xl" weight="bold" lineHeight="tight">
                {t('downloadQualityPanel.title')}
            </Text>
            <View style={styles.song}>
                <MediaCover
                    source={firstNonBlank(item.artwork)}
                    fallbackIcon="disc-3"
                    size={48}
                />
                <View style={styles.songText}>
                    <Text size="md" weight="bold" numberOfLines={1}>
                        {title}
                    </Text>
                    <Text size="sm" color="textSecondary" numberOfLines={1}>
                        {artist}
                    </Text>
                </View>
            </View>

            {phase === 'checking' ? (
                <View
                    style={styles.checking}
                    accessibilityRole="progressbar"
                    accessibilityLabel={t('downloadQualityPanel.checking')}
                >
                    <Spinner size="sm" color="textSecondary" />
                    <Text color="textSecondary" style={styles.flex}>
                        {t('downloadQualityPanel.checking')}
                    </Text>
                </View>
            ) : unavailable ? (
                <>
                    <Text color="textSecondary" style={styles.message}>
                        {t('downloadQualityPanel.unavailable')}
                    </Text>
                    <View style={styles.actions}>
                        <Button
                            variant="filled"
                            tone="neutral"
                            style={styles.flex}
                            onPress={() => close()}
                        >
                            {t('common.close')}
                        </Button>
                    </View>
                </>
            ) : multiple ? (
                <>
                    <Text color="textSecondary" style={styles.message}>
                        {t('downloadQualityPanel.chooseHint', { title })}
                    </Text>
                    <View style={styles.choices}>
                        {orderedQualities.map(quality => (
                            <Button
                                key={quality}
                                variant="outline"
                                tone="neutral"
                                icon="audio-lines"
                                onPress={() => enqueue(quality)}
                            >
                                {t(`media.quality.${quality}`)}
                            </Button>
                        ))}
                    </View>
                    <View style={styles.actions}>
                        <Button
                            variant="ghost"
                            tone="neutral"
                            style={styles.flex}
                            onPress={() => close()}
                        >
                            {t('common.cancel')}
                        </Button>
                    </View>
                </>
            ) : (
                <>
                    <Text color="textSecondary" style={styles.message}>
                        {t('downloadQualityPanel.defaultNote')}
                    </Text>
                    <View style={styles.actions}>
                        <Button
                            variant="filled"
                            tone="neutral"
                            style={styles.flex}
                            onPress={() => close()}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            variant="filled"
                            tone="primary"
                            icon="download"
                            style={styles.flex}
                            onPress={() => enqueue(qualities[0])}
                        >
                            {t('downloadQualityPanel.defaultButton')}
                        </Button>
                    </View>
                </>
            )}
        </View>
    );
}

/** Ouvre le panneau de choix de qualité pour un morceau */
export const showDownloadQualityPanel = definePanel<DownloadQualityInput, void>(
    DownloadQualityPanelView,
);

const styles = StyleSheet.create({
    root: {
        paddingHorizontal: space.lg,
    },
    flex: {
        flex: 1,
        minWidth: 0,
    },
    song: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        marginTop: space.md,
    },
    songText: {
        flex: 1,
        minWidth: 0,
    },
    checking: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        marginTop: space.lg,
        minHeight: 44,
    },
    message: {
        marginTop: space.md,
    },
    choices: {
        marginTop: space.md,
        gap: space.sm,
    },
    actions: {
        flexDirection: 'row',
        gap: space.md,
        marginTop: space.lg,
    },
});
