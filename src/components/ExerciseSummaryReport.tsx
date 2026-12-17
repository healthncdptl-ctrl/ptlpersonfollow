import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Printer,
  Calendar,
  BarChart3,
  PieChart as PieChartIcon,
  Table2,
  Users,
  FileSpreadsheet,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase, parseSupabaseError } from '../lib/supabase';
import type { TblNoteEx } from '../types/database';

interface ExerciseSummaryReportProps {
  onOpenSqlSetup?: () => void;
}

type ViewTab = 'all' | 'person' | 'category' | 'variable';
type PersonMetric = 'cal' | 'timeexp' | 'sessions';

interface PatRef {
  hn: number;
  fname: string;
}

interface NormalizedExerciseRow {
  idexp: string;
  hn: number;
  hnKey: string;
  fname: string;
  exercise: string;
  typecal: number;
  timeexp: number;
  cal: number;
  registdate: string;
}

interface PersonCalSummary {
  hnKey: string;
  hn: number;
  fname: string;
  sessions: number;
  totalTime: number;
  totalCal: number;
  avgCal: number;
  pctCal: number;
  topExercise: string;
  records: NormalizedExerciseRow[];
}

interface ExerciseTypeSummary {
  exercise: string;
  uniquePeople: number;
  sessions: number;
  totalTime: number;
  totalCal: number;
  avgCal: number;
  pctCal: number;
}

interface DailySummary {
  date: string;
  uniquePeople: number;
  sessions: number;
  totalTime: number;
  totalCal: number;
  avgCal: number;
}

interface NumericVarStat {
  field: string;
  label: string;
  variableType: 'เชิงปริมาณ (Quantitative)';
  dataType: 'numeric';
  validCount: number;
  missingCount: number;
  completenessPct: number;
  min: number | null;
  median: number | null;
  mean: number | null;
  sd: number | null;
  max: number | null;
  sum: number | null;
}

interface CategoricalVarStat {
  field: string;
  label: string;
  variableType: 'เชิงกลุ่ม (Categorical)' | 'รหัสอ้างอิง (Identifier)' | 'วันที่ (Temporal)';
  dataType: 'text' | 'bigint' | 'date';
  validCount: number;
  missingCount: number;
  completenessPct: number;
  distinctCount: number;
  topValue: string;
  topCount: number;
  extraNote: string;
}

interface DistributionBucket {
  label: string;
  sessions: number;
  totalCal: number;
  pctSessions: number;
  color: string;
}

const CHART_PALETTE = [
  '#1b6b4a',
  '#0369a1',
  '#0f766e',
  '#b45309',
  '#be185d',
  '#4f46e5',
  '#2e8b63',
  '#9333ea',
];

function formatLocalDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDateTh(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const yearTh = Number(match[1]) + 543;
  return `${match[3]}/${match[2]}/${yearTh}`;
}

function formatNum(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '-';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatInt(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '-';
  return Math.round(val).toLocaleString('en-US');
}

function safeNumber(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function computeNumericStats(
  field: string,
  label: string,
  values: Array<number | null | undefined>
): NumericVarStat {
  const totalRows = values.length;
  const valid = values
    .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(Number(v)))
    .map((v) => Number(v))
    .sort((a, b) => a - b);

  const validCount = valid.length;
  const missingCount = totalRows - validCount;
  const completenessPct = totalRows > 0 ? (validCount * 100) / totalRows : 0;

  if (validCount === 0) {
    return {
      field,
      label,
      variableType: 'เชิงปริมาณ (Quantitative)',
      dataType: 'numeric',
      validCount: 0,
      missingCount,
      completenessPct,
      min: null,
      median: null,
      mean: null,
      sd: null,
      max: null,
      sum: null,
    };
  }

  const sum = valid.reduce((acc, v) => acc + v, 0);
  const mean = sum / validCount;
  const min = valid[0];
  const max = valid[validCount - 1];
  const mid = Math.floor(validCount / 2);
  const median =
    validCount % 2 === 0 ? (valid[mid - 1] + valid[mid]) / 2 : valid[mid];
  const variance =
    valid.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / validCount;
  const sd = Math.sqrt(variance);

  return {
    field,
    label,
    variableType: 'เชิงปริมาณ (Quantitative)',
    dataType: 'numeric',
    validCount,
    missingCount,
    completenessPct,
    min,
    median,
    mean,
    sd,
    max,
    sum,
  };
}

function computeCategoricalStat(
  field: string,
  label: string,
  variableType: CategoricalVarStat['variableType'],
  dataType: CategoricalVarStat['dataType'],
  values: Array<string | number | null | undefined>,
  extraNote = ''
): CategoricalVarStat {
  const totalRows = values.length;
  const counts = new Map<string, number>();
  let validCount = 0;

  for (const v of values) {
    const str = String(v ?? '').trim();
    if (!str) continue;
    validCount += 1;
    counts.set(str, (counts.get(str) ?? 0) + 1);
  }

  let topValue = '-';
  let topCount = 0;
  for (const [k, c] of counts.entries()) {
    if (c > topCount) {
      topCount = c;
      topValue = k;
    }
  }

  return {
    field,
    label,
    variableType,
    dataType,
    validCount,
    missingCount: totalRows - validCount,
    completenessPct: totalRows > 0 ? (validCount * 100) / totalRows : 0,
    distinctCount: counts.size,
    topValue,
    topCount,
    extraNote,
  };
}

export function ExerciseSummaryReport({ onOpenSqlSetup }: ExerciseSummaryReportProps) {
  const [rawLogs, setRawLogs] = useState<TblNoteEx[]>([]);
  const [patMap, setPatMap] = useState<Map<number, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [exerciseFilter, setExerciseFilter] = useState<string>('ALL');
  const [activeTab, setActiveTab] = useState<ViewTab>('all');

  const [personMetric, setPersonMetric] = useState<PersonMetric>('cal');
  const [showAllPersonsInChart, setShowAllPersonsInChart] = useState<boolean>(false);
  const [hoveredDailyIdx, setHoveredDailyIdx] = useState<number | null>(null);
  const [hoveredPersonKey, setHoveredPersonKey] = useState<string | null>(null);

  const fetchExerciseData = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      const PAGE = 1000;
      const collected: TblNoteEx[] = [];
      let offset = 0;

      while (true) {
        let query = supabase
          .from('tblnoteex')
          .select('idexp,hn,exercise,typecal,timeexp,cal,registdate,fname')
          .order('registdate', { ascending: false })
          .order('idexp', { ascending: false })
          .range(offset, offset + PAGE - 1);

        if (startDate) {
          query = query.gte('registdate', startDate);
        }
        if (endDate) {
          query = query.lte('registdate', endDate);
        }

        const { data, error } = await query;
        if (error) {
          const parsed = parseSupabaseError(error);
          if (parsed.isPermissionDenied) {
            setPermissionError(parsed.message);
          } else {
            setGeneralError(parsed.message);
          }
          setRawLogs([]);
          setLoading(false);
          return;
        }

        const chunk = (data || []) as TblNoteEx[];
        collected.push(...chunk);
        if (chunk.length < PAGE) break;
        offset += PAGE;
      }

      // Fetch tblpat reference to resolve missing fname if any tblnoteex row lacks fname
      const refMap = new Map<number, string>();
      let patOffset = 0;
      while (true) {
        const { data: patData, error: patErr } = await supabase
          .from('tblpat')
          .select('hn,fname')
          .range(patOffset, patOffset + PAGE - 1);
        if (patErr || !patData) break;
        for (const p of patData as PatRef[]) {
          if (p.hn && p.fname) {
            refMap.set(Number(p.hn), p.fname.trim());
          }
        }
        if (patData.length < PAGE) break;
        patOffset += PAGE;
      }

      setPatMap(refMap);
      setRawLogs(collected);
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchExerciseData();
  }, [fetchExerciseData]);

  const applyPresetRange = (preset: 'today' | 'week' | 'month30' | 'month' | 'all') => {
    const now = new Date();
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    const todayStr = formatLocalDate(now);
    if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
      return;
    }
    if (preset === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setStartDate(formatLocalDate(start));
      setEndDate(todayStr);
      return;
    }
    if (preset === 'month30') {
      const start = new Date(now);
      start.setDate(now.getDate() - 29);
      setStartDate(formatLocalDate(start));
      setEndDate(todayStr);
      return;
    }
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    setStartDate(formatLocalDate(firstOfMonth));
    setEndDate(todayStr);
  };

  const normalizedLogs = useMemo<NormalizedExerciseRow[]>(() => {
    // First pass: map best non-empty fname per hn within tblnoteex itself
    const noteFnameByHn = new Map<number, string>();
    for (const r of rawLogs) {
      const hnNum = Number(r.hn);
      const name = (r.fname || '').trim();
      if (Number.isFinite(hnNum) && hnNum > 0 && name && !noteFnameByHn.has(hnNum)) {
        noteFnameByHn.set(hnNum, name);
      }
    }

    return rawLogs.map((r) => {
      const hnNum = Number(r.hn);
      const validHn = Number.isFinite(hnNum) && hnNum > 0 ? hnNum : 0;
      const directName = (r.fname || '').trim();
      const resolvedName =
        directName ||
        (validHn > 0 ? noteFnameByHn.get(validHn) || patMap.get(validHn) || '' : '') ||
        (validHn > 0 ? `HN ${validHn}` : 'ไม่ระบุชื่อ');

      const hnKey = validHn > 0 ? String(validHn) : `name:${resolvedName}`;
      const datePart = String(r.registdate || '').slice(0, 10);

      return {
        idexp: String(r.idexp || ''),
        hn: validHn,
        hnKey,
        fname: resolvedName,
        exercise: (r.exercise || '').trim() || 'ไม่ระบุกิจกรรม',
        typecal: safeNumber(r.typecal),
        timeexp: safeNumber(r.timeexp),
        cal: safeNumber(r.cal),
        registdate: datePart,
      };
    });
  }, [rawLogs, patMap]);

  const exerciseOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of normalizedLogs) {
      if (r.exercise) set.add(r.exercise);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [normalizedLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return normalizedLogs.filter((r) => {
      if (exerciseFilter !== 'ALL' && r.exercise !== exerciseFilter) return false;
      if (startDate && r.registdate && r.registdate < startDate) return false;
      if (endDate && r.registdate && r.registdate > endDate) return false;
      if (!q) return true;
      return (
        r.fname.toLowerCase().includes(q) ||
        String(r.hn).includes(q) ||
        r.exercise.toLowerCase().includes(q) ||
        r.idexp.toLowerCase().includes(q)
      );
    });
  }, [normalizedLogs, exerciseFilter, startDate, endDate, searchTerm]);

  const overallTotals = useMemo(() => {
    const totalCal = filteredLogs.reduce((sum, r) => sum + r.cal, 0);
    const totalTime = filteredLogs.reduce((sum, r) => sum + r.timeexp, 0);
    const totalSessions = filteredLogs.length;
    const uniquePeople = new Set(filteredLogs.map((r) => r.hnKey)).size;
    const uniqueDays = new Set(filteredLogs.map((r) => r.registdate).filter(Boolean)).size;
    const avgCalPerPerson = uniquePeople > 0 ? totalCal / uniquePeople : 0;
    const avgCalPerSession = totalSessions > 0 ? totalCal / totalSessions : 0;

    return {
      totalCal,
      totalTime,
      totalSessions,
      uniquePeople,
      uniqueDays,
      avgCalPerPerson,
      avgCalPerSession,
    };
  }, [filteredLogs]);

  // 1. Per-person summary (fname & sum cal)
  const personSummaries = useMemo<PersonCalSummary[]>(() => {
    const byPerson = new Map<
      string,
      {
        hn: number;
        fname: string;
        totalTime: number;
        totalCal: number;
        exCounts: Map<string, number>;
        records: NormalizedExerciseRow[];
      }
    >();

    for (const r of filteredLogs) {
      let bucket = byPerson.get(r.hnKey);
      if (!bucket) {
        bucket = {
          hn: r.hn,
          fname: r.fname,
          totalTime: 0,
          totalCal: 0,
          exCounts: new Map<string, number>(),
          records: [],
        };
        byPerson.set(r.hnKey, bucket);
      }
      if (bucket.fname.startsWith('HN ') && !r.fname.startsWith('HN ')) {
        bucket.fname = r.fname;
      }
      bucket.totalTime += r.timeexp;
      bucket.totalCal += r.cal;
      bucket.exCounts.set(r.exercise, (bucket.exCounts.get(r.exercise) ?? 0) + r.cal);
      bucket.records.push(r);
    }

    const totalAllCal = overallTotals.totalCal || 0;

    return Array.from(byPerson.entries())
      .map(([hnKey, b]) => {
        let topEx = '-';
        let topExCal = -1;
        for (const [ex, calVal] of b.exCounts.entries()) {
          if (calVal > topExCal) {
            topExCal = calVal;
            topEx = ex;
          }
        }
        const sortedRecords = [...b.records].sort((x, y) =>
          y.registdate.localeCompare(x.registdate)
        );
        return {
          hnKey,
          hn: b.hn,
          fname: b.fname,
          sessions: b.records.length,
          totalTime: b.totalTime,
          totalCal: b.totalCal,
          avgCal: b.records.length > 0 ? b.totalCal / b.records.length : 0,
          pctCal: totalAllCal > 0 ? (b.totalCal * 100) / totalAllCal : 0,
          topExercise: topEx,
          records: sortedRecords,
        };
      })
      .sort((a, b) => {
        if (b.totalCal !== a.totalCal) return b.totalCal - a.totalCal;
        return a.fname.localeCompare(b.fname, 'th');
      });
  }, [filteredLogs, overallTotals.totalCal]);

  // 2. Categorical summary by exercise type
  const exerciseSummaries = useMemo<ExerciseTypeSummary[]>(() => {
    const map = new Map<
      string,
      { people: Set<string>; sessions: number; totalTime: number; totalCal: number }
    >();

    for (const r of filteredLogs) {
      let item = map.get(r.exercise);
      if (!item) {
        item = { people: new Set<string>(), sessions: 0, totalTime: 0, totalCal: 0 };
        map.set(r.exercise, item);
      }
      item.people.add(r.hnKey);
      item.sessions += 1;
      item.totalTime += r.timeexp;
      item.totalCal += r.cal;
    }

    const totalAllCal = overallTotals.totalCal || 0;

    return Array.from(map.entries())
      .map(([exercise, v]) => ({
        exercise,
        uniquePeople: v.people.size,
        sessions: v.sessions,
        totalTime: v.totalTime,
        totalCal: v.totalCal,
        avgCal: v.sessions > 0 ? v.totalCal / v.sessions : 0,
        pctCal: totalAllCal > 0 ? (v.totalCal * 100) / totalAllCal : 0,
      }))
      .sort((a, b) => b.totalCal - a.totalCal || b.sessions - a.sessions);
  }, [filteredLogs, overallTotals.totalCal]);

  // 3. Temporal summary by registdate (ascending chronologically for trend chart)
  const dailySummaries = useMemo<DailySummary[]>(() => {
    const map = new Map<
      string,
      { people: Set<string>; sessions: number; totalTime: number; totalCal: number }
    >();

    for (const r of filteredLogs) {
      const dateKey = r.registdate || 'ไม่ระบุวันที่';
      let item = map.get(dateKey);
      if (!item) {
        item = { people: new Set<string>(), sessions: 0, totalTime: 0, totalCal: 0 };
        map.set(dateKey, item);
      }
      item.people.add(r.hnKey);
      item.sessions += 1;
      item.totalTime += r.timeexp;
      item.totalCal += r.cal;
    }

    return Array.from(map.entries())
      .map(([date, v]) => ({
        date,
        uniquePeople: v.people.size,
        sessions: v.sessions,
        totalTime: v.totalTime,
        totalCal: v.totalCal,
        avgCal: v.sessions > 0 ? v.totalCal / v.sessions : 0,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredLogs]);

  // 4. Variable-type summaries & data-type distributions
  const numericVarStats = useMemo<NumericVarStat[]>(() => {
    return [
      computeNumericStats(
        'cal',
        'พลังงานที่เผาผลาญ (kcal)',
        filteredLogs.map((r) => r.cal)
      ),
      computeNumericStats(
        'timeexp',
        'ระยะเวลาออกกำลังกาย (นาที)',
        filteredLogs.map((r) => r.timeexp)
      ),
      computeNumericStats(
        'typecal',
        'อัตราเผาผลาญ (kcal/นาที)',
        filteredLogs.map((r) => r.typecal)
      ),
    ];
  }, [filteredLogs]);

  const categoricalVarStats = useMemo<CategoricalVarStat[]>(() => {
    const sortedDates = dailySummaries
      .map((d) => d.date)
      .filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d))
      .sort();
    const dateSpanNote =
      sortedDates.length > 0
        ? `${formatDateTh(sortedDates[0])} ถึง ${formatDateTh(
            sortedDates[sortedDates.length - 1]
          )}`
        : '-';

    return [
      computeCategoricalStat(
        'exercise',
        'ประเภทกิจกรรม',
        'เชิงกลุ่ม (Categorical)',
        'text',
        filteredLogs.map((r) => r.exercise),
        'จำแนกประเภทการออกกำลังกาย'
      ),
      computeCategoricalStat(
        'fname',
        'ชื่อ-นามสกุลผู้บันทึก',
        'เชิงกลุ่ม (Categorical)',
        'text',
        filteredLogs.map((r) => r.fname),
        'ใช้แสดงผลรวม cal รายบุคคล'
      ),
      computeCategoricalStat(
        'hn',
        'รหัสประจำตัวบุคลากร (HN)',
        'รหัสอ้างอิง (Identifier)',
        'bigint',
        filteredLogs.map((r) => (r.hn > 0 ? r.hn : null)),
        'คีย์เชื่อมโยงบุคคล'
      ),
      computeCategoricalStat(
        'idexp',
        'รหัสรายการกิจกรรม',
        'รหัสอ้างอิง (Identifier)',
        'text',
        filteredLogs.map((r) => r.idexp),
        'Primary Key ของ tblnoteex'
      ),
      computeCategoricalStat(
        'registdate',
        'วันที่บันทึกกิจกรรม',
        'วันที่ (Temporal)',
        'date',
        filteredLogs.map((r) => r.registdate),
        dateSpanNote
      ),
    ];
  }, [filteredLogs, dailySummaries]);

  const calDistribution = useMemo<DistributionBucket[]>(() => {
    const defs = [
      { label: '< 100 kcal', min: -Infinity, max: 100, color: '#0ea5e9' },
      { label: '100 - 199 kcal', min: 100, max: 200, color: '#1b6b4a' },
      { label: '200 - 299 kcal', min: 200, max: 300, color: '#0f766e' },
      { label: '300 - 499 kcal', min: 300, max: 500, color: '#b45309' },
      { label: '>= 500 kcal', min: 500, max: Infinity, color: '#be185d' },
    ];
    const total = filteredLogs.length || 1;
    return defs.map((d) => {
      const matched = filteredLogs.filter((r) => r.cal >= d.min && r.cal < d.max);
      return {
        label: d.label,
        sessions: matched.length,
        totalCal: matched.reduce((s, r) => s + r.cal, 0),
        pctSessions: (matched.length * 100) / total,
        color: d.color,
      };
    });
  }, [filteredLogs]);

  const timeDistribution = useMemo<DistributionBucket[]>(() => {
    const defs = [
      { label: '< 15 นาที', min: -Infinity, max: 15, color: '#64748b' },
      { label: '15 - 29 นาที', min: 15, max: 30, color: '#0369a1' },
      { label: '30 - 44 นาที', min: 30, max: 45, color: '#1b6b4a' },
      { label: '45 - 59 นาที', min: 45, max: 60, color: '#0f766e' },
      { label: '>= 60 นาที', min: 60, max: Infinity, color: '#b45309' },
    ];
    const total = filteredLogs.length || 1;
    return defs.map((d) => {
      const matched = filteredLogs.filter((r) => r.timeexp >= d.min && r.timeexp < d.max);
      return {
        label: d.label,
        sessions: matched.length,
        totalCal: matched.reduce((s, r) => s + r.cal, 0),
        pctSessions: (matched.length * 100) / total,
        color: d.color,
      };
    });
  }, [filteredLogs]);

  const handleResetFilters = () => {
    setStartDate('');
    setEndDate('');
    setSearchTerm('');
    setExerciseFilter('ALL');
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    // Sheet 1: รายบุคคล (fname, ผลรวม cal เรียงจากมากไปน้อย)
    const personSheetRows = [
      ...personSummaries.map((p) => ({
        fname: p.fname,
        'ผลรวม cal': Number(p.totalCal.toFixed(2)),
      })),
      {
        fname: `รวมทั้งหมด (${personSummaries.length.toLocaleString()} คน)`,
        'ผลรวม cal': Number(overallTotals.totalCal.toFixed(2)),
      },
    ];
    const wsPerson = XLSX.utils.json_to_sheet(personSheetRows);
    wsPerson['!cols'] = [{ wch: 34 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsPerson, 'สรุปรายบุคคล');

    // Sheet 2: สรุปตามกิจกรรม (exercise)
    const exSheetRows = exerciseSummaries.map((ex) => ({
      'กิจกรรม (exercise)': ex.exercise,
      'จำนวนคน': ex.uniquePeople,
      'จำนวนครั้ง': ex.sessions,
      'เวลา (นาที)': Math.round(ex.totalTime),
      'ผลรวม cal': Number(ex.totalCal.toFixed(2)),
      'สัดส่วน (%)': Number(ex.pctCal.toFixed(1)),
    }));
    const wsEx = XLSX.utils.json_to_sheet(exSheetRows);
    wsEx['!cols'] = [{ wch: 28 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 16 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, wsEx, 'สรุปตามกิจกรรม');

    // Sheet 3: สรุปตามวันที่บันทึก (registdate)
    const dailySheetRows = [...dailySummaries].reverse().map((d) => ({
      'วันที่ (registdate)': formatDateTh(d.date),
      'ผู้บันทึก (คน)': d.uniquePeople,
      'จำนวนครั้ง': d.sessions,
      'เวลา (นาที)': Math.round(d.totalTime),
      'ผลรวม cal': Number(d.totalCal.toFixed(2)),
    }));
    const wsDaily = XLSX.utils.json_to_sheet(dailySheetRows);
    wsDaily['!cols'] = [{ wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, wsDaily, 'สรุปรายวัน');

    // Sheet 4: สรุปตามประเภทตัวแปรและประเภทข้อมูล
    const varSheetRows = [
      ...numericVarStats.map((v) => ({
        'ตัวแปร (Field)': v.field,
        'ความหมาย': v.label,
        'ประเภทตัวแปร': v.variableType,
        'ประเภทข้อมูล': v.dataType,
        'มีข้อมูล (n)': v.validCount,
        'ความสมบูรณ์ (%)': Number(v.completenessPct.toFixed(1)),
        'ต่ำสุด / ค่าพบบ่อยสุด': v.min !== null ? Number(v.min.toFixed(2)) : '-',
        'มัธยฐาน': v.median !== null ? Number(v.median.toFixed(2)) : '-',
        'ค่าเฉลี่ย': v.mean !== null ? Number(v.mean.toFixed(2)) : '-',
        'สูงสุด': v.max !== null ? Number(v.max.toFixed(2)) : '-',
        'ผลรวม (Sum)': v.sum !== null ? Number(v.sum.toFixed(2)) : '-',
      })),
      ...categoricalVarStats.map((v) => ({
        'ตัวแปร (Field)': v.field,
        'ความหมาย': v.label,
        'ประเภทตัวแปร': v.variableType,
        'ประเภทข้อมูล': v.dataType,
        'มีข้อมูล (n)': v.validCount,
        'ความสมบูรณ์ (%)': Number(v.completenessPct.toFixed(1)),
        'ต่ำสุด / ค่าพบบ่อยสุด':
          v.topCount > 0 ? `${v.topValue} (${v.topCount} ครั้ง)` : v.topValue,
        'มัธยฐาน': `ไม่ซ้ำ ${v.distinctCount} ค่า`,
        'ค่าเฉลี่ย': '-',
        'สูงสุด': '-',
        'ผลรวม (Sum)': v.extraNote || '-',
      })),
    ];
    const wsVar = XLSX.utils.json_to_sheet(varSheetRows);
    wsVar['!cols'] = [
      { wch: 14 },
      { wch: 26 },
      { wch: 26 },
      { wch: 12 },
      { wch: 12 },
      { wch: 15 },
      { wch: 24 },
      { wch: 16 },
      { wch: 12 },
      { wch: 12 },
      { wch: 26 },
    ];
    XLSX.utils.book_append_sheet(wb, wsVar, 'ประเภทตัวแปรและสถิติ');

    const rangeTag =
      startDate || endDate ? `${startDate || 'start'}_${endDate || 'end'}` : 'all';
    XLSX.writeFile(wb, `exercise_summary_${rangeTag}.xlsx`);
  };

  const chartPersons = useMemo(() => {
    const sorted = [...personSummaries].sort((a, b) => {
      if (personMetric === 'timeexp') return b.totalTime - a.totalTime;
      if (personMetric === 'sessions') return b.sessions - a.sessions;
      return b.totalCal - a.totalCal;
    });
    return showAllPersonsInChart ? sorted : sorted.slice(0, 15);
  }, [personSummaries, personMetric, showAllPersonsInChart]);

  const maxPersonChartVal = useMemo(() => {
    if (chartPersons.length === 0) return 1;
    return Math.max(
      1,
      ...chartPersons.map((p) =>
        personMetric === 'timeexp'
          ? p.totalTime
          : personMetric === 'sessions'
            ? p.sessions
            : p.totalCal
      )
    );
  }, [chartPersons, personMetric]);

  const donutSegments = useMemo(() => {
    const top = exerciseSummaries.slice(0, 6);
    const rest = exerciseSummaries.slice(6);
    const items = [...top];
    if (rest.length > 0) {
      const restCal = rest.reduce((s, r) => s + r.totalCal, 0);
      const restSessions = rest.reduce((s, r) => s + r.sessions, 0);
      const restTime = rest.reduce((s, r) => s + r.totalTime, 0);
      items.push({
        exercise: `อื่นๆ (${rest.length} กิจกรรม)`,
        uniquePeople: 0,
        sessions: restSessions,
        totalTime: restTime,
        totalCal: restCal,
        avgCal: restSessions > 0 ? restCal / restSessions : 0,
        pctCal: overallTotals.totalCal > 0 ? (restCal * 100) / overallTotals.totalCal : 0,
      });
    }

    const total = items.reduce((s, i) => s + i.totalCal, 0) || 1;
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;

    return items.map((item, idx) => {
      const fraction = item.totalCal / total;
      const strokeLength = fraction * circumference;
      const dashOffset = -cumulative * circumference;
      cumulative += fraction;
      return {
        ...item,
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
        strokeLength,
        circumference,
        dashOffset,
      };
    });
  }, [exerciseSummaries, overallTotals.totalCal]);

  const dateRangeDisplay = useMemo(() => {
    if (!startDate && !endDate) return 'ทุกช่วงวันที่ในระบบ';
    if (startDate && endDate) {
      return `${formatDateTh(startDate)} ถึง ${formatDateTh(endDate)}`;
    }
    if (startDate) return `ตั้งแต่ ${formatDateTh(startDate)} เป็นต้นไป`;
    return `ถึง ${formatDateTh(endDate)}`;
  }, [startDate, endDate]);

  const showPersonSection = activeTab === 'all' || activeTab === 'person';
  const showCategorySection = activeTab === 'all' || activeTab === 'category';
  const showVariableSection = activeTab === 'all' || activeTab === 'variable';

  // Daily bar chart SVG geometry
  const dailyChartSvg = useMemo(() => {
    const data = dailySummaries.slice(-31); // display latest 31 dates cleanly in column chart
    const width = Math.max(640, data.length * 36 + 72);
    const height = 220;
    const padLeft = 56;
    const padRight = 16;
    const padTop = 18;
    const padBottom = 42;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;
    const maxCal = Math.max(100, ...data.map((d) => d.totalCal));
    const step = plotW / Math.max(1, data.length);
    const barW = Math.min(28, Math.max(10, step * 0.62));

    return { data, width, height, padLeft, padTop, plotW, plotH, maxCal, step, barW };
  }, [dailySummaries]);

  return (
    <section className="space-y-5 print:space-y-3">
      {/* Header & Date Range Filter Panel */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">
              สรุปผลออกกำลังกาย (tblnoteex)
            </h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              เลือกช่วงวันที่ (registdate) เพื่อสรุปผลรวมแคลอรี (cal) รายบุคคล (fname) พร้อมตารางและกราฟจำแนกตามประเภทตัวแปรและประเภทข้อมูล
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-white text-[#1e4332] hover:bg-[#f2f9f5] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>ล้างตัวกรอง</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={filteredLogs.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-white text-[#1e4332] hover:bg-[#f2f9f5] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์ (A4 แนวตั้ง)</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={personSummaries.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#1e4332] hover:bg-[#e3f2e8] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>ส่งออก Excel</span>
            </button>
            <button
              type="button"
              onClick={fetchExerciseData}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
          </div>
        </div>

        {/* Date Range + Search + Activity Filter */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-[#355948] mb-1">
              ตั้งแต่วันที่ (registdate)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#5b7f6d] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-[#355948] mb-1">
              ถึงวันที่ (registdate)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#5b7f6d] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-[#355948] mb-1">
              ค้นหารายบุคคล / กิจกรรม
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหา fname, HN, กิจกรรม..."
                className="w-full pl-10 pr-3 py-2 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] placeholder:text-[#7a9989] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-[#355948] mb-1">
              ประเภทกิจกรรม (exercise)
            </label>
            <select
              value={exerciseFilter}
              onChange={(e) => setExerciseFilter(e.target.value)}
              aria-label="กรองประเภทกิจกรรม"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
            >
              <option value="ALL">ทุกกิจกรรม ({exerciseOptions.length})</option>
              {exerciseOptions.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Presets + View Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-2 border-t border-[#ebf4ee]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#5b7f6d] mr-1">ช่วงด่วน:</span>
            <button
              type="button"
              onClick={() => applyPresetRange('today')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#cde3d5] bg-[#f4faf6] text-[#244a38] hover:bg-[#e1f1e7] whitespace-nowrap"
            >
              วันนี้
            </button>
            <button
              type="button"
              onClick={() => applyPresetRange('week')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#cde3d5] bg-[#f4faf6] text-[#244a38] hover:bg-[#e1f1e7] whitespace-nowrap"
            >
              7 วันล่าสุด
            </button>
            <button
              type="button"
              onClick={() => applyPresetRange('month30')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#cde3d5] bg-[#f4faf6] text-[#244a38] hover:bg-[#e1f1e7] whitespace-nowrap"
            >
              30 วันล่าสุด
            </button>
            <button
              type="button"
              onClick={() => applyPresetRange('month')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#cde3d5] bg-[#f4faf6] text-[#244a38] hover:bg-[#e1f1e7] whitespace-nowrap"
            >
              เดือนนี้
            </button>
            <button
              type="button"
              onClick={() => applyPresetRange('all')}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#cde3d5] bg-white text-[#1b6b4a] hover:bg-[#f2f9f5] whitespace-nowrap"
            >
              ทั้งหมด
            </button>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#eef7f1] rounded-xl border border-[#d4e7db]">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'all'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              แสดงทั้งหมด
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('person')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'person'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              สรุป cal รายบุคคล
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('category')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'category'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              ประเภทข้อมูล (กิจกรรม/รายวัน)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('variable')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'variable'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              ประเภทตัวแปรและสถิติ
            </button>
          </div>
        </div>

        {/* Clean Unboxed Metadata Line */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4e705f] pt-1">
          <span>
            ช่วงวันที่: <strong className="text-[#163024]">{dateRangeDisplay}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            จำนวนวันที่มีข้อมูล:{' '}
            <strong className="font-mono text-[#163024] tabular-nums">
              {overallTotals.uniqueDays.toLocaleString()}
            </strong>{' '}
            วัน
          </span>
          <span aria-hidden="true">·</span>
          <span>
            ประเภทกิจกรรม:{' '}
            <strong className="font-mono text-[#163024] tabular-nums">
              {exerciseSummaries.length.toLocaleString()}
            </strong>{' '}
            ประเภท
          </span>
          <span aria-hidden="true">·</span>
          <span>
            เฉลี่ยต่อครั้ง:{' '}
            <strong className="font-mono text-[#1b6b4a] tabular-nums">
              {formatNum(overallTotals.avgCalPerSession)}
            </strong>{' '}
            kcal
          </span>
        </div>
      </div>

      {/* Print-only Document Header */}
      <div className="hidden print:block pb-2.5 mb-2.5 border-b border-[#d1d5db]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[15px] font-bold text-[#145339]">
              รายงานสรุปผลออกกำลังกาย (tblnoteex)
            </h1>
            <p className="text-[11px] text-[#374151] mt-0.5">
              ช่วงวันที่ (registdate):{' '}
              <span className="font-semibold">{dateRangeDisplay}</span>
              {' · '}กิจกรรม:{' '}
              <span className="font-semibold">
                {exerciseFilter === 'ALL' ? 'ทุกกิจกรรม' : exerciseFilter}
              </span>
            </p>
          </div>
          <div className="text-right text-[10.5px] text-[#4b5563] shrink-0">
            <div className="font-semibold text-[#145339] tabular-nums">
              {overallTotals.uniquePeople.toLocaleString()} คน ·{' '}
              {overallTotals.totalSessions.toLocaleString()} ครั้ง · รวม{' '}
              {formatNum(overallTotals.totalCal)} kcal
            </div>
            <div>
              พิมพ์วันที่{' '}
              {new Date().toLocaleDateString('th-TH', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Permission / Error Notice */}
      {permissionError && (
        <div className="bg-[#fef9ec] border border-[#ebd29a] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 print:hidden">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#78350f]">
                ไม่มีสิทธิ์เข้าถึงตาราง tblnoteex
              </h3>
              <p className="text-sm text-[#92400e]">{permissionError}</p>
            </div>
          </div>
          {onOpenSqlSetup && (
            <button
              type="button"
              onClick={onOpenSqlSetup}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-[#b45309] text-white hover:bg-[#92400e] whitespace-nowrap shrink-0"
            >
              เปิดดูคำสั่ง SQL & RLS
            </button>
          )}
        </div>
      )}

      {generalError && !permissionError && (
        <div className="bg-[#fef2f2] border border-[#fecaca] rounded-2xl p-4 text-sm text-[#991b1b] print:hidden">
          เกิดข้อผิดพลาดในการโหลดข้อมูล: {generalError}
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4 print:gap-2">
        <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 print:p-2.5 print:rounded-lg">
          <div className="text-xs font-medium text-[#4e705f]">ผู้ร่วมออกกำลังกาย</div>
          <div className="text-2xl font-bold font-mono text-[#163024] tabular-nums mt-1 print:text-base">
            {overallTotals.uniquePeople.toLocaleString()} คน
          </div>
        </div>
        <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 print:p-2.5 print:rounded-lg">
          <div className="text-xs font-medium text-[#4e705f]">จำนวนการบันทึกทั้งหมด</div>
          <div className="text-2xl font-bold font-mono text-[#0369a1] tabular-nums mt-1 print:text-base">
            {overallTotals.totalSessions.toLocaleString()} ครั้ง
          </div>
        </div>
        <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 print:p-2.5 print:rounded-lg">
          <div className="text-xs font-medium text-[#4e705f]">ผลรวมพลังงาน (cal)</div>
          <div className="text-2xl font-bold font-mono text-[#1b6b4a] tabular-nums mt-1 print:text-base">
            {formatNum(overallTotals.totalCal)} kcal
          </div>
        </div>
        <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 print:p-2.5 print:rounded-lg">
          <div className="text-xs font-medium text-[#4e705f]">เวลารวม / เฉลี่ยต่อคน</div>
          <div className="text-2xl font-bold font-mono text-[#b45309] tabular-nums mt-1 print:text-base">
            {formatInt(overallTotals.totalTime)} นาที
          </div>
          <div className="text-[11px] font-mono text-[#5b7f6d] tabular-nums mt-0.5">
            เฉลี่ย {formatNum(overallTotals.avgCalPerPerson)} kcal/คน
          </div>
        </div>
      </div>

      {/* SECTION 1: Individual Summary (fname + total cal) - Chart + Table */}
      {showPersonSection && (
        <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden print:border print:border-[#d1d5db] print:rounded-lg">
          <div className="px-5 py-3.5 bg-[#eef7f1] border-b border-[#d4e7db] flex flex-wrap items-center justify-between gap-3 print:px-3 print:py-2">
            <div className="flex items-center gap-2 text-[#145339] font-semibold">
              <Users className="w-4 h-4 shrink-0" />
              <span>สรุปผลรวมแคลอรีรายบุคคล (fname และผลรวม cal)</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <div className="inline-flex items-center gap-1 p-0.5 bg-white rounded-lg border border-[#cde3d5]">
                <button
                  type="button"
                  onClick={() => setPersonMetric('cal')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                    personMetric === 'cal'
                      ? 'bg-[#1b6b4a] text-white'
                      : 'text-[#4e705f] hover:text-[#163024]'
                  }`}
                >
                  ผลรวม cal
                </button>
                <button
                  type="button"
                  onClick={() => setPersonMetric('timeexp')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                    personMetric === 'timeexp'
                      ? 'bg-[#0369a1] text-white'
                      : 'text-[#4e705f] hover:text-[#163024]'
                  }`}
                >
                  เวลารวม (นาที)
                </button>
                <button
                  type="button"
                  onClick={() => setPersonMetric('sessions')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                    personMetric === 'sessions'
                      ? 'bg-[#b45309] text-white'
                      : 'text-[#4e705f] hover:text-[#163024]'
                  }`}
                >
                  จำนวนครั้ง
                </button>
              </div>
              {personSummaries.length > 15 && (
                <button
                  type="button"
                  onClick={() => setShowAllPersonsInChart((v) => !v)}
                  className="text-xs font-medium text-[#1b6b4a] hover:text-[#145339] underline underline-offset-2 whitespace-nowrap"
                >
                  {showAllPersonsInChart
                    ? 'แสดง Top 15 ในกราฟ'
                    : `แสดงทั้งหมดในกราฟ (${personSummaries.length})`}
                </button>
              )}
            </div>
          </div>

          {/* Individual Horizontal Bar Chart */}
          <div className="p-5 border-b border-[#eaf3ed] space-y-3 print:p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4e705f]">
              <span className="font-semibold text-[#163024]">
                กราฟเปรียบเทียบรายบุคคล (
                {personMetric === 'cal'
                  ? 'ผลรวม cal'
                  : personMetric === 'timeexp'
                    ? 'เวลารวม (นาที)'
                    : 'จำนวนครั้ง'}
                )
              </span>
              <span className="font-mono tabular-nums">
                แสดง {chartPersons.length.toLocaleString()} จาก{' '}
                {personSummaries.length.toLocaleString()} คน
              </span>
            </div>

            {loading && rawLogs.length === 0 ? (
              <div className="space-y-2.5 animate-pulse">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="h-6 bg-[#eaf4ee] rounded w-full" />
                ))}
              </div>
            ) : chartPersons.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#5b7f6d]">
                ไม่พบข้อมูลการออกกำลังกายในช่วงวันที่ที่เลือก
              </div>
            ) : (
              <div className="space-y-2.5">
                {chartPersons.map((p, idx) => {
                  const val =
                    personMetric === 'timeexp'
                      ? p.totalTime
                      : personMetric === 'sessions'
                        ? p.sessions
                        : p.totalCal;
                  const unit =
                    personMetric === 'timeexp'
                      ? 'นาที'
                      : personMetric === 'sessions'
                        ? 'ครั้ง'
                        : 'kcal';
                  const pctWidth = Math.max(3, Math.round((val / maxPersonChartVal) * 100));
                  const barColor =
                    personMetric === 'timeexp'
                      ? '#0369a1'
                      : personMetric === 'sessions'
                        ? '#b45309'
                        : CHART_PALETTE[idx % 2 === 0 ? 0 : 2];
                  const isHovered = hoveredPersonKey === p.hnKey;

                  return (
                    <div
                      key={p.hnKey}
                      onMouseEnter={() => setHoveredPersonKey(p.hnKey)}
                      onMouseLeave={() => setHoveredPersonKey(null)}
                      className="grid grid-cols-12 items-center gap-3 text-xs"
                    >
                      <div className="col-span-5 sm:col-span-4 flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[#5b7f6d] tabular-nums w-6 shrink-0">
                          {idx + 1}.
                        </span>
                        <span
                          className="font-medium text-[#163024] truncate"
                          title={`${p.fname} (HN: ${p.hn || '-'})`}
                        >
                          {p.fname}
                        </span>
                      </div>
                      <div className="col-span-4 sm:col-span-5">
                        <div className="w-full h-5 rounded-lg bg-[#f1f8f4] border border-[#e0efe6] overflow-hidden">
                          <div
                            className="h-full rounded-md transition-all duration-300"
                            style={{
                              width: `${pctWidth}%`,
                              backgroundColor: barColor,
                              opacity: isHovered ? 0.85 : 1,
                            }}
                          />
                        </div>
                      </div>
                      <div className="col-span-3 text-right font-mono font-semibold text-[#163024] tabular-nums whitespace-nowrap">
                        {personMetric === 'cal' ? formatNum(val) : formatInt(val)} {unit}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Individual Table (fname + sum cal only, sorted descending) */}
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-left border-collapse print:text-[9.5px]">
              <thead>
                <tr className="bg-[#f7fbf8] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d] print:text-[9.5px]">
                  <th className="py-2.5 px-4 whitespace-nowrap print:px-2 print:py-1.5 print:border print:border-[#e5e7eb]">
                    fname
                  </th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap print:px-2 print:py-1.5 print:border print:border-[#e5e7eb]">
                    ผลรวม cal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eaf3ed] text-sm print:text-[9px]">
                {loading && rawLogs.length === 0 ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td className="py-3 px-4">
                        <div className="h-4 bg-[#eaf4ee] rounded w-48" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-4 bg-[#eaf4ee] rounded w-24 ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : personSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-10 px-4 text-center text-[#5b7f6d]">
                      ไม่พบข้อมูลรายบุคคลในช่วงวันที่ที่เลือก
                    </td>
                  </tr>
                ) : (
                  <>
                    {personSummaries.map((person) => (
                      <tr key={person.hnKey} className="transition-colors hover:bg-[#f4faf6]">
                        <td className="py-2.5 px-4 font-medium text-[#163024] whitespace-nowrap print:whitespace-normal print:px-2 print:py-1 print:border print:border-[#e5e7eb]">
                          {person.fname}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#1b6b4a] tabular-nums whitespace-nowrap print:px-2 print:py-1 print:border print:border-[#e5e7eb]">
                          {formatNum(person.totalCal)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[#eef7f1] font-semibold text-[#145339] print:text-[9.5px]">
                      <td className="py-2.5 px-4 print:px-2 print:py-1.5 print:border print:border-[#e5e7eb]">
                        รวมทั้งหมด ({personSummaries.length.toLocaleString()} คน)
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums print:px-2 print:py-1.5 print:border print:border-[#e5e7eb]">
                        {formatNum(overallTotals.totalCal)}
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: Summary by Data Category (exercise type & registdate trend) - Charts + Tables */}
      {showCategorySection && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 print:grid-cols-1 print:gap-3">
          {/* 2A: By Exercise Type */}
          <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden flex flex-col print:border print:border-[#d1d5db] print:rounded-lg">
            <div className="px-5 py-3.5 bg-[#eef7f1] border-b border-[#d4e7db] flex items-center justify-between gap-3 print:px-3 print:py-2">
              <div className="flex items-center gap-2 text-[#145339] font-semibold">
                <PieChartIcon className="w-4 h-4 shrink-0" />
                <span>สรุปตามประเภทข้อมูล: กิจกรรม (exercise)</span>
              </div>
              <span className="text-xs font-mono text-[#4e705f] tabular-nums">
                {exerciseSummaries.length} ประเภท
              </span>
            </div>

            {/* SVG Donut Chart + Legend */}
            <div className="p-5 border-b border-[#eaf3ed] print:p-3">
              {exerciseSummaries.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#5b7f6d]">
                  ไม่มีข้อมูลกิจกรรมสำหรับแสดงกราฟ
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative w-36 h-36 shrink-0">
                    <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                      <circle
                        cx="70"
                        cy="70"
                        r="56"
                        fill="none"
                        stroke="#eef7f1"
                        strokeWidth="18"
                      />
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.exercise}
                          cx="70"
                          cy="70"
                          r="56"
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="18"
                          strokeDasharray={`${seg.strokeLength} ${seg.circumference}`}
                          strokeDashoffset={seg.dashOffset}
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                      <span className="text-[11px] text-[#5b7f6d]">รวม cal</span>
                      <span className="text-sm font-bold font-mono text-[#145339] tabular-nums">
                        {formatInt(overallTotals.totalCal)}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-2">
                    {donutSegments.map((seg) => (
                      <div
                        key={seg.exercise}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: seg.color }}
                          />
                          <span className="font-medium text-[#163024] truncate">
                            {seg.exercise}
                          </span>
                        </div>
                        <span className="font-mono text-[#2a503d] tabular-nums shrink-0">
                          {formatNum(seg.totalCal)} kcal ({seg.pctCal.toFixed(1)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Exercise Type Table */}
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left border-collapse text-sm print:text-[9.5px]">
                <thead>
                  <tr className="bg-[#f7fbf8] border-b border-[#e1efe6] text-xs font-semibold text-[#2a503d]">
                    <th className="py-2.5 px-3.5 print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      กิจกรรม (exercise)
                    </th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      คน
                    </th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ครั้ง
                    </th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      เวลา (นาที)
                    </th>
                    <th className="py-2.5 px-3.5 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ผลรวม cal
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      สัดส่วน
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef5f0] print:text-[9px]">
                  {exerciseSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-xs text-[#5b7f6d]">
                        ไม่มีข้อมูลสรุปตามกิจกรรม
                      </td>
                    </tr>
                  ) : (
                    <>
                      {exerciseSummaries.map((ex, idx) => (
                        <tr key={ex.exercise} className="hover:bg-[#f4faf6]">
                          <td className="py-2 px-3.5 font-medium text-[#163024] print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{
                                  backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length],
                                }}
                              />
                              <span>{ex.exercise}</span>
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono text-xs text-[#4e705f] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                            {ex.uniquePeople.toLocaleString()}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono text-xs text-[#163024] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                            {ex.sessions.toLocaleString()}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono text-xs text-[#0369a1] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                            {formatInt(ex.totalTime)}
                          </td>
                          <td className="py-2 px-3.5 text-right font-mono font-semibold text-[#1b6b4a] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                            {formatNum(ex.totalCal)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-xs text-[#4e705f] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                            {ex.pctCal.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#f2f9f5] font-semibold text-[#145339]">
                        <td className="py-2 px-3.5 print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          รวมทั้งหมด
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-xs tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {overallTotals.uniquePeople.toLocaleString()}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-xs tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {overallTotals.totalSessions.toLocaleString()}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-xs tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {formatInt(overallTotals.totalTime)}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {formatNum(overallTotals.totalCal)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-xs tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          100.0%
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2B: By Temporal Date (registdate) */}
          <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden flex flex-col print:border print:border-[#d1d5db] print:rounded-lg">
            <div className="px-5 py-3.5 bg-[#eef7f1] border-b border-[#d4e7db] flex items-center justify-between gap-3 print:px-3 print:py-2">
              <div className="flex items-center gap-2 text-[#145339] font-semibold">
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>สรุปตามข้อมูลวันที่บันทึก (registdate)</span>
              </div>
              <span className="text-xs font-mono text-[#4e705f] tabular-nums">
                {dailySummaries.length} วัน
              </span>
            </div>

            {/* SVG Column Chart */}
            <div className="p-5 border-b border-[#eaf3ed] space-y-2 print:p-3">
              {dailyChartSvg.data.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#5b7f6d]">
                  ไม่มีข้อมูลรายวันสำหรับแสดงกราฟ
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs text-[#4e705f] min-h-[20px]">
                    <span>
                      แนวโน้มผลรวมแคลอรีรายวัน (
                      {dailySummaries.length > 31
                        ? 'แสดง 31 วันล่าสุด'
                        : `${dailySummaries.length} วัน`}
                      )
                    </span>
                    {hoveredDailyIdx !== null && dailyChartSvg.data[hoveredDailyIdx] && (
                      <span className="font-mono font-semibold text-[#145339] tabular-nums">
                        {formatDateTh(dailyChartSvg.data[hoveredDailyIdx].date)} ·{' '}
                        {formatNum(dailyChartSvg.data[hoveredDailyIdx].totalCal)} kcal (
                        {dailyChartSvg.data[hoveredDailyIdx].sessions} ครั้ง)
                      </span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${dailyChartSvg.width} ${dailyChartSvg.height}`}
                      className="w-full min-w-[460px] h-52"
                    >
                      {/* Horizontal gridlines */}
                      {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                        const y =
                          dailyChartSvg.padTop + dailyChartSvg.plotH * (1 - frac);
                        const tickVal = Math.round(dailyChartSvg.maxCal * frac);
                        return (
                          <g key={frac}>
                            <line
                              x1={dailyChartSvg.padLeft}
                              x2={dailyChartSvg.width - 16}
                              y1={y}
                              y2={y}
                              stroke="#e5f1ea"
                              strokeWidth="1"
                            />
                            <text
                              x={dailyChartSvg.padLeft - 8}
                              y={y + 3}
                              textAnchor="end"
                              fill="#5b7f6d"
                              fontSize="10"
                              fontFamily="IBM Plex Mono, monospace"
                            >
                              {tickVal.toLocaleString()}
                            </text>
                          </g>
                        );
                      })}

                      {/* Bars */}
                      {dailyChartSvg.data.map((d, idx) => {
                        const barH = Math.max(
                          2,
                          (d.totalCal / dailyChartSvg.maxCal) * dailyChartSvg.plotH
                        );
                        const x =
                          dailyChartSvg.padLeft +
                          idx * dailyChartSvg.step +
                          (dailyChartSvg.step - dailyChartSvg.barW) / 2;
                        const y =
                          dailyChartSvg.padTop + dailyChartSvg.plotH - barH;
                        const isHovered = hoveredDailyIdx === idx;
                        const shortLabel = /^\d{4}-\d{2}-\d{2}/.test(d.date)
                          ? `${d.date.slice(8, 10)}/${d.date.slice(5, 7)}`
                          : d.date.slice(0, 6);

                        return (
                          <g
                            key={d.date}
                            onMouseEnter={() => setHoveredDailyIdx(idx)}
                            onMouseLeave={() => setHoveredDailyIdx(null)}
                            className="cursor-pointer"
                          >
                            <rect
                              x={x}
                              y={y}
                              width={dailyChartSvg.barW}
                              height={barH}
                              rx="4"
                              fill={isHovered ? '#0369a1' : '#1b6b4a'}
                            />
                            {(dailyChartSvg.data.length <= 16 || idx % 2 === 0) && (
                              <text
                                x={x + dailyChartSvg.barW / 2}
                                y={dailyChartSvg.height - 16}
                                textAnchor="middle"
                                fill="#4e705f"
                                fontSize="9.5"
                                fontFamily="IBM Plex Mono, monospace"
                              >
                                {shortLabel}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </>
              )}
            </div>

            {/* Daily Table */}
            <div className="overflow-x-auto max-h-80 overflow-y-auto print:max-h-none print:overflow-visible">
              <table className="w-full text-left border-collapse text-sm print:text-[9.5px]">
                <thead className="sticky top-0 z-10 print:static">
                  <tr className="bg-[#f7fbf8] border-b border-[#e1efe6] text-xs font-semibold text-[#2a503d]">
                    <th className="py-2.5 px-3.5 print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      วันที่ (registdate)
                    </th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ผู้บันทึก
                    </th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      จำนวนครั้ง
                    </th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      เวลา (นาที)
                    </th>
                    <th className="py-2.5 px-3.5 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ผลรวม cal
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef5f0] print:text-[9px]">
                  {dailySummaries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-xs text-[#5b7f6d]">
                        ไม่มีข้อมูลรายวัน
                      </td>
                    </tr>
                  ) : (
                    [...dailySummaries].reverse().map((d) => (
                      <tr key={d.date} className="hover:bg-[#f4faf6]">
                        <td className="py-2 px-3.5 font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {formatDateTh(d.date)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-xs text-[#4e705f] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {d.uniquePeople.toLocaleString()} คน
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-xs text-[#163024] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {d.sessions.toLocaleString()}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-xs text-[#0369a1] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {formatInt(d.totalTime)}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono font-semibold text-[#1b6b4a] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {formatNum(d.totalCal)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Variable Types & Data Types Summary (Tables + Distribution Charts) */}
      {showVariableSection && (
        <div className="space-y-5 print:space-y-3">
          {/* 3A: Quantitative & Categorical Variable Summary Tables */}
          <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden print:border print:border-[#d1d5db] print:rounded-lg">
            <div className="px-5 py-3.5 bg-[#eef7f1] border-b border-[#d4e7db] flex flex-wrap items-center justify-between gap-3 print:px-3 print:py-2">
              <div className="flex items-center gap-2 text-[#145339] font-semibold">
                <Table2 className="w-4 h-4 shrink-0" />
                <span>สรุปข้อมูลตามประเภทตัวแปรและประเภทข้อมูล (โครงสร้างตาราง tblnoteex)</span>
              </div>
              <span className="text-xs font-mono text-[#4e705f] tabular-nums">
                ทั้งหมด 8 ตัวแปร · {filteredLogs.length.toLocaleString()} ระเบียน
              </span>
            </div>

            {/* Quantitative Variables Table */}
            <div className="px-5 pt-4 pb-2 text-xs font-semibold text-[#145339] print:px-3">
              1. ตัวแปรเชิงปริมาณ (Numeric / Quantitative)
            </div>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left border-collapse text-sm print:text-[9.5px]">
                <thead>
                  <tr className="bg-[#f7fbf8] border-y border-[#e1efe6] text-xs font-semibold text-[#2a503d]">
                    <th className="py-2.5 px-3.5 whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ตัวแปร (Field)
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ความหมาย
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ประเภทข้อมูล
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      มีข้อมูล (n)
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ต่ำสุด (Min)
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      มัธยฐาน (Median)
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ค่าเฉลี่ย ± SD
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      สูงสุด (Max)
                    </th>
                    <th className="py-2.5 px-3.5 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ผลรวม (Sum)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef5f0] print:text-[9px]">
                  {numericVarStats.map((v) => (
                    <tr key={v.field} className="hover:bg-[#f4faf6]">
                      <td className="py-2.5 px-3.5 font-mono text-xs font-semibold text-[#145339] whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.field}
                      </td>
                      <td className="py-2.5 px-3 text-[#163024] whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.label}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-[#0369a1] whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.dataType}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#4e705f] tabular-nums whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.validCount.toLocaleString()} ({v.completenessPct.toFixed(0)}%)
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#163024] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {formatNum(v.min)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#163024] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {formatNum(v.median)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#2a503d] tabular-nums whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.mean !== null ? `${formatNum(v.mean)} ± ${formatNum(v.sd)}` : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#163024] tabular-nums print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {formatNum(v.max)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-[#1b6b4a] tabular-nums whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {formatNum(v.sum)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Categorical / Identifier / Date Variables Table */}
            <div className="px-5 pt-5 pb-2 text-xs font-semibold text-[#145339] border-t border-[#eaf3ed] print:px-3">
              2. ตัวแปรเชิงกลุ่ม รหัสอ้างอิง และวันที่ (Categorical / Identifier / Date)
            </div>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left border-collapse text-sm print:text-[9.5px]">
                <thead>
                  <tr className="bg-[#f7fbf8] border-y border-[#e1efe6] text-xs font-semibold text-[#2a503d]">
                    <th className="py-2.5 px-3.5 whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ตัวแปร (Field)
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ประเภทตัวแปร
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ประเภทข้อมูล
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ความสมบูรณ์ (n)
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ค่าไม่ซ้ำ (Distinct)
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      ค่าที่พบบ่อยสุด (Mode)
                    </th>
                    <th className="py-2.5 px-3.5 whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                      หมายเหตุ / ช่วงข้อมูล
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef5f0] print:text-[9px]">
                  {categoricalVarStats.map((v) => (
                    <tr key={v.field} className="hover:bg-[#f4faf6]">
                      <td className="py-2.5 px-3.5 font-mono text-xs font-semibold text-[#145339] whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.field}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#2a503d] whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.variableType}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-[#0369a1] whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.dataType}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#4e705f] tabular-nums whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.validCount.toLocaleString()} ({v.completenessPct.toFixed(0)}%)
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold text-[#163024] tabular-nums whitespace-nowrap print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.distinctCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#163024] whitespace-nowrap print:whitespace-normal print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.topValue}{' '}
                        {v.topCount > 0 && (
                          <span className="font-mono text-[#5b7f6d] tabular-nums">
                            ({v.topCount.toLocaleString()} ครั้ง)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-xs text-[#4e705f] whitespace-nowrap print:whitespace-normal print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        {v.extraNote}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3B: Distribution Charts + Tables for Numeric Variables (cal & timeexp) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 print:grid-cols-2 print:gap-3">
            {/* Calorie Range Distribution */}
            <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden flex flex-col print:border print:border-[#d1d5db] print:rounded-lg">
              <div className="px-5 py-3.5 bg-[#eef7f1] border-b border-[#d4e7db] flex items-center justify-between gap-2 print:px-3 print:py-2">
                <span className="text-sm font-semibold text-[#145339]">
                  การแจกแจงข้อมูลเชิงปริมาณ: ช่วงพลังงาน (cal ต่อครั้ง)
                </span>
                <span className="text-xs font-mono text-[#4e705f] tabular-nums">
                  {filteredLogs.length.toLocaleString()} ครั้ง
                </span>
              </div>

              <div className="p-5 border-b border-[#eaf3ed] space-y-2.5 print:p-3">
                {calDistribution.map((b) => {
                  const maxS = Math.max(1, ...calDistribution.map((x) => x.sessions));
                  const widthPct = b.sessions > 0 ? Math.max(4, Math.round((b.sessions / maxS) * 100)) : 0;
                  return (
                    <div key={b.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#163024]">{b.label}</span>
                        <span className="font-mono text-[#2a503d] tabular-nums">
                          {b.sessions.toLocaleString()} ครั้ง ({b.pctSessions.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="w-full h-4 rounded-md bg-[#f1f8f4] border border-[#e0efe6] overflow-hidden">
                        <div
                          className="h-full rounded-sm transition-all duration-300"
                          style={{ width: `${widthPct}%`, backgroundColor: b.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs print:text-[9px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] border-b border-[#e1efe6] font-semibold text-[#2a503d]">
                      <th className="py-2 px-3.5 print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        ช่วงพลังงาน (cal)
                      </th>
                      <th className="py-2 px-3 text-right print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        จำนวนครั้ง
                      </th>
                      <th className="py-2 px-3 text-right print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        ผลรวม cal
                      </th>
                      <th className="py-2 px-3.5 text-right print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        ร้อยละ
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef5f0]">
                    {calDistribution.map((b) => (
                      <tr key={b.label} className="hover:bg-[#f4faf6]">
                        <td className="py-2 px-3.5 font-medium text-[#163024] print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {b.label}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#163024] print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {b.sessions.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#1b6b4a] print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {formatNum(b.totalCal)}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono tabular-nums text-[#4e705f] print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {b.pctSessions.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Duration Range Distribution */}
            <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden flex flex-col print:border print:border-[#d1d5db] print:rounded-lg">
              <div className="px-5 py-3.5 bg-[#eef7f1] border-b border-[#d4e7db] flex items-center justify-between gap-2 print:px-3 print:py-2">
                <span className="text-sm font-semibold text-[#145339]">
                  การแจกแจงข้อมูลเชิงปริมาณ: ช่วงระยะเวลา (timeexp)
                </span>
                <span className="text-xs font-mono text-[#4e705f] tabular-nums">
                  รวม {formatInt(overallTotals.totalTime)} นาที
                </span>
              </div>

              <div className="p-5 border-b border-[#eaf3ed] space-y-2.5 print:p-3">
                {timeDistribution.map((b) => {
                  const maxS = Math.max(1, ...timeDistribution.map((x) => x.sessions));
                  const widthPct = b.sessions > 0 ? Math.max(4, Math.round((b.sessions / maxS) * 100)) : 0;
                  return (
                    <div key={b.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#163024]">{b.label}</span>
                        <span className="font-mono text-[#2a503d] tabular-nums">
                          {b.sessions.toLocaleString()} ครั้ง ({b.pctSessions.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="w-full h-4 rounded-md bg-[#f1f8f4] border border-[#e0efe6] overflow-hidden">
                        <div
                          className="h-full rounded-sm transition-all duration-300"
                          style={{ width: `${widthPct}%`, backgroundColor: b.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs print:text-[9px]">
                  <thead>
                    <tr className="bg-[#f7fbf8] border-b border-[#e1efe6] font-semibold text-[#2a503d]">
                      <th className="py-2 px-3.5 print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        ช่วงระยะเวลา (timeexp)
                      </th>
                      <th className="py-2 px-3 text-right print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        จำนวนครั้ง
                      </th>
                      <th className="py-2 px-3 text-right print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        ผลรวม cal
                      </th>
                      <th className="py-2 px-3.5 text-right print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                        ร้อยละ
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef5f0]">
                    {timeDistribution.map((b) => (
                      <tr key={b.label} className="hover:bg-[#f4faf6]">
                        <td className="py-2 px-3.5 font-medium text-[#163024] print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {b.label}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#163024] print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {b.sessions.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#1b6b4a] print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {formatNum(b.totalCal)}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono tabular-nums text-[#4e705f] print:px-1.5 print:py-1 print:border print:border-[#e5e7eb]">
                          {b.pctSessions.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
