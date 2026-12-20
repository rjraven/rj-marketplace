-- RJ's Marketplace: public photo bucket "listing-images".
-- Anyone can view photos and upload new ones into listings/; images only
-- (JPG, PNG, WebP, GIF), max 5 MB. Nobody can change or delete photos through the API.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listing-images',
  'listing-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view listing images" on storage.objects;
create policy "Anyone can view listing images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'listing-images');

drop policy if exists "Anyone can upload listing images" on storage.objects;
create policy "Anyone can upload listing images"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = 'listings'
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp', 'gif')
  );

-- No UPDATE or DELETE policies for this bucket = uploads cannot be replaced or removed.
