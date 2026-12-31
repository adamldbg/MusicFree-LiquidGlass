# MusicFree – édition Liquid Glass (itération 2)

Cette archive conserve le code source original fourni par l'utilisateur et applique les personnalisations décrites ci-dessous.

## Modifications de cette itération

- Conservation de la barre supérieure Liquid Glass de la première itération (`NowPlayingNav.tsx`).
- Ajout d'un composant réutilisable `GlassSurface.tsx` : surface translucide, flou d'arrière-plan, reflet supérieur et contour fin.
- Intégration de cette surface autour des commandes principales (lecture, précédent/suivant, répétition et file d'attente) dans `PlayControls.tsx`.
- Intégration de panneaux Liquid Glass autour des outils du lecteur et des outils de paroles dans `CoverTools.tsx` et `LyricTools.tsx`.
- Les actions existantes restent connectées aux commandes MusicFree : favoris, téléchargement, qualité, égaliseur/vitesse, réglages et recherche de paroles, traduction, paroles flottantes.
- Les animations tactiles et les animations de paroles déjà présentes dans MusicFree sont conservées.

## Fonctionnalités déjà présentes dans le projet d'origine

- Lecteur audio, file d'attente, répétition et lecture aléatoire classique.
- Vue paroles avec suivi de la ligne active, défilement et animations Reanimated.
- Recherche de paroles, réglage de synchronisation, taille de police et traduction lorsque disponible.
- Infrastructure de thèmes, plugins et bibliothèque musicale.

## Pas encore implémenté

- Refonte Liquid Glass de tous les écrans de l'application (cette itération cible l'écran de lecture).
- Import de playlists Spotify et Deezer.
- Recommandations de type DJ/Smart Shuffle, Blend/Jam en réseau, Daylist et récapitulatif annuel Wrapped.
- Synchronisation de paroles au mot près et effet de progression colorée par mot : dépend de la disponibilité de paroles horodatées à ce niveau.

Ces fonctions nécessitent des intégrations distinctes, parfois des services en ligne et des autorisations/API. Elles ne sont pas annoncées comme fonctionnelles dans cette archive.

## Vérification

- Les fichiers modifiés ont été contrôlés et l'archive source a été recréée.
- La compilation TypeScript/Android n'a pas été exécutée : le dépôt exige Node.js >= 22.22.1, alors que l'environnement disponible utilise Node.js 22.16.0, et les dépendances du projet ne sont pas installées.
- Aucun APK installable n'est fourni dans cette itération.

# Itération 3 – accueil et bibliothèque

- Extraction de `GlassSurface` dans `src/components/ui/GlassSurface.tsx` pour pouvoir le réutiliser hors du lecteur.
- Cartes de raccourcis de l'accueil enveloppées dans des surfaces translucides avec flou, contour fin et reflet supérieur.
- Barre de recherche de l'accueil convertie en capsule Liquid Glass, tout en conservant l'animation de pression et l'action de navigation.
- Sélecteur « playlists locales / favoris » et ses actions placés dans un panneau Liquid Glass.
- Les actions de navigation, de création de playlists et d'import MusicFree existantes sont conservées ; aucun faux bouton n'a été ajouté.
