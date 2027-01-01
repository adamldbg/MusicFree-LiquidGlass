/**
 * Actions partagées sur les playlists locales (barre latérale, accueil) :
 * créer, ouvrir le menu modifier / supprimer avec confirmation.
 * Écritures réelles via core/playlist ; erreurs signalées par toast.
 */
import { useCallback } from 'react';

import { showToast } from '@/components/overlay';
import { LOCAL_PLAYLIST_TITLE_MAX_LENGTH, playlist } from '@/core/playlist';
import { useT } from '@/i18n';
import { navigationRef } from '@/infra/navigation';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
import { showConfirmDialog } from '@/widgets/overlays/ConfirmDialog';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';

import type { LocalPlaylist } from '@/core/playlist';

export function usePlaylistActions() {
    const t = useT();

    const createPlaylist = useCallback(() => {
        showTextPromptPanel<string>({
            title: t('home.playlists.createPlaylist'),
            placeholder: t('home.playlists.playlistName'),
            maxLength: LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
            onSubmit: async name => {
                try {
                    const id = await playlist.createLocalPlaylist({
                        title: name.trim(),
                    });
                    return { ok: true, result: id };
                } catch {
                    showToast(t('feedback.operationFailed'), {
                        type: 'error',
                    });
                    return { ok: false };
                }
            },
        });
    }, [t]);

    const openPlaylistMenu = useCallback(
        (item: LocalPlaylist) => {
            const title =
                item.kind === 'favorite'
                    ? t('media.favoritePlaylist')
                    : item.title.trim() || t('media.unknownTitle');
            const remove = () => {
                showConfirmDialog({
                    title: t('playlistDetail.delete'),
                    message: t('playlistDetail.deleteConfirm', { name: title }),
                    confirmText: t('common.delete'),
                    danger: true,
                })
                    .then(ok => {
                        if (!ok) {
                            return;
                        }
                        playlist.removeLocalPlaylists([item.id]).catch(() =>
                            showToast(t('feedback.operationFailed'), {
                                type: 'error',
                            }),
                        );
                    })
                    .catch(() => {});
            };
            showActionSheetPanel({
                title,
                items: [
                    {
                        icon: 'pencil',
                        label: t('playlistDetail.edit'),
                        onPress: () => {
                            // Charge d'abord le détail dans le store : l'écran
                            // d'édition n'affiche pas la liste tant qu'il n'est pas là
                            playlist
                                .loadLocalPlaylist(item.id)
                                .then(detail => {
                                    if (!detail) {
                                        showToast(
                                            t('feedback.operationFailed'),
                                            { type: 'error' },
                                        );
                                        return;
                                    }
                                    if (navigationRef.isReady()) {
                                        navigationRef.navigate(
                                            'EditPlaylistInfo',
                                            { id: item.id },
                                        );
                                    }
                                })
                                .catch(() => {
                                    showToast(t('feedback.operationFailed'), {
                                        type: 'error',
                                    });
                                });
                        },
                    },
                    ...(item.kind === 'user'
                        ? [
                              {
                                  icon: 'trash-2' as const,
                                  label: t('playlistDetail.delete'),
                                  danger: true,
                                  onPress: remove,
                              },
                          ]
                        : []),
                ],
            });
        },
        [t],
    );

    return { createPlaylist, openPlaylistMenu };
}
