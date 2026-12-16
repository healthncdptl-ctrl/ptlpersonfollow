import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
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
  CalendarDays,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { confirmDeleteAlert, executeWithSavingAlert } from '../lib/alerts';
import { interpretAsianBmi } from '../lib/bmiUtils';
import { ModalShell } from './ModalShell';
import type { TblWeight } from '../types/database';

interface WeeklyWeightSectionProps {
  onOpenSqlSetup: () => void;
  onCountChange?: (count: number) => void;
}

interface BmiPersonRef {
  hn: number | string;
  fname: string | null;
  lname: string | null;
  hight: number | null;
  dept: string | null;
}

interface WeeklyWeightForm {
  idweight: string;
  hn: string;
  fname: string;
  lname: string;
  weight: string;
  bmi: string;
  notedate: string;
}

const PAGE_SIZE = 25;

function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isMissingTableError(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    String(err.message || '').toLowerCase().includes('could not find the table')
  );
}

function calculateWeeklyBmi(
  weightStr: string,
  hightVal: number | null | undefined
): string {
  const w = Number(weightStr);
  const h = Number(hightVal);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return '';
  const bmi = (w * 100 * 100) / h / h;
  return Number.isFinite(bmi) ? bmi.toFixed(2) : '';
}

function formatDateTh(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const yearTh = Number(match[1]) + 543;
  return `${match[3]}/${match[2]}/${yearTh}`;
}

function formatNum(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '-';
  return Number(val).toFixed(digits);
}

export function WeeklyWeightSection({
  onOpenSqlSetup,
  onCountChange,
}: WeeklyWeightSectionProps) {
  const [rows, setRows] = useState<TblWeight[]>([]);
  const [bmiStaffList, setBmiStaffList] = useState<BmiPersonRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [page, setPage] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [originalIdWeight, setOriginalIdWeight] = useState<string | null>(null);
  const [form, setForm] = useState<WeeklyWeightForm>({
    idweight: '',
    hn: '',
    fname: '',
    lname: '',
    weight: '',
    bmi: '',
    notedate: getTodayLocalIso(),
  });
  const [pickerField, setPickerField] = useState<'hn' | 'fname' | 'lname' | null>(null);

  const pickerContainerRef = useRef<HTMLDivElement | null>(null);
  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        pickerContainerRef.current &&
        !pickerContainerRef.current.contains(e.target as Node)
      ) {
        setPickerField(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const fetchBmiStaff = useCallback(async () => {
    try {
      const collected: BmiPersonRef[] = [];
      const PAGE = 1000;
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from('tblbmi')
          .select('hn, fname, lname, hight, dept')
          .order('hn', { ascending: true })
          .range(from, from + PAGE - 1);

        if (error) break;
        const batch = (data || []) as BmiPersonRef[];
        collected.push(...batch);
        if (batch.length < PAGE) break;
        from += PAGE;
      }

      setBmiStaffList(collected);
    } catch {
      // Optional lookup fallback handled via UI message
    }
  }, []);

  const fetchWeightRows = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      const collected: TblWeight[] = [];
      const PAGE = 1000;
      let from = 0;
      let totalCount: number | null = null;

      while (true) {
        const { data, error, count } = await supabase
          .from('tblweight')
          .select('idweight, hn, fname, lname, weight, bmi, notedate', {
            count: 'exact',
          })
          .order('notedate', { ascending: false })
          .order('hn', { ascending: true })
          .range(from, from + PAGE - 1);

        if (error) {
          const parsed = parseSupabaseError(error);
          if (parsed.isPermissionDenied || isMissingTableError(error)) {
            setPermissionError(parsed.message);
          } else {
            setGeneralError(parsed.message);
          }
          setRows([]);
          onCountChangeRef.current?.(0);
          return;
        }

        if (totalCount === null && count !== null) {
          totalCount = count;
        }
        const batch = (data || []) as TblWeight[];
        collected.push(...batch);
        if (batch.length < PAGE) break;
        from += PAGE;
      }

      setRows(collected);
      onCountChangeRef.current?.(totalCount ?? collected.length);
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWeightRows();
    fetchBmiStaff();
  }, [fetchWeightRows, fetchBmiStaff]);

  const bmiStaffByHn = useMemo(() => {
    const map = new Map<string, BmiPersonRef>();
    for (const item of bmiStaffList) {
      const key = String(item.hn ?? '').trim();
      if (!key) continue;
      map.set(key, item);
      if (/^\d+$/.test(key)) {
        map.set(String(Number(key)), item);
      }
    }
    return map;
  }, [bmiStaffList]);

  const findStaffByHn = useCallback(
    (hnStr: string): BmiPersonRef | undefined => {
      const trimmed = hnStr.trim();
      if (!trimmed) return undefined;
      return (
        bmiStaffByHn.get(trimmed) ??
        (/^\d+$/.test(trimmed) ? bmiStaffByHn.get(String(Number(trimmed))) : undefined)
      );
    },
    [bmiStaffByHn]
  );

  const matchedStaff = useMemo(
    () => findStaffByHn(form.hn),
    [findStaffByHn, form.hn]
  );

  const pickerMatches = useMemo(() => {
    if (!pickerField) return [];
    const q =
      pickerField === 'hn'
        ? form.hn.trim().toLowerCase()
        : pickerField === 'fname'
          ? form.fname.trim().toLowerCase()
          : form.lname.trim().toLowerCase();

    if (!q) return bmiStaffList.slice(0, 40);

    return bmiStaffList
      .filter((item) => {
        if (pickerField === 'hn') {
          return (
            String(item.hn ?? '').toLowerCase().includes(q) ||
            (item.fname || '').toLowerCase().includes(q) ||
            (item.lname || '').toLowerCase().includes(q)
          );
        }
        if (pickerField === 'fname') {
          return (item.fname || '').toLowerCase().includes(q);
        }
        return (item.lname || '').toLowerCase().includes(q);
      })
      .slice(0, 40);
  }, [bmiStaffList, pickerField, form.hn, form.fname, form.lname]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows.filter((row) => {
      if (dateFilter && row.notedate !== dateFilter) return false;
      if (!q) return true;
      const haystack = [
        row.idweight,
        row.hn,
        row.fname,
        row.lname,
        row.notedate,
        formatDateTh(row.notedate),
      ]
        .map((v) => String(v ?? '').toLowerCase())
        .join(' ');
      return haystack.includes(q);
    });
  }, [rows, searchTerm, dateFilter]);

  useEffect(() => {
    setPage(0);
  }, [searchTerm, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, page]);

  const todayIso = getTodayLocalIso();
  const todayRecordedCount = useMemo(
    () => rows.filter((r) => r.notedate === todayIso).length,
    [rows, todayIso]
  );

  const buildIdWeight = (hnVal: string, dateVal: string) => {
    const h = hnVal.trim();
    const d = dateVal.trim();
    return h && d ? `${h}-${d}` : '';
  };

  const selectStaffFromTblBmi = (person: BmiPersonRef) => {
    const hnStr = String(person.hn ?? '').trim();
    const nextBmi = calculateWeeklyBmi(form.weight, person.hight);
    setForm((prev) => ({
      ...prev,
      hn: hnStr,
      fname: (person.fname || '').trim(),
      lname: (person.lname || '').trim(),
      bmi: nextBmi,
      idweight: buildIdWeight(hnStr, prev.notedate),
    }));
    setPickerField(null);
  };

  const handleHnInputChange = (nextHn: string) => {
    const found = findStaffByHn(nextHn);
    setForm((prev) => {
      const nextFname = found ? (found.fname || '').trim() : prev.fname;
      const nextLname = found ? (found.lname || '').trim() : prev.lname;
      const nextBmi = found ? calculateWeeklyBmi(prev.weight, found.hight) : '';
      return {
        ...prev,
        hn: nextHn,
        fname: nextFname,
        lname: nextLname,
        bmi: nextBmi,
        idweight: buildIdWeight(nextHn, prev.notedate),
      };
    });
    setPickerField('hn');
  };

  const handleFnameInputChange = (nextFname: string) => {
    setForm((prev) => ({
      ...prev,
      fname: nextFname,
    }));
    setPickerField('fname');
  };

  const handleLnameInputChange = (nextLname: string) => {
    setForm((prev) => ({
      ...prev,
      lname: nextLname,
    }));
    setPickerField('lname');
  };

  const handleWeightChange = (nextWeight: string) => {
    const staff = findStaffByHn(form.hn);
    const nextBmi = calculateWeeklyBmi(nextWeight, staff?.hight);
    setForm((prev) => ({
      ...prev,
      weight: nextWeight,
      bmi: nextBmi,
    }));
  };

  const handleNoteDateChange = (nextDate: string) => {
    setForm((prev) => ({
      ...prev,
      notedate: nextDate,
      idweight: buildIdWeight(prev.hn, nextDate),
    }));
  };

  const openCreateModal = () => {
    const today = getTodayLocalIso();
    setIsNewRecord(true);
    setOriginalIdWeight(null);
    setForm({
      idweight: '',
      hn: '',
      fname: '',
      lname: '',
      weight: '',
      bmi: '',
      notedate: today,
    });
    setPickerField(null);
    fetchBmiStaff();
    setModalOpen(true);
  };

  const openEditModal = (row: TblWeight) => {
    const hnStr = String(row.hn ?? '').trim();
    const staff = findStaffByHn(hnStr);
    const weightStr = row.weight != null ? String(row.weight) : '';
    const computedBmi =
      calculateWeeklyBmi(weightStr, staff?.hight) ||
      (row.bmi != null ? Number(row.bmi).toFixed(2) : '');
    const noteDateStr = row.notedate || getTodayLocalIso();

    setIsNewRecord(false);
    setOriginalIdWeight(row.idweight);
    setForm({
      idweight: buildIdWeight(hnStr, noteDateStr) || row.idweight,
      hn: hnStr,
      fname: (row.fname ?? staff?.fname ?? '').trim(),
      lname: (row.lname ?? staff?.lname ?? '').trim(),
      weight: weightStr,
      bmi: computedBmi,
      notedate: noteDateStr,
    });
    setPickerField(null);
    fetchBmiStaff();
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const hnTrimmed = form.hn.trim();
    const dateTrimmed = form.notedate.trim();
    const weightNum = Number(form.weight.trim());

    if (!hnTrimmed) {
      await Swal.fire({
        icon: 'warning',
        title: 'กรุณาระบุ HN',
        text: 'กรุณาเลือกหรือกรอก HN จากตาราง tblbmi',
        confirmButtonText: 'ตกลง',
        confirmButtonColor: '#be185d',
      });
      return;
    }

    const staff = findStaffByHn(hnTrimmed);
    if (!staff) {
      await Swal.fire({
        icon: 'warning',
        title: 'ไม่พบ HN ในตาราง tblbmi',
        text: `กรุณาเลือกบุคลากรที่มี HN อยู่ในตาราง tblbmi (ไม่พบ HN: ${hnTrimmed})`,
        confirmButtonText: 'ตกลง',
        confirmButtonColor: '#be185d',
      });
      return;
    }

    if (!dateTrimmed) {
      await Swal.fire({
        icon: 'warning',
        title: 'กรุณาระบุวันที่บันทึก (notedate)',
        confirmButtonText: 'ตกลง',
        confirmButtonColor: '#be185d',
      });
      return;
    }

    if (form.weight.trim() === '' || !Number.isFinite(weightNum) || weightNum <= 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'กรุณากรอกน้ำหนักให้ถูกต้อง',
        text: 'น้ำหนักต้องเป็นตัวเลขที่มากกว่า 0',
        confirmButtonText: 'ตกลง',
        confirmButtonColor: '#be185d',
      });
      return;
    }

    const computedIdWeight = `${hnTrimmed}-${dateTrimmed}`;

    // Enforce once-per-day constraint (ส่งผลได้วันละ 1 ครั้ง)
    if (isNewRecord || computedIdWeight !== originalIdWeight) {
      const { data: existingRow, error: dupCheckError } = await supabase
        .from('tblweight')
        .select('idweight')
        .eq('idweight', computedIdWeight)
        .maybeSingle();

      if (!dupCheckError && existingRow) {
        await Swal.fire({
          icon: 'warning',
          title: 'ส่งผลได้วันละ 1 ครั้ง',
          text: `HN ${hnTrimmed} มีข้อมูลบันทึกวันที่ ${formatDateTh(dateTrimmed)} (${computedIdWeight}) แล้ว หากต้องการปรับแก้กรุณาแก้ไขรายการเดิมในตาราง`,
          confirmButtonText: 'รับทราบ',
          confirmButtonColor: '#be185d',
        });
        return;
      }
    }

    const bmiStr = calculateWeeklyBmi(form.weight, staff.hight);
    const bmiValue = bmiStr !== '' ? Number(bmiStr) : null;
    const hnValue: number | string = /^\d+$/.test(hnTrimmed)
      ? Number(hnTrimmed)
      : hnTrimmed;

    const payload: TblWeight = {
      idweight: computedIdWeight,
      hn: hnValue,
      fname: (form.fname || staff.fname || '').trim() || null,
      lname: (form.lname || staff.lname || '').trim() || null,
      weight: Number(weightNum.toFixed(2)),
      bmi: bmiValue,
      notedate: dateTrimmed,
    };

    const res = await executeWithSavingAlert(
      async () => {
        if (isNewRecord) {
          return await supabase.from('tblweight').insert([payload]).select();
        }
        return await supabase
          .from('tblweight')
          .update(payload)
          .eq('idweight', originalIdWeight ?? computedIdWeight)
          .select();
      },
      {
        loadingTitle: 'กำลังบันทึกข้อมูลน้ำหนักรายสัปดาห์ (tblweight)...',
        successTitle: isNewRecord ? 'บันทึกน้ำหนักรายสัปดาห์สำเร็จ' : 'แก้ไขข้อมูลสำเร็จ',
        successText: `${[payload.fname, payload.lname].filter(Boolean).join(' ') || `HN ${payload.hn}`} · น้ำหนัก ${payload.weight} กก.${
          payload.bmi !== null ? ` (BMI ${payload.bmi.toFixed(2)})` : ''
        }`,
        errorTitle: 'บันทึกข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      setModalOpen(false);
      fetchWeightRows();
    } else if (res.isPermissionDenied) {
      setPermissionError(
        'ยังไม่ได้เปิดสิทธิ์เข้าถึงตาราง tblweight หรือยังไม่ได้สร้างตาราง tblweight ใน Supabase'
      );
    }
  };

  const handleDelete = async (row: TblWeight) => {
    const fullName = [row.fname, row.lname].filter(Boolean).join(' ') || `HN ${row.hn}`;
    const confirmed = await confirmDeleteAlert(
      `${fullName} (${row.idweight})`
    );
    if (!confirmed) return;

    const res = await executeWithSavingAlert(
      async () =>
        await supabase.from('tblweight').delete().eq('idweight', row.idweight),
      {
        loadingTitle: 'กำลังลบข้อมูล...',
        successTitle: 'ลบข้อมูลสำเร็จ',
        successText: `ลบรายการ ${row.idweight} ออกจากตาราง tblweight แล้ว`,
        errorTitle: 'ลบข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      fetchWeightRows();
    } else if (res.isPermissionDenied) {
      setPermissionError(
        'ยังไม่ได้เปิดสิทธิ์ลบข้อมูลหรือ RLS Policy สำหรับตาราง tblweight'
      );
    }
  };

  return (
    <section className="space-y-5">
      {/* Header & Search Controls */}
      <div className="bg-[#fdf2f7] border border-[#f3c4da] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#831843]">
              ติดตามน้ำหนักรายสัปดาห์ (tblweight)
            </h2>
            <p className="text-sm text-[#9d174d] mt-0.5">
              บันทึกน้ำหนักประจำสัปดาห์ (ส่งผลได้วันละ 1 ครั้งต่อ HN) · วันนี้บันทึกแล้ว{' '}
              <span className="font-mono font-semibold tabular-nums">
                {todayRecordedCount.toLocaleString()}
              </span>{' '}
              รายการ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                fetchWeightRows();
                fetchBmiStaff();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fce7f3] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>บันทึกน้ำหนักรายสัปดาห์</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-7">
            <Search className="w-4 h-4 text-[#9d174d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหารหัส idweight, HN, ชื่อ, นามสกุล หรือวันที่..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-white text-[#1f2937] placeholder:text-[#b87b97] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            />
          </div>

          <div className="md:col-span-3 relative">
            <CalendarDays className="w-4 h-4 text-[#9d174d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="กรองตามวันที่บันทึก"
              className="w-full pl-10 pr-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-[#eebcd3] bg-white text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setDateFilter((prev) => (prev === todayIso ? '' : todayIso))
              }
              className={`w-full px-3 py-2.5 text-sm font-medium rounded-xl border transition-colors whitespace-nowrap ${
                dateFilter === todayIso
                  ? 'bg-[#be185d] border-[#be185d] text-white'
                  : 'bg-white border-[#eebcd3] text-[#831843] hover:bg-[#fce7f3]'
              }`}
            >
              {dateFilter === todayIso ? 'แสดงทุกวัน' : 'เฉพาะวันนี้'}
            </button>
          </div>
        </div>
      </div>

      {/* Permission / Missing Table Banner */}
      {permissionError && (
        <div className="bg-[#fef9ec] border border-[#ebd29a] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#78350f]">
                ยังไม่ได้สร้างตาราง tblweight หรือยังไม่เปิดสิทธิ์ Row Level Security (RLS)
              </h3>
              <p className="text-sm text-[#92400e] mt-0.5">{permissionError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSqlSetup}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-[#b45309] text-white hover:bg-[#92400e] whitespace-nowrap"
            >
              เปิดดูคำสั่ง SQL & RLS (tblweight)
            </button>
            <button
              type="button"
              onClick={fetchWeightRows}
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

      {/* Data Table */}
      <div className="bg-white border border-[#f3c4da] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#fce7f3] border-b border-[#f3c4da] text-xs font-semibold text-[#831843]">
                <th className="py-3 px-4 whitespace-nowrap">รหัส (idweight)</th>
                <th className="py-3 px-4 whitespace-nowrap">HN</th>
                <th className="py-3 px-4 whitespace-nowrap">ชื่อ (fname)</th>
                <th className="py-3 px-4 whitespace-nowrap">นามสกุล (lname)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">น้ำหนัก (กก.)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">ดัชนีมวลกาย</th>
                <th className="py-3 px-4 whitespace-nowrap">วันที่บันทึก</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#fbe8f2] text-sm">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 8 }).map((__, colIdx) => (
                      <td key={colIdx} className="py-3.5 px-4">
                        <div className="h-4 bg-[#fce7f3] rounded w-full" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <p className="text-[#9d174d] text-sm">
                      {permissionError
                        ? 'รอการสร้างตาราง tblweight และเปิดสิทธิ์ RLS ใน Supabase'
                        : 'ยังไม่มีข้อมูลบันทึกน้ำหนักรายสัปดาห์ตามเงื่อนไขที่ค้นหา'}
                    </p>
                    {!permissionError && (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>เพิ่มรายการแรก</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => {
                  const bmiInterpretation =
                    row.bmi != null ? interpretAsianBmi(Number(row.bmi)) : '';
                  return (
                    <tr
                      key={row.idweight}
                      className="hover:bg-[#fdf2f7] transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-medium text-[#831843] tabular-nums whitespace-nowrap">
                        {row.idweight}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                        {row.hn}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#1f2937] whitespace-nowrap">
                        {row.fname || '-'}
                      </td>
                      <td className="py-3 px-4 text-[#374151] whitespace-nowrap">
                        {row.lname || '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#831843] tabular-nums whitespace-nowrap">
                        {formatNum(row.weight)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className="font-semibold text-[#be185d]">
                          {formatNum(row.bmi)}
                        </span>
                        {bmiInterpretation && (
                          <span className="font-sans text-[#6b7280] ml-1.5">
                            · {bmiInterpretation}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                        {formatDateTh(row.notedate)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            title="แก้ไขข้อมูล"
                            className="p-2 rounded-lg text-[#be185d] hover:bg-[#fce7f3] transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(row)}
                            title="ลบข้อมูล"
                            className="p-2 rounded-lg text-[#b91c1c] hover:bg-[#fee2e2] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-[#fdf2f7] border-t border-[#f3c4da] text-xs text-[#831843]">
          <span className="tabular-nums">
            แสดง {filteredRows.length === 0 ? 0 : page * PAGE_SIZE + 1} -{' '}
            {Math.min((page + 1) * PAGE_SIZE, filteredRows.length)} จากทั้งหมด{' '}
            {filteredRows.length.toLocaleString()} รายการ
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#eebcd3] bg-white text-[#831843] disabled:opacity-40 hover:bg-[#fce7f3]"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>ก่อนหน้า</span>
            </button>
            <span className="font-mono font-medium px-2 tabular-nums">
              {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#eebcd3] bg-white text-[#831843] disabled:opacity-40 hover:bg-[#fce7f3]"
            >
              <span>ถัดไป</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          isNewRecord
            ? 'บันทึกน้ำหนักรายสัปดาห์ (tblweight)'
            : `แก้ไขน้ำหนักรายสัปดาห์ — ${form.idweight}`
        }
        subtitle="ดึงรายชื่อและส่วนสูงจากตาราง tblbmi อัตโนมัติ (บันทึกได้วันละ 1 ครั้งต่อ HN)"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div
            ref={pickerContainerRef}
            className="p-4 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* idweight (read-only) */}
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  รหัสบันทึก (idweight)
                </label>
                <input
                  type="text"
                  value={form.idweight || '-'}
                  readOnly
                  tabIndex={-1}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-[#eebcd3] bg-[#fae8f1] text-[#831843] cursor-not-allowed"
                />
              </div>

              {/* notedate */}
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  วันที่บันทึก (notedate) <span className="text-[#dc2626]">*</span>
                </label>
                <input
                  type="date"
                  value={form.notedate}
                  onChange={(e) => handleNoteDateChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-[#eebcd3] bg-white text-[#1f2937] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
                />
              </div>
            </div>

            {/* HN / fname / lname searchable from tblbmi */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 relative">
              <div className="relative">
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  HN (จาก tblbmi) <span className="text-[#dc2626]">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={form.hn}
                    onFocus={() => setPickerField('hn')}
                    onChange={(e) => handleHnInputChange(e.target.value)}
                    placeholder="เลือกหรือพิมพ์ HN..."
                    className="w-full px-3 pr-9 py-2 text-sm font-mono tabular-nums rounded-xl border border-[#eebcd3] bg-white text-[#1f2937] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPickerField((prev) => (prev === 'hn' ? null : 'hn'))
                    }
                    tabIndex={-1}
                    aria-label="เลือกรายชื่อจาก tblbmi"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#9d174d]"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  ชื่อ (fname จาก tblbmi)
                </label>
                <input
                  type="text"
                  value={form.fname}
                  onFocus={() => setPickerField('fname')}
                  onChange={(e) => handleFnameInputChange(e.target.value)}
                  placeholder="พิมพ์ชื่อเพื่อค้นหา..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#eebcd3] bg-white text-[#1f2937] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  นามสกุล (lname จาก tblbmi)
                </label>
                <input
                  type="text"
                  value={form.lname}
                  onFocus={() => setPickerField('lname')}
                  onChange={(e) => handleLnameInputChange(e.target.value)}
                  placeholder="พิมพ์นามสกุลเพื่อค้นหา..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#eebcd3] bg-white text-[#1f2937] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
                />
              </div>

              {/* Autocomplete Picker Dropdown from tblbmi */}
              {pickerField && (
                <div className="sm:col-span-3 absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#eebcd3] rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-[#fbe8f2]">
                  {pickerMatches.length === 0 ? (
                    <div className="px-3.5 py-3 text-xs text-[#9d174d]">
                      ไม่พบรายชื่อที่ตรงกันในตาราง tblbmi
                    </div>
                  ) : (
                    pickerMatches.map((person) => (
                      <button
                        key={String(person.hn)}
                        type="button"
                        onClick={() => selectStaffFromTblBmi(person)}
                        className="w-full text-left px-3.5 py-2 text-xs sm:text-sm hover:bg-[#fce7f3] flex items-center justify-between gap-3"
                      >
                        <span className="truncate">
                          <span className="font-mono font-semibold text-[#831843] tabular-nums mr-2">
                            {person.hn}
                          </span>
                          <span className="font-medium text-[#1f2937]">
                            {[person.fname, person.lname].filter(Boolean).join(' ') || '-'}
                          </span>
                          {person.dept && (
                            <span className="text-[#6b7280] ml-2">
                              · {person.dept}
                            </span>
                          )}
                        </span>
                        <span className="font-mono text-xs text-[#9d174d] tabular-nums shrink-0">
                          สูง {person.hight ? `${person.hight} ซม.` : '-'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Staff height status indicator */}
            <div className="text-xs text-[#9d174d]">
              {matchedStaff ? (
                <span>
                  ข้อมูลอ้างอิงจาก tblbmi: ส่วนสูง{' '}
                  <span className="font-mono font-semibold text-[#831843] tabular-nums">
                    {matchedStaff.hight ? `${matchedStaff.hight} ซม.` : 'ไม่ระบุ'}
                  </span>
                  {matchedStaff.dept ? ` · หน่วยงาน ${matchedStaff.dept}` : ''}
                </span>
              ) : form.hn.trim() ? (
                <span className="text-[#b91c1c]">
                  ไม่พบรหัส HN นี้ในตาราง tblbmi กรุณาเลือกจากรายการใน tblbmi
                </span>
              ) : (
                <span>
                  พิมพ์หรือเลือกจากช่อง HN / ชื่อ / นามสกุล เพื่อดึงข้อมูลจาก tblbmi
                </span>
              )}
            </div>

            {/* Weight & Auto BMI */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#f3c4da]">
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  น้ำหนัก <span className="text-[#dc2626]">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  value={form.weight}
                  onChange={(e) => handleWeightChange(e.target.value)}
                  placeholder="ระบุน้ำหนัก (กก.)"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-[#eebcd3] bg-white text-[#1f2937] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  ดัชนีมวลกาย{' '}
                  <span className="font-normal text-[#9d174d]">
                    (คำนวณอัตโนมัติ)
                  </span>
                </label>
                <input
                  type="text"
                  value={form.bmi}
                  readOnly
                  tabIndex={-1}
                  placeholder="weight*100*100/hight/hight"
                  className="w-full px-3 py-2 text-sm font-mono font-semibold tabular-nums rounded-xl border border-[#eebcd3] bg-[#fae8f1] text-[#831843] cursor-not-allowed"
                />
                {form.bmi && (
                  <p className="text-[11px] text-[#9d174d] mt-1">
                    แปลผล: {interpretAsianBmi(Number(form.bmi)) || '-'}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fce7f3]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] transition-colors"
            >
              บันทึกข้อมูล
            </button>
          </div>
        </form>
      </ModalShell>
    </section>
  );
}
