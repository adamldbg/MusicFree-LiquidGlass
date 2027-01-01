import type { IconName } from '@/components/ui/icons.generated';
import type { DjMoodId } from '@/core/dj';
import type { PlainKey } from '@/i18n';

export interface DjMoodUi {
    id: DjMoodId;
    icon: IconName;
    titleKey: PlainKey;
    descriptionKey: PlainKey;
}

/** Les 8 ambiances réelles de Votre DJ, chacune calculée par le moteur local */
export const DJ_MOODS: readonly DjMoodUi[] = [
    {
        id: 'mix',
        icon: 'sparkles',
        titleKey: 'dj.moods.mix.title',
        descriptionKey: 'dj.moods.mix.description',
    },
    {
        id: 'favorites',
        icon: 'heart',
        titleKey: 'dj.moods.favorites.title',
        descriptionKey: 'dj.moods.favorites.description',
    },
    {
        id: 'discover',
        icon: 'search',
        titleKey: 'dj.moods.discover.title',
        descriptionKey: 'dj.moods.discover.description',
    },
    {
        id: 'throwback',
        icon: 'history',
        titleKey: 'dj.moods.throwback.title',
        descriptionKey: 'dj.moods.throwback.description',
    },
    {
        id: 'artists',
        icon: 'users',
        titleKey: 'dj.moods.artists.title',
        descriptionKey: 'dj.moods.artists.description',
    },
    {
        id: 'long',
        icon: 'disc-3',
        titleKey: 'dj.moods.long.title',
        descriptionKey: 'dj.moods.long.description',
    },
    {
        id: 'short',
        icon: 'clock',
        titleKey: 'dj.moods.short.title',
        descriptionKey: 'dj.moods.short.description',
    },
    {
        id: 'offline',
        icon: 'download',
        titleKey: 'dj.moods.offline.title',
        descriptionKey: 'dj.moods.offline.description',
    },
];
