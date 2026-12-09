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
import type { TblCal, TblNoteEx } from '../types/database';

interface ExerciseLogSectionProps {
  onOpenSqlSetup: () => void;
  onCountChange?: (count: number) => void;
}

interface NoteExForm {
  idexp: string;
  hn: string;
  fname: string;
  exercise: string;
  typecal: string;
  timeexp: string;
  cal: string;
  registdate: string;
}

const EMPTY_FORM: NoteExForm = {
  idexp: '',
  hn: '',
  fname: '',
  exercise: '',
  typecal: '',
  timeexp: '30',
  cal: '0',
  registdate: '',
};

function generateIdExp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(d.getFullYear()).slice(-2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(
    d.getHours()
  )}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function ExerciseLogSection({
  onOpenSqlSetup,
  onCountChange,
}: ExerciseLogSectionProps) {
  const [rows, setRows] = useState<TblNoteEx[]>([]);
  const [calOptions, setCalOptions] = useState<TblCal[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [form, setForm] = useState<NoteExForm>(EMPTY_FORM);
  const [hnLookupLoading, setHnLookupLoading] = useState(false);

  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const fetchCalOptions = useCallback(async () => {
    const { data } = await supabase
      .from('tblCal')
      .select('exercise,typecal')
      .order('exercise', { ascending: true });
    if (data) setCalOptions(data as TblCal[]);
  }, []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      let query = supabase
        .from('tblnoteex')
        .select('idexp,hn,exercise,typecal,timeexp,cal,registdate,fname', { count: 'exact' })
        .order('registdate', { ascending: false })
        .order('idexp', { ascending: false })
        .limit(200);

      if (debouncedSearch) {
        if (/^\d+$/.test(debouncedSearch)) {
          query = query.or(
            `hn.eq.${debouncedSearch},idexp.ilike.%${debouncedSearch}%,fname.ilike.%${debouncedSearch}%`
          );
        } else {
          query = query.or(
            `fname.ilike.%${debouncedSearch}%,exercise.ilike.%${debouncedSearch}%,registdate.ilike.%${debouncedSearch}%`
          );
        }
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
        const list = (data || []) as TblNoteEx[];
        setRows(list);
        onCountChangeRef.current?.(count ?? list.length);
      }
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    fetchCalOptions();
    fetchLogs();
  }, [fetchCalOptions, fetchLogs]);

  const recalcCalories = (nextTypeCal: string, nextTimeExp: string) => {
    const tc = Number(nextTypeCal);
    const tm = Number(nextTimeExp);
    if (Number.isFinite(tc) && Number.isFinite(tm)) {
      return String(Number((tc * tm).toFixed(2)));
    }
    return form.cal;
  };

  const handleExerciseChange = (exerciseName: string) => {
    const matched = calOptions.find((c) => c.exercise === exerciseName);
    const nextTypeCal = matched ? String(matched.typecal) : form.typecal;
    const nextCal = recalcCalories(nextTypeCal, form.timeexp);
    setForm((prev) => ({
      ...prev,
      exercise: exerciseName,
      typecal: nextTypeCal,
      cal: nextCal,
    }));
  };

  const handleLookupHn = async () => {
    const hnNum = Number(form.hn.trim());
    if (!Number.isFinite(hnNum) || hnNum <= 0) return;
    setHnLookupLoading(true);
    try {
      const { data } = await supabase
        .from('tblpat')
        .select('hn,fname')
        .eq('hn', hnNum)
        .maybeSingle();
      if (data?.fname) {
        setForm((prev) => ({ ...prev, fname: data.fname }));
      }
    } finally {
      setHnLookupLoading(false);
    }
  };

  const openCreateModal = () => {
    const defaultEx = calOptions[0];
    const tc = defaultEx ? String(defaultEx.typecal) : '4.2';
    const tm = '30';
    setIsNewRecord(true);
    setForm({
      idexp: generateIdExp(),
      hn: '',
      fname: '',
      exercise: defaultEx?.exercise || '',
      typecal: tc,
      timeexp: tm,
      cal: recalcCalories(tc, tm),
      registdate: new Date().toISOString().slice(0, 10),
    });
    setModalOpen(true);
  };

  const openEditModal = (item: TblNoteEx) => {
    setIsNewRecord(false);
    setForm({
      idexp: item.idexp,
      hn: String(item.hn),
      fname: item.fname ?? '',
      exercise: item.exercise,
      typecal: String(item.typecal),
      timeexp: String(item.timeexp),
      cal: String(item.cal),
      registdate: item.registdate,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const record = {
      idexp: form.idexp.trim(),
      hn: Number(form.hn.trim()),
      fname: form.fname.trim() || null,
      exercise: form.exercise.trim(),
      typecal: Number(form.typecal),
      timeexp: Number(form.timeexp),
      cal: Number(form.cal),
      registdate: form.registdate.trim(),
    };

    const res = await executeWithSavingAlert(
      async () => {
        if (isNewRecord) {
          return await supabase.from('tblnoteex').insert([record]).select();
        }
        const { idexp: _id, ...updates } = record;
        return await supabase
          .from('tblnoteex')
          .update(updates)
          .eq('idexp', record.idexp)
          .select();
      },
      {
        loadingTitle: 'กำลังบันทึกกิจกรรมออกกำลังกาย (tblnoteex)...',
        successTitle: isNewRecord ? 'บันทึกกิจกรรมสำเร็จ' : 'แก้ไขกิจกรรมสำเร็จ',
        successText: `${record.fname || record.hn} · ${record.exercise} (${record.cal} kcal)`,
        errorTitle: 'บันทึกกิจกรรมไม่สำเร็จ',
      }
    );

    if (res.ok) {
      setModalOpen(false);
      fetchLogs();
    }
  };

  const handleDelete = async (item: TblNoteEx) => {
    const confirmed = await confirmDeleteAlert(
      `${item.fname || item.hn} - ${item.exercise}`
    );
    if (!confirmed) return;

    const res = await executeWithSavingAlert(
      async () => await supabase.from('tblnoteex').delete().eq('idexp', item.idexp),
      {
        loadingTitle: 'กำลังลบรายการกิจกรรม...',
        successTitle: 'ลบข้อมูลสำเร็จ',
        successText: `ลบรายการ ${item.idexp} ออกจากระบบแล้ว`,
        errorTitle: 'ลบข้อมูลไม่สำเร็จ',
      }
    );
    if (res.ok) {
      fetchLogs();
    }
  };

  return (
    <section className="space-y-5">
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">
              บันทึกออกกำลังกาย (tblnoteex)
            </h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              ติดตามการออกกำลังกายของบุคลากร พร้อมคำนวณพลังงาน (kcal) อัตโนมัติจากเกณฑ์ tblCal
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={fetchLogs}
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
              <span>บันทึกกิจกรรม</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาตาม HN, ชื่อ-นามสกุล, กิจกรรม หรือวันที่บันทึก..."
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
                ไม่มีสิทธิ์เข้าถึงตาราง tblnoteex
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
                <th className="py-3 px-4 whitespace-nowrap">รหัส (idexp)</th>
                <th className="py-3 px-4 whitespace-nowrap">วันที่บันทึก</th>
                <th className="py-3 px-4 whitespace-nowrap">HN</th>
                <th className="py-3 px-4 whitespace-nowrap">ชื่อ-นามสกุล</th>
                <th className="py-3 px-4 whitespace-nowrap">กิจกรรม</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">อัตรา (kcal/นาที)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">เวลา (นาที)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">เผาผลาญ (kcal)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-[#eaf3ed] text-sm transition-opacity duration-150 ${loading && rows.length > 0 ? 'opacity-60' : ''}`}>
              {loading && rows.length === 0 ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 9 }).map((__, col) => (
                      <td key={col} className="py-3.5 px-4">
                        <div className="h-4 bg-[#eaf4ee] rounded w-full max-w-[100px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center text-[#5b7f6d]">
                    ไม่พบข้อมูลกิจกรรมออกกำลังกาย
                  </td>
                </tr>
              ) : (
                rows.map((item) => (
                  <tr key={item.idexp} className="hover:bg-[#f4faf6] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#4e705f] tabular-nums whitespace-nowrap">
                      {item.idexp}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#2a503d] tabular-nums whitespace-nowrap">
                      {item.registdate}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                      {item.hn}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#163024] whitespace-nowrap">
                      {item.fname || '-'}
                    </td>
                    <td className="py-3 px-4 text-[#2a503d] whitespace-nowrap">
                      {item.exercise}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#4e705f] tabular-nums whitespace-nowrap">
                      {item.typecal}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                      {item.timeexp}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-[#1b6b4a] tabular-nums whitespace-nowrap">
                      {item.cal}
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
        title={isNewRecord ? 'บันทึกกิจกรรมออกกำลังกาย (tblnoteex)' : 'แก้ไขข้อมูลกิจกรรม (tblnoteex)'}
        subtitle="เลือกกิจกรรมเพื่อคำนวณอัตราพลังงานและแคลอรีรวมอัตโนมัติ"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                รหัสบันทึก (idexp) <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="text"
                required
                readOnly={!isNewRecord}
                value={form.idexp}
                onChange={(e) => setForm({ ...form, idexp: e.target.value })}
                className={`w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] ${
                  !isNewRecord ? 'bg-[#eef6f1] text-[#5b7f6d]' : 'bg-white text-[#163024]'
                } focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                วันที่บันทึก <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="date"
                required
                value={form.registdate}
                onChange={(e) => setForm({ ...form, registdate: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                HN <span className="text-[#b91c1c]">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  required
                  value={form.hn}
                  onChange={(e) => setForm({ ...form, hn: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
                <button
                  type="button"
                  onClick={handleLookupHn}
                  disabled={hnLookupLoading}
                  className="px-3 py-2 text-xs font-medium rounded-xl border border-[#cde3d5] bg-[#f2f9f5] text-[#1b6b4a] hover:bg-[#e1f1e7] whitespace-nowrap shrink-0"
                >
                  {hnLookupLoading ? 'กำลังหา...' : 'ดึงชื่อ'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                ชื่อ-นามสกุล
              </label>
              <input
                type="text"
                value={form.fname}
                onChange={(e) => setForm({ ...form, fname: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#355948] mb-1">
                กิจกรรม (exercise) <span className="text-[#b91c1c]">*</span>
              </label>
              {calOptions.length > 0 ? (
                <select
                  required
                  value={form.exercise}
                  onChange={(e) => handleExerciseChange(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                >
                  <option value="">-- เลือกกิจกรรม --</option>
                  {calOptions.map((c) => (
                    <option key={c.exercise} value={c.exercise}>
                      {c.exercise} ({c.typecal} kcal/นาที)
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={form.exercise}
                  onChange={(e) => setForm({ ...form, exercise: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024]"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                อัตราเผาผลาญ (kcal/นาที)
              </label>
              <input
                type="number"
                step="0.1"
                required
                value={form.typecal}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    typecal: val,
                    cal: recalcCalories(val, prev.timeexp),
                  }));
                }}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                ระยะเวลา (นาที) <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="number"
                required
                min="1"
                value={form.timeexp}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    timeexp: val,
                    cal: recalcCalories(prev.typecal, val),
                  }));
                }}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#355948] mb-1">
                แคลอรีรวม (cal)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={form.cal}
                onChange={(e) => setForm({ ...form, cal: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono font-semibold rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#1b6b4a] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>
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
