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
  UserSearch,
  CheckCircle2,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { confirmDeleteAlert, executeWithSavingAlert } from '../lib/alerts';
import { ModalShell } from './ModalShell';
import {
  BMI_STATUS_OPTIONS,
  FINAL_BEHAVIOR_QUESTIONS,
  FREQUENCY_OPTIONS,
  ROUND1_BEHAVIOR_QUESTIONS,
  computeBehaviorTotals,
  computeBmi,
  formatFullName,
  interpretAsianBmi,
  interpretBloodPressure,
  isStageCompleted,
  normalizeFrequencyOption,
  scoreBehaviorValue,
} from '../lib/bmiUtils';
import type { TblBmi, TblDept, TblPat, TblPosition } from '../types/database';

interface WeightTrackingSectionProps {
  onOpenSqlSetup: () => void;
  onCountChange?: (count: number) => void;
}

const PAGE_SIZE = 25;

type TrackingRoundMode =
  | 'all'
  | 'baseline'
  | 'round1'
  | 'round2'
  | 'round3'
  | 'round4';

const TRACKING_ROUND_OPTIONS: Array<{
  key: TrackingRoundMode;
  label: string;
  shortLabel: string;
}> = [
  { key: 'all', label: 'ทั้งหมด', shortLabel: 'ทั้งหมด' },
  { key: 'baseline', label: 'ข้อมูลติดตาม', shortLabel: 'ข้อมูลติดตาม' },
  { key: 'round1', label: 'ติดตามครั้งที่ 1', shortLabel: 'ครั้งที่ 1' },
  { key: 'round2', label: 'ติดตามครั้งที่ 2', shortLabel: 'ครั้งที่ 2' },
  { key: 'round3', label: 'ติดตามครั้งที่ 3', shortLabel: 'ครั้งที่ 3' },
  { key: 'round4', label: 'ติดตามครั้งที่ 4', shortLabel: 'ครั้งที่ 4' },
];

const ROUND_REQUIRED_KEYS: Record<TrackingRoundMode, Array<keyof TblBmi>> = {
  all: ['hn', 'status'],
  baseline: [
    'hn',
    'beforeweight',
    'beforebmi',
    'f01',
    'f02',
    'f03',
    'f04',
    'f05',
    'ex01',
    'ex02',
    'totalbev',
    'perbev',
    'status',
  ],
  round1: ['hn', 'weight01', 'bmi01', 'status'],
  round2: ['hn', 'weight02', 'bmi02', 'status'],
  round3: ['hn', 'weight03', 'bmi03', 'status'],
  round4: [
    'hn',
    'weight04',
    'bmi04',
    'sf01',
    'sf02',
    'sf03',
    'sf04',
    'sf05',
    'sex01',
    'sex02',
    'totalfi',
    'perfi',
    'status',
  ],
};

type BmiFormState = Record<keyof TblBmi, string>;

const EMPTY_BMI_FORM: BmiFormState = {
  hn: '',
  title: '',
  fname: '',
  lname: '',
  position: '',
  dept: '',
  mobile: '',
  team: '',
  sex: '',
  age: '',
  hight: '',
  weight: '',
  bmi: '',
  rebmi: '',
  systolic: '',
  diastolic: '',
  fbs: '',
  dm: '',
  rebp: '',
  ht: '',
  beforeweight: '',
  beforebmi: '',
  f01: '',
  f02: '',
  f03: '',
  f04: '',
  f05: '',
  ex01: '',
  ex02: '',
  totalbev: '',
  perbev: '',
  weight01: '',
  bmi01: '',
  weight02: '',
  bmi02: '',
  weight03: '',
  bmi03: '',
  weight04: '',
  bmi04: '',
  sf01: '',
  sf02: '',
  sf03: '',
  sf04: '',
  sf05: '',
  sex01: '',
  sex02: '',
  totalfi: '',
  perfi: '',
  resultst: '',
  resultfinish: '',
  status: 'ปกติ',
};

const REQUIRED_FIELD_LABELS: Array<{ key: keyof TblBmi; label: string }> = [
  { key: 'hn', label: 'HN' },
  { key: 'title', label: 'คำนำหน้าชื่อ' },
  { key: 'fname', label: 'ชื่อ' },
  { key: 'lname', label: 'นามสกุล' },
  { key: 'position', label: 'ตำแหน่ง' },
  { key: 'dept', label: 'หน่วยงาน' },
  { key: 'mobile', label: 'เบอร์ติดต่อ' },
  { key: 'team', label: 'ทีม' },
  { key: 'sex', label: 'เพศ' },
  { key: 'age', label: 'อายุ' },
  { key: 'hight', label: 'ส่วนสูง' },
  { key: 'weight', label: 'น้ำหนัก' },
  { key: 'bmi', label: 'ดัชนีมวลกาย' },
  { key: 'rebmi', label: 'แปลผลดัชนีมวลกาย' },
  { key: 'systolic', label: 'systolic' },
  { key: 'diastolic', label: 'diastolic' },
  { key: 'fbs', label: 'FBS' },
  { key: 'dm', label: 'โรคเบาหวาน' },
  { key: 'rebp', label: 'แปลผลความดัน' },
  { key: 'ht', label: 'โรคความดันโลหิตสูง' },
  { key: 'beforeweight', label: 'น้ำหนัก ธค.' },
  { key: 'beforebmi', label: 'bmi ธค.' },
  { key: 'f01', label: 'พฤติกรรมรอบแรก ข้อ 1 (f01)' },
  { key: 'f02', label: 'พฤติกรรมรอบแรก ข้อ 2 (f02)' },
  { key: 'f03', label: 'พฤติกรรมรอบแรก ข้อ 3 (f03)' },
  { key: 'f04', label: 'พฤติกรรมรอบแรก ข้อ 4 (f04)' },
  { key: 'f05', label: 'พฤติกรรมรอบแรก ข้อ 5 (f05)' },
  { key: 'ex01', label: 'พฤติกรรมรอบแรก ข้อ 6 (ex01)' },
  { key: 'ex02', label: 'พฤติกรรมรอบแรก ข้อ 7 (ex02)' },
  { key: 'totalbev', label: 'คะแนนรอบแรก' },
  { key: 'perbev', label: 'ร้อยละพฤติกรรมรอบแรก' },
  { key: 'weight01', label: 'น้ำหนัก(1)' },
  { key: 'bmi01', label: 'BMI(1)' },
  { key: 'weight02', label: 'น้ำหนัก(2)' },
  { key: 'bmi02', label: 'BMI(2)' },
  { key: 'weight03', label: 'น้ำหนัก(3)' },
  { key: 'bmi03', label: 'BMI(3)' },
  { key: 'weight04', label: 'น้ำหนัก(4)' },
  { key: 'bmi04', label: 'BMI(4)' },
  { key: 'sf01', label: 'พฤติกรรมรอบสุดท้าย ข้อ 1 (sf01)' },
  { key: 'sf02', label: 'พฤติกรรมรอบสุดท้าย ข้อ 2 (sf02)' },
  { key: 'sf03', label: 'พฤติกรรมรอบสุดท้าย ข้อ 3 (sf03)' },
  { key: 'sf04', label: 'พฤติกรรมรอบสุดท้าย ข้อ 4 (sf04)' },
  { key: 'sf05', label: 'พฤติกรรมรอบสุดท้าย ข้อ 5 (sf05)' },
  { key: 'sex01', label: 'พฤติกรรมรอบสุดท้าย ข้อ 6 (sex01)' },
  { key: 'sex02', label: 'พฤติกรรมรอบสุดท้าย ข้อ 7 (sex02)' },
  { key: 'totalfi', label: 'คะแนนรอบสุดท้าย' },
  { key: 'perfi', label: 'ร้อยละพฤติกรรมรอบสุดท้าย' },
  { key: 'resultst', label: 'สรุปผลรอบแรก' },
  { key: 'resultfinish', label: 'สรุปผลรอบสุดท้าย' },
  { key: 'status', label: 'สถานะ' },
];

function isMissingTableError(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    String(err.message || '').toLowerCase().includes('could not find the table')
  );
}

function strVal(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v);
}

function toNumOrNull(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function formatWeightDiff(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '-';
  const num = Number(val);
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(2)}`;
}

function rowToFormState(row: TblBmi): BmiFormState {
  const base: BmiFormState = {
    hn: strVal(row.hn),
    title: strVal(row.title),
    fname: strVal(row.fname),
    lname: strVal(row.lname),
    position: strVal(row.position),
    dept: strVal(row.dept),
    mobile: strVal(row.mobile),
    team: strVal(row.team),
    sex: strVal(row.sex),
    age: strVal(row.age),
    hight: strVal(row.hight),
    weight: strVal(row.weight),
    bmi: strVal(row.bmi),
    rebmi: strVal(row.rebmi),
    systolic: strVal(row.systolic),
    diastolic: strVal(row.diastolic),
    fbs: strVal(row.fbs),
    dm: strVal(row.dm),
    rebp: strVal(row.rebp),
    ht: strVal(row.ht),
    beforeweight: strVal(row.beforeweight),
    beforebmi: strVal(row.beforebmi),
    f01: normalizeFrequencyOption(row.f01),
    f02: normalizeFrequencyOption(row.f02),
    f03: normalizeFrequencyOption(row.f03),
    f04: normalizeFrequencyOption(row.f04),
    f05: normalizeFrequencyOption(row.f05),
    ex01: normalizeFrequencyOption(row.ex01),
    ex02: normalizeFrequencyOption(row.ex02),
    totalbev: strVal(row.totalbev),
    perbev: strVal(row.perbev),
    weight01: strVal(row.weight01),
    bmi01: strVal(row.bmi01),
    weight02: strVal(row.weight02),
    bmi02: strVal(row.bmi02),
    weight03: strVal(row.weight03),
    bmi03: strVal(row.bmi03),
    weight04: strVal(row.weight04),
    bmi04: strVal(row.bmi04),
    sf01: normalizeFrequencyOption(row.sf01),
    sf02: normalizeFrequencyOption(row.sf02),
    sf03: normalizeFrequencyOption(row.sf03),
    sf04: normalizeFrequencyOption(row.sf04),
    sf05: normalizeFrequencyOption(row.sf05),
    sex01: normalizeFrequencyOption(row.sex01),
    sex02: normalizeFrequencyOption(row.sex02),
    totalfi: strVal(row.totalfi),
    perfi: strVal(row.perfi),
    resultst: strVal(row.resultst),
    resultfinish: strVal(row.resultfinish),
    status: strVal(row.status).trim() || 'ปกติ',
  };

  // Auto-populate computed fields if missing in source row
  if (!base.bmi) {
    const b = computeBmi(base.weight, base.hight);
    if (b !== null) base.bmi = String(b);
  }
  if (!base.rebmi && base.bmi) {
    base.rebmi = interpretAsianBmi(Number(base.bmi));
  }
  if (!base.rebp && base.systolic && base.diastolic) {
    base.rebp = interpretBloodPressure(base.systolic, base.diastolic);
  }
  if (!base.beforebmi) {
    const b = computeBmi(base.beforeweight, base.hight);
    if (b !== null) base.beforebmi = String(b);
  }
  if (!base.bmi01) {
    const b = computeBmi(base.weight01, base.hight);
    if (b !== null) base.bmi01 = String(b);
  }
  if (!base.bmi02) {
    const b = computeBmi(base.weight02, base.hight);
    if (b !== null) base.bmi02 = String(b);
  }
  if (!base.bmi03) {
    const b = computeBmi(base.weight03, base.hight);
    if (b !== null) base.bmi03 = String(b);
  }
  if (!base.bmi04) {
    const b = computeBmi(base.weight04, base.hight);
    if (b !== null) base.bmi04 = String(b);
  }
  const r1 = computeBehaviorTotals(base, ROUND1_BEHAVIOR_QUESTIONS);
  if (!base.totalbev && r1.total !== null) base.totalbev = String(r1.total);
  if (!base.perbev && r1.percent !== null) base.perbev = r1.percent.toFixed(2);

  const rf = computeBehaviorTotals(base, FINAL_BEHAVIOR_QUESTIONS);
  if (!base.totalfi && rf.total !== null) base.totalfi = String(rf.total);
  if (!base.perfi && rf.percent !== null) base.perfi = rf.percent.toFixed(2);

  if (!base.resultst && base.weight02 && base.beforeweight) {
    const diff = Number(base.weight02) - Number(base.beforeweight);
    if (Number.isFinite(diff)) base.resultst = diff.toFixed(2);
  }
  if (!base.resultfinish && base.weight04 && base.beforeweight) {
    const diff = Number(base.weight04) - Number(base.beforeweight);
    if (Number.isFinite(diff)) base.resultfinish = diff.toFixed(2);
  }

  return base;
}

export function WeightTrackingSection({
  onOpenSqlSetup,
  onCountChange,
}: WeightTrackingSectionProps) {
  const [rows, setRows] = useState<TblBmi[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedRound, setSelectedRound] = useState<TrackingRoundMode>('all');
  const [roundStatusFilter, setRoundStatusFilter] = useState<'ALL' | 'PENDING' | 'DONE'>('ALL');
  const [page, setPage] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalRoundTab, setModalRoundTab] = useState<TrackingRoundMode>('all');
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [originalHn, setOriginalHn] = useState<number | string | null>(null);
  const [form, setForm] = useState<BmiFormState>(EMPTY_BMI_FORM);
  const [missingKeys, setMissingKeys] = useState<Set<keyof TblBmi>>(new Set());

  const [deptOptions, setDeptOptions] = useState<TblDept[]>([]);
  const [positionOptions, setPositionOptions] = useState<TblPosition[]>([]);
  const [deptPickerOpen, setDeptPickerOpen] = useState(false);
  const [posPickerOpen, setPosPickerOpen] = useState(false);
  const [lookingUpHn, setLookingUpHn] = useState(false);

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

  const fetchLookupOptions = useCallback(async () => {
    try {
      const deptRes = await supabase
        .from('tbldept')
        .select('dept,status')
        .order('dept', { ascending: true });
      if (!deptRes.error) {
        setDeptOptions(
          ((deptRes.data || []) as TblDept[]).filter(
            (d) => (d.status || '').trim() !== 'จำหน่าย'
          )
        );
      }

      let posRes = await supabase
        .from('tblposition')
        .select('position')
        .order('position', { ascending: true });
      if (posRes.error && isMissingTableError(posRes.error)) {
        posRes = await supabase
          .from('tblpositon')
          .select('position')
          .order('position', { ascending: true });
      }
      if (!posRes.error) {
        setPositionOptions((posRes.data || []) as TblPosition[]);
      }
    } catch {
      // Optional lookups
    }
  }, []);

  const fetchBmiRows = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      const { data, error, count } = await supabase
        .from('tblbmi')
        .select('*', { count: 'exact' })
        .order('hn', { ascending: true });

      if (error) {
        const parsed = parseSupabaseError(error);
        if (parsed.isPermissionDenied || isMissingTableError(error)) {
          setPermissionError(parsed.message);
        } else {
          setGeneralError(parsed.message);
        }
        setRows([]);
        onCountChangeRef.current?.(0);
      } else {
        const list = (data || []) as TblBmi[];
        setRows(list);
        onCountChangeRef.current?.(count ?? list.length);
      }
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBmiRows();
    fetchLookupOptions();
  }, [fetchBmiRows, fetchLookupOptions]);

  const teamOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const t = (r.team || '').trim();
      if (t) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [rows]);

  const deptFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const d = (r.dept || '').trim();
      if (d) set.add(d);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [rows]);

  const statusFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const opt of BMI_STATUS_OPTIONS) {
      set.add(opt);
    }
    for (const r of rows) {
      const s = (r.status || '').trim() || 'ปกติ';
      set.add(s);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [rows]);

  const baseFilteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows.filter((row) => {
      if (teamFilter !== 'ALL' && (row.team || '').trim() !== teamFilter) {
        return false;
      }
      if (deptFilter !== 'ALL' && (row.dept || '').trim() !== deptFilter) {
        return false;
      }
      if (
        statusFilter !== 'ALL' &&
        ((row.status || '').trim() || 'ปกติ') !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        row.hn,
        row.title,
        row.fname,
        row.lname,
        row.dept,
        row.position,
        row.team,
        row.mobile,
        row.status,
      ]
        .map((v) => String(v ?? '').toLowerCase())
        .join(' ');
      return haystack.includes(q);
    });
  }, [rows, searchTerm, teamFilter, deptFilter, statusFilter]);

  const roundProgressStats = useMemo(() => {
    if (selectedRound === 'all') {
      return { done: baseFilteredRows.length, pending: 0 };
    }
    let done = 0;
    let pending = 0;
    for (const row of baseFilteredRows) {
      if (isStageCompleted(row, selectedRound)) {
        done += 1;
      } else {
        pending += 1;
      }
    }
    return { done, pending };
  }, [baseFilteredRows, selectedRound]);

  const filteredRows = useMemo(() => {
    if (selectedRound === 'all' || roundStatusFilter === 'ALL') {
      return baseFilteredRows;
    }
    return baseFilteredRows.filter((row) => {
      const done = isStageCompleted(row, selectedRound);
      return roundStatusFilter === 'DONE' ? done : !done;
    });
  }, [baseFilteredRows, selectedRound, roundStatusFilter]);

  useEffect(() => {
    setPage(0);
  }, [searchTerm, teamFilter, deptFilter, statusFilter, selectedRound, roundStatusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, page]);

  const filteredDeptOptions = useMemo(() => {
    const q = form.dept.trim().toLowerCase();
    if (!q) return deptOptions;
    return deptOptions.filter((d) => d.dept.toLowerCase().includes(q));
  }, [deptOptions, form.dept]);

  const filteredPositionOptions = useMemo(() => {
    const q = form.position.trim().toLowerCase();
    if (!q) return positionOptions;
    return positionOptions.filter((p) => p.position.toLowerCase().includes(q));
  }, [positionOptions, form.position]);

  const updateFormField = useCallback(
    (field: keyof TblBmi, value: string) => {
      if (field === 'totalbev' || field === 'perbev') return;
      setMissingKeys((prev) => {
        if (!prev.has(field)) return prev;
        const next = new Set(prev);
        next.delete(field);
        return next;
      });

      setForm((prev) => {
        const next: BmiFormState = { ...prev, [field]: value };

        // Recalculate BMIs when height or weights change
        if (field === 'hight' || field === 'weight') {
          const calc = computeBmi(next.weight, next.hight);
          next.bmi = calc !== null ? String(calc) : '';
          next.rebmi = calc !== null ? interpretAsianBmi(calc) : '';
        }
        if (field === 'bmi') {
          const n = Number(value);
          if (Number.isFinite(n) && n > 0) {
            next.rebmi = interpretAsianBmi(n);
          }
        }
        if (field === 'systolic' || field === 'diastolic') {
          const bp = interpretBloodPressure(next.systolic, next.diastolic);
          if (bp) next.rebp = bp;
        }
        if (field === 'hight' || field === 'beforeweight') {
          const calc = computeBmi(next.beforeweight, next.hight);
          next.beforebmi = calc !== null ? String(calc) : '';
        }
        if (field === 'hight' || field === 'weight01') {
          const calc = computeBmi(next.weight01, next.hight);
          next.bmi01 = calc !== null ? String(calc) : '';
        }
        if (field === 'hight' || field === 'weight02') {
          const calc = computeBmi(next.weight02, next.hight);
          next.bmi02 = calc !== null ? String(calc) : '';
        }
        if (field === 'hight' || field === 'weight03') {
          const calc = computeBmi(next.weight03, next.hight);
          next.bmi03 = calc !== null ? String(calc) : '';
        }
        if (field === 'hight' || field === 'weight04') {
          const calc = computeBmi(next.weight04, next.hight);
          next.bmi04 = calc !== null ? String(calc) : '';
        }

        // Recalculate round 1 behavior totals
        if (
          field === 'f01' ||
          field === 'f02' ||
          field === 'f03' ||
          field === 'f04' ||
          field === 'f05' ||
          field === 'ex01' ||
          field === 'ex02'
        ) {
          const r1 = computeBehaviorTotals(next, ROUND1_BEHAVIOR_QUESTIONS);
          next.totalbev = r1.total !== null ? String(r1.total) : '';
          next.perbev = r1.percent !== null ? r1.percent.toFixed(2) : '';
        }

        // Recalculate final behavior totals
        if (
          field === 'sf01' ||
          field === 'sf02' ||
          field === 'sf03' ||
          field === 'sf04' ||
          field === 'sf05' ||
          field === 'sex01' ||
          field === 'sex02'
        ) {
          const rf = computeBehaviorTotals(next, FINAL_BEHAVIOR_QUESTIONS);
          next.totalfi = rf.total !== null ? String(rf.total) : '';
          next.perfi = rf.percent !== null ? rf.percent.toFixed(2) : '';
        }

        // Recalculate weight differences
        if (field === 'weight02' || field === 'beforeweight') {
          const w2 = Number(next.weight02);
          const bw = Number(next.beforeweight);
          next.resultst =
            next.weight02.trim() !== '' &&
            next.beforeweight.trim() !== '' &&
            Number.isFinite(w2) &&
            Number.isFinite(bw)
              ? (w2 - bw).toFixed(2)
              : '';
        }

        if (field === 'weight04' || field === 'beforeweight') {
          const w4 = Number(next.weight04);
          const bw = Number(next.beforeweight);
          next.resultfinish =
            next.weight04.trim() !== '' &&
            next.beforeweight.trim() !== '' &&
            Number.isFinite(w4) &&
            Number.isFinite(bw)
              ? (w4 - bw).toFixed(2)
              : '';
        }

        return next;
      });
    },
    []
  );

  const openCreateModal = () => {
    setIsNewRecord(true);
    setOriginalHn(null);
    setForm(EMPTY_BMI_FORM);
    setModalRoundTab('all');
    setMissingKeys(new Set());
    setDeptPickerOpen(false);
    setPosPickerOpen(false);
    fetchLookupOptions();
    setModalOpen(true);
  };

  const openEditModal = (row: TblBmi, targetRound?: TrackingRoundMode) => {
    setIsNewRecord(false);
    setOriginalHn(row.hn);
    setForm(rowToFormState(row));
    setModalRoundTab(targetRound ?? selectedRound);
    setMissingKeys(new Set());
    setDeptPickerOpen(false);
    setPosPickerOpen(false);
    fetchLookupOptions();
    setModalOpen(true);
  };

  const handleLookupFromTblPat = async () => {
    const hnClean = form.hn.trim();
    if (!hnClean) {
      await Swal.fire({
        icon: 'info',
        title: 'กรุณากรอก HN ก่อนค้นหา',
        confirmButtonText: 'ตกลง',
        confirmButtonColor: '#be185d',
      });
      return;
    }

    setLookingUpHn(true);
    try {
      const hnQuery = /^\d+$/.test(hnClean) ? Number(hnClean) : hnClean;
      const { data, error } = await supabase
        .from('tblpat')
        .select('*')
        .eq('hn', hnQuery)
        .maybeSingle();

      if (error || !data) {
        await Swal.fire({
          icon: 'warning',
          title: 'ไม่พบข้อมูล HN ในทะเบียนบุคลากร',
          text: `ไม่พบ HN ${hnClean} ในตาราง tblpat`,
          confirmButtonText: 'ตกลง',
          confirmButtonColor: '#be185d',
        });
        return;
      }

      const pat = data as TblPat;
      const nameParts = (pat.fname || '').trim().split(/\s+/);
      const guessedFname = nameParts[0] || '';
      const guessedLname = nameParts.slice(1).join(' ');

      setForm((prev) => {
        const next: BmiFormState = {
          ...prev,
          fname: prev.fname || guessedFname,
          lname: prev.lname || guessedLname,
          position: prev.position || pat.position || '',
          dept: prev.dept || pat.dept || '',
          mobile: prev.mobile || pat.mobile || '',
          sex: prev.sex || pat.sex || '',
          age: prev.age || (pat.age != null ? String(pat.age) : ''),
          hight: prev.hight || (pat.hight != null ? String(pat.hight) : ''),
          weight: prev.weight || (pat.weight != null ? String(pat.weight) : ''),
          bmi: prev.bmi || (pat.bmi != null ? String(pat.bmi) : ''),
          systolic: prev.systolic || (pat.systolic != null ? String(pat.systolic) : ''),
          diastolic:
            prev.diastolic || (pat.diastolic != null ? String(pat.diastolic) : ''),
          dm: prev.dm || pat.dm || '',
          ht: prev.ht || pat.ht || '',
        };
        if (!next.bmi) {
          const calc = computeBmi(next.weight, next.hight);
          if (calc !== null) next.bmi = String(calc);
        }
        if (!next.rebmi && next.bmi) {
          next.rebmi = interpretAsianBmi(Number(next.bmi));
        }
        if (!next.rebp && next.systolic && next.diastolic) {
          next.rebp = interpretBloodPressure(next.systolic, next.diastolic);
        }
        return next;
      });
    } finally {
      setLookingUpHn(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const requiredList = REQUIRED_FIELD_LABELS.filter((item) =>
      ROUND_REQUIRED_KEYS[modalRoundTab].includes(item.key)
    );

    const missing = requiredList.filter(
      ({ key }) => String(form[key] ?? '').trim() === ''
    );

    if (missing.length > 0) {
      setMissingKeys(new Set(missing.map((m) => m.key)));
      const previewList = missing
        .slice(0, 8)
        .map((m) => `• ${m.label}`)
        .join('<br/>');
      const extraText =
        missing.length > 8 ? `<br/>...และอีก ${missing.length - 8} ช่อง` : '';

      await Swal.fire({
        icon: 'warning',
        title: 'กรุณากรอกข้อมูลให้ครบทุกช่อง',
        html: `<div style="text-align:left;font-size:0.875rem;line-height:1.55;">พบช่องที่ยังไม่ได้กรอก <b>${missing.length}</b> ช่อง:<br/>${previewList}${extraText}</div>`,
        confirmButtonText: 'ตรวจสอบข้อมูล',
        confirmButtonColor: '#be185d',
      });
      return;
    }

    const hnTrimmed = form.hn.trim();
    const hnValue: number | string = /^\d+$/.test(hnTrimmed)
      ? Number(hnTrimmed)
      : hnTrimmed;

    const payload: TblBmi = {
      hn: hnValue,
      title: form.title.trim(),
      fname: form.fname.trim(),
      lname: form.lname.trim(),
      position: form.position.trim(),
      dept: form.dept.trim(),
      mobile: form.mobile.trim(),
      team: form.team.trim(),
      sex: form.sex.trim(),
      age: toNumOrNull(form.age),
      hight: toNumOrNull(form.hight),
      weight: toNumOrNull(form.weight),
      bmi: toNumOrNull(form.bmi),
      rebmi: form.rebmi.trim(),
      systolic: toNumOrNull(form.systolic),
      diastolic: toNumOrNull(form.diastolic),
      fbs: toNumOrNull(form.fbs),
      dm: form.dm.trim(),
      rebp: form.rebp.trim(),
      ht: form.ht.trim(),
      beforeweight: toNumOrNull(form.beforeweight),
      beforebmi: toNumOrNull(form.beforebmi),
      f01: form.f01.trim(),
      f02: form.f02.trim(),
      f03: form.f03.trim(),
      f04: form.f04.trim(),
      f05: form.f05.trim(),
      ex01: form.ex01.trim(),
      ex02: form.ex02.trim(),
      totalbev: toNumOrNull(form.totalbev),
      perbev: toNumOrNull(form.perbev),
      weight01: toNumOrNull(form.weight01),
      bmi01: toNumOrNull(form.bmi01),
      weight02: toNumOrNull(form.weight02),
      bmi02: toNumOrNull(form.bmi02),
      weight03: toNumOrNull(form.weight03),
      bmi03: toNumOrNull(form.bmi03),
      weight04: toNumOrNull(form.weight04),
      bmi04: toNumOrNull(form.bmi04),
      sf01: form.sf01.trim(),
      sf02: form.sf02.trim(),
      sf03: form.sf03.trim(),
      sf04: form.sf04.trim(),
      sf05: form.sf05.trim(),
      sex01: form.sex01.trim(),
      sex02: form.sex02.trim(),
      totalfi: toNumOrNull(form.totalfi),
      perfi: toNumOrNull(form.perfi),
      resultst: toNumOrNull(form.resultst),
      resultfinish: toNumOrNull(form.resultfinish),
      status: form.status.trim() || 'ปกติ',
    };

    const res = await executeWithSavingAlert(
      async () => {
        if (isNewRecord) {
          return await supabase.from('tblbmi').insert([payload]).select();
        }
        const updatePayload = { ...payload };
        const matchKey = originalHn ?? hnValue;
        return await supabase
          .from('tblbmi')
          .update(updatePayload)
          .eq('hn', matchKey)
          .select();
      },
      {
        loadingTitle: 'กำลังบันทึกข้อมูลติดตามน้ำหนัก (tblbmi)...',
        successTitle: 'บันทึกข้อมูลสำเร็จ',
        successText: `บันทึกข้อมูลของ ${formatFullName(payload)} (HN ${payload.hn}) เรียบร้อยแล้ว`,
        errorTitle: 'บันทึกข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      setModalOpen(false);
      fetchBmiRows();
    } else if (res.isPermissionDenied) {
      setPermissionError(
        'ยังไม่ได้เปิดสิทธิ์เข้าถึง schema หรือตั้งค่า Row Level Security (RLS) สำหรับตาราง tblbmi'
      );
    }
  };

  const handleDelete = async (row: TblBmi) => {
    const label = `${formatFullName(row)} (HN ${row.hn})`;
    const confirmed = await confirmDeleteAlert(label);
    if (!confirmed) return;

    const res = await executeWithSavingAlert(
      async () => await supabase.from('tblbmi').delete().eq('hn', row.hn),
      {
        loadingTitle: 'กำลังลบข้อมูลติดตามน้ำหนัก...',
        successTitle: 'ลบข้อมูลสำเร็จ',
        successText: `ลบข้อมูล ${label} ออกจากตาราง tblbmi แล้ว`,
        errorTitle: 'ลบข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      fetchBmiRows();
    } else if (res.isPermissionDenied) {
      setPermissionError(
        'ยังไม่ได้เปิดสิทธิ์ลบข้อมูลหรือ RLS Policy สำหรับตาราง tblbmi'
      );
    }
  };

  const inputClass = (field: keyof TblBmi, readOnlyStyle = false) =>
    `w-full px-3 py-2 text-sm rounded-xl border transition-colors focus:outline-none focus:ring-2 ${
      missingKeys.has(field)
        ? 'border-[#dc2626] bg-[#fff5f5] text-[#1f2937] focus:ring-[#dc2626]/20'
        : readOnlyStyle
          ? 'border-[#eebcd3] bg-[#fae8f1] text-[#831843] focus:ring-[#db2777]/20 focus:border-[#be185d]'
          : 'border-[#eebcd3] bg-white text-[#1f2937] focus:ring-[#db2777]/20 focus:border-[#be185d]'
    }`;

  return (
    <section className="space-y-5">
      {/* Header & Search Controls (Pink Theme) */}
      <div className="bg-[#fdf2f7] border border-[#f3c4da] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#831843]">
              ติดตามน้ำหนัก (tblbmi)
            </h2>
            <p className="text-sm text-[#9d174d] mt-0.5">
              บันทึก แก้ไข ลบ และค้นหาข้อมูลติดตามน้ำหนัก BMI และพฤติกรรมสุขภาพ ครบทั้ง 4 รอบ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={fetchBmiRows}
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
              <span>เพิ่มข้อมูลติดตามน้ำหนัก</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-4">
            <Search className="w-4 h-4 text-[#9d174d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหา HN, ชื่อ, นามสกุล, หน่วยงาน, ตำแหน่ง, ทีม..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-white text-[#1f2937] placeholder:text-[#b87b97] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              aria-label="กรองตามทีม"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-white text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">ทุกทีม ({rows.length.toLocaleString()})</option>
              {teamOptions.map((t) => (
                <option key={t} value={t}>
                  ทีม: {t}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              aria-label="กรองตามหน่วยงาน"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-white text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">ทุกหน่วยงาน ({rows.length.toLocaleString()})</option>
              {deptFilterOptions.map((d) => (
                <option key={d} value={d}>
                  หน่วยงาน: {d}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="กรองตามสถานะ"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-white text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">ทุกสถานะ ({rows.length.toLocaleString()})</option>
              {statusFilterOptions.map((s) => (
                <option key={s} value={s}>
                  สถานะ: {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Round Selector for Convenient Per-Visit Recording */}
        <div className="pt-3 border-t border-[#f3c4da] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#831843] mr-1 whitespace-nowrap">
              เลือกรอบติดตาม:
            </span>
            {TRACKING_ROUND_OPTIONS.map((opt) => {
              const active = selectedRound === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setSelectedRound(opt.key);
                    if (opt.key === 'all') setRoundStatusFilter('ALL');
                  }}
                  className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-xl border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#be185d] border-[#be185d] text-white'
                      : 'bg-white border-[#eebcd3] text-[#831843] hover:bg-[#fce7f3]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {selectedRound !== 'all' && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-[#9d174d] tabular-nums whitespace-nowrap">
                บันทึกแล้ว {roundProgressStats.done.toLocaleString()} / ยังไม่บันทึก{' '}
                {roundProgressStats.pending.toLocaleString()}
              </span>
              <select
                value={roundStatusFilter}
                onChange={(e) =>
                  setRoundStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'DONE')
                }
                aria-label="กรองสถานะรอบติดตาม"
                className="px-3 py-1.5 text-xs font-medium rounded-xl border border-[#eebcd3] bg-white text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
              >
                <option value="ALL">แสดงทั้งหมด ({baseFilteredRows.length.toLocaleString()})</option>
                <option value="PENDING">
                  เฉพาะยังไม่บันทึก ({roundProgressStats.pending.toLocaleString()})
                </option>
                <option value="DONE">
                  เฉพาะบันทึกแล้ว ({roundProgressStats.done.toLocaleString()})
                </option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Permission / Table Error Prompt */}
      {permissionError && (
        <div className="bg-[#fef9ec] border border-[#ebd29a] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#78350f]">
                ยังไม่ได้เปิดสิทธิ์เข้าถึงตาราง tblbmi หรือ Row Level Security (RLS)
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
              เปิดดูคำสั่ง SQL & RLS (tblbmi)
            </button>
            <button
              type="button"
              onClick={fetchBmiRows}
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
          <table className="w-full text-left border-collapse lg:table-fixed">
            <thead>
              <tr className="bg-[#fce7f3] border-b border-[#f3c4da] text-xs font-semibold text-[#831843]">
                <th className="py-3 px-3 w-[84px] whitespace-nowrap">HN</th>
                <th className="py-3 px-3 w-[18%] whitespace-nowrap">ชื่อ-นามสกุล</th>
                <th className="py-3 px-3 w-[16%] whitespace-nowrap">หน่วยงาน / ทีม</th>
                <th className="py-3 px-3 w-[11%] text-right whitespace-nowrap">
                  ธ.ค. (นน./BMI)
                </th>
                <th className="py-3 px-3 w-[14%] text-right whitespace-nowrap">
                  ครั้ง 1 / ครั้ง 2
                </th>
                <th className="py-3 px-3 w-[14%] text-right whitespace-nowrap">
                  ครั้ง 3 / ครั้ง 4
                </th>
                <th className="py-3 px-3 w-[12%] text-right whitespace-nowrap">
                  สรุป (รอบแรก/สุดท้าย)
                </th>
                <th className="py-3 px-3 w-[78px] whitespace-nowrap">สถานะ</th>
                <th
                  className={`py-3 px-3 text-right whitespace-nowrap ${
                    selectedRound === 'all' ? 'w-[84px]' : 'w-[126px]'
                  }`}
                >
                  จัดการ
                </th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-[#fbe8f2] text-sm transition-opacity duration-150 ${
                loading && pagedRows.length > 0 ? 'opacity-60' : ''
              }`}
            >
              {loading && pagedRows.length === 0 ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 9 }).map((__, colIdx) => (
                      <td key={colIdx} className="py-3.5 px-3">
                        <div className="h-4 bg-[#fce7f3] rounded w-full" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center text-[#9d174d]">
                    {permissionError
                      ? 'รอการเปิดสิทธิ์ตาราง tblbmi และ RLS Policy ใน Supabase'
                      : 'ไม่พบข้อมูลในตาราง tblbmi'}
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => {
                  const activeRoundDone =
                    selectedRound !== 'all'
                      ? isStageCompleted(row, selectedRound)
                      : false;
                  return (
                    <tr
                      key={String(row.hn)}
                      className="hover:bg-[#fdf2f7] transition-colors"
                    >
                      <td className="py-3 px-3 font-mono text-xs font-medium text-[#831843] tabular-nums whitespace-nowrap">
                        {row.hn}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#1f2937] truncate" title={formatFullName(row)}>
                          {formatFullName(row)}
                        </div>
                        <div className="text-xs text-[#9d174d] truncate" title={row.position || ''}>
                          {row.position || '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[#374151] truncate" title={row.dept || ''}>
                          {row.dept || '-'}
                        </div>
                        <div className="text-xs text-[#9d174d] truncate">
                          ทีม: {row.team || '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                        <div
                          className={
                            selectedRound === 'baseline'
                              ? 'font-semibold text-[#be185d]'
                              : ''
                          }
                        >
                          {row.beforeweight ?? '-'} กก.
                        </div>
                        <div
                          className={
                            selectedRound === 'baseline'
                              ? 'font-semibold text-[#be185d]'
                              : 'text-[#9d174d]'
                          }
                        >
                          {row.beforebmi ?? '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                        <div
                          className={
                            selectedRound === 'round1'
                              ? 'font-semibold text-[#be185d]'
                              : ''
                          }
                        >
                          1: {row.weight01 ?? '-'} ({row.bmi01 ?? '-'})
                        </div>
                        <div
                          className={
                            selectedRound === 'round2'
                              ? 'font-semibold text-[#be185d]'
                              : ''
                          }
                        >
                          2: {row.weight02 ?? '-'} ({row.bmi02 ?? '-'})
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                        <div
                          className={
                            selectedRound === 'round3'
                              ? 'font-semibold text-[#be185d]'
                              : ''
                          }
                        >
                          3: {row.weight03 ?? '-'} ({row.bmi03 ?? '-'})
                        </div>
                        <div
                          className={
                            selectedRound === 'round4'
                              ? 'font-semibold text-[#be185d]'
                              : ''
                          }
                        >
                          4: {row.weight04 ?? '-'} ({row.bmi04 ?? '-'})
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <div
                          className={
                            row.resultst != null && Number(row.resultst) < 0
                              ? 'text-[#15803d] font-semibold'
                              : 'text-[#374151]'
                          }
                        >
                          1: {formatWeightDiff(row.resultst)}
                        </div>
                        <div
                          className={
                            row.resultfinish != null && Number(row.resultfinish) < 0
                              ? 'text-[#be185d] font-semibold'
                              : 'text-[#374151]'
                          }
                        >
                          2: {formatWeightDiff(row.resultfinish)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            row.status === 'ปกติ' || row.status === 'น้ำหนักปกติแล้ว'
                              ? 'text-[#15803d]'
                              : row.status === 'ลาออก' || row.status === 'ไม่ให้ความร่วมมือ'
                                ? 'text-[#b91c1c]'
                                : 'text-[#9d174d]'
                          }
                        >
                          {row.status || 'ปกติ'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {selectedRound === 'all' ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              title="แก้ไขข้อมูล"
                              className="p-2 rounded-lg text-[#be185d] hover:bg-[#fce7f3] transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditModal(row, selectedRound)}
                              title={`บันทึกข้อมูล${
                                TRACKING_ROUND_OPTIONS.find((r) => r.key === selectedRound)
                                  ?.label ?? ''
                              }`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                                activeRoundDone
                                  ? 'border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fce7f3]'
                                  : 'bg-[#be185d] text-white hover:bg-[#9d174d]'
                              }`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>{activeRoundDone ? 'แก้ไข' : 'บันทึก'}</span>
                            </button>
                          )}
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

      {/* Add / Edit Modal (Pink Theme, Supports Full & Per-Round Recording) */}
      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          isNewRecord
            ? 'เพิ่มข้อมูลติดตามน้ำหนัก (tblbmi)'
            : modalRoundTab === 'all'
              ? `แก้ไขข้อมูลติดตามน้ำหนัก HN: ${form.hn}`
              : `บันทึก${
                  TRACKING_ROUND_OPTIONS.find((r) => r.key === modalRoundTab)?.label ?? ''
                } — HN: ${form.hn}`
        }
        subtitle={
          modalRoundTab === 'all'
            ? isNewRecord
              ? 'กรอกข้อมูลที่ต้องการบันทึก (จำเป็นเฉพาะ HN) ระบบคำนวณ BMI คะแนนพฤติกรรม และสรุปผลให้อัตโนมัติ'
              : undefined
            : 'เลือกรอบการติดตามเพื่อบันทึกเฉพาะครั้งที่ต้องการ หรือสลับไปดูข้อมูลทั้งหมดได้'
        }
        maxWidthClass="max-w-5xl"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Modal Round Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#f3c4da]">
            <div className="flex flex-wrap items-center gap-2">
              {TRACKING_ROUND_OPTIONS.map((opt) => {
                const active = modalRoundTab === opt.key;
                const roundHasValue =
                  opt.key === 'baseline'
                    ? form.beforeweight.trim() !== '' &&
                      form.beforebmi.trim() !== '' &&
                      form.f01.trim() !== ''
                    : opt.key === 'round1'
                      ? form.weight01.trim() !== '' && form.bmi01.trim() !== ''
                      : opt.key === 'round2'
                        ? form.weight02.trim() !== '' && form.bmi02.trim() !== ''
                        : opt.key === 'round3'
                          ? form.weight03.trim() !== '' && form.bmi03.trim() !== ''
                          : opt.key === 'round4'
                            ? form.weight04.trim() !== '' &&
                              form.bmi04.trim() !== '' &&
                              form.sf01.trim() !== ''
                            : false;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setModalRoundTab(opt.key);
                      setMissingKeys(new Set());
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#be185d] border-[#be185d] text-white'
                        : 'bg-[#fdf2f7] border-[#eebcd3] text-[#831843] hover:bg-[#fce7f3]'
                    }`}
                  >
                    {roundHasValue && (
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-[#fce7f3]' : 'text-[#15803d]'
                        }`}
                      />
                    )}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            {modalRoundTab !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setModalRoundTab('all');
                  setMissingKeys(new Set());
                }}
                className="text-xs font-medium text-[#be185d] hover:text-[#9d174d] underline underline-offset-2 whitespace-nowrap"
              >
                ดู/แก้ไขข้อมูลทั่วไปทั้งหมด
              </button>
            )}
          </div>

          {/* Focused Single-Round View */}
          {modalRoundTab !== 'all' && (
            <div className="space-y-5">
              {/* Compact Staff Summary */}
              <div className="p-4 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#f3c4da]">
                  <div>
                    <div className="text-sm font-semibold text-[#831843]">
                      {(isNewRecord
                        ? [form.title, form.fname, form.lname]
                        : [form.fname, form.lname]
                      )
                        .filter(Boolean)
                        .join(' ') || 'ยังไม่ระบุชื่อ-นามสกุล'}
                    </div>
                    <div className="text-xs text-[#9d174d] mt-0.5">
                      HN: <span className="font-mono font-medium">{form.hn || '-'}</span>
                      {isNewRecord && ` • ${form.position || '-'}`} • {form.dept || '-'} • ทีม:{' '}
                      {form.team || '-'}
                    </div>
                  </div>
                  {isNewRecord && (
                    <button
                      type="button"
                      onClick={handleLookupFromTblPat}
                      disabled={lookingUpHn}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fce7f3] self-start sm:self-auto"
                    >
                      <UserSearch className="w-3.5 h-3.5" />
                      <span>
                        {lookingUpHn ? 'กำลังค้นหา...' : 'ดึงข้อมูลจาก HN (tblpat)'}
                      </span>
                    </button>
                  )}
                </div>

                <div
                  className={`grid grid-cols-2 sm:grid-cols-3 ${
                    isNewRecord ? 'lg:grid-cols-6' : 'lg:grid-cols-5'
                  } gap-3 text-xs`}
                >
                  {isNewRecord && (
                    <div>
                      <label className="block text-[11px] font-medium text-[#9d174d] mb-1">
                        ส่วนสูง (ซม.)
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.hight}
                        onChange={(e) => updateFormField('hight', e.target.value)}
                        placeholder="ซม."
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-[#eebcd3] bg-white text-[#1f2937] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
                      />
                    </div>
                  )}
                  <div className="px-3 py-1.5 rounded-lg bg-white border border-[#f3c4da]">
                    <div className="text-[11px] text-[#9d174d]">ธ.ค. (นน. / BMI)</div>
                    <div className="font-mono font-semibold text-[#831843] tabular-nums mt-0.5">
                      {form.beforeweight || '-'} / {form.beforebmi || '-'}
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg bg-white border border-[#f3c4da]">
                    <div className="text-[11px] text-[#9d174d]">ครั้งที่ 1</div>
                    <div className="font-mono font-medium text-[#374151] tabular-nums mt-0.5">
                      {form.weight01 || '-'} ({form.bmi01 || '-'})
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg bg-white border border-[#f3c4da]">
                    <div className="text-[11px] text-[#9d174d]">ครั้งที่ 2</div>
                    <div className="font-mono font-medium text-[#374151] tabular-nums mt-0.5">
                      {form.weight02 || '-'} ({form.bmi02 || '-'})
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg bg-white border border-[#f3c4da]">
                    <div className="text-[11px] text-[#9d174d]">ครั้งที่ 3</div>
                    <div className="font-mono font-medium text-[#374151] tabular-nums mt-0.5">
                      {form.weight03 || '-'} ({form.bmi03 || '-'})
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg bg-white border border-[#f3c4da]">
                    <div className="text-[11px] text-[#9d174d]">ครั้งที่ 4</div>
                    <div className="font-mono font-medium text-[#374151] tabular-nums mt-0.5">
                      {form.weight04 || '-'} ({form.bmi04 || '-'})
                    </div>
                  </div>
                </div>
              </div>

              {modalRoundTab === 'baseline' && (
                <div className="p-4 sm:p-5 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-4">
                  <h4 className="text-base font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
                    บันทึกข้อมูลติดตาม (น้ำหนัก ธ.ค. และพฤติกรรมรอบแรก)
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        น้ำหนัก ธค. (กก.) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        autoFocus
                        value={form.beforeweight}
                        onChange={(e) => updateFormField('beforeweight', e.target.value)}
                        placeholder="กรอกน้ำหนัก ธค."
                        className={`${inputClass('beforeweight')} font-mono tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        bmi ธค. <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.beforebmi}
                        onChange={(e) => updateFormField('beforebmi', e.target.value)}
                        className={`${inputClass('beforebmi', true)} font-mono tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        คะแนนรอบแรก <span className="text-[#dc2626]">*</span>{' '}
                        <span className="font-normal text-[#9d174d]">(อัตโนมัติ)</span>
                      </label>
                      <input
                        type="text"
                        value={form.totalbev}
                        readOnly
                        aria-readonly="true"
                        tabIndex={-1}
                        title="ไม่อนุญาตให้แก้ไข (คำนวณอัตโนมัติจากข้อ f01-ex02)"
                        placeholder="คำนวณอัตโนมัติ"
                        className={`${inputClass('totalbev', true)} font-mono tabular-nums cursor-not-allowed select-none`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        ร้อยละพฤติกรรมรอบแรก <span className="text-[#dc2626]">*</span>{' '}
                        <span className="font-normal text-[#9d174d]">(อัตโนมัติ)</span>
                      </label>
                      <input
                        type="text"
                        value={form.perbev}
                        readOnly
                        aria-readonly="true"
                        tabIndex={-1}
                        title="ไม่อนุญาตให้แก้ไข (คำนวณอัตโนมัติจากคะแนนรอบแรก)"
                        placeholder="คำนวณอัตโนมัติ"
                        className={`${inputClass('perbev', true)} font-mono tabular-nums cursor-not-allowed select-none`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        สถานะ <span className="text-[#dc2626]">*</span>
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) => updateFormField('status', e.target.value)}
                        className={inputClass('status')}
                      >
                        {BMI_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-3 pt-1">
                    {ROUND1_BEHAVIOR_QUESTIONS.map((q) => {
                      const current = form[q.key];
                      const score = scoreBehaviorValue(current, q.direction);
                      const isMissing = missingKeys.has(q.key);
                      return (
                        <div
                          key={q.key}
                          className={`p-3 rounded-xl border ${
                            isMissing
                              ? 'border-[#dc2626] bg-[#fff5f5]'
                              : 'border-[#f3c4da] bg-white'
                          } space-y-2`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                            <span className="text-sm font-medium text-[#1f2937]">
                              {q.label}{' '}
                              <span className="text-xs text-[#9d174d] font-normal">
                                คะแนน {q.scoresLabel}
                              </span>{' '}
                              <span className="text-[#dc2626]">*</span>
                            </span>
                            <span className="text-xs font-mono font-semibold text-[#be185d] tabular-nums shrink-0">
                              คะแนนที่ได้: {score ?? '-'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {FREQUENCY_OPTIONS.map((opt) => {
                              const active = current === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => updateFormField(q.key, opt)}
                                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                                    active
                                      ? 'bg-[#be185d] border-[#be185d] text-white'
                                      : 'bg-[#fdf2f7] border-[#eebcd3] text-[#831843] hover:bg-[#fce7f3]'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {modalRoundTab === 'round1' && (
                <div className="p-4 sm:p-5 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-4">
                  <h4 className="text-base font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
                    บันทึกข้อมูลติดตามครั้งที่ 1
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        น้ำหนัก(1) (กก.) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        autoFocus
                        value={form.weight01}
                        onChange={(e) => updateFormField('weight01', e.target.value)}
                        placeholder="กรอกน้ำหนักครั้งที่ 1"
                        className={`${inputClass('weight01')} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        BMI(1) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.bmi01}
                        onChange={(e) => updateFormField('bmi01', e.target.value)}
                        className={`${inputClass('bmi01', true)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        สถานะ <span className="text-[#dc2626]">*</span>
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) => updateFormField('status', e.target.value)}
                        className={inputClass('status')}
                      >
                        {BMI_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {modalRoundTab === 'round2' && (
                <div className="p-4 sm:p-5 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-4">
                  <h4 className="text-base font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
                    บันทึกข้อมูลติดตามครั้งที่ 2
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        น้ำหนัก(2) (กก.) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        autoFocus
                        value={form.weight02}
                        onChange={(e) => updateFormField('weight02', e.target.value)}
                        placeholder="กรอกน้ำหนักครั้งที่ 2"
                        className={`${inputClass('weight02')} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        BMI(2) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.bmi02}
                        onChange={(e) => updateFormField('bmi02', e.target.value)}
                        className={`${inputClass('bmi02', true)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        สรุปผลรอบแรก (นน.(2) - ธค.)
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.resultst}
                        onChange={(e) => updateFormField('resultst', e.target.value)}
                        className={`${inputClass('resultst', true)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        สถานะ <span className="text-[#dc2626]">*</span>
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) => updateFormField('status', e.target.value)}
                        className={inputClass('status')}
                      >
                        {BMI_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {modalRoundTab === 'round3' && (
                <div className="p-4 sm:p-5 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-4">
                  <h4 className="text-base font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
                    บันทึกข้อมูลติดตามครั้งที่ 3
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        น้ำหนัก(3) (กก.) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        autoFocus
                        value={form.weight03}
                        onChange={(e) => updateFormField('weight03', e.target.value)}
                        placeholder="กรอกน้ำหนักครั้งที่ 3"
                        className={`${inputClass('weight03')} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        BMI(3) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.bmi03}
                        onChange={(e) => updateFormField('bmi03', e.target.value)}
                        className={`${inputClass('bmi03', true)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        สถานะ <span className="text-[#dc2626]">*</span>
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) => updateFormField('status', e.target.value)}
                        className={inputClass('status')}
                      >
                        {BMI_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {modalRoundTab === 'round4' && (
                <div className="p-4 sm:p-5 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-4">
                  <h4 className="text-base font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
                    บันทึกข้อมูลติดตามครั้งที่ 4 และพฤติกรรมรอบสุดท้าย
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        น้ำหนัก(4) (กก.) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        autoFocus
                        value={form.weight04}
                        onChange={(e) => updateFormField('weight04', e.target.value)}
                        placeholder="กรอกน้ำหนักครั้งที่ 4"
                        className={`${inputClass('weight04')} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        BMI(4) <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.bmi04}
                        onChange={(e) => updateFormField('bmi04', e.target.value)}
                        className={`${inputClass('bmi04', true)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        คะแนนรอบสุดท้าย <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.totalfi}
                        onChange={(e) => updateFormField('totalfi', e.target.value)}
                        className={`${inputClass('totalfi', true)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        ร้อยละพฤติกรรมรอบสุดท้าย <span className="text-[#dc2626]">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.perfi}
                        onChange={(e) => updateFormField('perfi', e.target.value)}
                        className={`${inputClass('perfi', true)} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="space-y-3 pt-1">
                    {FINAL_BEHAVIOR_QUESTIONS.map((q) => {
                      const current = form[q.key];
                      const score = scoreBehaviorValue(current, q.direction);
                      const isMissing = missingKeys.has(q.key);
                      return (
                        <div
                          key={q.key}
                          className={`p-3 rounded-xl border ${
                            isMissing
                              ? 'border-[#dc2626] bg-[#fff5f5]'
                              : 'border-[#f3c4da] bg-white'
                          } space-y-2`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                            <span className="text-sm font-medium text-[#1f2937]">
                              {q.label}{' '}
                              <span className="text-xs text-[#9d174d] font-normal">
                                คะแนน {q.scoresLabel}
                              </span>{' '}
                              <span className="text-[#dc2626]">*</span>
                            </span>
                            <span className="text-xs font-mono font-semibold text-[#be185d] tabular-nums shrink-0">
                              คะแนนที่ได้: {score ?? '-'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {FREQUENCY_OPTIONS.map((opt) => {
                              const active = current === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => updateFormField(q.key, opt)}
                                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                                    active
                                      ? 'bg-[#be185d] border-[#be185d] text-white'
                                      : 'bg-[#fdf2f7] border-[#eebcd3] text-[#831843] hover:bg-[#fce7f3]'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#f3c4da]">
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        สรุปผลรอบสุดท้าย (น้ำหนัก(4) - น้ำหนัก ธค.)
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={form.resultfinish}
                        onChange={(e) => updateFormField('resultfinish', e.target.value)}
                        className={`${inputClass('resultfinish', true)} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#831843] mb-1">
                        สถานะ <span className="text-[#dc2626]">*</span>
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) => updateFormField('status', e.target.value)}
                        className={inputClass('status')}
                      >
                        {BMI_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Full All-Sections View */}
          {modalRoundTab === 'all' && (
            <>
              {/* Sub-section 1: ข้อมูลทั่วไป */}
              <div className="p-4 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#f3c4da]">
              <h4 className="text-base font-semibold text-[#831843]">
                ข้อมูลทั่วไป
              </h4>
              {isNewRecord && (
                <button
                  type="button"
                  onClick={handleLookupFromTblPat}
                  disabled={lookingUpHn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fce7f3] self-start sm:self-auto"
                >
                  <UserSearch className="w-3.5 h-3.5" />
                  <span>
                    {lookingUpHn ? 'กำลังค้นหา...' : 'ดึงข้อมูลพื้นฐานจาก HN (tblpat)'}
                  </span>
                </button>
              )}
            </div>

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                isNewRecord ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
              } gap-3.5`}
            >
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  hn <span className="text-[#dc2626]">*</span>
                </label>
                <input
                  type="text"
                  value={form.hn}
                  onChange={(e) => updateFormField('hn', e.target.value)}
                  readOnly={!isNewRecord}
                  placeholder="เช่น 693187"
                  className={`${inputClass('hn', !isNewRecord)} font-mono tabular-nums`}
                />
              </div>

              {isNewRecord && (
                <div>
                  <label className="block text-xs font-medium text-[#831843] mb-1">
                    คำนำหน้าชื่อ
                  </label>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => updateFormField('title', e.target.value)}
                    placeholder="เช่น นาย / นาง / น.ส."
                    className={inputClass('title')}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  ชื่อ
                </label>
                <input
                  type="text"
                  value={form.fname}
                  onChange={(e) => updateFormField('fname', e.target.value)}
                  placeholder="ชื่อจริง"
                  className={inputClass('fname')}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  นามสกุล
                </label>
                <input
                  type="text"
                  value={form.lname}
                  onChange={(e) => updateFormField('lname', e.target.value)}
                  placeholder="นามสกุล"
                  className={inputClass('lname')}
                />
              </div>

              {isNewRecord && (
                <div ref={posPickerRef} className="relative">
                  <label className="block text-xs font-medium text-[#831843] mb-1">
                    ตำแหน่ง
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={form.position}
                      onFocus={() => setPosPickerOpen(true)}
                      onChange={(e) => {
                        updateFormField('position', e.target.value);
                        setPosPickerOpen(true);
                      }}
                      placeholder="เลือกหรือพิมพ์ตำแหน่ง..."
                      className={`${inputClass('position')} pr-9`}
                    />
                    <button
                      type="button"
                      onClick={() => setPosPickerOpen((v) => !v)}
                      tabIndex={-1}
                      aria-label="แสดงตัวเลือกตำแหน่ง"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#9d174d]"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                  {posPickerOpen && filteredPositionOptions.length > 0 && (
                    <div className="absolute z-30 mt-1 w-full bg-white border border-[#eebcd3] rounded-xl shadow-lg max-h-48 overflow-y-auto divide-y divide-[#fbe8f2]">
                      {filteredPositionOptions.map((item) => (
                        <button
                          key={item.position}
                          type="button"
                          onClick={() => {
                            updateFormField('position', item.position);
                            setPosPickerOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 text-sm text-[#1f2937] hover:bg-[#fce7f3]"
                        >
                          {item.position}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div ref={deptPickerRef} className="relative">
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  หน่วยงาน
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={form.dept}
                    onFocus={() => setDeptPickerOpen(true)}
                    onChange={(e) => {
                      updateFormField('dept', e.target.value);
                      setDeptPickerOpen(true);
                    }}
                    placeholder="เลือกหรือพิมพ์หน่วยงาน..."
                    className={`${inputClass('dept')} pr-9`}
                  />
                  <button
                    type="button"
                    onClick={() => setDeptPickerOpen((v) => !v)}
                    tabIndex={-1}
                    aria-label="แสดงตัวเลือกหน่วยงาน"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#9d174d]"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
                {deptPickerOpen && filteredDeptOptions.length > 0 && (
                  <div className="absolute z-30 mt-1 w-full bg-white border border-[#eebcd3] rounded-xl shadow-lg max-h-48 overflow-y-auto divide-y divide-[#fbe8f2]">
                    {filteredDeptOptions.map((item) => (
                      <button
                        key={item.dept}
                        type="button"
                        onClick={() => {
                          updateFormField('dept', item.dept);
                          setDeptPickerOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-sm text-[#1f2937] hover:bg-[#fce7f3]"
                      >
                        {item.dept}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isNewRecord && (
                <div>
                  <label className="block text-xs font-medium text-[#831843] mb-1">
                    เบอร์ติดต่อ
                  </label>
                  <input
                    type="text"
                    value={form.mobile}
                    onChange={(e) => updateFormField('mobile', e.target.value)}
                    placeholder="08xxxxxxxx"
                    className={`${inputClass('mobile')} font-mono tabular-nums`}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  ทีม
                </label>
                <input
                  type="text"
                  value={form.team}
                  onChange={(e) => updateFormField('team', e.target.value)}
                  placeholder="ระบุชื่อทีม"
                  className={inputClass('team')}
                />
              </div>

              {isNewRecord && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      เพศ
                    </label>
                    <input
                      type="text"
                      value={form.sex}
                      onChange={(e) => updateFormField('sex', e.target.value)}
                      placeholder="ชาย / หญิง"
                      className={inputClass('sex')}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      อายุ
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.age}
                      onChange={(e) => updateFormField('age', e.target.value)}
                      className={`${inputClass('age')} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      ส่วนสูง (ซม.)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.hight}
                      onChange={(e) => updateFormField('hight', e.target.value)}
                      className={`${inputClass('hight')} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      น้ำหนัก (กก.)
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.weight}
                      onChange={(e) => updateFormField('weight', e.target.value)}
                      className={`${inputClass('weight')} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      ดัชนีมวลกาย
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.bmi}
                      onChange={(e) => updateFormField('bmi', e.target.value)}
                      className={`${inputClass('bmi', true)} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      แปลผลดัชนีมวลกาย
                    </label>
                    <input
                      type="text"
                      value={form.rebmi}
                      onChange={(e) => updateFormField('rebmi', e.target.value)}
                      placeholder="ปกติ / น้ำหนักเกิน / อ้วน"
                      className={inputClass('rebmi')}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      systolic
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.systolic}
                      onChange={(e) => updateFormField('systolic', e.target.value)}
                      className={`${inputClass('systolic')} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      diastolic
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.diastolic}
                      onChange={(e) => updateFormField('diastolic', e.target.value)}
                      className={`${inputClass('diastolic')} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      FBS
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.fbs}
                      onChange={(e) => updateFormField('fbs', e.target.value)}
                      className={`${inputClass('fbs')} font-mono tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      โรคเบาหวาน
                    </label>
                    <input
                      type="text"
                      value={form.dm}
                      onChange={(e) => updateFormField('dm', e.target.value)}
                      placeholder="y / n หรือ ปกติ / ป่วย"
                      className={inputClass('dm')}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      แปลผลความดัน
                    </label>
                    <input
                      type="text"
                      value={form.rebp}
                      onChange={(e) => updateFormField('rebp', e.target.value)}
                      placeholder="ปกติ / ความดันโลหิตสูง"
                      className={inputClass('rebp')}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#831843] mb-1">
                      โรคความดันโลหิตสูง
                    </label>
                    <input
                      type="text"
                      value={form.ht}
                      onChange={(e) => updateFormField('ht', e.target.value)}
                      placeholder="y / n หรือ ปกติ / ป่วย"
                      className={inputClass('ht')}
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Sub-section 2: ข้อมูลติดตาม */}
          <div className="p-4 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-4">
            <h4 className="text-base font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
              ข้อมูลติดตาม
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  น้ำหนัก ธค.
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.beforeweight}
                  onChange={(e) => updateFormField('beforeweight', e.target.value)}
                  className={`${inputClass('beforeweight')} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  bmi ธค.
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.beforebmi}
                  onChange={(e) => updateFormField('beforebmi', e.target.value)}
                  className={`${inputClass('beforebmi', true)} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  คะแนนรอบแรก{' '}
                  <span className="font-normal text-[#9d174d]">(คำนวณอัตโนมัติ)</span>
                </label>
                <input
                  type="text"
                  value={form.totalbev}
                  readOnly
                  aria-readonly="true"
                  tabIndex={-1}
                  title="ไม่อนุญาตให้แก้ไข (คำนวณอัตโนมัติจากข้อ f01-ex02)"
                  placeholder="คำนวณอัตโนมัติ"
                  className={`${inputClass('totalbev', true)} font-mono tabular-nums cursor-not-allowed select-none`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  ร้อยละพฤติกรรมรอบแรก{' '}
                  <span className="font-normal text-[#9d174d]">(คำนวณอัตโนมัติ)</span>
                </label>
                <input
                  type="text"
                  value={form.perbev}
                  readOnly
                  aria-readonly="true"
                  tabIndex={-1}
                  title="ไม่อนุญาตให้แก้ไข (คำนวณอัตโนมัติจากคะแนนรอบแรก)"
                  placeholder="คำนวณอัตโนมัติ"
                  className={`${inputClass('perbev', true)} font-mono tabular-nums cursor-not-allowed select-none`}
                />
              </div>
            </div>

            <div className="space-y-3 pt-1">
              {ROUND1_BEHAVIOR_QUESTIONS.map((q) => {
                const current = form[q.key];
                const score = scoreBehaviorValue(current, q.direction);
                const isMissing = missingKeys.has(q.key);
                return (
                  <div
                    key={q.key}
                    className={`p-3 rounded-xl border ${
                      isMissing
                        ? 'border-[#dc2626] bg-[#fff5f5]'
                        : 'border-[#f3c4da] bg-white'
                    } space-y-2`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="text-sm font-medium text-[#1f2937]">
                        {q.label}{' '}
                        <span className="text-xs text-[#9d174d] font-normal">
                          คะแนน {q.scoresLabel}
                        </span>
                      </span>
                      <span className="text-xs font-mono font-semibold text-[#be185d] tabular-nums shrink-0">
                        คะแนนที่ได้: {score ?? '-'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {FREQUENCY_OPTIONS.map((opt) => {
                        const active = current === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => updateFormField(q.key, opt)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#be185d] border-[#be185d] text-white'
                                : 'bg-[#fdf2f7] border-[#eebcd3] text-[#831843] hover:bg-[#fce7f3]'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sub-sections 3, 4, 5: ติดตามครั้งที่ 1, 2, 3 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-3">
              <h4 className="text-sm font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
                ติดตามครั้งที่ 1
              </h4>
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  น้ำหนัก(1)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.weight01}
                  onChange={(e) => updateFormField('weight01', e.target.value)}
                  className={`${inputClass('weight01')} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  BMI(1)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.bmi01}
                  onChange={(e) => updateFormField('bmi01', e.target.value)}
                  className={`${inputClass('bmi01', true)} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-3">
              <h4 className="text-sm font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
                ติดตามครั้งที่ 2
              </h4>
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  น้ำหนัก(2)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.weight02}
                  onChange={(e) => updateFormField('weight02', e.target.value)}
                  className={`${inputClass('weight02')} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  BMI(2)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.bmi02}
                  onChange={(e) => updateFormField('bmi02', e.target.value)}
                  className={`${inputClass('bmi02', true)} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-3">
              <h4 className="text-sm font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
                ติดตามครั้งที่ 3
              </h4>
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  น้ำหนัก(3)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.weight03}
                  onChange={(e) => updateFormField('weight03', e.target.value)}
                  className={`${inputClass('weight03')} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  BMI(3)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.bmi03}
                  onChange={(e) => updateFormField('bmi03', e.target.value)}
                  className={`${inputClass('bmi03', true)} font-mono tabular-nums`}
                />
              </div>
            </div>
          </div>

          {/* Sub-section 6: ติดตามครั้งที่ 4 และรอบสุดท้าย */}
          <div className="p-4 rounded-2xl bg-[#fdf2f7] border border-[#f3c4da] space-y-4">
            <h4 className="text-base font-semibold text-[#831843] pb-2 border-b border-[#f3c4da]">
              ติดตามครั้งที่ 4
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  น้ำหนัก(4)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.weight04}
                  onChange={(e) => updateFormField('weight04', e.target.value)}
                  className={`${inputClass('weight04')} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  BMI(4)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.bmi04}
                  onChange={(e) => updateFormField('bmi04', e.target.value)}
                  className={`${inputClass('bmi04', true)} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  คะแนนรอบสุดท้าย
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.totalfi}
                  onChange={(e) => updateFormField('totalfi', e.target.value)}
                  className={`${inputClass('totalfi', true)} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  ร้อยละพฤติกรรมรอบสุดท้าย
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.perfi}
                  onChange={(e) => updateFormField('perfi', e.target.value)}
                  className={`${inputClass('perfi', true)} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="space-y-3 pt-1">
              {FINAL_BEHAVIOR_QUESTIONS.map((q) => {
                const current = form[q.key];
                const score = scoreBehaviorValue(current, q.direction);
                const isMissing = missingKeys.has(q.key);
                return (
                  <div
                    key={q.key}
                    className={`p-3 rounded-xl border ${
                      isMissing
                        ? 'border-[#dc2626] bg-[#fff5f5]'
                        : 'border-[#f3c4da] bg-white'
                    } space-y-2`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="text-sm font-medium text-[#1f2937]">
                        {q.label}{' '}
                        <span className="text-xs text-[#9d174d] font-normal">
                          คะแนน {q.scoresLabel}
                        </span>
                      </span>
                      <span className="text-xs font-mono font-semibold text-[#be185d] tabular-nums shrink-0">
                        คะแนนที่ได้: {score ?? '-'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {FREQUENCY_OPTIONS.map((opt) => {
                        const active = current === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => updateFormField(q.key, opt)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#be185d] border-[#be185d] text-white'
                                : 'bg-[#fdf2f7] border-[#eebcd3] text-[#831843] hover:bg-[#fce7f3]'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-[#f3c4da]">
              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  สรุปผลรอบแรก (น้ำหนัก(2) - น้ำหนัก ธค.)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.resultst}
                  onChange={(e) => updateFormField('resultst', e.target.value)}
                  className={`${inputClass('resultst', true)} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  สรุปผลรอบสุดท้าย (น้ำหนัก(4) - น้ำหนัก ธค.)
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.resultfinish}
                  onChange={(e) => updateFormField('resultfinish', e.target.value)}
                  className={`${inputClass('resultfinish', true)} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#831843] mb-1">
                  สถานะ <span className="text-[#dc2626]">*</span>
                </label>
                <select
                  value={form.status}
                  onChange={(e) => updateFormField('status', e.target.value)}
                  className={inputClass('status')}
                >
                  {BMI_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
            </>
          )}

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#f3c4da]">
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
