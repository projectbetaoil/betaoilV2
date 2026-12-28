-- ลูกค้าติดตามสถานะด้วยเบอร์โทรอย่างเดียว
-- ใครที่รู้เบอร์คนอื่นก็ค้นได้ จึงคืนแค่สถานะกับวันที่ และเลขออเดอร์ที่ปิดบางส่วน
-- ไม่คืนชื่อ ที่อยู่ สินค้า ยอด เลขพัสดุ สลิป หรือ token (ไม่มี token = ยกเลิก/ขอคืนเงิน/แนบสลิปไม่ได้)

-- นับการค้นต่อ 10 นาที ใช้ตาราง chat_rate เดิม (ค่าเข้ารหัสทางเดียว ไม่เก็บเบอร์หรือ IP ตรงๆ แถวเก่าลบภายในชั่วโมง)
create function public.lookup_hit(p_kind text, p_value text, p_max integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_win timestamptz := date_bin('10 minutes', now(), 'epoch');
  v_hits integer;
begin
  if p_value is null then return true; end if;
  insert into public.chat_rate as r (key, minute)
    values (p_kind || ':' || left(encode(sha256(convert_to(v_win::text || p_value, 'UTF8')), 'hex'), 40), v_win)
    on conflict (key, minute) do update set hits = r.hits + 1 returning hits into v_hits;
  return v_hits <= p_max;
end;
$$;
revoke all on function public.lookup_hit(text, text, integer) from public, anon, authenticated;

-- เบอร์เดียวไม่เกิน 10 ครั้ง เครื่องเดียวไม่เกิน 30 ครั้ง ต่อ 10 นาที (มือถือหลายเครื่องใช้ IP ร่วมกันได้ จึงเผื่อไว้)
create function public.guard_lookup(p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  v_ip text := coalesce(h ->> 'cf-connecting-ip', btrim(split_part(h ->> 'x-forwarded-for', ',', 1)));
begin
  delete from public.chat_rate where minute < now() - interval '1 hour';
  if not public.lookup_hit('ip', v_ip, 30) or not public.lookup_hit('tel', p_phone, 10) then
    raise exception 'too_many_requests' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function public.guard_lookup(text) from public, anon, authenticated;

create function public.track_by_phone(p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if v_phone !~ '^0[0-9]{8,9}$' then raise exception 'invalid_phone' using errcode = 'P0001'; end if;
  perform public.guard_lookup(v_phone);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'hint', 'BO-••••' || right(o.order_no, 2),
      'status', o.status,
      'courier_status', o.courier_status,
      'created_at', o.created_at,
      'updated_at', coalesce(o.cancelled_at, o.delivered_at, o.shipped_at, o.confirmed_at)
    ) order by o.created_at desc)
    from (select * from public.orders
          where phone = v_phone and created_at > now() - interval '90 days'
          order by created_at desc limit 5) o
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.track_by_phone(text) from public;
grant execute on function public.track_by_phone(text) to anon, authenticated, service_role;

-- ค้นด้วยเลข + เบอร์: จำกัดจำนวนครั้งด้วย กันเดาเลขออเดอร์จากส่วนที่เห็น (ค้นด้วย token ไม่จำกัด)
create or replace function public.track_order(p_order_no text, p_token uuid default null, p_phone text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id bigint;
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '');
begin
  if p_token is null and v_phone is not null then perform public.guard_lookup(v_phone); end if;
  select id into v_id from public.orders
   where order_no = upper(btrim(p_order_no))
     and ((p_token is not null and public_token = p_token) or (v_phone is not null and phone = v_phone));
  if v_id is null then return null; end if;
  return public.order_public_view(v_id);
end;
$$;
