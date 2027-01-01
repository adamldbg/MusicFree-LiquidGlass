import { useNavigation } from '@react-navigation/native';
import { useSyncExternalStore } from 'react';

import { Section } from '@/components/ui/Section';
import { liquidGlass } from '@/core/liquidGlass';
import { useT } from '@/i18n';

import {
    ActionRow,
    ChoiceRow,
    ControlledSwitchRow,
    SwitchRow,
} from './SettingRows';

function subscribeGlass(onChange: () => void): () => void {
    return liquidGlass.subscribe(onChange);
}
function getGlassSnapshot() {
    return liquidGlass.getState();
}

/** 界面分区：正在播放页的呈现偏好 + accès direct à l'apparence */
export function InterfaceSection() {
    const t = useT();
    const navigation = useNavigation();
    const glassState = useSyncExternalStore(subscribeGlass, getGlassSnapshot);
    return (
        <Section title={t('settings.interface.section')}>
            <ActionRow
                label={t('settings.interface.appearance')}
                description={t('settings.interface.appearanceDescription')}
                onPress={() => navigation.navigate('Appearance')}
            />
            <ChoiceRow
                configKey="musicDetail.defaultView"
                label={t('settings.interface.defaultView')}
                options={[
                    {
                        value: 'cover',
                        label: t('settings.interface.defaultViewOption.cover'),
                    },
                    {
                        value: 'lyric',
                        label: t('settings.interface.defaultViewOption.lyric'),
                    },
                ]}
            />
            <SwitchRow
                configKey="basic.musicDetailAwake"
                label={t('settings.interface.keepScreenAwake')}
            />
            <ActionRow
                label={t('appearance.liquidGlass.title')}
                description={t('appearance.liquidGlass.subtitle')}
                onPress={() => navigation.navigate('LiquidGlass')}
            />
            <ControlledSwitchRow
                label={t('liquidGlass.animations.reduceMotion')}
                description={t('liquidGlass.animations.hint')}
                checked={glassState.settings.reduceMotion}
                onChange={next => {
                    try {
                        liquidGlass.applySettings({
                            ...glassState.settings,
                            reduceMotion: next,
                        });
                    } catch {
                        // écriture impossible : l'état reste inchangé
                    }
                }}
            />
        </Section>
    );
}
