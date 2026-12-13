import React, { useState } from 'react';
import { KeyRound, LogIn, ShieldCheck, AlertCircle, Database } from 'lucide-react';
import Swal from 'sweetalert2';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { showSavingAlert } from '../lib/alerts';

export interface AuthStaffUser {
  hn: number;
  fname: string;
}

interface HnLoginGateProps {
  onLoginSuccess: (user: AuthStaffUser) => void;
  onOpenSqlSetup: () => void;
}

export function HnLoginGate({ onLoginSuccess, onOpenSqlSetup }: HnLoginGateProps) {
  const [hnInput, setHnInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPermissionError, setIsPermissionError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = hnInput.trim();
    setErrorMsg(null);
    setIsPermissionError(false);

    if (!trimmed) {
      setErrorMsg('กรุณาป้อนรหัสผ่าน (HN) เพื่อเข้าสู่ระบบ');
      return;
    }

    if (!/^\d+$/.test(trimmed)) {
      setErrorMsg('รหัส HN ต้องเป็นตัวเลขเท่านั้น');
      return;
    }

    const hnNum = Number(trimmed);
    if (!Number.isSafeInteger(hnNum)) {
      setErrorMsg('รูปแบบรหัส HN ไม่ถูกต้อง');
      return;
    }

    setChecking(true);
    showSavingAlert('กำลังตรวจสอบสิทธิ์เข้าใช้งาน...', `กำลังตรวจสอบ HN ${hnNum} จากทะเบียนบุคลากร`);

    try {
      const { data, error } = await supabase
        .from('tblpat')
        .select('hn,fname')
        .eq('hn', hnNum)
        .limit(1)
        .maybeSingle();

      if (error) {
        const parsed = parseSupabaseError(error);
        setIsPermissionError(parsed.isPermissionDenied);
        setErrorMsg(parsed.message);
        await Swal.fire({
          icon: 'error',
          title: 'ไม่สามารถตรวจสอบข้อมูลได้',
          text: parsed.message,
          confirmButtonText: 'ปิด',
          confirmButtonColor: '#1B6B4A',
        });
        return;
      }

      if (!data) {
        const notFoundMsg = `ไม่พบรหัส HN ${hnNum} ในระบบทะเบียนบุคลากร (tblpat) กรุณาตรวจสอบอีกครั้ง`;
        setErrorMsg(notFoundMsg);
        await Swal.fire({
          icon: 'error',
          title: 'ไม่พบรายชื่อในระบบ',
          text: notFoundMsg,
          confirmButtonText: 'ตกลง',
          confirmButtonColor: '#1B6B4A',
        });
        return;
      }

      const staffUser: AuthStaffUser = {
        hn: Number(data.hn),
        fname: data.fname || `HN ${data.hn}`,
      };

      await Swal.fire({
        icon: 'success',
        title: 'มีชื่ออยู่ในระบบ เข้าบันทึกได้',
        text: `ยินดีต้อนรับ ${staffUser.fname} (HN: ${staffUser.hn})`,
        confirmButtonText: 'เข้าสู่ระบบ',
        confirmButtonColor: '#1B6B4A',
        timer: 2200,
        timerProgressBar: true,
      });

      onLoginSuccess(staffUser);
    } catch (err) {
      const parsed = parseSupabaseError(err);
      setErrorMsg(parsed.message);
      await Swal.fire({
        icon: 'error',
        title: 'เกิดข้อผิดพลาด',
        text: parsed.message,
        confirmButtonText: 'ปิด',
        confirmButtonColor: '#1B6B4A',
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5faf7] text-[#163024] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-[#d4e7db] rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-6 bg-[#eef7f1] border-b border-[#d4e7db] text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#1b6b4a] text-white flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-[#145339]">ติดตามบุคลากร</h1>
          <p className="text-sm text-[#4e705f]">
            ระบบจัดการนัดหมายและสุขภาพบุคลากร
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label
              htmlFor="login-hn-input"
              className="block text-sm font-semibold text-[#1e4332] mb-1.5"
            >
              ป้อนรหัสผ่าน (HN)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-hn-input"
                type="text"
                inputMode="numeric"
                autoFocus
                autoComplete="off"
                value={hnInput}
                onChange={(e) => {
                  setHnInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="กรอกรหัส HN ของบุคลากร..."
                className="w-full pl-10 pr-4 py-2.5 text-base font-mono tabular-nums rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] placeholder:font-sans placeholder:text-sm placeholder:text-[#7a9989] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
              />
            </div>
            <p className="text-xs text-[#5b7f6d] mt-1.5">
              ตรวจสอบรหัส HN และชื่อ-นามสกุลจากทะเบียนบุคลากร (tblpat) เพื่อเข้าบันทึกข้อมูล
            </p>
          </div>

          {errorMsg && (
            <div className="bg-[#fef2f2] border border-[#fecaca] rounded-xl p-3.5 text-xs text-[#991b1b] space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {isPermissionError && (
                <button
                  type="button"
                  onClick={onOpenSqlSetup}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#991b1b] text-white text-xs font-medium hover:bg-[#7f1d1d]"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>ดูคำสั่ง SQL เปิดสิทธิ์</span>
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={checking}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] disabled:opacity-60 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>{checking ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
