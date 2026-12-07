begin;

alter table public.nails_photos
  drop constraint nails_photos_storage_path_check,
  add constraint nails_photos_storage_path_check check (
    storage_path ~ '^(uploads/[a-f0-9-]{36}\.(webp|jpg)|originales/[a-z0-9-]+\.(jpg|png))$'
  );

alter policy "Nails admins can upload portfolio files"
  on storage.objects
  with check (
    bucket_id = 'nails-portfolio'
    and (select public.nails_is_admin())
    and name ~ '^(uploads/[a-f0-9-]{36}\.(webp|jpg)|originales/[a-z0-9-]+\.(jpg|png))$'
  );

commit;
