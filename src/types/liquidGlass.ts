/** Niveau d'intensité du verre ; « custom » dès qu'un réglage fin est modifié à la main */
export type GlassIntensity = 'low' | 'medium' | 'strong' | 'custom';

/** Niveau des reflets lumineux */
export type GlassReflection = 'off' | 'subtle' | 'medium' | 'intense';

/** Couleurs de verre prédéfinies (+ teinte libre) */
export type GlassColorId =
    | 'black'
    | 'gray'
    | 'white'
    | 'blue'
    | 'purple'
    | 'custom';

/** Identifiants des préréglages livrés */
export type GlassPresetId =
    | 'liquidDark'
    | 'liquidLight'
    | 'liquidNeon'
    | 'liquidMidnight'
    | 'liquidPurple'
    | 'liquidAurora'
    | 'classicAdtify';

/** Réglages complets du thème Liquid Glass */
export interface GlassSettings {
    readonly intensity: GlassIntensity;
    /** True = verre activé ; false = Classic Adtify (sombre classique sans verre) */
    readonly glassEnabled: boolean;
    /** Transparence 0–100 % (0 = verre dense, 100 = verre très clair) */
    readonly transparency: number;
    /** Intensité du flou 0–100 */
    readonly blur: number;
    readonly reflection: GlassReflection;
    /** Intensité des bordures vitrées 0–100 */
    readonly borderIntensity: number;
    /** Opacité des bordures vitrées 0–100 */
    readonly borderOpacity: number;
    /** Épaisseur des bordures en dp (0–8) */
    readonly borderWidth: number;
    /** Arrondi des contours en dp (0–40) */
    readonly cornerRadius: number;
    readonly glassColor: GlassColorId;
    /** Teinte libre #RRGGBB, utilisée quand glassColor = custom */
    readonly customColor: string;
    /** Accent du préréglage #RRGGBB */
    readonly accentColor: string;
    /** Base claire (Liquid Light) ou sombre */
    readonly lightScheme: boolean;
    /** Intensité des animations 0–100 */
    readonly animationIntensity: number;
    /** Vitesse des transitions 0–100 (100 = plus rapide) */
    readonly transitionSpeed: number;
    readonly animatedReflections: boolean;
    readonly hoverGlow: boolean;
    readonly windowAnimations: boolean;
    readonly motionEffects: boolean;
    /** Réduit toutes les animations, quel que soit le reste */
    readonly reduceMotion: boolean;
}

/** Thème Liquid Glass créé par l'utilisateur */
export interface CustomGlassTheme {
    readonly id: string;
    readonly name: string;
    readonly settings: GlassSettings;
    readonly createdAt: number;
    readonly updatedAt: number;
}

/** Sélection active : préréglage, thème personnalisé, ou réglages personnalisés non nommés */
export type GlassSelection =
    | { readonly kind: 'preset'; readonly id: GlassPresetId }
    | { readonly kind: 'custom'; readonly id: string }
    | { readonly kind: 'custom-settings' };

/** État complet persisté */
export interface LiquidGlassState {
    readonly settings: GlassSettings;
    readonly selection: GlassSelection;
    readonly customThemes: readonly CustomGlassTheme[];
}

/** Transfert sauvegarde/restauration des préférences Liquid Glass */
export interface LiquidGlassTransfer {
    readonly settings: GlassSettings;
    readonly selection: GlassSelection;
    readonly customThemes: readonly CustomGlassTheme[];
}

/** Compteurs de restauration de la section Liquid Glass */
export interface LiquidGlassRestoreResult {
    /** Les réglages de verre de la sauvegarde ont été appliqués */
    settingsApplied: boolean;
    /** Thèmes personnalisés ajoutés (append) ou importés (overwrite) */
    themesAdded: number;
    /** Thèmes ignorés (déjà présents en append, ou limite atteinte) */
    themesSkipped: number;
    /** Thèmes existants remplacés en mode overwrite */
    themesRemoved: number;
}

/** Port de transfert utilisé par la sauvegarde */
export interface ILiquidGlassTransfer {
    snapshotLiquidGlass(): LiquidGlassTransfer;
    restoreLiquidGlass(
        input: LiquidGlassTransfer,
        mode: 'append' | 'overwrite',
    ): LiquidGlassRestoreResult;
}

/** Port d'écriture / lecture du thème Liquid Glass */
export interface ILiquidGlass extends ILiquidGlassTransfer {
    getState(): LiquidGlassState;
    subscribe(listener: () => void): () => void;
    /** Applique et persiste des réglages ; détecte s'ils correspondent à un préréglage ou thème perso */
    applySettings(settings: GlassSettings): LiquidGlassState;
    /** Applique et persiste un préréglage */
    applyPreset(id: GlassPresetId): LiquidGlassState;
    /** Applique et persiste un thème personnalisé */
    applyCustomTheme(id: string): LiquidGlassState;
    /** Enregistre les réglages courants comme nouveau thème perso et l'applique */
    saveCustomTheme(name: string, settings: GlassSettings): CustomGlassTheme;
    renameCustomTheme(id: string, name: string): void;
    /** Supprime un thème perso ; s'il était actif, retour au préréglage Liquid Dark */
    deleteCustomTheme(id: string): void;
    /** Retour aux réglages d'usine Liquid Glass (Liquid Dark) */
    resetToDefault(): LiquidGlassState;
    /** Retour au thème d'origine de l'app (Classic Adtify, sans verre) */
    restoreOriginal(): LiquidGlassState;
}
