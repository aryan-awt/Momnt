-- Momnt: run once, in a NEW Supabase project → SQL Editor
create table profiles (id uuid primary key references auth.users on delete cascade, name text not null check (char_length(name) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 120), avatar_path text check (avatar_path like id::text || '/%'));
create table codes (user_id uuid primary key references profiles on delete cascade, code text not null unique default substr(replace(gen_random_uuid()::text,'-',''),1,12));
create table friends (a uuid not null references profiles on delete cascade, b uuid not null references profiles on delete cascade,
  accepted boolean not null default false, blocked_by uuid, primary key (a,b), check (a <> b));
create unique index friends_pair on friends (least(a,b), greatest(a,b));
-- only a rough grid square is stored, never the exact position
create table presence (user_id uuid primary key references profiles on delete cascade, x int not null, y int not null, until timestamptz not null);
create table posts (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references profiles on delete cascade,
  note text not null default '' check (char_length(note) <= 140), photo_path text not null unique, created_at timestamptz not null default now());
create table reactions (post_id uuid references posts on delete cascade, user_id uuid default auth.uid() references profiles on delete cascade,
  emoji text not null check (char_length(emoji) <= 8), primary key (post_id,user_id));
create table comments (id uuid primary key default gen_random_uuid(), post_id uuid not null references posts on delete cascade,
  user_id uuid not null default auth.uid() references profiles on delete cascade, body text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now());

create function is_friend(u uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from friends where accepted and blocked_by is null and ((a = auth.uid() and b = u) or (b = auth.uid() and a = u))) $$;
create function is_blocked(u uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from friends where blocked_by is not null and ((a = auth.uid() and b = u) or (b = auth.uid() and a = u))) $$;
create function is_nearby(u uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from presence me join presence p on abs(p.x - me.x) <= 1 and abs(p.y - me.y) <= 1
     where me.user_id = auth.uid() and p.user_id = u and me.until > now() and p.until > now()) $$;
create function can_see_profile(u uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select u = auth.uid() or (not is_blocked(u) and (is_nearby(u) or exists (select 1 from friends where (a = auth.uid() and b = u) or (b = auth.uid() and a = u)))) $$;
create function can_see(p uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from posts where id = p and (user_id = auth.uid() or (is_friend(user_id) and created_at > now() - interval '24 hours'))) $$;

create function ensure_profile(display text) returns void language plpgsql security definer set search_path = public as $$ begin
  insert into profiles (id,name) values (auth.uid(), left(coalesce(nullif(trim(display),''),'Friend'),30)) on conflict do nothing;
  insert into codes (user_id) values (auth.uid()) on conflict do nothing;
end $$;
create function my_code() returns text language sql stable security definer set search_path = public as $$ select code from codes where user_id = auth.uid() $$;
create function relation(other uuid) returns text language sql stable security definer set search_path = public as
  $$ select coalesce((select case when blocked_by is not null then 'blocked' when accepted then 'friend' when a = auth.uid() then 'outgoing' else 'incoming' end
     from friends where (a = auth.uid() and b = other) or (b = auth.uid() and a = other)), 'none') $$;
create function my_friends() returns table (id uuid, name text, bio text, avatar_path text, state text) language sql stable security definer set search_path = public as
  $$ select p.id, p.name, p.bio, p.avatar_path, case when f.accepted then 'friend' when f.a = auth.uid() then 'outgoing' else 'incoming' end
     from friends f join profiles p on p.id = case when f.a = auth.uid() then f.b else f.a end
     where (f.a = auth.uid() or f.b = auth.uid()) and f.blocked_by is null order by p.name $$;
create function request_friend(other uuid) returns void language plpgsql security definer set search_path = public as $$ begin
  if not is_nearby(other) then raise exception 'They are no longer nearby. Ask them for an invite link.'; end if;
  insert into friends (a,b) values (auth.uid(), other) on conflict do nothing;
end $$;
create function add_by_code(invite text) returns void language plpgsql security definer set search_path = public as $$
declare other uuid; begin
  select user_id into other from codes where code = lower(trim(invite));
  if other is null then raise exception 'That invite link does not work.'; end if;
  if other <> auth.uid() then insert into friends (a,b) values (auth.uid(), other) on conflict do nothing; end if;
end $$;
create function accept_friend(other uuid) returns void language sql security definer set search_path = public as
  $$ update friends set accepted = true where a = other and b = auth.uid() and blocked_by is null $$;
create function remove_friend(other uuid) returns void language sql security definer set search_path = public as
  $$ delete from friends where ((a = auth.uid() and b = other) or (b = auth.uid() and a = other)) and (blocked_by is null or blocked_by = auth.uid()) $$;
create function block_user(other uuid) returns void language plpgsql security definer set search_path = public as $$ begin
  if not can_see_profile(other) then return; end if;
  update friends set blocked_by = auth.uid(), accepted = false where blocked_by is null and ((a = auth.uid() and b = other) or (b = auth.uid() and a = other));
  insert into friends (a,b,blocked_by) values (auth.uid(), other, auth.uid()) on conflict do nothing;
end $$;
create function go_nearby(lat double precision, lng double precision) returns table (id uuid, name text, bio text, avatar_path text)
language plpgsql security definer set search_path = public as $$ begin
  insert into presence values (auth.uid(), floor(lat / 0.005), floor(lng / 0.005), now() + interval '10 minutes')
    on conflict (user_id) do update set x = excluded.x, y = excluded.y, until = excluded.until;
  delete from presence pr where pr.until < now();
  return query select p.id, p.name, p.bio, p.avatar_path from profiles p where p.id <> auth.uid() and is_nearby(p.id) and not is_blocked(p.id) limit 30;
end $$;
create function hide_nearby() returns void language sql security definer set search_path = public as $$ delete from presence where user_id = auth.uid() $$;
-- the server, not the phone, decides when a post was made
create function stamp() returns trigger language plpgsql as $$ begin new.created_at = now(); return new; end $$;
create trigger posts_stamp before insert on posts for each row execute function stamp();
create trigger comments_stamp before insert on comments for each row execute function stamp();

alter table profiles enable row level security;
alter table codes enable row level security;
alter table friends enable row level security;
alter table presence enable row level security;
alter table posts enable row level security;
alter table reactions enable row level security;
alter table comments enable row level security;
-- codes, friends and presence have no policies: only the functions above touch them

create policy p_read on profiles for select to authenticated using (can_see_profile(id));
create policy p_edit on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy post_read on posts for select to authenticated using (user_id = auth.uid() or (is_friend(user_id) and created_at > now() - interval '24 hours'));
create policy post_add on posts for insert to authenticated with check (user_id = auth.uid() and photo_path like auth.uid()::text || '/%');
create policy post_del on posts for delete to authenticated using (user_id = auth.uid());
create policy r_read on reactions for select to authenticated using (can_see(post_id));
create policy r_add on reactions for insert to authenticated with check (user_id = auth.uid() and can_see(post_id));
create policy r_edit on reactions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and can_see(post_id));
create policy r_del on reactions for delete to authenticated using (user_id = auth.uid());
create policy cm_read on comments for select to authenticated using (can_see(post_id) and not is_blocked(user_id));
create policy cm_add on comments for insert to authenticated with check (user_id = auth.uid() and can_see(post_id));

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
  ('photos','photos',false,2097152,array['image/jpeg']), ('avatars','avatars',false,524288,array['image/jpeg']);
create policy ph_add on storage.objects for insert to authenticated with check (bucket_id in ('photos','avatars') and (storage.foldername(name))[1] = auth.uid()::text);
create policy ph_del on storage.objects for delete to authenticated using (bucket_id in ('photos','avatars') and (storage.foldername(name))[1] = auth.uid()::text);
create policy ph_read on storage.objects for select to authenticated using (
  (bucket_id = 'photos' and ((storage.foldername(name))[1] = auth.uid()::text or exists (select 1 from public.posts p where p.photo_path = name and public.can_see(p.id))))
  or (bucket_id = 'avatars' and public.can_see_profile(((storage.foldername(name))[1])::uuid)));
