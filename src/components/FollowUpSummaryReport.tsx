import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Download,
  BarChart3,
  MapPin,
  Calendar,
  History,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import type { TblFollow, TblPat } from '../types/database';

type NcdFilter = 'ALL' | 'dm' | 'ht';
type FollowStatusFilter = 'all' | 'followed' | 'unfollowed';

interface SummaryBucket {
  label: string;
  total: number;
  dmCount: number;
  htCount: number;
  percent: number;
}

type TargetPat = Pick<TblPat, 'hn' | 'fname' | 'dept' | 'dm' | 'ht'>;

interface GroupedPersonHistory {
  hn: number;
  fname: string;
  dept: string | null;
  dm: string | null;
  ht: string | null;
  records: TblFollow[];
}

const CHART_PALETTE = [
  '#1b6b4a',
  '#0369a1',
  '#be185d',
  '#2e8b63',
  '#b45309',
  '#4f46e5',
  '#0f766e',
  '#9333ea',
];

function formatLocalDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function FollowUpSummaryReport() {
  const [rows, setRows] = useState<TblFollow[]>([]);
  const [targetPatients, setTargetPatients] = useState<TargetPat[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [ncdFilter, setNcdFilter] = useState<NcdFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<FollowStatusFilter>('all');
  const [historySearch, setHistorySearch] = useState<string>('');
  const [expandedHns, setExpandedHns] = useState<Set<number>>(new Set());

  const fetchFollowData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      // 0. Fetch discharged HNs (tblpat.status = "จำหน่าย") so they are excluded everywhere
      const dischargedSet = new Set<string>();
      let disOffset = 0;
      while (true) {
        const { data: disData, error: disErr } = await supabase
          .from('tblpat')
          .select('hn')
          .eq('status', 'จำหน่าย')
          .range(disOffset, disOffset + 999);
        if (disErr) break;
        const disChunk = (disData || []) as Array<{ hn: number | string }>;
        for (const d of disChunk) {
          dischargedSet.add(String(d.hn).trim());
        }
        if (disChunk.length < 1000) break;
        disOffset += 1000;
      }

      // 1. Fetch tblfollow records within date range
      const collected: TblFollow[] = [];
      let offset = 0;
      const pageSize = 1000;

      while (true) {
        let query = supabase
          .from('tblfollow')
          .select('*')
          .order('followdate', { ascending: false })
          .order('idfollow', { ascending: false })
          .range(offset, offset + pageSize - 1);

        if (startDate) {
          query = query.gte('followdate', startDate);
        }
        if (endDate) {
          query = query.lte('followdate', endDate);
        }

        const { data, error } = await query;
        if (error) {
          setErrorMsg(parseSupabaseError(error).message);
          setRows([]);
          setLoading(false);
          return;
        }

        const chunk = (data || []) as Array<Record<string, unknown>>;
        for (const r of chunk) {
          collected.push({
            idfollow: String(r.idfollow ?? ''),
            hn: (r.hn as number | string) ?? '',
            fname: (r.fname as string | null) ?? null,
            followplace: (r.followplace as string | null) ?? null,
            followresult: (r.followresult as string | null) ?? null,
            ect: (r.ect as string | null) ?? null,
            followdate: (r.followdate as string | null) ?? null,
            ncd: (r.ncd as string | null) ?? (r['ืncd'] as string | null) ?? null,
          });
        }

        if (chunk.length < pageSize) break;
        offset += pageSize;
      }

      // 2. Fetch all target tblpat records where dm="y" or ht="y" (excluding status="จำหน่าย")
      const patList: TargetPat[] = [];
      let patOffset = 0;
      const patPageSize = 1000;

      while (true) {
        const { data: patData, error: patError } = await supabase
          .from('tblpat')
          .select('*')
          .or('dm.ilike.y,ht.ilike.y')
          .order('hn', { ascending: true })
          .range(patOffset, patOffset + patPageSize - 1);

        if (patError) {
          setErrorMsg(parseSupabaseError(patError).message);
          setRows([]);
          setTargetPatients([]);
          setLoading(false);
          return;
        }

        const patChunk = (patData || []) as Array<TargetPat & { status?: string | null }>;
        for (const p of patChunk) {
          if ((p.status || '').trim() === 'จำหน่าย') {
            dischargedSet.add(String(p.hn).trim());
            continue;
          }
          patList.push({
            hn: p.hn,
            fname: p.fname,
            dept: p.dept,
            dm: p.dm,
            ht: p.ht,
          });
        }
        if (patChunk.length < patPageSize) break;
        patOffset += patPageSize;
      }

      const activeFollowRows = collected.filter(
        (r) => !dischargedSet.has(String(r.hn).trim())
      );

      setRows(activeFollowRows);
      setTargetPatients(patList);
    } catch (err) {
      setErrorMsg(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    fetchFollowData();
  }, [fetchFollowData]);

  const applyPresetRange = (preset: 'today' | 'week' | 'month' | 'all') => {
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
    // month
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    setStartDate(formatLocalDate(firstOfMonth));
    setEndDate(todayStr);
  };

  const ncdFilteredRows = useMemo(() => {
    if (ncdFilter === 'ALL') return rows;
    return rows.filter((r) => (r.ncd || '').trim().toLowerCase() === ncdFilter);
  }, [rows, ncdFilter]);

  const conditionPatients = useMemo(() => {
    return targetPatients.filter((p) => {
      const hasDm = (p.dm || '').trim().toLowerCase() === 'y';
      const hasHt = (p.ht || '').trim().toLowerCase() === 'y';
      if (ncdFilter === 'dm') return hasDm;
      if (ncdFilter === 'ht') return hasHt;
      return hasDm || hasHt;
    });
  }, [targetPatients, ncdFilter]);

  const allConditionPersonRows = useMemo<GroupedPersonHistory[]>(() => {
    const recordsByHn = new Map<number, TblFollow[]>();
    for (const r of ncdFilteredRows) {
      const hnNum = Number(r.hn);
      if (!Number.isFinite(hnNum)) continue;
      const existing = recordsByHn.get(hnNum);
      if (existing) {
        existing.push(r);
      } else {
        recordsByHn.set(hnNum, [r]);
      }
    }

    return conditionPatients
      .map((p) => ({
        hn: p.hn,
        fname: p.fname,
        dept: p.dept,
        dm: p.dm,
        ht: p.ht,
        records: recordsByHn.get(Number(p.hn)) || [],
      }))
      .sort((a, b) => {
        if (b.records.length !== a.records.length) {
          return b.records.length - a.records.length;
        }
        return a.hn - b.hn;
      });
  }, [conditionPatients, ncdFilteredRows]);

  const followedPersonCount = useMemo(
    () => allConditionPersonRows.filter((p) => p.records.length > 0).length,
    [allConditionPersonRows]
  );

  const unfollowedPersonCount = useMemo(
    () => allConditionPersonRows.filter((p) => p.records.length === 0).length,
    [allConditionPersonRows]
  );

  const groupedHistoryRows = useMemo<GroupedPersonHistory[]>(() => {
    const q = historySearch.trim().toLowerCase();
    return allConditionPersonRows.filter((person) => {
      if (statusFilter === 'followed' && person.records.length === 0) return false;
      if (statusFilter === 'unfollowed' && person.records.length > 0) return false;
      if (!q) return true;
      return (
        String(person.hn).includes(q) ||
        person.fname.toLowerCase().includes(q) ||
        (person.dept || '').toLowerCase().includes(q)
      );
    });
  }, [allConditionPersonRows, statusFilter, historySearch]);

  const toggleExpand = (hn: number) => {
    setExpandedHns((prev) => {
      const next = new Set(prev);
      if (next.has(hn)) next.delete(hn);
      else next.add(hn);
      return next;
    });
  };

  const toggleExpandAll = () => {
    const rowsWithHistory = groupedHistoryRows.filter((p) => p.records.length > 0);
    if (rowsWithHistory.length === 0) return;
    const allExpanded = rowsWithHistory.every((p) => expandedHns.has(p.hn));
    if (allExpanded) {
      setExpandedHns(new Set());
    } else {
      setExpandedHns(new Set(rowsWithHistory.map((p) => p.hn)));
    }
  };

  const buildSummary = useCallback(
    (getter: (r: TblFollow) => string | null): SummaryBucket[] => {
      const totalAll = ncdFilteredRows.length;
      const map = new Map<string, { total: number; dmCount: number; htCount: number }>();

      for (const r of ncdFilteredRows) {
        const key = (getter(r) || 'ไม่ระบุ').trim() || 'ไม่ระบุ';
        const existing = map.get(key) || { total: 0, dmCount: 0, htCount: 0 };
        existing.total += 1;
        const ncdVal = (r.ncd || '').trim().toLowerCase();
        if (ncdVal === 'dm') existing.dmCount += 1;
        else if (ncdVal === 'ht') existing.htCount += 1;
        map.set(key, existing);
      }

      return Array.from(map.entries())
        .map(([label, counts]) => ({
          label,
          total: counts.total,
          dmCount: counts.dmCount,
          htCount: counts.htCount,
          percent: totalAll > 0 ? (counts.total / totalAll) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total);
    },
    [ncdFilteredRows]
  );

  const followResultSummary = useMemo(
    () => buildSummary((r) => r.followresult),
    [buildSummary]
  );

  const followPlaceSummary = useMemo(
    () => buildSummary((r) => r.followplace),
    [buildSummary]
  );

  const dmTotal = useMemo(
    () => ncdFilteredRows.filter((r) => (r.ncd || '').trim().toLowerCase() === 'dm').length,
    [ncdFilteredRows]
  );

  const htTotal = useMemo(
    () => ncdFilteredRows.filter((r) => (r.ncd || '').trim().toLowerCase() === 'ht').length,
    [ncdFilteredRows]
  );

  const uniqueHnCount = useMemo(
    () => new Set(ncdFilteredRows.map((r) => String(r.hn))).size,
    [ncdFilteredRows]
  );

  const handleExportCsv = () => {
    const escape = (val: string | number | null | undefined) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;

    const header = 'hn,fname,dept,dm,ht,follow_status,follow_count\n';
    const body = groupedHistoryRows
      .map((p) =>
        [
          escape(p.hn),
          escape(p.fname),
          escape(p.dept || ''),
          escape((p.dm || '').trim().toLowerCase() === 'y' ? 'y' : ''),
          escape((p.ht || '').trim().toLowerCase() === 'y' ? 'y' : ''),
          escape(p.records.length > 0 ? 'ติดตามแล้ว' : 'ยังไม่ติดตาม'),
          p.records.length,
        ].join(',')
      )
      .join('\n');

    const blob = new Blob(['\uFEFF' + header + body], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `report_follow_${ncdFilter}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderSummaryCard = (
    cardTitle: string,
    icon: React.ReactNode,
    buckets: SummaryBucket[],
    columnLabel: string
  ) => {
    const maxVal = Math.max(1, ...buckets.map((b) => b.total));

    return (
      <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 bg-[#eef7f1] border-b border-[#d4e7db] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#145339] font-semibold">
            {icon}
            <span>{cardTitle}</span>
          </div>
          <span className="text-xs font-mono text-[#4e705f] tabular-nums">
            {buckets.length} กลุ่ม · {ncdFilteredRows.length.toLocaleString()} รายการ
          </span>
        </div>

        {/* Bar Chart Section */}
        <div className="p-5 border-b border-[#eaf3ed] space-y-3">
          {loading && ncdFilteredRows.length === 0 ? (
            <div className="space-y-3 animate-pulse">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="space-y-1.5">
                  <div className="h-3.5 bg-[#eaf4ee] rounded w-36" />
                  <div className="h-5 bg-[#eaf4ee] rounded w-full" />
                </div>
              ))}
            </div>
          ) : buckets.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#5b7f6d]">
              ไม่มีข้อมูลสำหรับแสดงกราฟในช่วงที่เลือก
            </div>
          ) : (
            <div className="space-y-3">
              {buckets.map((b, idx) => {
                const widthPct = Math.max(4, Math.round((b.total / maxVal) * 100));
                const barColor = CHART_PALETTE[idx % CHART_PALETTE.length];
                return (
                  <div key={b.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-medium text-[#163024] truncate">
                        {b.label}
                      </span>
                      <span className="font-mono text-[#2a503d] tabular-nums shrink-0">
                        {b.total.toLocaleString()} ครั้ง ({b.percent.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="w-full h-5 rounded-lg bg-[#f1f8f4] border border-[#e0efe6] overflow-hidden">
                      <div
                        className="h-full rounded-md transition-all duration-300"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Summary Table Section */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#f7fbf8] border-b border-[#e1efe6] text-xs font-semibold text-[#2a503d]">
                <th className="py-2.5 px-4">{columnLabel}</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">dm</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">ht</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">รวม (ครั้ง)</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">ร้อยละ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef5f0]">
              {buckets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 px-4 text-center text-xs text-[#5b7f6d]">
                    ไม่มีข้อมูลสรุป
                  </td>
                </tr>
              ) : (
                <>
                  {buckets.map((b, idx) => (
                    <tr key={b.label} className="hover:bg-[#f4faf6]">
                      <td className="py-2.5 px-4 font-medium text-[#163024] flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{
                            backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length],
                          }}
                        />
                        <span>{b.label}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#be185d] tabular-nums">
                        {b.dmCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#0369a1] tabular-nums">
                        {b.htCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#163024] tabular-nums">
                        {b.total.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-[#4e705f] tabular-nums">
                        {b.percent.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#f2f9f5] font-semibold text-[#145339]">
                    <td className="py-2.5 px-4">รวมทั้งหมด</td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                      {dmTotal.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                      {htTotal.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {ncdFilteredRows.length.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      100.0%
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <section className="space-y-5">
      {/* Filter Header */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">
              รายงานติดตามเบาหวานความดัน (tblfollow)
            </h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              สรุปข้อมูลผลติดตาม (followresult) และสถานที่รับยา (followplace) พร้อมประวัติการติดตามตามช่วงวันที่และกลุ่มโรค (ncd)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={groupedHistoryRows.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#1e4332] hover:bg-[#e3f2e8] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>ส่งออก CSV</span>
            </button>
            <button
              type="button"
              onClick={fetchFollowData}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรชรายงาน</span>
            </button>
          </div>
        </div>

        {/* Date Range + NCD Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1 items-end">
          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-[#355948] mb-1">
              ตั้งแต่วันที่ (followdate)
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

          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-[#355948] mb-1">
              ถึงวันที่ (followdate)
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

          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-[#355948] mb-1">
              กลุ่มโรค (ncd)
            </label>
            <div className="inline-flex w-full items-center gap-1 p-1 bg-[#eef7f1] rounded-xl border border-[#d4e7db]">
              <button
                type="button"
                onClick={() => setNcdFilter('ALL')}
                className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  ncdFilter === 'ALL'
                    ? 'bg-white text-[#145339] shadow-xs'
                    : 'text-[#4e705f] hover:text-[#163024]'
                }`}
              >
                ทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => setNcdFilter('dm')}
                className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  ncdFilter === 'dm'
                    ? 'bg-[#be185d] text-white shadow-xs'
                    : 'text-[#4e705f] hover:text-[#163024]'
                }`}
              >
                dm
              </button>
              <button
                type="button"
                onClick={() => setNcdFilter('ht')}
                className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  ncdFilter === 'ht'
                    ? 'bg-[#0369a1] text-white shadow-xs'
                    : 'text-[#4e705f] hover:text-[#163024]'
                }`}
              >
                ht
              </button>
            </div>
          </div>

          <div className="lg:col-span-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPresetRange('today')}
              className="px-2.5 py-2 text-xs font-medium rounded-lg border border-[#cde3d5] bg-[#f4faf6] text-[#244a38] hover:bg-[#e1f1e7]"
            >
              วันนี้
            </button>
            <button
              type="button"
              onClick={() => applyPresetRange('week')}
              className="px-2.5 py-2 text-xs font-medium rounded-lg border border-[#cde3d5] bg-[#f4faf6] text-[#244a38] hover:bg-[#e1f1e7]"
            >
              7 วัน
            </button>
            <button
              type="button"
              onClick={() => applyPresetRange('month')}
              className="px-2.5 py-2 text-xs font-medium rounded-lg border border-[#cde3d5] bg-[#f4faf6] text-[#244a38] hover:bg-[#e1f1e7]"
            >
              เดือนนี้
            </button>
            <button
              type="button"
              onClick={() => applyPresetRange('all')}
              className="px-2.5 py-2 text-xs font-medium rounded-lg border border-[#cde3d5] bg-white text-[#1b6b4a] hover:bg-[#f2f9f5]"
            >
              ทั้งหมด
            </button>
          </div>
        </div>

        {/* Clean Unboxed Report Metadata Summary */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#4e705f] pt-2 border-t border-[#ebf4ee]">
          <span>
            จำนวนการติดตามรวม:{' '}
            <strong className="font-mono text-[#163024] tabular-nums">
              {ncdFilteredRows.length.toLocaleString()}
            </strong>{' '}
            ครั้ง
          </span>
          <span aria-hidden="true">·</span>
          <span>
            กลุ่มเป้าหมาย ({ncdFilter === 'dm' ? 'dm = "y"' : ncdFilter === 'ht' ? 'ht = "y"' : 'dm = "y" / ht = "y"'}):{' '}
            <strong className="font-mono text-[#163024] tabular-nums">
              {allConditionPersonRows.length.toLocaleString()}
            </strong>{' '}
            คน
          </span>
          <span aria-hidden="true">·</span>
          <span>
            ติดตามแล้ว:{' '}
            <strong className="font-mono text-[#1b6b4a] tabular-nums">
              {followedPersonCount.toLocaleString()}
            </strong>{' '}
            คน
          </span>
          <span aria-hidden="true">·</span>
          <span>
            ยังไม่ติดตาม:{' '}
            <strong className="font-mono text-[#b45309] tabular-nums">
              {unfollowedPersonCount.toLocaleString()}
            </strong>{' '}
            คน
          </span>
          <span aria-hidden="true">·</span>
          <span>
            ใน tblfollow (HN ไม่ซ้ำ):{' '}
            <strong className="font-mono text-[#163024] tabular-nums">
              {uniqueHnCount.toLocaleString()}
            </strong>{' '}
            คน
          </span>
          <span aria-hidden="true">·</span>
          <span>
            เบาหวาน (dm):{' '}
            <strong className="font-mono text-[#be185d] tabular-nums">
              {dmTotal.toLocaleString()}
            </strong>{' '}
            ครั้ง
          </span>
          <span aria-hidden="true">·</span>
          <span>
            ความดัน (ht):{' '}
            <strong className="font-mono text-[#0369a1] tabular-nums">
              {htTotal.toLocaleString()}
            </strong>{' '}
            ครั้ง
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-[#fef2f2] border border-[#fecaca] rounded-2xl p-4 text-sm text-[#991b1b]">
          เกิดข้อผิดพลาดในการโหลดรายงาน: {errorMsg}
        </div>
      )}

      {/* Charts + Summary Tables (followresult & followplace) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {renderSummaryCard(
          'สรุปผลติดตาม (followresult)',
          <BarChart3 className="w-4 h-4" />,
          followResultSummary,
          'ผลติดตาม'
        )}
        {renderSummaryCard(
          'สรุปสถานที่รับยา (followplace)',
          <MapPin className="w-4 h-4" />,
          followPlaceSummary,
          'สถานที่รับยา'
        )}
      </div>

      {/* Grouped Follow-Up History Table (tblpat dm="y" / ht="y" left-joined with tblfollow) */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#e5f1ea] space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#1b6b4a]" />
                <h3 className="text-base font-semibold text-[#163024]">
                  ประวัติติดตามรายบุคคล ({groupedHistoryRows.length.toLocaleString()} คน)
                </h3>
              </div>
              <p className="text-xs text-[#4e705f] mt-0.5">
                ติดตามแล้ว{' '}
                <strong className="font-mono text-[#1b6b4a] tabular-nums">
                  {followedPersonCount.toLocaleString()}
                </strong>{' '}
                คน · ยังไม่ติดตาม{' '}
                <strong className="font-mono text-[#b45309] tabular-nums">
                  {unfollowedPersonCount.toLocaleString()}
                </strong>{' '}
                คน
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="ค้นหา hn, fname, dept..."
                  className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] placeholder:text-[#7a9989] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
                />
              </div>
              <button
                type="button"
                onClick={toggleExpandAll}
                disabled={groupedHistoryRows.every((p) => p.records.length === 0)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#1e4332] hover:bg-[#e3f2e8] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
              >
                <ChevronsUpDown className="w-4 h-4" />
                <span>ขยาย/ยุบทั้งหมด</span>
              </button>
            </div>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#eef7f1] rounded-xl border border-[#d4e7db]">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === 'all'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              ทั้งหมดที่เข้าเงื่อนไข ({allConditionPersonRows.length.toLocaleString()})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('followed')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === 'followed'
                  ? 'bg-white text-[#1b6b4a] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              ได้รับการติดตามแล้ว ({followedPersonCount.toLocaleString()})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('unfollowed')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === 'unfollowed'
                  ? 'bg-white text-[#b45309] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              ยังไม่ได้รับการติดตาม ({unfollowedPersonCount.toLocaleString()})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto lg:overflow-x-visible">
          <table className="w-full text-left border-collapse lg:table-fixed">
            <thead>
              <tr className="bg-[#eef7f1] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d]">
                <th className="py-2.5 px-2 w-8" />
                <th className="py-2.5 px-2.5 w-[78px] whitespace-nowrap">HN</th>
                <th className="py-2.5 px-2.5 lg:w-[22%] whitespace-nowrap">ชื่อ-นามสกุล</th>
                <th className="py-2.5 px-2.5 lg:w-[17%] whitespace-nowrap">แผนก</th>
                <th className="py-2.5 px-2 w-[72px] whitespace-nowrap">กลุ่มโรค</th>
                <th className="py-2.5 px-2.5 w-[112px] whitespace-nowrap">สถานะติดตาม</th>
                <th className="py-2.5 px-2.5 w-[96px] text-right whitespace-nowrap">จำนวนครั้ง</th>
                <th className="py-2.5 px-2.5 w-[124px] text-right whitespace-nowrap">ประวัติ</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-[#eaf3ed] text-sm transition-opacity duration-150 ${
                loading && groupedHistoryRows.length > 0 ? 'opacity-60' : ''
              }`}
            >
              {loading && groupedHistoryRows.length === 0 ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 8 }).map((__, col) => (
                      <td key={col} className="py-3 px-2.5">
                        <div className="h-4 bg-[#eaf4ee] rounded w-full max-w-[90px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : groupedHistoryRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-[#5b7f6d]">
                    ไม่พบรายชื่อบุคลากรตามเงื่อนไขกลุ่มโรค ({ncdFilter === 'dm' ? 'dm = "y"' : ncdFilter === 'ht' ? 'ht = "y"' : 'dm = "y" หรือ ht = "y"'}) ที่ค้นหา
                  </td>
                </tr>
              ) : (
                groupedHistoryRows.map((person) => {
                  const isExpanded = expandedHns.has(person.hn);
                  const hasRecords = person.records.length > 0;
                  const isDmPat = (person.dm || '').trim().toLowerCase() === 'y';
                  const isHtPat = (person.ht || '').trim().toLowerCase() === 'y';

                  return (
                    <React.Fragment key={person.hn}>
                      <tr
                        onClick={() => hasRecords && toggleExpand(person.hn)}
                        className={`transition-colors ${
                          hasRecords
                            ? 'cursor-pointer hover:bg-[#f4faf6]'
                            : 'hover:bg-[#fafdfb]'
                        } ${isExpanded ? 'bg-[#f1f9f4]' : ''}`}
                      >
                        <td className="py-2.5 px-2 text-[#4e705f]">
                          {hasRecords ? (
                            isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-[#1b6b4a]" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )
                          ) : null}
                        </td>
                        <td className="py-2.5 px-2.5 font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                          {person.hn}
                        </td>
                        <td
                          className="py-2.5 px-2.5 font-medium text-[#163024] max-w-[180px] lg:max-w-none truncate"
                          title={person.fname}
                        >
                          {person.fname}
                        </td>
                        <td
                          className="py-2.5 px-2.5 text-xs text-[#355948] max-w-[140px] lg:max-w-none truncate"
                          title={person.dept || '-'}
                        >
                          {person.dept || '-'}
                        </td>
                        <td className="py-2.5 px-2 font-mono text-xs whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            {isDmPat && (
                              <span className="font-semibold text-[#be185d]">dm</span>
                            )}
                            {isDmPat && isHtPat && (
                              <span className="text-[#8ba698]">/</span>
                            )}
                            {isHtPat && (
                              <span className="font-semibold text-[#0369a1]">ht</span>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 text-xs whitespace-nowrap">
                          {hasRecords ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[#15803d]">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>ติดตามแล้ว</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-[#b45309]">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>ยังไม่ติดตาม</span>
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-2.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                            hasRecords ? 'text-[#1b6b4a]' : 'text-[#8ba698]'
                          }`}
                        >
                          {person.records.length.toLocaleString()} ครั้ง
                        </td>
                        <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          {hasRecords ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(person.hn);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-[#c5dfd0] bg-white text-[#145339] hover:bg-[#e3f2e8] transition-colors"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>
                                {isExpanded
                                  ? 'ซ่อน'
                                  : `ดูประวัติ (${person.records.length})`}
                              </span>
                            </button>
                          ) : (
                            <span className="text-xs text-[#7a9989]">
                              ไม่มีประวัติ
                            </span>
                          )}
                        </td>
                      </tr>

                      {isExpanded && hasRecords && (
                        <tr className="bg-[#f7fbf9]">
                          <td colSpan={8} className="px-3 sm:px-5 py-3.5 border-t border-[#e1efe6]">
                            <div className="bg-white border border-[#d4e7db] rounded-xl overflow-hidden">
                              <div className="px-4 py-2.5 bg-[#eef7f1] border-b border-[#d4e7db] flex items-center justify-between gap-2 text-xs font-semibold text-[#2a503d]">
                                <span className="truncate">
                                  ประวัติการติดตามของ {person.fname} (HN: {person.hn}
                                  {person.dept ? ` · ${person.dept}` : ''})
                                </span>
                                <span className="font-mono tabular-nums shrink-0">
                                  {person.records.length.toLocaleString()} ครั้ง
                                </span>
                              </div>
                              <div className="overflow-x-auto lg:overflow-x-visible">
                                <table className="w-full text-left border-collapse text-xs lg:table-fixed">
                                  <thead>
                                    <tr className="border-b border-[#e5f1ea] text-[#4e705f] bg-[#fafdfb]">
                                      <th className="py-2 px-2.5 w-[120px] whitespace-nowrap">idfollow</th>
                                      <th className="py-2 px-2.5 w-[96px] whitespace-nowrap">วันที่ติดตาม</th>
                                      <th className="py-2 px-2 w-[56px] whitespace-nowrap">ncd</th>
                                      <th className="py-2 px-2.5 lg:w-[22%] whitespace-nowrap">สถานที่รับยา</th>
                                      <th className="py-2 px-2.5 lg:w-[24%] whitespace-nowrap">ผลติดตาม</th>
                                      <th className="py-2 px-2.5 whitespace-nowrap">รายละเอียดเพิ่มเติม</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[#eef5f0]">
                                    {person.records.map((rec) => (
                                      <tr key={rec.idfollow} className="hover:bg-[#f4faf6]">
                                        <td className="py-2 px-2.5 font-mono text-[#4e705f] tabular-nums whitespace-nowrap">
                                          {rec.idfollow}
                                        </td>
                                        <td className="py-2 px-2.5 font-mono text-[#163024] tabular-nums whitespace-nowrap">
                                          {rec.followdate || '-'}
                                        </td>
                                        <td
                                          className={`py-2 px-2 font-mono font-semibold whitespace-nowrap ${
                                            (rec.ncd || '').toLowerCase() === 'dm'
                                              ? 'text-[#be185d]'
                                              : (rec.ncd || '').toLowerCase() === 'ht'
                                                ? 'text-[#0369a1]'
                                                : 'text-[#4e705f]'
                                          }`}
                                        >
                                          {rec.ncd || '-'}
                                        </td>
                                        <td
                                          className="py-2 px-2.5 text-[#2a503d] truncate"
                                          title={rec.followplace || ''}
                                        >
                                          {rec.followplace || '-'}
                                        </td>
                                        <td
                                          className="py-2 px-2.5 text-[#163024] truncate"
                                          title={rec.followresult || ''}
                                        >
                                          {rec.followresult || '-'}
                                        </td>
                                        <td
                                          className="py-2 px-2.5 text-[#355948] truncate"
                                          title={rec.ect || ''}
                                        >
                                          {rec.ect || '-'}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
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
