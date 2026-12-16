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

export const SUPABASE_POSITION_RLS_SQL = `-- ============================================================================
-- สคริปต์เปิดสิทธิ์ Schema, ตาราง tblposition (เพิ่ม ลบ แก้ไข ค้นหา)
-- และตั้งค่า Row Level Security (RLS) Policy สำหรับตาราง tblposition
-- นำไปวางและกด Run ใน Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 0. สร้างตาราง tblposition (หากยังไม่มี)
CREATE TABLE IF NOT EXISTS public.tblposition (
  position text PRIMARY KEY
);

-- 1. เปิดสิทธิ์เข้าถึง Schema public
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. เปิดสิทธิ์เข้าถึงตาราง tblposition (เพิ่ม ลบ แก้ไข ค้นหา)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblposition TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. เปิดใช้งาน Row Level Security (RLS) สำหรับตาราง tblposition
ALTER TABLE public.tblposition ENABLE ROW LEVEL SECURITY;

-- 4. ตั้งค่า Row Level Security (RLS) Policy สำหรับตาราง tblposition
DROP POLICY IF EXISTS "tblposition_select_policy" ON public.tblposition;
DROP POLICY IF EXISTS "tblposition_insert_policy" ON public.tblposition;
DROP POLICY IF EXISTS "tblposition_update_policy" ON public.tblposition;
DROP POLICY IF EXISTS "tblposition_delete_policy" ON public.tblposition;

CREATE POLICY "tblposition_select_policy" ON public.tblposition
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "tblposition_insert_policy" ON public.tblposition
  FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "tblposition_update_policy" ON public.tblposition
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "tblposition_delete_policy" ON public.tblposition
  FOR DELETE TO anon, authenticated USING (true);
`;

export const SUPABASE_BMI_RLS_SQL = `-- ============================================================================
-- สคริปต์เปิดสิทธิ์ Schema, ตาราง tblbmi (เพิ่ม ลบ แก้ไข ค้นหา)
-- และตั้งค่า Row Level Security (RLS) Policy สำหรับตาราง tblbmi
-- นำไปวางและกด Run ใน Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 0. สร้างตาราง tblbmi (หากยังไม่มี)
CREATE TABLE IF NOT EXISTS public.tblbmi (
  hn bigint PRIMARY KEY,
  title text,
  fname text,
  lname text,
  position text,
  dept text,
  mobile text,
  team text,
  sex text,
  age numeric,
  hight numeric,
  weight numeric,
  bmi numeric,
  rebmi text,
  systolic numeric,
  diastolic numeric,
  fbs numeric,
  dm text,
  rebp text,
  ht text,
  beforeweight numeric,
  beforebmi numeric,
  f01 text,
  f02 text,
  f03 text,
  f04 text,
  f05 text,
  ex01 text,
  ex02 text,
  totalbev numeric,
  perbev numeric,
  weight01 numeric,
  bmi01 numeric,
  weight02 numeric,
  bmi02 numeric,
  weight03 numeric,
  bmi03 numeric,
  weight04 numeric,
  bmi04 numeric,
  sf01 text,
  sf02 text,
  sf03 text,
  sf04 text,
  sf05 text,
  sex01 text,
  sex02 text,
  totalfi numeric,
  perfi numeric,
  resultst numeric,
  resultfinish numeric,
  status text DEFAULT 'ปกติ'
);

-- 1. เปิดสิทธิ์เข้าถึง Schema public
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. เปิดสิทธิ์เข้าถึงตาราง tblbmi (เพิ่ม ลบ แก้ไข ค้นหา)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblbmi TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. เปิดใช้งาน Row Level Security (RLS) สำหรับตาราง tblbmi
ALTER TABLE public.tblbmi ENABLE ROW LEVEL SECURITY;

-- 4. ตั้งค่า Row Level Security (RLS) Policy สำหรับตาราง tblbmi
DROP POLICY IF EXISTS "tblbmi_select_policy" ON public.tblbmi;
DROP POLICY IF EXISTS "tblbmi_insert_policy" ON public.tblbmi;
DROP POLICY IF EXISTS "tblbmi_update_policy" ON public.tblbmi;
DROP POLICY IF EXISTS "tblbmi_delete_policy" ON public.tblbmi;

CREATE POLICY "tblbmi_select_policy" ON public.tblbmi
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "tblbmi_insert_policy" ON public.tblbmi
  FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "tblbmi_update_policy" ON public.tblbmi
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "tblbmi_delete_policy" ON public.tblbmi
  FOR DELETE TO anon, authenticated USING (true);
`;

export const SUPABASE_WEEKLY_WEIGHT_RLS_SQL = `-- ============================================================================
-- สคริปต์สร้างตาราง เปิดสิทธิ์ Schema และตั้งค่า RLS Policy
-- สำหรับตาราง tblweight (ติดตามน้ำหนักรายสัปดาห์)
-- นำไปวางและกด Run ใน Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 0. สร้างตาราง tblweight (หากยังไม่มี)
CREATE TABLE IF NOT EXISTS public.tblweight (
  idweight text PRIMARY KEY,
  hn bigint NOT NULL,
  fname text,
  lname text,
  weight numeric,
  bmi numeric,
  notedate date NOT NULL DEFAULT CURRENT_DATE
);

-- 1. เปิดสิทธิ์เข้าถึง Schema public
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. เปิดสิทธิ์เข้าถึงตาราง tblweight (เพิ่ม ลบ แก้ไข ค้นหา)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblweight TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. เปิดใช้งาน Row Level Security (RLS) สำหรับตาราง tblweight
ALTER TABLE public.tblweight ENABLE ROW LEVEL SECURITY;

-- 4. ตั้งค่า Row Level Security (RLS) Policy สำหรับตาราง tblweight
DROP POLICY IF EXISTS "tblweight_select_policy" ON public.tblweight;
DROP POLICY IF EXISTS "tblweight_insert_policy" ON public.tblweight;
DROP POLICY IF EXISTS "tblweight_update_policy" ON public.tblweight;
DROP POLICY IF EXISTS "tblweight_delete_policy" ON public.tblweight;

CREATE POLICY "tblweight_select_policy" ON public.tblweight
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "tblweight_insert_policy" ON public.tblweight
  FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "tblweight_update_policy" ON public.tblweight
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE POLICY "tblweight_delete_policy" ON public.tblweight
  FOR DELETE TO anon, authenticated USING (true);
`;

export const SUPABASE_ORG_RLS_SQL = `-- ============================================================================
-- สคริปต์สร้างตาราง เปิดสิทธิ์ Schema และตั้งค่า RLS Policy
-- สำหรับตาราง tblposition (ตำแหน่ง) และ tbldept (หน่วยงาน)
-- นำไปวางและกด Run ใน Supabase Dashboard -> SQL Editor
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.tblposition (
  position text PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS public.tbldept (
  dept text PRIMARY KEY,
  status text DEFAULT 'ใช้งาน'
);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblposition TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tbldept TO anon, authenticated;

ALTER TABLE public.tblposition ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tbldept ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tblposition_select_policy" ON public.tblposition;
DROP POLICY IF EXISTS "tblposition_insert_policy" ON public.tblposition;
DROP POLICY IF EXISTS "tblposition_update_policy" ON public.tblposition;
DROP POLICY IF EXISTS "tblposition_delete_policy" ON public.tblposition;

CREATE POLICY "tblposition_select_policy" ON public.tblposition
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblposition_insert_policy" ON public.tblposition
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblposition_update_policy" ON public.tblposition
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblposition_delete_policy" ON public.tblposition
  FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "tbldept_select_policy" ON public.tbldept;
DROP POLICY IF EXISTS "tbldept_insert_policy" ON public.tbldept;
DROP POLICY IF EXISTS "tbldept_update_policy" ON public.tbldept;
DROP POLICY IF EXISTS "tbldept_delete_policy" ON public.tbldept;

CREATE POLICY "tbldept_select_policy" ON public.tbldept
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tbldept_insert_policy" ON public.tbldept
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tbldept_update_policy" ON public.tbldept
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tbldept_delete_policy" ON public.tbldept
  FOR DELETE TO anon, authenticated USING (true);
`;

export const SUPABASE_RLS_SQL = `-- ============================================================================
-- สคริปต์เปิดสิทธิ์ Schema, ตาราง และตั้งค่า Row Level Security (RLS) Policy
-- สำหรับระบบ "ติดตามบุคลากร" (tblpat, tblMeet, tblCal, tblnoteex, tblfollow, tblfollowresult, tblposition, tbldept)
-- นำไปวางและกด Run ใน Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 0. เพิ่มคอลัมน์ status ในตาราง tblpat และสร้าง tblposition / tbldept (หากยังไม่มี)
ALTER TABLE public."tblpat" ADD COLUMN IF NOT EXISTS status text;
CREATE TABLE IF NOT EXISTS public.tblposition (position text PRIMARY KEY);
CREATE TABLE IF NOT EXISTS public.tbldept (dept text PRIMARY KEY, status text DEFAULT 'ใช้งาน');

-- 1. เปิดสิทธิ์เข้าถึง Schema public สำหรับ role anon และ authenticated
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. เปิดสิทธิ์ CRUD (เพิ่ม ลบ แก้ไข ค้นหา) บนตารางทั้งหมด
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblpat" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblMeet" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblCal" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."tblnoteex" TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblfollow TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblfollowresult TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblposition TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tbldept TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblbmi TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tblweight TO anon, authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. เปิดใช้งาน Row Level Security (RLS)
ALTER TABLE public."tblpat" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tblMeet" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tblCal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."tblnoteex" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tblfollow ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tblfollowresult ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tblposition ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tbldept ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tblbmi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tblweight ENABLE ROW LEVEL SECURITY;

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

-- 10. RLS Policy: tblposition
DROP POLICY IF EXISTS "tblposition_select_policy" ON public.tblposition;
DROP POLICY IF EXISTS "tblposition_insert_policy" ON public.tblposition;
DROP POLICY IF EXISTS "tblposition_update_policy" ON public.tblposition;
DROP POLICY IF EXISTS "tblposition_delete_policy" ON public.tblposition;

CREATE POLICY "tblposition_select_policy" ON public.tblposition
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblposition_insert_policy" ON public.tblposition
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblposition_update_policy" ON public.tblposition
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblposition_delete_policy" ON public.tblposition
  FOR DELETE TO anon, authenticated USING (true);

-- 11. RLS Policy: tbldept
DROP POLICY IF EXISTS "tbldept_select_policy" ON public.tbldept;
DROP POLICY IF EXISTS "tbldept_insert_policy" ON public.tbldept;
DROP POLICY IF EXISTS "tbldept_update_policy" ON public.tbldept;
DROP POLICY IF EXISTS "tbldept_delete_policy" ON public.tbldept;

CREATE POLICY "tbldept_select_policy" ON public.tbldept
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tbldept_insert_policy" ON public.tbldept
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tbldept_update_policy" ON public.tbldept
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tbldept_delete_policy" ON public.tbldept
  FOR DELETE TO anon, authenticated USING (true);

-- 12. RLS Policy: tblbmi
DROP POLICY IF EXISTS "tblbmi_select_policy" ON public.tblbmi;
DROP POLICY IF EXISTS "tblbmi_insert_policy" ON public.tblbmi;
DROP POLICY IF EXISTS "tblbmi_update_policy" ON public.tblbmi;
DROP POLICY IF EXISTS "tblbmi_delete_policy" ON public.tblbmi;

CREATE POLICY "tblbmi_select_policy" ON public.tblbmi
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblbmi_insert_policy" ON public.tblbmi
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblbmi_update_policy" ON public.tblbmi
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblbmi_delete_policy" ON public.tblbmi
  FOR DELETE TO anon, authenticated USING (true);

-- 13. RLS Policy: tblweight
CREATE TABLE IF NOT EXISTS public.tblweight (
  idweight text PRIMARY KEY,
  hn bigint NOT NULL,
  fname text,
  lname text,
  weight numeric,
  bmi numeric,
  notedate date NOT NULL DEFAULT CURRENT_DATE
);

DROP POLICY IF EXISTS "tblweight_select_policy" ON public.tblweight;
DROP POLICY IF EXISTS "tblweight_insert_policy" ON public.tblweight;
DROP POLICY IF EXISTS "tblweight_update_policy" ON public.tblweight;
DROP POLICY IF EXISTS "tblweight_delete_policy" ON public.tblweight;

CREATE POLICY "tblweight_select_policy" ON public.tblweight
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tblweight_insert_policy" ON public.tblweight
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "tblweight_update_policy" ON public.tblweight
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "tblweight_delete_policy" ON public.tblweight
  FOR DELETE TO anon, authenticated USING (true);
`;
