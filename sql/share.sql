-- 分享给爸爸：凭分享链接里的口令只读记录、留言。
-- 口令存在 app_data 的 share 键（{"token": "..."}），留言存在 daddy_notes 键。
-- 这些函数用 security definer 绕过 RLS，所以每个函数都先核对口令。

create or replace function public.fitness_share_owner(p_token text)
returns uuid language sql stable security definer set search_path = public as $$
  select user_id from app_data
  where k = 'share' and p_token is not null and length(p_token) >= 20 and v->>'token' = p_token
  limit 1;
$$;

create or replace function public.fitness_get_shared(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := fitness_share_owner(p_token);
begin
  if uid is null then return null; end if;
  return jsonb_build_object(
    'checkins', coalesce((select v from app_data where user_id = uid and k = 'checkins'), '{}'::jsonb),
    'weights',  coalesce((select v from app_data where user_id = uid and k = 'weights'), '{}'::jsonb),
    'notes',    coalesce((select v from app_data where user_id = uid and k = 'daddy_notes'), '[]'::jsonb)
  );
end $$;

create or replace function public.fitness_add_shared_note(p_token text, p_day text, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := fitness_share_owner(p_token); cur jsonb; item jsonb; t text := btrim(coalesce(p_text, ''));
begin
  if uid is null then raise exception '链接已失效'; end if;
  if length(t) = 0 or length(t) > 500 then raise exception '留言要在 1 到 500 字之间'; end if;
  if p_day is null or p_day !~ '^\d{4}-\d{2}-\d{2}$' then raise exception '日期格式不对'; end if;
  select v into cur from app_data where user_id = uid and k = 'daddy_notes' for update;
  cur := coalesce(cur, '[]'::jsonb);
  while jsonb_array_length(cur) >= 500 loop cur := cur - 0; end loop;
  item := jsonb_build_object(
    'id', substr(md5(random()::text || clock_timestamp()::text), 1, 12),
    'day', p_day,
    'text', t,
    'at', to_char(now() at time zone 'Asia/Hong_Kong', 'YYYY-MM-DD"T"HH24:MI'));
  insert into app_data (user_id, k, v, updated_at) values (uid, 'daddy_notes', cur || jsonb_build_array(item), now())
  on conflict (user_id, k) do update set v = excluded.v, updated_at = now();
  return item;
end $$;

create or replace function public.fitness_delete_shared_note(p_token text, p_id text)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := fitness_share_owner(p_token); cur jsonb;
begin
  if uid is null then raise exception '链接已失效'; end if;
  select v into cur from app_data where user_id = uid and k = 'daddy_notes' for update;
  if cur is null then return false; end if;
  update app_data
    set v = coalesce((select jsonb_agg(e) from jsonb_array_elements(cur) e where e->>'id' is distinct from p_id), '[]'::jsonb),
        updated_at = now()
    where user_id = uid and k = 'daddy_notes';
  return true;
end $$;

revoke all on function public.fitness_share_owner(text) from public, anon, authenticated;
revoke all on function public.fitness_get_shared(text) from public;
revoke all on function public.fitness_add_shared_note(text, text, text) from public;
revoke all on function public.fitness_delete_shared_note(text, text) from public;
grant execute on function public.fitness_get_shared(text) to anon, authenticated;
grant execute on function public.fitness_add_shared_note(text, text, text) to anon, authenticated;
grant execute on function public.fitness_delete_shared_note(text, text) to anon, authenticated;
