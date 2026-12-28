-- ============================================================
-- ลูกค้ากด "ได้รับสินค้าแล้ว" เอง (หน้า /orders/) = ออเดอร์เป็น delivered ในระบบร้านทันที
-- เดิมปุ่มนี้เปลี่ยนแค่ในเครื่องลูกค้า ร้านไม่เห็น และลูกค้าแจ้งปัญหา/ขอคืนเงินไม่ได้จนกว่าร้านหรือระบบจะปิดให้
-- ทำได้เฉพาะออเดอร์ที่ส่งแล้ว ต้องมี token ของออเดอร์ · ย้อนกลับไม่ได้ · ไม่แตะสถานะการชำระเงิน
-- ช่วงขอคืนเงิน (refund_days) เริ่มนับจากตอนกด เหมือนตอนร้านกดให้
-- ============================================================
create function public.customer_confirm_received(p_order_no text, p_token uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders
   where order_no = upper(btrim(p_order_no)) and public_token = p_token for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- กดซ้ำ หรือร้าน/ขนส่งปิดให้ก่อนแล้ว = สำเร็จเหมือนเดิม (ไม่เลื่อนวันที่ได้รับ)
  if o.status = 'delivered' then return public.order_public_view(o.id); end if;
  if o.status <> 'shipped' then raise exception 'not_shipped' using errcode = 'P0001'; end if;

  update public.orders set status = 'delivered', delivered_at = now() where id = o.id;
  perform public.emit_event(o.id, 'order.status_changed', jsonb_build_object('to', 'delivered', 'by', 'customer'), 'customer');
  return public.order_public_view(o.id);
end;
$$;

revoke all on function public.customer_confirm_received(text, uuid) from public;
grant execute on function public.customer_confirm_received(text, uuid) to anon, authenticated, service_role;
