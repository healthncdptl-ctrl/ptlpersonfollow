export const SUPABASE_FOLLOW_RLS_SQL = `-- ============================================================================
-- สคริปต์เปิดสิทธิ์ Schema, ตาราง และตั้งค่า Row Level Security (RLS) Policy
-- สำหรับตาราง tblfollow และ tblfollowresult (เพิ่ม ลบ แก้ไข ค้นหา)
-- นำไปวางและกด Run ใน Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. เปิดสิทธิ์เข้าถึง Schema public
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. เปิดสิทธิ์ CRUD (เพิ่ม ลบ แก้ไข ค้นหา) บนตาราง tblfollow และ tblfollowresult
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblfollow TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblfollowresult TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. เปิดใช้งาน Row Level Security (RLS)
ALTER TABLE public.tblfollow ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tblfollowresult ENABLE ROW LEVEL SECURITY;

-- 4. ตั้งค่า RLS Policy สำหรับตาราง tblfollow
DROP POLICY IF EXISTS "tblfollow_select_policy" ON public.tblfollow;
DROP POLICY IF EXISTS "tblfollow_insert_policy" ON public.tblfollow;
DROP POLICY IF EXISTS "tblfollow_update_policy" ON public.tblfollow;
DROP POLICY IF EXISTS "tblfollow_delete_policy" ON public.tblfollow;

CREATE POLICY "tblfollow_select_policy" ON public.tblfollow
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblfollow_insert_policy" ON public.tblfollow
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblfollow_update_policy" ON public.tblfollow
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblfollow_delete_policy" ON public.tblfollow
  FOR DELETE TO anon, authenticated USING (true);

-- 5. ตั้งค่า RLS Policy สำหรับตาราง tblfollowresult
DROP POLICY IF EXISTS "tblfollowresult_select_policy" ON public.tblfollowresult;
DROP POLICY IF EXISTS "tblfollowresult_insert_policy" ON public.tblfollowresult;
DROP POLICY IF EXISTS "tblfollowresult_update_policy" ON public.tblfollowresult;
DROP POLICY IF EXISTS "tblfollowresult_delete_policy" ON public.tblfollowresult;

CREATE POLICY "tblfollowresult_select_policy" ON public.tblfollowresult
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblfollowresult_insert_policy" ON public.tblfollowresult
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblfollowresult_update_policy" ON public.tblfollowresult
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblfollowresult_delete_policy" ON public.tblfollowresult
  FOR DELETE TO anon, authenticated USING (true);
`;

export const SUPABASE_RLS_SQL = `-- ============================================================================
-- สคริปต์เปิดสิทธิ์ Schema, ตาราง และตั้งค่า Row Level Security (RLS) Policy
-- สำหรับระบบ "ติดตามบุคลากร" (tblpat, tblMeet, tblCal, tblnoteex, tblfollow, tblfollowresult)
-- นำไปวางและกด Run ใน Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 0. เพิ่มคอลัมน์ status ในตาราง tblpat (หากยังไม่มี)
ALTER TABLE public."tblpat" ADD COLUMN IF NOT EXISTS status text;

-- 1. เปิดสิทธิ์เข้าถึง Schema public สำหรับ role anon และ authenticated
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. เปิดสิทธิ์ CRUD (เพิ่ม ลบ แก้ไข ค้นหา) บนตารางทั้งหมด
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblpat" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblMeet" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblCal" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblnoteex" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblfollow TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblfollowresult TO anon, authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. เปิดใช้งาน Row Level Security (RLS)
ALTER TABLE public."tblpat" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tblMeet" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tblCal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tblnoteex" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tblfollow ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tblfollowresult ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policy: tblpat
DROP POLICY IF EXISTS "tblpat_select_policy" ON public."tblpat";
DROP POLICY IF EXISTS "tblpat_insert_policy" ON public."tblpat";
DROP POLICY IF EXISTS "tblpat_update_policy" ON public."tblpat";
DROP POLICY IF EXISTS "tblpat_delete_policy" ON public."tblpat";

CREATE POLICY "tblpat_select_policy" ON public."tblpat"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblpat_insert_policy" ON public."tblpat"
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblpat_update_policy" ON public."tblpat"
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblpat_delete_policy" ON public."tblpat"
  FOR DELETE TO anon, authenticated USING (true);

-- 5. RLS Policy: tblMeet
DROP POLICY IF EXISTS "tblMeet_select_policy" ON public."tblMeet";
DROP POLICY IF EXISTS "tblMeet_insert_policy" ON public."tblMeet";
DROP POLICY IF EXISTS "tblMeet_update_policy" ON public."tblMeet";
DROP POLICY IF EXISTS "tblMeet_delete_policy" ON public."tblMeet";

CREATE POLICY "tblMeet_select_policy" ON public."tblMeet"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblMeet_insert_policy" ON public."tblMeet"
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblMeet_update_policy" ON public."tblMeet"
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblMeet_delete_policy" ON public."tblMeet"
  FOR DELETE TO anon, authenticated USING (true);

-- 6. RLS Policy: tblCal
DROP POLICY IF EXISTS "tblCal_select_policy" ON public."tblCal";
DROP POLICY IF EXISTS "tblCal_insert_policy" ON public."tblCal";
DROP POLICY IF EXISTS "tblCal_update_policy" ON public."tblCal";
DROP POLICY IF EXISTS "tblCal_delete_policy" ON public."tblCal";

CREATE POLICY "tblCal_select_policy" ON public."tblCal"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblCal_insert_policy" ON public."tblCal"
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblCal_update_policy" ON public."tblCal"
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblCal_delete_policy" ON public."tblCal"
  FOR DELETE TO anon, authenticated USING (true);

-- 7. RLS Policy: tblnoteex
DROP POLICY IF EXISTS "tblnoteex_select_policy" ON public."tblnoteex";
DROP POLICY IF EXISTS "tblnoteex_insert_policy" ON public."tblnoteex";
DROP POLICY IF EXISTS "tblnoteex_update_policy" ON public."tblnoteex";
DROP POLICY IF EXISTS "tblnoteex_delete_policy" ON public."tblnoteex";

CREATE POLICY "tblnoteex_select_policy" ON public."tblnoteex"
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblnoteex_insert_policy" ON public."tblnoteex"
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblnoteex_update_policy" ON public."tblnoteex"
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblnoteex_delete_policy" ON public."tblnoteex"
  FOR DELETE TO anon, authenticated USING (true);

-- 8. RLS Policy: tblfollow
DROP POLICY IF EXISTS "tblfollow_select_policy" ON public.tblfollow;
DROP POLICY IF EXISTS "tblfollow_insert_policy" ON public.tblfollow;
DROP POLICY IF EXISTS "tblfollow_update_policy" ON public.tblfollow;
DROP POLICY IF EXISTS "tblfollow_delete_policy" ON public.tblfollow;

CREATE POLICY "tblfollow_select_policy" ON public.tblfollow
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblfollow_insert_policy" ON public.tblfollow
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblfollow_update_policy" ON public.tblfollow
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblfollow_delete_policy" ON public.tblfollow
  FOR DELETE TO anon, authenticated USING (true);

-- 9. RLS Policy: tblfollowresult
DROP POLICY IF EXISTS "tblfollowresult_select_policy" ON public.tblfollowresult;
DROP POLICY IF EXISTS "tblfollowresult_insert_policy" ON public.tblfollowresult;
DROP POLICY IF EXISTS "tblfollowresult_update_policy" ON public.tblfollowresult;
DROP POLICY IF EXISTS "tblfollowresult_delete_policy" ON public.tblfollowresult;

CREATE POLICY "tblfollowresult_select_policy" ON public.tblfollowresult
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblfollowresult_insert_policy" ON public.tblfollowresult
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblfollowresult_update_policy" ON public.tblfollowresult
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblfollowresult_delete_policy" ON public.tblfollowresult
  FOR DELETE TO anon, authenticated USING (true);
`;
