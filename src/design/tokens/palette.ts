/**
 * 原始色阶：语义层取值来源
 * UI 一律禁止直接引用（只认 @/design 的语义颜色）
 */
export const palette = {
    /* 中性阶：纯中性灰，不带色偏；两端保持纯白 / 纯黑供 alpha 运算 */
    neutral0: '#ffffff',
    neutral50: '#f5f5f5',
    neutral100: '#f0f0f0',
    neutral150: '#e6e6e6',
    neutral200: '#d4d4d4',
    neutral300: '#b8b8b8',
    neutral400: '#9a9a9a',
    neutral500: '#7a7a7a',
    neutral600: '#5c5c5c',
    neutral700: '#3f3f3f',
    neutral750: '#333333',
    neutral800: '#262626',
    neutral850: '#1c1c1c',
    neutral900: '#141414',
    neutral950: '#0e0e0e',
    neutral1000: '#000000',

    /* 品牌暖橙阶：数值越大越深（同中性阶约定）。主色取 500（白字对比 ≥ 3:1），强调/图标取 400，亮橙文字取 300 */
    brandOrange300: '#ff7a2f',
    brandOrange400: '#ff6b2c',
    brandOrange500: '#fa6326',
    brandOrange550: '#e85a1f',
    brandOrange600: '#c94a14',

    red: '#dc2626',
    redBright: '#ef4444',
    green: '#15803d',
    greenBright: '#22c55e',
    amber: '#d97706',
    amberBright: '#e8a317',
    blue: '#0369a1',
    blueBright: '#0284c7',

    /** 沉浸式正在播放页的遮罩基色（onCover 恒定深色） */
    coverVeilDark: '#0e0e0e',

    /** Bordures fines du thème sombre */
    borderDark: '#2a2a2a',
    /** Texte principal du thème sombre (blanc cassé) */
    textDark: '#f5f5f5',
    /** Texte secondaire du thème sombre */
    textSecondaryDark: '#b3b3b3',

    /* Thème sombre Adtify (façon Spotify Desktop) : fond, barres, cartes */
    pageDark: '#121212',
    panelDark: '#181818',
    cardDark: '#1e1e1e',
    raisedDark: '#242424',
} as const;
