begin;

alter table public.nails_photos add column sort_order integer check (sort_order >= 0);
create index nails_photos_display_idx
  on public.nails_photos (category_id, sort_order, created_at, id);
grant update (sort_order, storage_path) on public.nails_photos to authenticated;

create policy "Nails admins can update uploaded photos"
  on public.nails_photos for update to authenticated
  using ((select public.nails_is_admin()))
  with check (
    (select public.nails_is_admin())
    and exists (
      select 1 from storage.objects
      where bucket_id = 'nails-portfolio' and name = storage_path
    )
  );

create function public.nails_reorder_photos(
  target_category uuid, previous_order uuid[], new_order uuid[]
)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  current_order uuid[];
begin
  if not public.nails_is_admin() then
    raise exception 'Portfolio admin required' using errcode = '42501';
  end if;
  perform 1 from public.nails_categories where id = target_category for update;
  if not found then
    raise exception 'Category changed' using errcode = '40001';
  end if;
  select coalesce(array_agg(id order by sort_order, created_at, id), array[]::uuid[])
    into current_order from public.nails_photos where category_id = target_category;
  if current_order is distinct from previous_order
    or coalesce(cardinality(new_order), -1) <> cardinality(current_order)
    or not (new_order @> current_order)
  then
    raise exception 'Photo order changed' using errcode = '40001';
  end if;
  update public.nails_photos as photo set sort_order = (ordered.position - 1)::integer
    from unnest(new_order) with ordinality as ordered(id, position)
    where photo.category_id = target_category and photo.id = ordered.id;
end;
$$;

create function public.nails_remove_category(target_category uuid, expected_photos uuid[])
returns text[] language plpgsql security invoker set search_path = '' as $$
declare
  removed_paths text[];
  current_photos uuid[];
begin
  if not public.nails_is_admin() then
    raise exception 'Portfolio admin required' using errcode = '42501';
  end if;
  perform 1 from public.nails_categories where id = target_category for update;
  if not found then
    raise exception 'Category changed' using errcode = '40001';
  end if;
  select coalesce(array_agg(id), array[]::uuid[]) into current_photos
    from public.nails_photos where category_id = target_category;
  if coalesce(cardinality(expected_photos), -1) <> cardinality(current_photos)
    or not (expected_photos @> current_photos)
  then
    raise exception 'Category photos changed' using errcode = '40001';
  end if;
  with removed as (
    delete from public.nails_photos where category_id = target_category returning storage_path
  )
  select coalesce(array_agg(storage_path), array[]::text[]) into removed_paths from removed;
  delete from public.nails_categories where id = target_category;
  return removed_paths;
end;
$$;

revoke all on function public.nails_reorder_photos(uuid, uuid[], uuid[]),
  public.nails_remove_category(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.nails_reorder_photos(uuid, uuid[], uuid[]),
  public.nails_remove_category(uuid, uuid[]) to authenticated;

commit;
