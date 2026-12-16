import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Download,
  RotateCcw,
  ShieldAlert,
  Printer,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { interpretAsianBmi } from '../lib/bmiUtils';
import type { TblWeight } from '../types/database';

interface WeeklyWeightReportProps {
  onOpenSqlSetup?: () => void;
}

interface BmiReportStaff {
  hn: number | string;
  fname: string | null;
  lname: string | null;
  dept: string | null;
}

interface StaffWeeklySummary {
  hnKey: string;
  hn: number | string;
  fname: string;
  lname: string;
  dept: string;
  recordCount: number;
  history: TblWeight[];
  latest: TblWeight | null;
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

function normalizeHnKey(hn: number | string | null | undefined): string {
  const raw = String(hn ?? '').trim();
  if (!raw) return '';
  return /^\d+$/.test(raw) ? String(Number(raw)) : raw;
}

export function WeeklyWeightReport({ onOpenSqlSetup }: WeeklyWeightReportProps) {
  const [staffRows, setStaffRows] = useState<BmiReportStaff[]>([]);
  const [weightRows, setWeightRows] = useState<TblWeight[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [recordStatusFilter, setRecordStatusFilter] = useState<'ALL' | 'RECORDED' | 'NONE'>('ALL');
  const [expandedHns, setExpandedHns] = useState<Set<string>>(new Set());
  const [expandAllForView, setExpandAllForView] = useState(false);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      const PAGE = 1000;
      const collectedStaff: BmiReportStaff[] = [];
      let fromStaff = 0;

      while (true) {
        const { data, error } = await supabase
          .from('tblbmi')
          .select('hn, fname, lname, dept')
          .order('dept', { ascending: true })
          .order('hn', { ascending: true })
          .range(fromStaff, fromStaff + PAGE - 1);

        if (error) {
          const parsed = parseSupabaseError(error);
          if (parsed.isPermissionDenied || isMissingTableError(error)) {
            setPermissionError(parsed.message);
          } else {
            setGeneralError(parsed.message);
          }
          setStaffRows([]);
          setWeightRows([]);
          return;
        }

        const batch = (data || []) as BmiReportStaff[];
        collectedStaff.push(...batch);
        if (batch.length < PAGE) break;
        fromStaff += PAGE;
      }

      const collectedWeights: TblWeight[] = [];
      let fromWeight = 0;

      while (true) {
        const { data, error } = await supabase
          .from('tblweight')
          .select('idweight, hn, fname, lname, weight, bmi, notedate')
          .order('notedate', { ascending: false })
          .order('idweight', { ascending: false })
          .range(fromWeight, fromWeight + PAGE - 1);

        if (error) {
          const parsed = parseSupabaseError(error);
          if (parsed.isPermissionDenied || isMissingTableError(error)) {
            setPermissionError(parsed.message);
          } else {
            setGeneralError(parsed.message);
          }
          setStaffRows(collectedStaff);
          setWeightRows([]);
          return;
        }

        const batch = (data || []) as TblWeight[];
        collectedWeights.push(...batch);
        if (batch.length < PAGE) break;
        fromWeight += PAGE;
      }

      setStaffRows(collectedStaff);
      setWeightRows(collectedWeights);
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const deptOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of staffRows) {
      const d = (s.dept || '').trim();
      if (d) set.add(d);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [staffRows]);

  const summaries = useMemo<StaffWeeklySummary[]>(() => {
    const weightsByHn = new Map<string, TblWeight[]>();

    for (const w of weightRows) {
      const key = normalizeHnKey(w.hn);
      if (!key) continue;
      const list = weightsByHn.get(key) ?? [];
      list.push(w);
      weightsByHn.set(key, list);
    }

    return staffRows
      .map((s) => {
        const hnKey = normalizeHnKey(s.hn);
        const history = [...(weightsByHn.get(hnKey) ?? [])].sort((a, b) =>
          String(b.notedate || '').localeCompare(String(a.notedate || ''))
        );
        return {
          hnKey,
          hn: s.hn,
          fname: (s.fname || '').trim(),
          lname: (s.lname || '').trim(),
          dept: (s.dept || '').trim(),
          recordCount: history.length,
          history,
          latest: history[0] ?? null,
        };
      })
      .sort((a, b) => {
        const deptCmp = (a.dept || 'zzzz').localeCompare(b.dept || 'zzzz', 'th', {
          numeric: true,
          sensitivity: 'base',
        });
        if (deptCmp !== 0) return deptCmp;
        return String(a.hn).localeCompare(String(b.hn), 'th', { numeric: true });
      });
  }, [staffRows, weightRows]);

  const filteredSummaries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return summaries.filter((item) => {
      if (deptFilter !== 'ALL' && item.dept !== deptFilter) return false;
      if (recordStatusFilter === 'RECORDED' && item.recordCount === 0) return false;
      if (recordStatusFilter === 'NONE' && item.recordCount > 0) return false;
      if (!q) return true;
      const haystack = [item.hn, item.fname, item.lname, item.dept]
        .map((v) => String(v ?? '').toLowerCase())
        .join(' ');
      return haystack.includes(q);
    });
  }, [summaries, searchTerm, deptFilter, recordStatusFilter]);

  const overallStats = useMemo(() => {
    const totalStaff = filteredSummaries.length;
    const recordedStaff = filteredSummaries.filter((s) => s.recordCount > 0).length;
    const unrecordedStaff = totalStaff - recordedStaff;
    const totalEntries = filteredSummaries.reduce((sum, s) => sum + s.recordCount, 0);
    return { totalStaff, recordedStaff, unrecordedStaff, totalEntries };
  }, [filteredSummaries]);

  const toggleExpandRow = (hnKey: string) => {
    setExpandAllForView(false);
    setExpandedHns((prev) => {
      const next = new Set(prev);
      if (next.has(hnKey)) {
        next.delete(hnKey);
      } else {
        next.add(hnKey);
      }
      return next;
    });
  };

  const handleToggleExpandAll = () => {
    if (expandAllForView) {
      setExpandAllForView(false);
      setExpandedHns(new Set());
    } else {
      setExpandAllForView(true);
      setExpandedHns(
        new Set(
          filteredSummaries
            .filter((s) => s.history.length > 0)
            .map((s) => s.hnKey)
        )
      );
    }
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setDeptFilter('ALL');
    setRecordStatusFilter('ALL');
  };

  const handleExportCsv = () => {
    const header =
      '\uFEFFHN,ชื่อ (fname),นามสกุล (lname),หน่วยงาน (dept),จำนวนครั้งที่บันทึก,วันที่บันทึกล่าสุด,น้ำหนักล่าสุด (กก.),BMI ล่าสุด,ประวัติการบันทึกทั้งหมด\n';
    const body = filteredSummaries
      .map((item) => {
        const historyText = item.history
          .map(
            (h) =>
              `${formatDateTh(h.notedate)}: ${formatNum(h.weight)} กก. (BMI ${formatNum(h.bmi)})`
          )
          .join(' | ');
        const cols = [
          item.hn,
          item.fname,
          item.lname,
          item.dept,
          item.recordCount,
          item.latest ? formatDateTh(item.latest.notedate) : '-',
          item.latest ? formatNum(item.latest.weight) : '-',
          item.latest ? formatNum(item.latest.bmi) : '-',
          historyText || 'ไม่มีประวัติการบันทึก',
        ];
        return cols
          .map((c) => `"${String(c).replace(/"/g, '""')}"`)
          .join(',');
      })
      .join('\n');

    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'weekly_weight_report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-5 print:space-y-0">
      {/* Header & Filters */}
      <div className="bg-white border border-[#f3c4da] rounded-2xl p-4 sm:p-5 space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#831843]">
              รายงานติดตามน้ำหนักรายสัปดาห์
            </h2>
            <p className="text-sm text-[#9d174d] mt-0.5">
              แสดงรายชื่อบุคลากรจาก tblbmi พร้อมสรุปจำนวนครั้งและประวัติการบันทึกน้ำหนักจาก tblweight
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fdf2f7] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>ล้างตัวกรอง</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={filteredSummaries.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fdf2f7] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์ (A4 แนวตั้ง)</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredSummaries.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] hover:bg-[#fce7f3] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>ส่งออก CSV</span>
            </button>
            <button
              type="button"
              onClick={fetchAllData}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-5">
            <Search className="w-4 h-4 text-[#9d174d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหา HN, ชื่อ, นามสกุล หรือหน่วยงาน..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#1f2937] placeholder:text-[#b87b97] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            />
          </div>

          <div className="md:col-span-4">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              aria-label="กรองตามหน่วยงาน"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">ทุกหน่วยงาน ({deptOptions.length})</option>
              {deptOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={recordStatusFilter}
              onChange={(e) =>
                setRecordStatusFilter(e.target.value as 'ALL' | 'RECORDED' | 'NONE')
              }
              aria-label="กรองสถานะการบันทึก"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">สถานะทั้งหมด ({summaries.length})</option>
              <option value="RECORDED">
                เคยบันทึกแล้ว ({summaries.filter((s) => s.recordCount > 0).length})
              </option>
              <option value="NONE">
                ยังไม่เคยบันทึก ({summaries.filter((s) => s.recordCount === 0).length})
              </option>
            </select>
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
                ยังไม่ได้เปิดสิทธิ์เข้าถึงตาราง tblbmi หรือ tblweight
              </h3>
              <p className="text-sm text-[#92400e] mt-0.5">{permissionError}</p>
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
          เกิดข้อผิดพลาด: {generalError}
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <div className="bg-white border border-[#f3c4da] rounded-2xl p-4">
          <div className="text-xs font-medium text-[#9d174d]">บุคลากรตามตัวกรอง</div>
          <div className="text-2xl font-bold font-mono text-[#831843] tabular-nums mt-1">
            {overallStats.totalStaff.toLocaleString()} คน
          </div>
        </div>
        <div className="bg-white border border-[#f3c4da] rounded-2xl p-4">
          <div className="text-xs font-medium text-[#9d174d]">เคยบันทึกน้ำหนักแล้ว</div>
          <div className="text-2xl font-bold font-mono text-[#15803d] tabular-nums mt-1">
            {overallStats.recordedStaff.toLocaleString()} คน
          </div>
        </div>
        <div className="bg-white border border-[#f3c4da] rounded-2xl p-4">
          <div className="text-xs font-medium text-[#9d174d]">ยังไม่เคยบันทึก</div>
          <div className="text-2xl font-bold font-mono text-[#b91c1c] tabular-nums mt-1">
            {overallStats.unrecordedStaff.toLocaleString()} คน
          </div>
        </div>
        <div className="bg-white border border-[#f3c4da] rounded-2xl p-4">
          <div className="text-xs font-medium text-[#9d174d]">จำนวนการบันทึกรวม</div>
          <div className="text-2xl font-bold font-mono text-[#be185d] tabular-nums mt-1">
            {overallStats.totalEntries.toLocaleString()} ครั้ง
          </div>
        </div>
      </div>

      {/* Main Report Table with Expandable History */}
      <div className="bg-white border border-[#f3c4da] rounded-2xl overflow-hidden print:border-0 print:rounded-none">
        {/* Print-only Header */}
        <div className="hidden print:block pb-2.5 mb-2.5 border-b border-[#d1d5db]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-[15px] font-bold text-[#831843]">
                รายงานติดตามน้ำหนักรายสัปดาห์ (สรุปจำนวนครั้งและประวัติการบันทึก)
              </h1>
              <p className="text-[11px] text-[#374151] mt-0.5">
                หน่วยงาน:{' '}
                <span className="font-semibold">
                  {deptFilter === 'ALL' ? 'ทุกหน่วยงาน' : deptFilter}
                </span>
                {' · '}สถานะการบันทึก:{' '}
                <span className="font-semibold">
                  {recordStatusFilter === 'ALL'
                    ? 'ทั้งหมด'
                    : recordStatusFilter === 'RECORDED'
                      ? 'เคยบันทึกแล้ว'
                      : 'ยังไม่เคยบันทึก'}
                </span>
              </p>
            </div>
            <div className="text-right text-[10.5px] text-[#4b5563] shrink-0">
              <div className="font-semibold text-[#831843] tabular-nums">
                ทั้งหมด {filteredSummaries.length.toLocaleString()} คน · รวม{' '}
                {overallStats.totalEntries.toLocaleString()} ครั้ง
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

        {/* Screen Table Header */}
        <div className="px-5 py-3.5 bg-[#fdf2f7] border-b border-[#f3c4da] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span className="text-sm font-semibold text-[#831843]">
            สรุปผลการบันทึกและประวัติรายบุคคล
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleToggleExpandAll}
              disabled={overallStats.recordedStaff === 0}
              className="text-xs font-medium text-[#be185d] hover:text-[#9d174d] disabled:opacity-40 underline underline-offset-2 whitespace-nowrap"
            >
              {expandAllForView ? 'ย่อประวัติทั้งหมด' : 'ขยายดูประวัติทั้งหมด'}
            </button>
            <span className="text-xs font-mono font-semibold text-[#be185d] tabular-nums">
              {filteredSummaries.length.toLocaleString()} คน
            </span>
          </div>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-left border-collapse print:text-[9.5px]">
            <thead>
              <tr className="bg-[#fce7f3] border-b border-[#f3c4da] text-xs font-semibold text-[#831843] print:text-[9.5px]">
                <th className="py-3 px-3.5 whitespace-nowrap print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  HN
                </th>
                <th className="py-3 px-3.5 whitespace-nowrap print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ชื่อ (fname)
                </th>
                <th className="py-3 px-3.5 whitespace-nowrap print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  นามสกุล (lname)
                </th>
                <th className="py-3 px-3.5 whitespace-nowrap print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  หน่วยงาน (dept)
                </th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  จำนวนครั้งที่บันทึก
                </th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ล่าสุด (วันที่ / นน. / BMI)
                </th>
                <th className="py-3 px-3.5 whitespace-nowrap print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ประวัติการบันทึก
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#fbe8f2] text-sm print:text-[9px]">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 7 }).map((__, colIdx) => (
                      <td key={colIdx} className="py-3.5 px-3.5">
                        <div className="h-4 bg-[#fce7f3] rounded w-full" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filteredSummaries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-[#9d174d]">
                    ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filteredSummaries.map((item) => {
                  const isExpanded =
                    expandAllForView || expandedHns.has(item.hnKey);
                  return (
                    <React.Fragment key={item.hnKey || String(item.hn)}>
                      <tr className="hover:bg-[#fdf2f7] transition-colors">
                        <td className="py-2.5 px-3.5 font-mono text-xs font-medium text-[#831843] tabular-nums whitespace-nowrap print:px-1.5 print:py-1 print:align-top print:border print:border-[#e5e7eb]">
                          {item.hn}
                        </td>
                        <td className="py-2.5 px-3.5 font-medium text-[#1f2937] whitespace-nowrap print:whitespace-normal print:px-1.5 print:py-1 print:align-top print:border print:border-[#e5e7eb]">
                          {item.fname || '-'}
                        </td>
                        <td className="py-2.5 px-3.5 text-[#374151] whitespace-nowrap print:whitespace-normal print:px-1.5 print:py-1 print:align-top print:border print:border-[#e5e7eb]">
                          {item.lname || '-'}
                        </td>
                        <td className="py-2.5 px-3.5 text-[#4b5563] whitespace-nowrap print:whitespace-normal print:px-1.5 print:py-1 print:align-top print:border print:border-[#e5e7eb]">
                          {item.dept || '-'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap print:px-1.5 print:py-1 print:align-top print:border print:border-[#e5e7eb]">
                          <span
                            className={
                              item.recordCount > 0
                                ? 'text-[#15803d]'
                                : 'text-[#b91c1c]'
                            }
                          >
                            {item.recordCount.toLocaleString()} ครั้ง
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap print:px-1.5 print:py-1 print:align-top print:border print:border-[#e5e7eb]">
                          {item.latest
                            ? `${formatDateTh(item.latest.notedate)} · ${formatNum(
                                item.latest.weight
                              )} กก. (${formatNum(item.latest.bmi)})`
                            : '-'}
                        </td>
                        <td className="py-2.5 px-3.5 text-xs print:px-1.5 print:py-1 print:align-top print:border print:border-[#e5e7eb]">
                          {item.history.length === 0 ? (
                            <span className="text-[#9ca3af]">ยังไม่เคยบันทึก</span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleExpandRow(item.hnKey)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#be185d] hover:text-[#9d174d] print:hidden whitespace-nowrap"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {isExpanded
                                    ? 'ซ่อนประวัติ'
                                    : `ดูประวัติ (${item.history.length})`}
                                </span>
                              </button>
                              <div className="hidden print:block text-[8.5px] leading-snug text-[#374151]">
                                {item.history
                                  .map(
                                    (h) =>
                                      `${formatDateTh(h.notedate)}: ${formatNum(
                                        h.weight
                                      )} กก. (${formatNum(h.bmi)})`
                                  )
                                  .join(' / ')}
                              </div>
                            </>
                          )}
                        </td>
                      </tr>

                      {isExpanded && item.history.length > 0 && (
                        <tr className="bg-[#fdf8fb] print:hidden">
                          <td colSpan={7} className="px-6 py-3">
                            <div className="text-xs font-semibold text-[#831843] mb-2">
                              ประวัติการบันทึกน้ำหนักของ {item.fname} {item.lname} (HN:{' '}
                              <span className="font-mono tabular-nums">{item.hn}</span>) —{' '}
                              ทั้งหมด {item.history.length.toLocaleString()} ครั้ง
                            </div>
                            <table className="w-full text-left border-collapse text-xs bg-white border border-[#f3c4da]">
                              <thead>
                                <tr className="bg-[#fce7f3] text-[#831843] border-b border-[#f3c4da]">
                                  <th className="py-2 px-3 whitespace-nowrap">ครั้งที่</th>
                                  <th className="py-2 px-3 whitespace-nowrap">รหัส (idweight)</th>
                                  <th className="py-2 px-3 whitespace-nowrap">วันที่บันทึก</th>
                                  <th className="py-2 px-3 text-right whitespace-nowrap">
                                    น้ำหนัก (กก.)
                                  </th>
                                  <th className="py-2 px-3 text-right whitespace-nowrap">
                                    ดัชนีมวลกาย
                                  </th>
                                  <th className="py-2 px-3 whitespace-nowrap">แปลผล BMI</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#fbe8f2]">
                                {item.history.map((h, hIdx) => (
                                  <tr key={h.idweight}>
                                    <td className="py-2 px-3 font-mono text-[#6b7280] tabular-nums">
                                      {item.history.length - hIdx}
                                    </td>
                                    <td className="py-2 px-3 font-mono text-[#831843] tabular-nums whitespace-nowrap">
                                      {h.idweight}
                                    </td>
                                    <td className="py-2 px-3 font-mono text-[#1f2937] tabular-nums whitespace-nowrap">
                                      {formatDateTh(h.notedate)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono font-semibold text-[#831843] tabular-nums whitespace-nowrap">
                                      {formatNum(h.weight)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono font-semibold text-[#be185d] tabular-nums whitespace-nowrap">
                                      {formatNum(h.bmi)}
                                    </td>
                                    <td className="py-2 px-3 text-[#374151] whitespace-nowrap">
                                      {h.bmi != null
                                        ? interpretAsianBmi(Number(h.bmi)) || '-'
                                        : '-'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
