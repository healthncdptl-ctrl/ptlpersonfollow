import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://qeurjcymgrolkakfgent.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_bksYbYXILoUX0TtVwdEuMw_y78aDBRd';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export interface DbErrorInfo {
  isPermissionDenied: boolean;
  code?: string;
  message: string;
  hint?: string;
}

export function parseSupabaseError(error: unknown): DbErrorInfo {
  if (!error || typeof error !== 'object') {
    return {
      isPermissionDenied: false,
      message: 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุในการเชื่อมต่อฐานข้อมูล',
    };
  }

  const err = error as { code?: string; message?: string; hint?: string; details?: string };
  const code = err.code || '';
  const rawMessage = err.message || 'ไม่สามารถดำเนินการกับฐานข้อมูลได้';

  const isPermissionDenied =
    code === '42501' ||
    rawMessage.toLowerCase().includes('permission denied') ||
    rawMessage.toLowerCase().includes('row-level security');

  if (isPermissionDenied) {
    return {
      isPermissionDenied: true,
      code,
      message:
        'ยังไม่ได้เปิดสิทธิ์เข้าถึงตารางหรือตั้งค่า Row Level Security (RLS) ใน Supabase (รหัส 42501)',
      hint: err.hint,
    };
  }

  if (code === '23505') {
    return {
      isPermissionDenied: false,
      code,
      message: 'ข้อมูลรหัสซ้ำกับรายการที่มีอยู่แล้วในระบบ',
      hint: err.hint,
    };
  }

  return {
    isPermissionDenied: false,
    code,
    message: rawMessage,
    hint: err.hint,
  };
}
