-- ============================================================================
-- Adtify — comptes utilisateurs et sauvegarde cloud (v1.7.0)
--
-- Ce schéma couvre :
--   * profils (nom, pseudo, photo) ;
--   * préférences d'apparence (thème, Liquid Glass, fond) ;
--   * préférences (lecture, audio, paroles, recommandations, minuterie,
--     notifications, confidentialité, synchronisation) ;
--   * playlists + morceaux + ordre (position), favoris, playlists suivies /
--     importées, historique d'écoute (avec option de désactivation) ;
--   * appareils / sessions (liste et révocation réelle des sessions) ;
--   * consentement RGPD (conditions + confidentialité, versionnés).
--
-- Sécurité : RLS activée sur toutes les tables. Chaque utilisateur ne lit et
-- n'écrit que ses propres lignes. Les opérations sensibles (suppression du
-- compte, export, révocation, quota) passent par des fonctions RPC
-- SECURITY DEFINER qui vérifient auth.uid(). Aucune clé secrète n'est côté app.
--
-- À exécuter une seule fois dans l'éditeur SQL Supabase, ou via
-- `supabase db push` (voir supabase/README.md).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

-- Profil public d'un utilisateur (1 ligne par compte auth.users)
create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    display_name text not null default '' check (char_length(display_name) <= 80),
    nickname text not null default '' check (char_length(nickname) <= 40),
    avatar_url text,
    locale text not null default 'fr-FR' check (char_length(locale) <= 16),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- Préférences par domaine (1 ligne par compte). Les domaines encore non
-- branchés côté app sont déjà prêts pour la synchronisation complète.
create table if not exists public.user_preferences (
    user_id uuid primary key references auth.users (id) on delete cascade,
    -- lecture : volume, qualité, lecture auto, réseau mobile, file d'attente…
    playback jsonb not null default '{}'::jsonb,
    -- audio : égaliseur, effets, volume par appareil…
    audio jsonb not null default '{}'::jsonb,
    -- paroles : taille, traduction, recherche auto, décalage…
    lyrics jsonb not null default '{}'::jsonb,
    -- recommandations : personnalisation, sources de l'accueil…
    recommendations jsonb not null default '{}'::jsonb,
    -- minuterie : fin de morceau, dernière durée personnalisée…
    sleep_timer jsonb not null default '{}'::jsonb,
    -- notifications : autorisation, type d'alertes…
    notifications jsonb not null default '{}'::jsonb,
    -- confidentialité : consentements optionnels (analytics…), jamais l'historique
    privacy jsonb not null default '{}'::jsonb,
    -- synchronisation : quelles familles de données synchroniser
    sync jsonb not null default '{"playlists":true,"appearance":true,"settings":true,"history":true}'::jsonb,
    -- historique d'écoute : peut être désactivé par l'utilisateur
    history_enabled boolean not null default true,
    updated_at timestamptz not null default now()
);

-- Préférences d'apparence (thème, Liquid Glass, fond d'écran)
create table if not exists public.appearance_prefs (
    user_id uuid primary key references auth.users (id) on delete cascade,
    theme_pack text,
    color_scheme text,
    liquid_glass jsonb not null default '{}'::jsonb,
    background jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

-- Playlists (locales, « J'aime », ou importées). deleted_at = pierre tombale
-- pour que la suppression se propage lors de la synchronisation multi-appareils.
create table if not exists public.playlists (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    kind text not null default 'local' check (kind in ('local', 'favorite', 'imported')),
    -- identifiant local stable (playlist de l'app) pour la synchronisation
    local_id text,
    platform text,
    source_playlist_id text,
    title text not null default '' check (char_length(title) <= 200),
    description text,
    cover_url text,
    sort_mode text,
    position integer not null default 0,
    is_public boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    deleted_at timestamptz
);

create unique index if not exists playlists_user_local_id_key
    on public.playlists (user_id, local_id)
    where local_id is not null;

create unique index if not exists playlists_user_source_key
    on public.playlists (user_id, platform, source_playlist_id)
    where source_playlist_id is not null;

create index if not exists playlists_user_idx on public.playlists (user_id, position);

-- Morceaux d'une playlist, ordonnés par position
create table if not exists public.playlist_tracks (
    id uuid primary key default gen_random_uuid(),
    playlist_id uuid not null references public.playlists (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    position integer not null default 0,
    platform text not null,
    track_id text not null,
    title text,
    artist text,
    album text,
    artwork text,
    duration integer check (duration is null or duration >= 0),
    -- objet MusicItem complet pour la synchronisation
    music jsonb not null default '{}'::jsonb,
    added_at timestamptz not null default now()
);

create index if not exists playlist_tracks_playlist_idx
    on public.playlist_tracks (playlist_id, position);
create index if not exists playlist_tracks_user_idx
    on public.playlist_tracks (user_id);

-- Titres « J'aime » (favoris)
create table if not exists public.favorite_tracks (
    user_id uuid not null references auth.users (id) on delete cascade,
    platform text not null,
    track_id text not null,
    music jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    primary key (user_id, platform, track_id)
);

-- Playlists suivies (favoris de playlists distantes) ou importées
create table if not exists public.followed_playlists (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    platform text not null,
    playlist_id text not null,
    title text not null default '',
    description text,
    cover_url text,
    owner_name text,
    source_url text,
    imported boolean not null default false,
    music jsonb not null default '[]'::jsonb,
    followed_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, platform, playlist_id)
);

-- Historique d'écoute (1 ligne par titre, la plus récente gagne)
create table if not exists public.play_history (
    user_id uuid not null references auth.users (id) on delete cascade,
    platform text not null,
    track_id text not null,
    music jsonb not null default '{}'::jsonb,
    played_at timestamptz not null default now(),
    primary key (user_id, platform, track_id)
);

create index if not exists play_history_user_played_idx
    on public.play_history (user_id, played_at desc);

-- Appareils et sessions connectés. session_id = revendication `session_id`
-- du jeton Supabase ; session_key = session_id ou secours « install:<id> ».
create table if not exists public.devices (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    session_id uuid,
    session_key text not null,
    installation_id text,
    device_name text not null default '',
    platform text not null default '',
    os_version text not null default '',
    app_version text not null default '',
    last_seen_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    revoked_at timestamptz,
    unique (user_id, session_key)
);

create index if not exists devices_user_idx on public.devices (user_id, last_seen_at desc);

-- Consentement RGPD : conditions d'utilisation et politique de confidentialité
create table if not exists public.legal_consents (
    user_id uuid not null references auth.users (id) on delete cascade,
    document text not null check (document in ('terms', 'privacy')),
    version text not null,
    accepted_at timestamptz not null default now(),
    withdrawn_at timestamptz,
    primary key (user_id, document, version)
);

-- Journal des exports de données personnelles (traçabilité RGPD)
create table if not exists public.data_exports (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    format text not null default 'json',
    created_at timestamptz not null default now()
);

create index if not exists data_exports_user_idx on public.data_exports (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 2. Horodatage automatique de updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
    before update on public.profiles
    for each row execute function public.set_updated_at();

drop trigger if exists user_preferences_set_updated_at on public.user_preferences;
create trigger user_preferences_set_updated_at
    before update on public.user_preferences
    for each row execute function public.set_updated_at();

drop trigger if exists appearance_prefs_set_updated_at on public.appearance_prefs;
create trigger appearance_prefs_set_updated_at
    before update on public.appearance_prefs
    for each row execute function public.set_updated_at();

drop trigger if exists playlists_set_updated_at on public.playlists;
create trigger playlists_set_updated_at
    before update on public.playlists
    for each row execute function public.set_updated_at();

drop trigger if exists followed_playlists_set_updated_at on public.followed_playlists;
create trigger followed_playlists_set_updated_at
    before update on public.followed_playlists
    for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Création automatique des lignes à l'inscription
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_display text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), ''), 80);
    v_nickname text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'nickname'), ''), ''), 40);
    v_locale text := left(coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'fr-FR'), 16);
    v_terms text := nullif(left(coalesce(new.raw_user_meta_data ->> 'terms_version', ''), 32), '');
begin
    insert into public.profiles (id, display_name, nickname, locale)
    values (new.id, v_display, v_nickname, v_locale)
    on conflict (id) do nothing;

    insert into public.user_preferences (user_id)
    values (new.id)
    on conflict (user_id) do nothing;

    insert into public.appearance_prefs (user_id)
    values (new.id)
    on conflict (user_id) do nothing;

    -- Consentement RGPD recueilli à l'inscription (métadonnées du compte)
    if v_terms is not null then
        insert into public.legal_consents (user_id, document, version)
        values (new.id, 'terms', v_terms), (new.id, 'privacy', v_terms)
        on conflict do nothing;
    end if;

    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 4. Fonctions d'aide (sécurité des sessions)
-- ----------------------------------------------------------------------------

-- session_id du jeton courant (null si absent ou mal formé)
create or replace function public.current_session_id()
returns uuid
language sql
stable
set search_path = public
as $$
    select case
        when (auth.jwt() ->> 'session_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            then (auth.jwt() ->> 'session_id')::uuid
        else null
    end
$$;

-- Vrai si la session courante n'a pas été révoquée depuis l'écran
-- « Appareils connectés ». SECURITY DEFINER pour éviter la récursion RLS.
create or replace function public.session_is_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select case
        when auth.uid() is null then false
        when public.current_session_id() is null then true
        else not exists (
            select 1
              from public.devices d
             where d.user_id = auth.uid()
               and d.session_id = public.current_session_id()
               and d.revoked_at is not null
        )
    end
$$;

-- Révoque un appareil (et sa session Supabase réelle si elle existe)
create or replace function public.revoke_device(p_device_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user uuid := auth.uid();
    v_session uuid;
begin
    if v_user is null then
        raise exception 'not_authenticated' using errcode = '28000';
    end if;

    select session_id
      into v_session
      from public.devices
     where id = p_device_id
       and user_id = v_user
       and revoked_at is null;

    if not found then
        return false;
    end if;

    update public.devices
       set revoked_at = now()
     where id = p_device_id
       and user_id = v_user;

    if v_session is not null then
        begin
            delete from auth.sessions
             where id = v_session
               and user_id = v_user;
        exception
            when insufficient_privilege then null;
        end;
    end if;

    return true;
end;
$$;

-- Révoque tous les autres appareils ; retourne le nombre révoqué
create or replace function public.revoke_all_other_devices()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user uuid := auth.uid();
    v_current uuid := public.current_session_id();
    v_count integer := 0;
begin
    if v_user is null then
        raise exception 'not_authenticated' using errcode = '28000';
    end if;

    update public.devices
       set revoked_at = now()
     where user_id = v_user
       and revoked_at is null
       and (v_current is null or session_id is distinct from v_current);
    get diagnostics v_count = row_count;

    begin
        delete from auth.sessions
         where user_id = v_user
           and (v_current is null or id <> v_current);
    exception
        when insufficient_privilege then null;
    end;

    return v_count;
end;
$$;

-- Suppression définitive du compte : photo, lignes (cascade) puis compte auth
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_user uuid := auth.uid();
begin
    if v_user is null then
        raise exception 'not_authenticated' using errcode = '28000';
    end if;

    delete from storage.objects
     where bucket_id = 'avatars'
       and (storage.foldername(name))[1] = v_user::text;

    delete from auth.users
     where id = v_user;
end;
$$;

-- Export RGPD complet des données personnelles (JSON)
create or replace function public.export_my_data()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
    select jsonb_build_object(
        'format', 'adtify-export-v1',
        'exported_at', now(),
        'account', jsonb_build_object(
            'id', auth.uid(),
            'email', (select u.email from auth.users u where u.id = auth.uid())
        ),
        'profile', (
            select to_jsonb(p)
              from (
                  select id, display_name, nickname, avatar_url, locale, created_at, updated_at
                    from public.profiles
                   where id = auth.uid()
              ) p
        ),
        'preferences', (
            select to_jsonb(u)
              from public.user_preferences u
             where u.user_id = auth.uid()
        ),
        'appearance', (
            select to_jsonb(a)
              from public.appearance_prefs a
             where a.user_id = auth.uid()
        ),
        'playlists', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', p.id,
                'kind', p.kind,
                'local_id', p.local_id,
                'platform', p.platform,
                'source_playlist_id', p.source_playlist_id,
                'title', p.title,
                'description', p.description,
                'cover_url', p.cover_url,
                'sort_mode', p.sort_mode,
                'position', p.position,
                'is_public', p.is_public,
                'created_at', p.created_at,
                'updated_at', p.updated_at,
                'deleted_at', p.deleted_at,
                'tracks', coalesce((
                    select jsonb_agg(jsonb_build_object(
                        'position', t.position,
                        'platform', t.platform,
                        'track_id', t.track_id,
                        'title', t.title,
                        'artist', t.artist,
                        'album', t.album,
                        'artwork', t.artwork,
                        'duration', t.duration,
                        'music', t.music,
                        'added_at', t.added_at
                    ) order by t.position)
                      from public.playlist_tracks t
                     where t.playlist_id = p.id
                ), '[]'::jsonb)
            ) order by p.position)
              from public.playlists p
             where p.user_id = auth.uid()
               and p.deleted_at is null
        ), '[]'::jsonb),
        'favorite_tracks', coalesce((
            select jsonb_agg(to_jsonb(f) order by f.created_at desc)
              from public.favorite_tracks f
             where f.user_id = auth.uid()
        ), '[]'::jsonb),
        'followed_playlists', coalesce((
            select jsonb_agg(to_jsonb(f) order by f.followed_at desc)
              from public.followed_playlists f
             where f.user_id = auth.uid()
        ), '[]'::jsonb),
        'play_history', coalesce((
            select jsonb_agg(to_jsonb(h) order by h.played_at desc)
              from public.play_history h
             where h.user_id = auth.uid()
        ), '[]'::jsonb),
        'devices', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', d.id,
                'device_name', d.device_name,
                'platform', d.platform,
                'os_version', d.os_version,
                'app_version', d.app_version,
                'created_at', d.created_at,
                'last_seen_at', d.last_seen_at,
                'revoked_at', d.revoked_at
            ) order by d.last_seen_at desc)
              from public.devices d
             where d.user_id = auth.uid()
        ), '[]'::jsonb),
        'consents', coalesce((
            select jsonb_agg(to_jsonb(c) order by c.accepted_at desc)
              from public.legal_consents c
             where c.user_id = auth.uid()
        ), '[]'::jsonb)
    )
$$;

-- Espace de stockage utilisé : photo de profil + données + compteurs
create or replace function public.get_storage_usage()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
    with mine as (select auth.uid() as uid)
    select jsonb_build_object(
        'avatar_bytes', coalesce((
            select sum(coalesce((o.metadata ->> 'size')::bigint, 0))
              from storage.objects o, mine
             where o.bucket_id = 'avatars'
               and (storage.foldername(o.name))[1] = mine.uid::text
        ), 0),
        'data_bytes', coalesce(
            (select sum(pg_column_size(p)) from public.profiles p, mine where p.id = mine.uid)
            + (select sum(pg_column_size(u)) from public.user_preferences u, mine where u.user_id = mine.uid)
            + (select sum(pg_column_size(a)) from public.appearance_prefs a, mine where a.user_id = mine.uid)
            + (select sum(pg_column_size(p)) from public.playlists p, mine where p.user_id = mine.uid)
            + (select sum(pg_column_size(t)) from public.playlist_tracks t, mine where t.user_id = mine.uid)
            + (select sum(pg_column_size(f)) from public.favorite_tracks f, mine where f.user_id = mine.uid)
            + (select sum(pg_column_size(f)) from public.followed_playlists f, mine where f.user_id = mine.uid)
            + (select sum(pg_column_size(h)) from public.play_history h, mine where h.user_id = mine.uid)
            + (select sum(pg_column_size(c)) from public.legal_consents c, mine where c.user_id = mine.uid),
            0
        ),
        'counts', jsonb_build_object(
            'playlists', (select count(*) from public.playlists p, mine where p.user_id = mine.uid and p.deleted_at is null),
            'tracks', (select count(*) from public.playlist_tracks t, mine where t.user_id = mine.uid),
            'favorites', (select count(*) from public.favorite_tracks f, mine where f.user_id = mine.uid),
            'followed_playlists', (select count(*) from public.followed_playlists f, mine where f.user_id = mine.uid),
            'history', (select count(*) from public.play_history h, mine where h.user_id = mine.uid),
            'devices', (select count(*) from public.devices d, mine where d.user_id = mine.uid and d.revoked_at is null)
        ),
        'quota_bytes', 104857600
    )
$$;

-- ----------------------------------------------------------------------------
-- 5. Row Level Security : chacun ne voit que ses lignes, session active exigée
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.appearance_prefs enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_tracks enable row level security;
alter table public.favorite_tracks enable row level security;
alter table public.followed_playlists enable row level security;
alter table public.play_history enable row level security;
alter table public.devices enable row level security;
alter table public.legal_consents enable row level security;
alter table public.data_exports enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
    for select to authenticated
    using (id = auth.uid() and public.session_is_active());
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
    for insert to authenticated
    with check (id = auth.uid() and public.session_is_active());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
    for update to authenticated
    using (id = auth.uid() and public.session_is_active())
    with check (id = auth.uid() and public.session_is_active());
drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
    for delete to authenticated
    using (id = auth.uid() and public.session_is_active());

-- user_preferences
drop policy if exists "user_preferences_select_own" on public.user_preferences;
create policy "user_preferences_select_own" on public.user_preferences
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "user_preferences_insert_own" on public.user_preferences;
create policy "user_preferences_insert_own" on public.user_preferences
    for insert to authenticated
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "user_preferences_update_own" on public.user_preferences;
create policy "user_preferences_update_own" on public.user_preferences
    for update to authenticated
    using (user_id = auth.uid() and public.session_is_active())
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "user_preferences_delete_own" on public.user_preferences;
create policy "user_preferences_delete_own" on public.user_preferences
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- appearance_prefs
drop policy if exists "appearance_prefs_select_own" on public.appearance_prefs;
create policy "appearance_prefs_select_own" on public.appearance_prefs
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "appearance_prefs_insert_own" on public.appearance_prefs;
create policy "appearance_prefs_insert_own" on public.appearance_prefs
    for insert to authenticated
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "appearance_prefs_update_own" on public.appearance_prefs;
create policy "appearance_prefs_update_own" on public.appearance_prefs
    for update to authenticated
    using (user_id = auth.uid() and public.session_is_active())
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "appearance_prefs_delete_own" on public.appearance_prefs;
create policy "appearance_prefs_delete_own" on public.appearance_prefs
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- playlists
drop policy if exists "playlists_select_own" on public.playlists;
create policy "playlists_select_own" on public.playlists
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "playlists_insert_own" on public.playlists;
create policy "playlists_insert_own" on public.playlists
    for insert to authenticated
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "playlists_update_own" on public.playlists;
create policy "playlists_update_own" on public.playlists
    for update to authenticated
    using (user_id = auth.uid() and public.session_is_active())
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "playlists_delete_own" on public.playlists;
create policy "playlists_delete_own" on public.playlists
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- playlist_tracks (le morceau doit appartenir à une playlist de l'utilisateur)
drop policy if exists "playlist_tracks_select_own" on public.playlist_tracks;
create policy "playlist_tracks_select_own" on public.playlist_tracks
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "playlist_tracks_insert_own" on public.playlist_tracks;
create policy "playlist_tracks_insert_own" on public.playlist_tracks
    for insert to authenticated
    with check (
        user_id = auth.uid()
        and public.session_is_active()
        and exists (
            select 1 from public.playlists p
             where p.id = playlist_id and p.user_id = auth.uid()
        )
    );
drop policy if exists "playlist_tracks_update_own" on public.playlist_tracks;
create policy "playlist_tracks_update_own" on public.playlist_tracks
    for update to authenticated
    using (user_id = auth.uid() and public.session_is_active())
    with check (
        user_id = auth.uid()
        and public.session_is_active()
        and exists (
            select 1 from public.playlists p
             where p.id = playlist_id and p.user_id = auth.uid()
        )
    );
drop policy if exists "playlist_tracks_delete_own" on public.playlist_tracks;
create policy "playlist_tracks_delete_own" on public.playlist_tracks
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- favorite_tracks
drop policy if exists "favorite_tracks_select_own" on public.favorite_tracks;
create policy "favorite_tracks_select_own" on public.favorite_tracks
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "favorite_tracks_insert_own" on public.favorite_tracks;
create policy "favorite_tracks_insert_own" on public.favorite_tracks
    for insert to authenticated
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "favorite_tracks_update_own" on public.favorite_tracks;
create policy "favorite_tracks_update_own" on public.favorite_tracks
    for update to authenticated
    using (user_id = auth.uid() and public.session_is_active())
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "favorite_tracks_delete_own" on public.favorite_tracks;
create policy "favorite_tracks_delete_own" on public.favorite_tracks
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- followed_playlists
drop policy if exists "followed_playlists_select_own" on public.followed_playlists;
create policy "followed_playlists_select_own" on public.followed_playlists
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "followed_playlists_insert_own" on public.followed_playlists;
create policy "followed_playlists_insert_own" on public.followed_playlists
    for insert to authenticated
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "followed_playlists_update_own" on public.followed_playlists;
create policy "followed_playlists_update_own" on public.followed_playlists
    for update to authenticated
    using (user_id = auth.uid() and public.session_is_active())
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "followed_playlists_delete_own" on public.followed_playlists;
create policy "followed_playlists_delete_own" on public.followed_playlists
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- play_history
drop policy if exists "play_history_select_own" on public.play_history;
create policy "play_history_select_own" on public.play_history
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "play_history_insert_own" on public.play_history;
create policy "play_history_insert_own" on public.play_history
    for insert to authenticated
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "play_history_update_own" on public.play_history;
create policy "play_history_update_own" on public.play_history
    for update to authenticated
    using (user_id = auth.uid() and public.session_is_active())
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "play_history_delete_own" on public.play_history;
create policy "play_history_delete_own" on public.play_history
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- devices (révocation via RPC ; une session révoquée ne peut plus écrire)
drop policy if exists "devices_select_own" on public.devices;
create policy "devices_select_own" on public.devices
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "devices_insert_own" on public.devices;
create policy "devices_insert_own" on public.devices
    for insert to authenticated
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "devices_update_own" on public.devices;
create policy "devices_update_own" on public.devices
    for update to authenticated
    using (user_id = auth.uid() and public.session_is_active())
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "devices_delete_own" on public.devices;
create policy "devices_delete_own" on public.devices
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- legal_consents
drop policy if exists "legal_consents_select_own" on public.legal_consents;
create policy "legal_consents_select_own" on public.legal_consents
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "legal_consents_insert_own" on public.legal_consents;
create policy "legal_consents_insert_own" on public.legal_consents
    for insert to authenticated
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "legal_consents_update_own" on public.legal_consents;
create policy "legal_consents_update_own" on public.legal_consents
    for update to authenticated
    using (user_id = auth.uid() and public.session_is_active())
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "legal_consents_delete_own" on public.legal_consents;
create policy "legal_consents_delete_own" on public.legal_consents
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- data_exports
drop policy if exists "data_exports_select_own" on public.data_exports;
create policy "data_exports_select_own" on public.data_exports
    for select to authenticated
    using (user_id = auth.uid() and public.session_is_active());
drop policy if exists "data_exports_insert_own" on public.data_exports;
create policy "data_exports_insert_own" on public.data_exports
    for insert to authenticated
    with check (user_id = auth.uid() and public.session_is_active());
drop policy if exists "data_exports_delete_own" on public.data_exports;
create policy "data_exports_delete_own" on public.data_exports
    for delete to authenticated
    using (user_id = auth.uid() and public.session_is_active());

-- ----------------------------------------------------------------------------
-- 6. Privilèges : rien pour anon, CRUD (filtré par RLS) pour authenticated
-- ----------------------------------------------------------------------------
revoke all on table public.profiles from anon;
revoke all on table public.user_preferences from anon;
revoke all on table public.appearance_prefs from anon;
revoke all on table public.playlists from anon;
revoke all on table public.playlist_tracks from anon;
revoke all on table public.favorite_tracks from anon;
revoke all on table public.followed_playlists from anon;
revoke all on table public.play_history from anon;
revoke all on table public.devices from anon;
revoke all on table public.legal_consents from anon;
revoke all on table public.data_exports from anon;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.user_preferences to authenticated;
grant select, insert, update, delete on table public.appearance_prefs to authenticated;
grant select, insert, update, delete on table public.playlists to authenticated;
grant select, insert, update, delete on table public.playlist_tracks to authenticated;
grant select, insert, update, delete on table public.favorite_tracks to authenticated;
grant select, insert, update, delete on table public.followed_playlists to authenticated;
grant select, insert, update, delete on table public.play_history to authenticated;
grant select, insert, update, delete on table public.devices to authenticated;
grant select, insert, update, delete on table public.legal_consents to authenticated;
grant select, insert, update, delete on table public.data_exports to authenticated;

-- Fonctions : exécution réservée aux utilisateurs connectés
revoke all on function public.session_is_active() from public, anon;
revoke all on function public.revoke_device(uuid) from public, anon;
revoke all on function public.revoke_all_other_devices() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.export_my_data() from public, anon;
revoke all on function public.get_storage_usage() from public, anon;
revoke all on function public.handle_new_user() from public, anon;

grant execute on function public.session_is_active() to authenticated;
grant execute on function public.revoke_device(uuid) to authenticated;
grant execute on function public.revoke_all_other_devices() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.export_my_data() to authenticated;
grant execute on function public.get_storage_usage() to authenticated;
