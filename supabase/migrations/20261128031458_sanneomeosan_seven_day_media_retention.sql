create or replace function public.travel_posts_set_expiry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
    if new.kind <> old.kind then raise exception 'Post kind cannot change'; end if;
    if new.author_id <> old.author_id then raise exception 'Post author cannot change'; end if;
  end if;
  new.expires_at := case when new.kind in ('forest','postcard') then new.created_at + interval '168 hours' else null end;
  return new;
end;
$$;
revoke all on function public.travel_posts_set_expiry() from public, anon, authenticated;
update public.travel_posts
set expires_at = created_at + interval '168 hours'
where kind in ('forest','postcard')
and expires_at is distinct from created_at + interval '168 hours';
