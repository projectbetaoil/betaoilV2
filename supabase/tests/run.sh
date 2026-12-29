#!/bin/bash
# ทดสอบ migration ระบบหลังบ้านกับ Postgres ในเครื่อง (ไม่แตะฐานข้อมูลจริง)
# ใช้: PGHOST=/tmp PGPORT=5432 PGUSER=postgres bash supabase/tests/run.sh
# 00 = จำลอง auth/storage/roles ของ Supabase แล้วรัน migration ทุกไฟล์ตามลำดับ (เหมือนสร้างโปรเจกต์ใหม่)
set -euo pipefail
cd "$(dirname "$0")/../.."
P="psql -v ON_ERROR_STOP=1 -q"
DB=betaoil_test
$P -d postgres -c "drop database if exists $DB" -c "create database $DB"
$P -d $DB -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do $P -d $DB -f "$f"; done
cat supabase/tests/back_office_test.sql supabase/tests/customer_accounts_test.sql supabase/tests/cancel_refund_test.sql supabase/tests/admin_analytics_test.sql supabase/tests/auto_deliver_test.sql supabase/tests/chat_rate_test.sql supabase/tests/slip_test.sql supabase/tests/track_by_phone_test.sql supabase/tests/confirm_received_test.sql supabase/tests/card_pay_test.sql supabase/tests/favorites_test.sql supabase/tests/reviews_test.sql | $P -d $DB 2>&1 | grep -E "ok:|FAIL|ERROR" | sed "s/.*NOTICE:  //"
