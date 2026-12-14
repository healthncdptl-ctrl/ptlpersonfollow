import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  ShieldAlert,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { confirmDeleteAlert, executeWithSavingAlert } from '../lib/alerts';
import { ModalShell } from './ModalShell';
import type { TblDept } from '../types/database';

interface DeptSectionProps {
  onOpenSqlSetup: () => void;
  onCountChange?: (count: number) => void;
}

const DEPT_STATUS_OPTIONS = ['ใช้งาน', 'จำหน่าย'] as const;

export function DeptSection({ onOpenSqlSetup, onCountChange }: DeptSectionProps) {
  const [rows, setRows] = useState<TblDept[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [originalDept, setOriginalDept] = useState<string | null>(null);
  const [dept, setDept] = useState('');
  const [status, setStatus] = useState<string>('ใช้งาน');

  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  const fetchDepts = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      let query = supabase
        .from('tbldept')
        .select('dept,status', { count: 'exact' })
        .order('dept', { ascending: true });

      if (searchTerm.trim()) {
        query = query.ilike('dept', `%${searchTerm.trim()}%`);
      }

      const { data, error, count } = await query;
      if (error) {
        const parsed = parseSupabaseError(error);
        const isMissing =
          error.code === '42P01' ||
          error.code === 'PGRST205' ||
          String(error.message || '').toLowerCase().includes('could not find the table');
        if (parsed.isPermissionDenied || isMissing) {
          setPermissionError(parsed.message);
        } else {
          setGeneralError(parsed.message);
        }
        setRows([]);
        onCountChangeRef.current?.(0);
      } else {
        const list = (data || []) as TblDept[];
        setRows(list);
        onCountChangeRef.current?.(count ?? list.length);
      }
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, [searchTerm]);

  useEffect(() => {
    fetchDepts();
  }, [fetchDepts]);

  const openCreateModal = () => {
    setOriginalDept(null);
    setDept('');
    setStatus('ใช้งาน');
    setModalOpen(true);
  };

  const openEditModal = (item: TblDept) => {
    setOriginalDept(item.dept);
    setDept(item.dept);
    setStatus(item.status || 'ใช้งาน');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDept = dept.trim();
    if (!cleanDept) return;

    const isCreate = originalDept === null;
    const payload = {
      dept: cleanDept,
      status: status.trim() || 'ใช้งาน',
    };

    const res = await executeWithSavingAlert(
      async () => {
        if (isCreate) {
          return await supabase.from('tbldept').insert([payload]).select();
        }
        return await supabase
          .from('tbldept')
          .update(payload)
          .eq('dept', originalDept)
          .select();
      },
      {
        loadingTitle: 'กำลังบันทึกข้อมูลหน่วยงาน (tbldept)...',
        successTitle: isCreate ? 'เพิ่มหน่วยงานสำเร็จ' : 'แก้ไขหน่วยงานสำเร็จ',
        successText: `${cleanDept} (${payload.status})`,
        errorTitle: 'บันทึกข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      setModalOpen(false);
      fetchDepts();
    } else if (res.isPermissionDenied) {
      setPermissionError(
        'ยังไม่ได้เปิดสิทธิ์เข้าถึงตาราง tbldept หรือ Row Level Security (RLS)'
      );
    }
  };

  const handleDelete = async (item: TblDept) => {
    const confirmed = await confirmDeleteAlert(item.dept);
    if (!confirmed) return;

    const res = await executeWithSavingAlert(
      async () => await supabase.from('tbldept').delete().eq('dept', item.dept),
      {
        loadingTitle: 'กำลังลบข้อมูลหน่วยงาน...',
        successTitle: 'ลบข้อมูลสำเร็จ',
        successText: `ลบหน่วยงาน "${item.dept}" ออกจากระบบแล้ว`,
        errorTitle: 'ลบข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      fetchDepts();
    }
  };

  return (
    <section className="space-y-5">
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">
              หน่วยงาน (tbldept)
            </h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              เพิ่ม ลบ แก้ไข และค้นหารายชื่อหน่วยงานพร้อมสถานะการใช้งาน
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={fetchDepts}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#1e4332] hover:bg-[#e3f2e8] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มหน่วยงาน</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาชื่อหน่วยงาน..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] placeholder:text-[#7a9989] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
          />
        </div>
      </div>

      {permissionError && (
        <div className="bg-[#fef9ec] border border-[#ebd29a] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#78350f]">
                ยังไม่ได้สร้างหรือเปิดสิทธิ์ตาราง tbldept
              </h3>
              <p className="text-sm text-[#92400e]">{permissionError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSqlSetup}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-[#b45309] text-white hover:bg-[#92400e] whitespace-nowrap"
            >
              เปิดดูคำสั่ง SQL & RLS
            </button>
            <button
              type="button"
              onClick={fetchDepts}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-[#e3c37f] bg-white text-[#78350f] hover:bg-[#fef3c7] whitespace-nowrap"
            >
              ลองโหลดใหม่
            </button>
          </div>
        </div>
      )}

      {generalError && !permissionError && (
        <div className="bg-[#fef2f2] border border-[#fecaca] rounded-2xl p-4 text-sm text-[#991b1b]">
          เกิดข้อผิดพลาด: {generalError}
        </div>
      )}

      <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#eef7f1] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d]">
                <th className="py-3 px-4 w-16 text-center">#</th>
                <th className="py-3 px-4">หน่วยงาน</th>
                <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-[#eaf3ed] text-sm transition-opacity duration-150 ${
                loading && rows.length > 0 ? 'opacity-60' : ''
              }`}
            >
              {loading && rows.length === 0 ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[#eaf4ee] rounded w-8 mx-auto" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[#eaf4ee] rounded w-56" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[#eaf4ee] rounded w-20" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[#eaf4ee] rounded w-16 ml-auto" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 px-4 text-center text-[#5b7f6d]">
                    {permissionError
                      ? 'รอการสร้างหรือเปิดสิทธิ์ตาราง tbldept ใน Supabase'
                      : 'ไม่พบข้อมูลหน่วยงานในตาราง tbldept'}
                  </td>
                </tr>
              ) : (
                rows.map((item, idx) => (
                  <tr key={item.dept} className="hover:bg-[#f4faf6] transition-colors">
                    <td className="py-3 px-4 text-center font-mono text-xs text-[#5b7f6d] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#163024]">
                      {item.dept}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      {item.status === 'จำหน่าย' ? (
                        <span className="text-[#b45309]">จำหน่าย</span>
                      ) : (
                        <span className="text-[#15803d]">{item.status || 'ใช้งาน'}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          title="แก้ไขข้อมูล"
                          className="p-2 rounded-lg text-[#1b6b4a] hover:bg-[#dcf0e3] transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          title="ลบข้อมูล"
                          className="p-2 rounded-lg text-[#b91c1c] hover:bg-[#fee2e2] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          originalDept === null
            ? 'เพิ่มหน่วยงาน (tbldept)'
            : 'แก้ไขหน่วยงาน (tbldept)'
        }
        subtitle="ระบุชื่อหน่วยงานและสถานะการใช้งาน"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#355948] mb-1">
              หน่วยงาน <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              type="text"
              required
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              placeholder="เช่น งานผู้ป่วยนอก, กลุ่มงานเภสัชกรรม"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#355948] mb-1">
              สถานะ <span className="text-[#b91c1c]">*</span>
            </label>
            <select
              required
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
            >
              {DEPT_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#e5f1ea]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-white text-[#1e4332] hover:bg-[#f2f9f5]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors"
            >
              บันทึกข้อมูล
            </button>
          </div>
        </form>
      </ModalShell>
    </section>
  );
}
