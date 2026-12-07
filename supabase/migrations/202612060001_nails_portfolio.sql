begin;

create table public.nails_admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.nails_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

create unique index nails_categories_unique_name
  on public.nails_categories (lower(name));

create table public.nails_photos (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.nails_categories (id) on delete restrict,
  storage_path text not null unique check (
    storage_path ~ '^(uploads/[a-f0-9-]{36}\.webp|originales/[a-z0-9-]+\.(jpg|png))$'
  ),
  created_at timestamptz not null default now()
);

create index nails_photos_category_idx on public.nails_photos (category_id);

alter table public.nails_admin_users enable row level security;
alter table public.nails_categories enable row level security;
alter table public.nails_photos enable row level security;

revoke all on public.nails_admin_users, public.nails_categories, public.nails_photos
  from public, anon, authenticated;
grant select on public.nails_admin_users to authenticated;
grant select on public.nails_categories, public.nails_photos to anon, authenticated;
grant insert (name), update (name), delete on public.nails_categories to authenticated;
grant insert (category_id, storage_path), delete on public.nails_photos to authenticated;
grant all on public.nails_admin_users, public.nails_categories, public.nails_photos
  to service_role;

create policy "Nails admins can see their own membership"
  on public.nails_admin_users for select to authenticated
  using (user_id = (select auth.uid()));

create function public.nails_is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.nails_admin_users where user_id = (select auth.uid())
  );
$$;

revoke all on function public.nails_is_admin() from public, anon, authenticated;
grant execute on function public.nails_is_admin() to authenticated;

create policy "Public can see Nails categories"
  on public.nails_categories for select to anon, authenticated using (true);
create policy "Nails admins can create categories"
  on public.nails_categories for insert to authenticated
  with check ((select public.nails_is_admin()));
create policy "Nails admins can rename categories"
  on public.nails_categories for update to authenticated
  using ((select public.nails_is_admin()))
  with check ((select public.nails_is_admin()));
create policy "Nails admins can delete empty categories"
  on public.nails_categories for delete to authenticated
  using ((select public.nails_is_admin()));

insert into public.nails_categories (name, created_at) values
  ('Kapping gel', now()),
  ('Soft gel', now() + interval '1 microsecond'),
  ('Semipermanente', now() + interval '2 microseconds');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nails-portfolio', 'nails-portfolio', true, 1572864, array['image/webp', 'image/jpeg', 'image/png']);

create policy "Nails admins can list portfolio files"
  on storage.objects for select to authenticated
  using (bucket_id = 'nails-portfolio' and (select public.nails_is_admin()));
create policy "Nails admins can upload portfolio files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'nails-portfolio'
    and (select public.nails_is_admin())
    and name ~ '^(uploads/[a-f0-9-]{36}\.webp|originales/[a-z0-9-]+\.(jpg|png))$'
  );
create policy "Nails admins can remove unreferenced portfolio files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'nails-portfolio'
    and (select public.nails_is_admin())
    and not exists (select 1 from public.nails_photos where storage_path = name)
  );

create policy "Public can see Nails photos"
  on public.nails_photos for select to anon, authenticated using (true);
create policy "Nails admins can add uploaded photos"
  on public.nails_photos for insert to authenticated
  with check (
    (select public.nails_is_admin())
    and exists (
      select 1 from storage.objects
      where bucket_id = 'nails-portfolio' and name = storage_path
    )
  );
create policy "Nails admins can remove photos"
  on public.nails_photos for delete to authenticated
  using ((select public.nails_is_admin()));

commit;
