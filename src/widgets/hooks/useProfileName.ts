import { useConfig } from '@/core/config';
import { useT } from '@/i18n';

/**
 * Pseudo affiché dans l'interface : réglage local `profile.nickname`, sinon nom neutre
 * traduit. Réactif (MMKV) : modifier le pseudo met à jour accueil et barre latérale.
 */
export function useProfileName(): string {
    const t = useT();
    const stored = useConfig('profile.nickname');
    return stored?.trim() || t('profile.defaultName');
}
