import { useNavigation } from '@react-navigation/native';

import { Section } from '@/components/ui/Section';
import { useAccounts } from '@/core/accounts';
import { useT } from '@/i18n';

import { ActionRow } from './SettingRows';

/** Comptes : accès à la connexion Spotify réelle et à l'état Deezer. */
export function AccountsSection() {
    const t = useT();
    const navigation = useNavigation();
    const state = useAccounts();
    return (
        <Section title={t('settings.accounts.section')}>
            <ActionRow
                label={t('accounts.title')}
                description={
                    state.spotifyConnected
                        ? t('settings.accounts.connected', {
                              name:
                                  state.spotifyProfile?.displayName ??
                                  'Spotify',
                          })
                        : t('settings.accounts.notConnected')
                }
                onPress={() => navigation.navigate('Accounts')}
            />
        </Section>
    );
}
