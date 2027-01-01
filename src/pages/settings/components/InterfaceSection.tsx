import { useNavigation } from '@react-navigation/native';

import { Section } from '@/components/ui/Section';
import { useT } from '@/i18n';

import { ActionRow, ChoiceRow, SwitchRow } from './SettingRows';

/** 界面分区：正在播放页的呈现偏好 + accès direct à l'apparence */
export function InterfaceSection() {
    const t = useT();
    const navigation = useNavigation();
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
        </Section>
    );
}
