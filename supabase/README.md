# Adtify — base cloud Supabase

Le dossier `supabase/migrations/` contient tout le schéma de la sauvegarde cloud :

1. `20260102000001_adtify_cloud_init.sql` — tables, RLS, triggers, RPC
   (suppression de compte, export RGPD, quota, révocation d'appareils).
2. `20260102000002_storage_avatars.sql` — bucket `avatars` et ses règles.

## Mise en place (une seule fois, environ 5 minutes)

1. Créer un projet sur https://supabase.com (offre gratuite suffisante).
2. Dans **Project Settings → API**, copier :
   - l'**URL du projet** (`https://<ref>.supabase.co`) ;
   - la clé **anon / publishable** (`sb_publishable_…` ou JWT `anon`).
   Ne jamais utiliser ni coller la clé `service_role` / `sb_secret_…` dans l'app.
3. Dans **SQL Editor**, exécuter les deux fichiers de migration dans l'ordre
   (ou `supabase db push` avec la CLI si le projet est lié).
4. Dans **Authentication → URL Configuration**, ajouter ces URL de redirection :
   - `musicfree://auth/account`
   - `musicfree://auth/account/recovery`
   - `musicfree://auth/**` (motif générique mobile)
   - l'origine web de l'app (`http://localhost:8081/auth/account` en développement web)
5. Dans **Authentication → Providers**, laisser « Email » activé (confirmation
   d'adresse e-mail activée). Pour Google ou Apple, voir plus bas.
6. Renseigner la configuration dans l'app : **Accueil → avatar / icône profil →
   Mon compte → Configuration cloud**. On peut aussi la fournir au build avec
   les variables d'environnement Expo `EXPO_PUBLIC_SUPABASE_URL` et
   `EXPO_PUBLIC_SUPABASE_ANON_KEY` (voir `.env.example` à la racine).

Sans configuration, l'app reste exactement en mode local : aucune connexion
n'est simulée, et l'écran « Mon compte » l'explique clairement.

## Google / Apple (optionnel, identifiants externes requis)

- **Google** : créer un identifiant OAuth dans Google Cloud Console (type
  « application Web », URI de redirection `https://<ref>.supabase.co/auth/v1/callback`),
  puis le coller dans **Authentication → Providers → Google** (client ID +
  secret). Activer ensuite le fournisseur côté app avec
  `EXPO_PUBLIC_SUPABASE_OAUTH_PROVIDERS=google`.
- **Apple** : nécessite un compte Apple Developer payant (Service ID, clé
  Sign in with Apple, Team ID, Key ID). À coller dans
  **Authentication → Providers → Apple**, puis ajouter `apple` à
  `EXPO_PUBLIC_SUPABASE_OAUTH_PROVIDERS`.

Sans ces identifiants, les boutons Google / Apple restent visibles avec la
mention « non configuré » et aucun appel réseau n'est tenté.

## Ce que fait chaque RPC (SECURITY DEFINER, auth.uid() vérifié)

| Fonction | Rôle |
| --- | --- |
| `delete_my_account()` | supprime la photo, toutes les lignes (cascade) et le compte `auth.users` |
| `export_my_data()` | renvoie tout le dossier personnel en JSON |
| `get_storage_usage()` | octets photo + données, compteurs, quota indicatif |
| `revoke_device(id)` | marque l'appareil révoqué et supprime sa session Supabase |
| `revoke_all_other_devices()` | révoque tous les autres appareils et sessions |
| `session_is_active()` | utilisée par toutes les politiques RLS : une session révoquée perd l'accès immédiatement |

## Sécurité

- RLS activée sur toutes les tables publiques ; chaque politique exige
  `user_id = auth.uid()` (ou `id = auth.uid()` pour `profiles`) et une session
  non révoquée.
- `anon` n'a aucun privilège sur les tables ; seules les fonctions RPC
  ci-dessus et le CRUD filtré par RLS sont ouverts à `authenticated`.
- Le bucket `avatars` est lisible publiquement (URL de la photo) mais chaque
  utilisateur ne peut écrire que dans `<son_user_id>/`.
- Les jetons de session ne sont jamais dans la sauvegarde ni dans les logs.
