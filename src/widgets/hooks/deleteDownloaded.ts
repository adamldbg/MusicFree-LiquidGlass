/**
 * Suppression réelle d'un ou plusieurs téléchargements terminés, avec
 * confirmation, contrôle du droit d'écriture et compte rendu fidèle.
 *
 * Le fichier appartient à localMusic : on supprime via deleteFilesAt, dont la
 * diffusion « fichiers supprimés » retire automatiquement l'entrée de la
 * bibliothèque des téléchargements et l'ancre de lecture hors ligne.
 */
import { showToast } from '@/components/overlay';
import { localMusic } from '@/core/localMusic';
import { t } from '@/i18n';
import { showConfirmDialog } from '@/widgets/overlays/ConfirmDialog';

import type { DownloadedEntry } from '@/core/download';

export interface DeleteDownloadedCopy {
    title: string;
    message: string;
    confirmText?: string;
}

/**
 * Demande l'autorisation d'écriture si nécessaire ; guide vers les réglages
 * système en cas de refus définitif. Retourne false si l'utilisateur n'a pas
 * obtenu l'autorisation (aucun fichier n'est touché).
 */
async function ensureWriteAccess(): Promise<boolean> {
    try {
        const perm = await localMusic.requestFileWriteAccess();
        if (perm === 'granted') {
            return true;
        }
        if (perm === 'blocked') {
            const go = await showConfirmDialog({
                title: t('musicItemOptionsPanel.writePermission.title'),
                message: t('musicItemOptionsPanel.writePermission.message'),
                confirmText: t(
                    'musicItemOptionsPanel.writePermission.openSettings',
                ),
            });
            if (go) {
                await localMusic.openPermissionSettings().catch(() => {});
            }
        } else {
            showToast(t('musicItemOptionsPanel.writePermission.denied'), {
                type: 'info',
            });
        }
    } catch {
        showToast(t('musicItemOptionsPanel.writePermission.denied'), {
            type: 'info',
        });
    }
    return false;
}

/**
 * Confirme puis supprime les fichiers locaux des entrées fournies.
 * Retourne true si au moins un fichier a été supprimé.
 */
export async function deleteDownloadedWithConfirmation(
    entries: readonly DownloadedEntry[],
    copy: DeleteDownloadedCopy,
): Promise<boolean> {
    if (entries.length === 0) {
        return false;
    }
    const ok = await showConfirmDialog({
        title: copy.title,
        message: copy.message,
        confirmText: copy.confirmText ?? t('common.delete'),
        danger: true,
    }).catch(() => false);
    if (!ok) {
        return false;
    }
    if (!(await ensureWriteAccess())) {
        return false;
    }
    try {
        const report = await localMusic.deleteFilesAt(
            entries.map(entry => entry.file.path),
        );
        if (report.deleted > 0 && report.failed === 0) {
            showToast(
                t('downloadManager.deleteDone', {
                    count: report.deleted,
                }),
                { type: 'success' },
            );
            return true;
        }
        if (report.deleted > 0) {
            showToast(
                t('downloadManager.deletePartial', {
                    deleted: report.deleted,
                    failed: report.failed,
                }),
                { type: 'info' },
            );
            return true;
        }
        const code = report.failures[0]?.code ?? 'unknown';
        showToast(t(`musicItemOptionsPanel.deleteFailed.${code}`), {
            type: 'error',
        });
    } catch {
        showToast(t('musicItemOptionsPanel.deleteFailed.unknown'), {
            type: 'error',
        });
    }
    return false;
}
