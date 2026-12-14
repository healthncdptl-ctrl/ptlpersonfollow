import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldAlert,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { confirmDeleteAlert, executeWithSavingAlert } from '../lib/alerts';
import { ModalShell } from './ModalShell';
import type { TblDept, TblPat, TblPosition } from '../types/database';

interface StaffSectionProps {
  onOpenSqlSetup: () => void;
  onCountChange?: (count: number) => void;
}

const PAGE_SIZE = 25;

interface PatFormState {
  hn: string;
  fname: string;
  dept: string;
  position: string;
  mobile: string;
  sex: string;
  age: string;
  dis: string;
  hight: string;
  weight: string;
  bmi: string;
  systolic: string;
  diastolic: string;
  dm: string;
  ht: string;
  status: string;
}

const STATUS_OPTIONS = ['จำหน่าย', 'ไม่จำหน่าย'] as const;

const EMPTY_FORM: PatFormState = {
  hn: '',
  fname: '',
  dept: '',
  position: '',
  mobile: '',
  sex: '',
  age: '',
  dis: '',
  hight: '',
  weight: '',
  bmi: '',
  systolic: '',
  diastolic: '',
  dm: '',
  ht: '',
  status: 'ไม่จำหน่าย',
};

function toNumOrNull(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function StaffSection({ onOpenSqlSetup, onCountChange }: StaffSectionProps) {
  const [rows, setRows] = useState<TblPat[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [form, setForm] = useState<PatFormState>(EMPTY_FORM);

  const [deptOptions, setDeptOptions] = useState<TblDept[]>([]);
  const [positionOptions, setPositionOptions] = useState<TblPosition[]>([]);
  const [deptPickerOpen, setDeptPickerOpen] = useState(false);
  const [posPickerOpen, setPosPickerOpen] = useState(false);

  const deptPickerRef = useRef<HTMLDivElement | null>(null);
  const posPickerRef = useRef<HTMLDivElement | null>(null);
  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (deptPickerRef.current && !deptPickerRef.current.contains(e.target as Node)) {
        setDeptPickerOpen(false);
      }
      if (posPickerRef.current && !posPickerRef.current.contains(e.target as Node)) {
        setPosPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const fetchLookupOptions = useCallback(async () => {
    try {
      const deptRes = await supabase
        .from('tbldept')
        .select('dept,status')
        .order('dept', { ascending: true });
      if (!deptRes.error) {
        const list = ((deptRes.data || []) as TblDept[]).filter(
          (d) => (d.status || '').trim() !== 'จำหน่าย'
        );
        setDeptOptions(list);
      }

      let posRes = await supabase
        .from('tblposition')
        .select('position')
        .order('position', { ascending: true });
      if (
        posRes.error &&
        (posRes.error.code === '42P01' ||
          posRes.error.code === 'PGRST205' ||
          String(posRes.error.message || '').toLowerCase().includes('could not find the table'))
      ) {
        posRes = await supabase
          .from('tblpositon')
          .select('position')
          .order('position', { ascending: true });
      }
      if (!posRes.error) {
        setPositionOptions((posRes.data || []) as TblPosition[]);
      }
    } catch {
      // Ignore optional lookup errors if tables aren't provisioned yet
    }
  }, []);

  useEffect(() => {
    fetchLookupOptions();
  }, [fetchLookupOptions]);

  const fetchStaff = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      let query = supabase
        .from('tblpat')
        .select('*', { count: 'exact' })
        .order('hn', { ascending: true })
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

      if (debouncedSearch) {
        if (/^\d+$/.test(debouncedSearch)) {
          query = query.or(
            `hn.eq.${debouncedSearch},fname.ilike.%${debouncedSearch}%,mobile.ilike.%${debouncedSearch}%`
          );
        } else {
          query = query.or(
            `fname.ilike.%${debouncedSearch}%,dept.ilike.%${debouncedSearch}%,position.ilike.%${debouncedSearch}%,dis.ilike.%${debouncedSearch}%`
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
        setTotalCount(0);
        onCountChangeRef.current?.(0);
      } else {
        const list = (data || []) as TblPat[];
        setRows(list);
        const total = count ?? list.length;
        setTotalCount(total);
        onCountChangeRef.current?.(total);
      }
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const updateHeightWeight = (nextHeight: string, nextWeight: string) => {
    const h = Number(nextHeight);
    const w = Number(nextWeight);
    let nextBmi = form.bmi;
    if (h > 0 && w > 0) {
      const meters = h / 100;
      nextBmi = (w / (meters * meters)).toFixed(2);
    }
    setForm((prev) => ({
      ...prev,
      hight: nextHeight,
      weight: nextWeight,
      bmi: nextBmi,
    }));
  };

  const matchingDepts = useMemo(() => {
    const q = form.dept.trim().toLowerCase();
    const exactMatch = deptOptions.some((d) => d.dept === form.dept.trim());
    if (!q || exactMatch) return deptOptions.slice(0, 60);
    return deptOptions
      .filter((d) => d.dept.toLowerCase().includes(q))
      .slice(0, 60);
  }, [deptOptions, form.dept]);

  const matchingPositions = useMemo(() => {
    const q = form.position.trim().toLowerCase();
    const exactMatch = positionOptions.some((p) => p.position === form.position.trim());
    if (!q || exactMatch) return positionOptions.slice(0, 60);
    return positionOptions
      .filter((p) => p.position.toLowerCase().includes(q))
      .slice(0, 60);
  }, [positionOptions, form.position]);

  const openCreateModal = () => {
    setIsNewRecord(true);
    setForm(EMPTY_FORM);
    setDeptPickerOpen(false);
    setPosPickerOpen(false);
    fetchLookupOptions();
    setModalOpen(true);
  };

  const openEditModal = (item: TblPat) => {
    setIsNewRecord(false);
    setForm({
      hn: String(item.hn),
      fname: item.fname ?? '',
      dept: item.dept ?? '',
      position: item.position ?? '',
      mobile: item.mobile ?? '',
      sex: item.sex ?? '',
      age: item.age != null ? String(item.age) : '',
      dis: item.dis ?? '',
      hight: item.hight != null ? String(item.hight) : '',
      weight: item.weight != null ? String(item.weight) : '',
      bmi: item.bmi != null ? String(item.bmi) : '',
      systolic: item.systolic != null ? String(item.systolic) : '',
      diastolic: item.diastolic != null ? String(item.diastolic) : '',
      dm: item.dm != null ? String(item.dm) : '',
      ht: item.ht != null ? String(item.ht) : '',
      status: item.status != null ? String(item.status) : '',
    });
    setDeptPickerOpen(false);
    setPosPickerOpen(false);
    fetchLookupOptions();
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hnNum = Number(form.hn.trim());
    if (!Number.isFinite(hnNum) || hnNum <= 0) return;

    const record = {
      hn: hnNum,
      fname: form.fname.trim(),
      dept: form.dept.trim() || null,
      position: form.position.trim() || null,
      mobile: form.mobile.trim() || null,
      sex: form.sex.trim() || null,
      age: toNumOrNull(form.age),
      dis: form.dis.trim() || null,
      hight: toNumOrNull(form.hight),
      weight: toNumOrNull(form.weight),
      bmi: toNumOrNull(form.bmi),
      systolic: toNumOrNull(form.systolic),
      diastolic: toNumOrNull(form.diastolic),
      dm: form.dm.trim() || null,
      ht: form.ht.trim() || null,
      status: form.status.trim() || null,
    };

    const res = await executeWithSavingAlert(
      async () => {
        const result = isNewRecord
          ? await supabase.from('tblpat').insert([record]).select()
          : await (() => {
              const { hn: _hn, ...updates } = record;
              return supabase.from('tblpat').update(updates).eq('hn', hnNum).select();
            })();

        if (
          result.error &&
          (result.error.code === '42703' || result.error.code === 'PGRST204') &&
          String(result.error.message || '').toLowerCase().includes('status')
        ) {
          return {
            error: {
              ...result.error,
              message:
                'ไม่พบคอลัมน์ status ในตาราง tblpat กรุณาเพิ่มคอลัมน์ด้วยคำสั่ง ALTER TABLE public."tblpat" ADD COLUMN IF NOT EXISTS status text;',
            },
          };
        }
        return result;
      },
      {
        loadingTitle: 'กำลังบันทึกข้อมูลบุคลากร (tblpat)...',
        successTitle: isNewRecord ? 'เพิ่มข้อมูลบุคลากรสำเร็จ' : 'แก้ไขข้อมูลบุคลากรสำเร็จ',
        successText: `บันทึกข้อมูล ${record.fname} (HN: ${hnNum}) เรียบร้อยแล้ว`,
        errorTitle: 'บันทึกข้อมูลบุคลากรไม่สำเร็จ',
      }
    );

    if (res.ok) {
      setModalOpen(false);
      fetchStaff();
    }
  };

  const handleDelete = async (item: TblPat) => {
    const confirmed = await confirmDeleteAlert(`${item.fname} (HN: ${item.hn})`);
    if (!confirmed) return;

    const res = await executeWithSavingAlert(
      async () => await supabase.from('tblpat').delete().eq('hn', item.hn),
      {
        loadingTitle: 'กำลังลบข้อมูลบุคลากร...',
        successTitle: 'ลบข้อมูลสำเร็จ',
        successText: `ลบข้อมูล ${item.fname} (HN: ${item.hn}) เรียบร้อยแล้ว`,
        errorTitle: 'ลบข้อมูลไม่สำเร็จ',
      }
    );
    if (res.ok) {
      fetchStaff();
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <section className="space-y-5">
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">
              ทะเบียนบุคลากร (tblpat)
            </h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              เพิ่ม ลบ แก้ไข และค้นหาข้อมูลบุคลากร ข้อมูลสุขภาพพื้นฐาน และค่าความดัน
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={fetchStaff}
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
              <span>เพิ่มบุคลากร</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาตาม HN, ชื่อ-นามสกุล, แผนก, ตำแหน่ง หรือเบอร์โทร..."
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
                ไม่มีสิทธิ์เข้าถึงตาราง tblpat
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
                <th className="py-3 px-4 whitespace-nowrap">HN</th>
                <th className="py-3 px-4 whitespace-nowrap">ชื่อ-นามสกุล</th>
                <th className="py-3 px-4 whitespace-nowrap">แผนก / ตำแหน่ง</th>
                <th className="py-3 px-4 whitespace-nowrap">เพศ · อายุ</th>
                <th className="py-3 px-4 whitespace-nowrap">โทรศัพท์</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">ส่วนสูง/น้ำหนัก</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">BMI</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">ความดัน (BP)</th>
                <th className="py-3 px-4 whitespace-nowrap">DM / HT / โรค</th>
                <th className="py-3 px-4 whitespace-nowrap">การจำหน่าย</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-[#eaf3ed] text-sm transition-opacity duration-150 ${loading && rows.length > 0 ? 'opacity-60' : ''}`}>
              {loading && rows.length === 0 ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 11 }).map((__, col) => (
                      <td key={col} className="py-3.5 px-4">
                        <div className="h-4 bg-[#eaf4ee] rounded w-full max-w-[100px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 px-4 text-center text-[#5b7f6d]">
                    ไม่พบข้อมูลบุคลากรที่ตรงกับเงื่อนไขการค้นหา
                  </td>
                </tr>
              ) : (
                rows.map((item) => (
                  <tr key={item.hn} className="hover:bg-[#f4faf6] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                      {item.hn}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#163024] whitespace-nowrap">
                      {item.fname}
                    </td>
                    <td className="py-3 px-4 text-[#355948] whitespace-nowrap">
                      {item.dept || item.position
                        ? [item.dept, item.position].filter(Boolean).join(' · ')
                        : '-'}
                    </td>
                    <td className="py-3 px-4 text-[#355948] tabular-nums whitespace-nowrap">
                      {item.sex || item.age != null
                        ? `${item.sex || '-'} · ${item.age != null ? `${item.age} ปี` : '-'}`
                        : '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#355948] tabular-nums whitespace-nowrap">
                      {item.mobile || '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#355948] tabular-nums whitespace-nowrap">
                      {item.hight || item.weight
                        ? `${item.hight ?? '-'} / ${item.weight ?? '-'}`
                        : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                      {item.bmi ?? '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#355948] tabular-nums whitespace-nowrap">
                      {item.systolic || item.diastolic
                        ? `${item.systolic ?? '-'}/${item.diastolic ?? '-'}`
                        : '-'}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4e705f] whitespace-nowrap">
                      {[
                        item.dm ? `DM:${item.dm}` : null,
                        item.ht ? `HT:${item.ht}` : null,
                        item.dis || null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '-'}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      {item.status === 'จำหน่าย' ? (
                        <span className="text-[#b45309]">จำหน่าย</span>
                      ) : item.status === 'ไม่จำหน่าย' ? (
                        <span className="text-[#15803d]">ไม่จำหน่าย</span>
                      ) : (
                        <span className="text-[#6e8a7b]">{item.status || '-'}</span>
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

        {!loading && totalCount > 0 && (
          <div className="flex items-center justify-between px-4 py-3 bg-[#f7fbf8] border-t border-[#e1efe6] text-xs text-[#4e705f]">
            <span className="tabular-nums">
              ทั้งหมด {totalCount.toLocaleString()} รายการ · หน้า {page + 1} / {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#cde3d5] bg-white text-[#1e4332] disabled:opacity-40 hover:bg-[#eef7f1]"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>ก่อนหน้า</span>
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#cde3d5] bg-white text-[#1e4332] disabled:opacity-40 hover:bg-[#eef7f1]"
              >
                <span>ถัดไป</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isNewRecord ? 'เพิ่มข้อมูลบุคลากร (tblpat)' : 'แก้ไขข้อมูลบุคลากร (tblpat)'}
        subtitle="กรอกข้อมูลให้ครบถ้วน เมื่อกดบันทึกจะแสดงสถานะผ่าน Sweet Alert"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                HN <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="number"
                required
                readOnly={!isNewRecord}
                value={form.hn}
                onChange={(e) => setForm({ ...form, hn: e.target.value })}
                className={`w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] ${
                  !isNewRecord ? 'bg-[#eef6f1] text-[#5b7f6d]' : 'bg-white text-[#163024]'
                } focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                ชื่อ-นามสกุล <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="text"
                required
                value={form.fname}
                onChange={(e) => setForm({ ...form, fname: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div className="relative" ref={deptPickerRef}>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                หน่วยงาน / แผนก (tbldept)
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={form.dept}
                  onFocus={() => setDeptPickerOpen(true)}
                  onChange={(e) => {
                    setForm({ ...form, dept: e.target.value });
                    setDeptPickerOpen(true);
                  }}
                  placeholder="พิมพ์ค้นหาหรือเลือกหน่วยงาน..."
                  className="w-full pl-3.5 pr-9 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
                <button
                  type="button"
                  onClick={() => setDeptPickerOpen((v) => !v)}
                  aria-label="แสดงตัวเลือกหน่วยงาน"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#4e705f] hover:text-[#163024]"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
              {deptPickerOpen && (
                <div className="absolute z-30 mt-1 w-full bg-white border border-[#cde3d5] rounded-xl shadow-lg max-h-48 overflow-y-auto">
                  {deptOptions.length === 0 ? (
                    <div className="px-3.5 py-2.5 text-xs text-[#5b7f6d]">
                      ไม่พบรายการหน่วยงานใน tbldept (สามารถพิมพ์กรอกได้)
                    </div>
                  ) : matchingDepts.length === 0 ? (
                    <div className="px-3.5 py-2.5 text-xs text-[#5b7f6d]">
                      ไม่พบหน่วยงานที่ตรงกับ "{form.dept}"
                    </div>
                  ) : (
                    matchingDepts.map((d) => (
                      <button
                        key={d.dept}
                        type="button"
                        onClick={() => {
                          setForm({ ...form, dept: d.dept });
                          setDeptPickerOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2 text-sm text-[#163024] hover:bg-[#eef7f1] hover:text-[#145339] border-b border-[#f1f6f3] last:border-b-0 transition-colors"
                      >
                        {d.dept}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="relative" ref={posPickerRef}>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                ตำแหน่ง (tblposition)
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={form.position}
                  onFocus={() => setPosPickerOpen(true)}
                  onChange={(e) => {
                    setForm({ ...form, position: e.target.value });
                    setPosPickerOpen(true);
                  }}
                  placeholder="พิมพ์ค้นหาหรือเลือกตำแหน่ง..."
                  className="w-full pl-3.5 pr-9 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
                <button
                  type="button"
                  onClick={() => setPosPickerOpen((v) => !v)}
                  aria-label="แสดงตัวเลือกตำแหน่ง"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#4e705f] hover:text-[#163024]"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
              {posPickerOpen && (
                <div className="absolute z-30 mt-1 w-full bg-white border border-[#cde3d5] rounded-xl shadow-lg max-h-48 overflow-y-auto">
                  {positionOptions.length === 0 ? (
                    <div className="px-3.5 py-2.5 text-xs text-[#5b7f6d]">
                      ไม่พบรายการตำแหน่งใน tblposition (สามารถพิมพ์กรอกได้)
                    </div>
                  ) : matchingPositions.length === 0 ? (
                    <div className="px-3.5 py-2.5 text-xs text-[#5b7f6d]">
                      ไม่พบตำแหน่งที่ตรงกับ "{form.position}"
                    </div>
                  ) : (
                    matchingPositions.map((p) => (
                      <button
                        key={p.position}
                        type="button"
                        onClick={() => {
                          setForm({ ...form, position: p.position });
                          setPosPickerOpen(false);
                        }}
                        className="w-full text-left px-3.5 py-2 text-sm text-[#163024] hover:bg-[#eef7f1] hover:text-[#145339] border-b border-[#f1f6f3] last:border-b-0 transition-colors"
                      >
                        {p.position}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">โทรศัพท์</label>
              <input
                type="text"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">เพศ</label>
                <select
                  value={form.sex}
                  onChange={(e) => setForm({ ...form, sex: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                >
                  <option value="">- ระบุ -</option>
                  <option value="ชาย">ชาย</option>
                  <option value="หญิง">หญิง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">อายุ (ปี)</label>
                <input
                  type="number"
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:col-span-2">
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">ส่วนสูง (ซม.)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.hight}
                  onChange={(e) => updateHeightWeight(e.target.value, form.weight)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">น้ำหนัก (กก.)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.weight}
                  onChange={(e) => updateHeightWeight(form.hight, e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">BMI</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.bmi}
                  onChange={(e) => setForm({ ...form, bmi: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">ความดันตัวบน (Systolic)</label>
              <input
                type="number"
                value={form.systolic}
                onChange={(e) => setForm({ ...form, systolic: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">ความดันตัวล่าง (Diastolic)</label>
              <input
                type="number"
                value={form.diastolic}
                onChange={(e) => setForm({ ...form, diastolic: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">เบาหวาน (DM)</label>
              <input
                type="text"
                value={form.dm}
                onChange={(e) => setForm({ ...form, dm: e.target.value })}
                placeholder="เช่น ปกติ / มี"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">ความดันโลหิตสูง (HT)</label>
              <input
                type="text"
                value={form.ht}
                onChange={(e) => setForm({ ...form, ht: e.target.value })}
                placeholder="เช่น ปกติ / มี"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#355948] mb-1">โรคประจำตัว / หมายเหตุ (dis)</label>
              <input
                type="text"
                value={form.dis}
                onChange={(e) => setForm({ ...form, dis: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div className="sm:col-span-2">
              <span className="block text-xs font-medium text-[#355948] mb-1.5">
                การจำหน่าย (status)
              </span>
              <div
                role="radiogroup"
                aria-label="การจำหน่าย"
                className="grid grid-cols-2 gap-3"
              >
                {STATUS_OPTIONS.map((option) => {
                  const isChecked = form.status === option;
                  return (
                    <label
                      key={option}
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm font-medium cursor-pointer transition-colors ${
                        isChecked
                          ? 'border-[#1b6b4a] bg-[#eef7f1] text-[#145339]'
                          : 'border-[#cde3d5] bg-white text-[#355948] hover:bg-[#f7fbf9]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="pat-status"
                        value={option}
                        checked={isChecked}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                        className="w-4 h-4 accent-[#1b6b4a]"
                      />
                      <span>{option}</span>
                    </label>
                  );
                })}
              </div>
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
