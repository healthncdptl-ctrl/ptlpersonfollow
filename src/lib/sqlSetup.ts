export const SUPABASE_RLS_SQL = `-- ============================================================================
-- สคริปต์เปิดสิทธิ์ Schema, ตาราง และตั้งค่า Row Level Security (RLS) Policy
-- สำหรับระบบ "ติดตามบุคลากร" (tblpat, tblMeet, tblCal, tblnoteex)
-- นำไปวางและกด Run ใน Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. เปิดสิทธิ์เข้าถึง Schema public สำหรับ role anon และ authenticated
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. เปิดสิทธิ์ CRUD (เพิ่ม ลบ แก้ไข ค้นหา) บนตารางทั้ง 4 ตาราง
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblpat" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblMeet" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblCal" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblnoteex" TO anon, authenticated;

-- กรณีมี sequence สำหรับคอลัมน์อัตโนมัติ ให้เปิดสิทธิ์ใช้งาน sequence ด้วย
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. เปิดใช้งาน Row Level Security (RLS) ทั้ง 4 ตาราง
ALTER TABLE public."tblpat" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tblMeet" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tblCal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tblnoteex" ENABLE ROW LEVEL SECURITY;

-- 4. ตั้งค่า RLS Policy สำหรับตาราง tblpat (อ่าน, เพิ่ม, แก้ไข, ลบ)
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

-- 5. ตั้งค่า RLS Policy สำหรับตาราง tblMeet (ติดตามการนัด tblMeete)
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

-- 6. ตั้งค่า RLS Policy สำหรับตาราง tblCal (เกณฑ์พลังงานกิจกรรม)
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

-- 7. ตั้งค่า RLS Policy สำหรับตาราง tblnoteex (บันทึกกิจกรรมออกกำลังกาย)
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
`;
