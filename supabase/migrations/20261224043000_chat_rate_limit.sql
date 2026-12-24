-- กันข้อความรัวจากหน้าแชตเข้ากลุ่ม Lark (Edge Function chat-notify เป็นผู้เรียก)
-- เก็บแค่จำนวนครั้งต่อนาที ไม่เก็บข้อความ ไม่เก็บ IP (key เป็นค่าที่เข้ารหัสทางเดียวจาก Edge Function) แถวเก่าลบเองภายในชั่วโมง
create table public.chat_rate (
  key text not null,
  minute timestamptz not null,
  hits integer not null default 1,
  primary key (key, minute)
);
alter table public.chat_rate enable row level security;
revoke all on public.chat_rate from public, anon, authenticated;

-- true = ส่งต่อได้ · ผู้เข้าชมหนึ่งคนไม่เกิน 10 ข้อความ/นาที ทั้งเว็บไม่เกิน 60 ข้อความ/นาที
create function public.chat_hit(p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_min timestamptz := date_trunc('minute', now());
  v_hits integer;
begin
  delete from public.chat_rate where minute < now() - interval '1 hour';
  insert into public.chat_rate as r (key, minute) values (left(p_key, 64), v_min)
    on conflict (key, minute) do update set hits = r.hits + 1 returning hits into v_hits;
  if v_hits > 10 then return false; end if;
  insert into public.chat_rate as r (key, minute) values ('all', v_min)
    on conflict (key, minute) do update set hits = r.hits + 1 returning hits into v_hits;
  return v_hits <= 60;
end;
$$;
revoke all on function public.chat_hit(text) from public, anon, authenticated;
grant execute on function public.chat_hit(text) to service_role;
