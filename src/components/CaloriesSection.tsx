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
import type { TblCal } from '../types/database';

interface CaloriesSectionProps {
  onOpenSqlSetup: () => void;
  onCountChange?: (count: number) => void;
}

export function CaloriesSection({
  onOpenSqlSetup,
  onCountChange,
}: CaloriesSectionProps) {
  const [rows, setRows] = useState<TblCal[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [originalExercise, setOriginalExercise] = useState<string | null>(null);
  const [exercise, setExercise] = useState('');
  const [typecal, setTypecal] = useState('');

  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  const fetchCalories = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      let query = supabase
        .from('tblCal')
        .select('exercise,typecal', { count: 'exact' })
        .order('exercise', { ascending: true });

      if (searchTerm.trim()) {
        query = query.ilike('exercise', `%${searchTerm.trim()}%`);
      }

      const { data, error, count } = await query;
      if (error) {
        const parsed = parseSupabaseError(error);
        if (parsed.isPermissionDenied) {
          setPermissionError(parsed.message);
        } else {
          setGeneralError(parsed.message);
        }
        setRows([]);
        onCountChangeRef.current?.(0);
      } else {
        const list = (data || []) as TblCal[];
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
    fetchCalories();
  }, [fetchCalories]);

  const openCreateModal = () => {
    setOriginalExercise(null);
    setExercise('');
    setTypecal('');
    setModalOpen(true);
  };

  const openEditModal = (item: TblCal) => {
    setOriginalExercise(item.exercise);
    setExercise(item.exercise);
    setTypecal(String(item.typecal));
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanExercise = exercise.trim();
    const numTypeCal = Number(typecal);
    if (!cleanExercise || !Number.isFinite(numTypeCal)) return;

    const isCreate = originalExercise === null;
    const res = await executeWithSavingAlert(
      async () => {
        if (isCreate) {
          return await supabase
            .from('tblCal')
            .insert([{ exercise: cleanExercise, typecal: numTypeCal }])
            .select();
        }
        return await supabase
          .from('tblCal')
          .update({ exercise: cleanExercise, typecal: numTypeCal })
          .eq('exercise', originalExercise)
          .select();
      },
      {
        loadingTitle: 'กำลังบันทึกเกณฑ์พลังงาน (tblCal)...',
        successTitle: isCreate ? 'เพิ่มเกณฑ์กิจกรรมสำเร็จ' : 'แก้ไขเกณฑ์กิจกรรมสำเร็จ',
        successText: `${cleanExercise} (${numTypeCal} kcal/นาที)`,
        errorTitle: 'บันทึกเกณฑ์กิจกรรมไม่สำเร็จ',
      }
    );

    if (res.ok) {
      setModalOpen(false);
      fetchCalories();
    }
  };

  const handleDelete = async (item: TblCal) => {
    const confirmed = await confirmDeleteAlert(item.exercise);
    if (!confirmed) return;

    const res = await executeWithSavingAlert(
      async () => await supabase.from('tblCal').delete().eq('exercise', item.exercise),
      {
        loadingTitle: 'กำลังลบเกณฑ์กิจกรรม...',
        successTitle: 'ลบข้อมูลสำเร็จ',
        successText: `ลบกิจกรรม "${item.exercise}" ออกจากระบบแล้ว`,
        errorTitle: 'ลบข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      fetchCalories();
    }
  };

  return (
    <section className="space-y-5">
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">
              เกณฑ์พลังงานกิจกรรม (tblCal)
            </h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              จัดการรายการประเภทการออกกำลังกายและอัตราการเผาผลาญแคลอรีต่อนาที
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={fetchCalories}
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
              <span>เพิ่มกิจกรรม</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาชื่อกิจกรรม..."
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
                ไม่มีสิทธิ์เข้าถึงตาราง tblCal
              </h3>
              <p className="text-sm text-[#92400e]">{permissionError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSqlSetup}
            className="px-4 py-2 text-sm font-medium rounded-xl bg-[#b45309] text-white hover:bg-[#92400e] whitespace-nowrap shrink-0"
          >
            เปิดดูคำสั่ง SQL & RLS
          </button>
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
                <th className="py-3 px-4">ชื่อกิจกรรม (exercise)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  อัตราการเผาผลาญ (typecal · kcal/นาที)
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-[#eaf3ed] text-sm transition-opacity duration-150 ${loading && rows.length > 0 ? 'opacity-60' : ''}`}>
              {loading && rows.length === 0 ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 px-4"><div className="h-4 bg-[#eaf4ee] rounded w-8 mx-auto" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-[#eaf4ee] rounded w-48" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-[#eaf4ee] rounded w-16 ml-auto" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-[#eaf4ee] rounded w-16 ml-auto" /></td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 px-4 text-center text-[#5b7f6d]">
                    ไม่พบข้อมูลเกณฑ์กิจกรรม
                  </td>
                </tr>
              ) : (
                rows.map((item, idx) => (
                  <tr key={item.exercise} className="hover:bg-[#f4faf6] transition-colors">
                    <td className="py-3 px-4 text-center font-mono text-xs text-[#5b7f6d] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#163024]">
                      {item.exercise}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#1b6b4a] tabular-nums">
                      {item.typecal}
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
        title={originalExercise === null ? 'เพิ่มเกณฑ์พลังงาน (tblCal)' : 'แก้ไขเกณฑ์พลังงาน (tblCal)'}
        subtitle="ระบุชื่อกิจกรรมและพลังงานที่เผาผลาญต่อนาที"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#355948] mb-1">
              ชื่อกิจกรรม (exercise) <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              type="text"
              required
              value={exercise}
              onChange={(e) => setExercise(e.target.value)}
              placeholder="เช่น เดินเร็ว, วิ่งเหยาะ, ปั่นจักรยาน"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#355948] mb-1">
              อัตราเผาผลาญ (typecal · kcal/นาที) <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              required
              value={typecal}
              onChange={(e) => setTypecal(e.target.value)}
              placeholder="เช่น 4.2"
              className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
            />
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
