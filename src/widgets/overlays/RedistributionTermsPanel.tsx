import { Linking, ScrollView, StyleSheet, View } from 'react-native';

import { definePanel, showToast } from '@/components/overlay';
import { IconButton, iconButtonEdgeInset } from '@/components/ui/IconButton';
import { Markdown } from '@/components/ui/Markdown';
import { Text } from '@/components/ui/Text';
import { layout, space } from '@/design';
import { useOrientation } from '@/hooks/useOrientation';
import { useT } from '@/i18n';
import { officialLinks } from '@/utils/officialLinks';

import type { OverlayProps } from '@/components/overlay';

/**
 * 逐字原文，一个字都不改：第 2 条的半角分号与其后的空格、第 3 条冒号后直跟裸 URL
 * 且该 URL 保持纯文本（linkify 关着，不会被自动转成链接）、第 1 条与引导句的
 * `AGPL 3.0` / `AGPL3.0` 写法不一致——都是原文本来的样子，不做规范化
 */
const REDISTRIBUTION_TERMS = `Ce logiciel est entièrement gratuit et publié en code source ouvert sous **licence AGPL 3.0**. Si vous souhaitez réutiliser ce code pour un développement dérivé, merci de respecter les règles suivantes :

1. Toute redistribution doit également respecter la licence AGPL 3.0, rester ouverte et gratuite
2. Utilisez le code de manière légale et conforme ; ne l’utilisez pas à des fins commerciales ; le développeur qui utilise ce code assume la responsabilité de tout problème causé par le logiciel modifié
3. Lors de l’empaquetage ou d’une redistribution, conservez la provenance du code : https://github.com/maotoumao/MusicFree
4. En cas de modification de la licence open source, elle sera mise à jour dans ce dépôt GitHub, sans notification séparée

Le code est publié sur [GitHub](${officialLinks.repository}). Si le lien ne s’ouvre pas, remplacez github par gitcode dans l’adresse.`;

/**
 * 「二次开发约定」面板：作者对二次开发者说的四条，逐字引用
 * 它与 GitHub 上的 AGPL 全文不可互相替代——那是英文法律文本，这是中文的具体约定
 */
function RedistributionTermsPanelView({ close }: OverlayProps<void, void>) {
    const t = useT();
    const landscape = useOrientation() === 'landscape';

    const openLink = (url: string) => {
        Linking.openURL(url).catch(() => {
            showToast(t('feedback.openLinkFailed'), { type: 'error' });
        });
    };

    return (
        <View style={landscape ? styles.fill : undefined}>
            <View style={styles.header}>
                <Text
                    size="lg"
                    weight="bold"
                    numberOfLines={1}
                    accessibilityRole="header"
                    style={styles.title}
                >
                    {t('redistributionTermsPanel.title')}
                </Text>
                <IconButton
                    icon="x"
                    tone="textSecondary"
                    onPress={() => close()}
                    accessibilityLabel={t('common.close')}
                />
            </View>
            <ScrollView
                style={landscape ? styles.fill : styles.scrollShrink}
                contentContainerStyle={styles.body}
            >
                <Markdown
                    source={REDISTRIBUTION_TERMS}
                    onOpenLink={openLink}
                    linkAccessibilityHint={t(
                        'redistributionTermsPanel.a11y.linkHint',
                    )}
                />
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    fill: {
        flex: 1,
    },
    /**
     * 高度归 Panel 壳管（它已限到窗口八成并含底部安全区）
     * 这里只声明「空间不够时我可以被压缩」——Yoga 的 flexShrink 默认是 0，
     * 不声明就会溢出被壳裁掉，底部内容既看不见也滚不到
     */
    scrollShrink: {
        flexShrink: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: layout.screenGutter,
        /** 右端是贴边关闭按钮，外推后图标本体落回内容线 */
        paddingRight: iconButtonEdgeInset(layout.screenGutter),
        marginBottom: space.sm,
    },
    title: {
        flex: 1,
        marginRight: space.sm,
    },
    body: {
        paddingHorizontal: layout.screenGutter,
        paddingBottom: space.xl,
    },
});

/** 「二次开发约定」面板：开源与条款区的去处 */
export const showRedistributionTermsPanel = definePanel(
    RedistributionTermsPanelView,
);
