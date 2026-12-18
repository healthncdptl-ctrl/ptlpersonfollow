import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  Download,
  RotateCcw,
  ShieldAlert,
  Printer,
  FileSpreadsheet,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase, parseSupabaseError } from '../lib/supabase';
import {
  formatFullName,
  getBmiCategoryBucket,
  interpretBloodPressure,
} from '../lib/bmiUtils';
import type { TblBmi } from '../types/database';

interface BmiSummaryReportProps {
  onOpenSqlSetup?: () => void;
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

function avgStats(values: Array<number | null | undefined>): {
  avg: number | null;
  n: number;
} {
  let sum = 0;
  let n = 0;
  for (const v of values) {
    if (v === null || v === undefined) continue;
    const num = Number(v);
    if (Number.isFinite(num)) {
      sum += num;
      n += 1;
    }
  }
  return { avg: n > 0 ? Number((sum / n).toFixed(2)) : null, n };
}

function countByLabel(items: string[]): Array<{ label: string; count: number; pct: number }> {
  const map = new Map<string, number>();
  for (const item of items) {
    const k = item.trim() || 'ไม่ระบุ';
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  const total = items.length || 1;
  return Array.from(map.entries())
    .map(([label, count]) => ({
      label,
      count,
      pct: Number(((count * 100) / total).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'th'));
}

function formatNum(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '-';
  return Number(val).toFixed(digits);
}

function formatSigned(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '-';
  const num = Number(val);
  return `${num > 0 ? '+' : ''}${num.toFixed(2)}`;
}

function compareHn(a: TblBmi, b: TblBmi): number {
  const aStr = String(a.hn ?? '').trim();
  const bStr = String(b.hn ?? '').trim();
  const aNum = Number(aStr);
  const bNum = Number(bStr);
  if (aStr !== '' && bStr !== '' && Number.isFinite(aNum) && Number.isFinite(bNum)) {
    return aNum - bNum;
  }
  return aStr.localeCompare(bStr, 'th');
}

function sortByDept(list: TblBmi[], direction: 'asc' | 'desc'): TblBmi[] {
  return [...list].sort((a, b) => {
    const aDept = (a.dept || '').trim();
    const bDept = (b.dept || '').trim();
    if (!aDept && bDept) return 1;
    if (aDept && !bDept) return -1;
    if (aDept !== bDept) {
      const cmp = aDept.localeCompare(bDept, 'th', {
        numeric: true,
        sensitivity: 'base',
      });
      return direction === 'asc' ? cmp : -cmp;
    }
    return compareHn(a, b);
  });
}

export function BmiSummaryReport({ onOpenSqlSetup }: BmiSummaryReportProps) {
  const [rows, setRows] = useState<TblBmi[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [teamFilter, setTeamFilter] = useState('ALL');
  const [positionFilter, setPositionFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const fetchRows = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      const { data, error } = await supabase
        .from('tblbmi')
        .select('*')
        .order('hn', { ascending: true });

      if (error) {
        const parsed = parseSupabaseError(error);
        if (parsed.isPermissionDenied || isMissingTableError(error)) {
          setPermissionError(parsed.message);
        } else {
          setGeneralError(parsed.message);
        }
        setRows([]);
      } else {
        setRows((data || []) as TblBmi[]);
      }
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  const filterOptions = useMemo(() => {
    const teams = new Set<string>();
    const positions = new Set<string>();
    const depts = new Set<string>();
    const statuses = new Set<string>();

    for (const r of rows) {
      const t = (r.team || '').trim();
      const p = (r.position || '').trim();
      const d = (r.dept || '').trim();
      const s = (r.status || '').trim() || 'ปกติ';
      if (t) teams.add(t);
      if (p) positions.add(p);
      if (d) depts.add(d);
      statuses.add(s);
    }

    return {
      teams: Array.from(teams).sort((a, b) => a.localeCompare(b, 'th')),
      positions: Array.from(positions).sort((a, b) => a.localeCompare(b, 'th')),
      depts: Array.from(depts).sort((a, b) => a.localeCompare(b, 'th')),
      statuses: Array.from(statuses).sort((a, b) => a.localeCompare(b, 'th')),
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (teamFilter !== 'ALL' && (r.team || '').trim() !== teamFilter) return false;
      if (positionFilter !== 'ALL' && (r.position || '').trim() !== positionFilter)
        return false;
      if (deptFilter !== 'ALL' && (r.dept || '').trim() !== deptFilter) return false;
      if (statusFilter !== 'ALL' && ((r.status || '').trim() || 'ปกติ') !== statusFilter)
        return false;
      return true;
    });
  }, [rows, teamFilter, positionFilter, deptFilter, statusFilter]);

  const sortedDeptAscRows = useMemo(
    () => sortByDept(filteredRows, 'asc'),
    [filteredRows]
  );

  const sortedDeptDescRows = useMemo(
    () => sortByDept(filteredRows, 'desc'),
    [filteredRows]
  );

  const summary = useMemo(() => {
    const total = filteredRows.length;

    const statusCounts = countByLabel(
      filteredRows.map((r) => (r.status || '').trim() || 'ปกติ')
    );
    const sexCounts = countByLabel(filteredRows.map((r) => r.sex || 'ไม่ระบุ'));
    const bmiCategories = countByLabel(
      filteredRows.map((r) => getBmiCategoryBucket(r))
    );
    const bpCategories = countByLabel(
      filteredRows.map((r) => {
        const raw = (r.rebp || '').trim();
        if (raw) return raw;
        return interpretBloodPressure(r.systolic, r.diastolic) || 'ไม่ระบุ';
      })
    );

    const dmPositive = filteredRows.filter((r) => {
      const v = (r.dm || '').trim().toLowerCase();
      return v === 'y' || v === 'yes' || v === 'ป่วย' || v === 'เป็น';
    }).length;
    const htPositive = filteredRows.filter((r) => {
      const v = (r.ht || '').trim().toLowerCase();
      return v === 'y' || v === 'yes' || v === 'ป่วย' || v === 'เป็น';
    }).length;

    const ageStat = avgStats(filteredRows.map((r) => r.age));
    const fbsStat = avgStats(filteredRows.map((r) => r.fbs));
    const sysStat = avgStats(filteredRows.map((r) => r.systolic));
    const diaStat = avgStats(filteredRows.map((r) => r.diastolic));

    const roundTimeline = [
      {
        label: 'ตั้งต้น (ธ.ค.)',
        weight: avgStats(filteredRows.map((r) => r.beforeweight)),
        bmi: avgStats(filteredRows.map((r) => r.beforebmi)),
      },
      {
        label: 'ติดตามครั้งที่ 1',
        weight: avgStats(filteredRows.map((r) => r.weight01)),
        bmi: avgStats(filteredRows.map((r) => r.bmi01)),
      },
      {
        label: 'ติดตามครั้งที่ 2',
        weight: avgStats(filteredRows.map((r) => r.weight02)),
        bmi: avgStats(filteredRows.map((r) => r.bmi02)),
      },
      {
        label: 'ติดตามครั้งที่ 3',
        weight: avgStats(filteredRows.map((r) => r.weight03)),
        bmi: avgStats(filteredRows.map((r) => r.bmi03)),
      },
      {
        label: 'ติดตามครั้งที่ 4',
        weight: avgStats(filteredRows.map((r) => r.weight04)),
        bmi: avgStats(filteredRows.map((r) => r.bmi04)),
      },
    ];

    const totalBevStat = avgStats(filteredRows.map((r) => r.totalbev));
    const perBevStat = avgStats(filteredRows.map((r) => r.perbev));
    const totalFiStat = avgStats(filteredRows.map((r) => r.totalfi));
    const perFiStat = avgStats(filteredRows.map((r) => r.perfi));

    const resultStStat = avgStats(filteredRows.map((r) => r.resultst));
    const resultFinishStat = avgStats(filteredRows.map((r) => r.resultfinish));

    let lostRound1 = 0;
    let sameRound1 = 0;
    let gainedRound1 = 0;
    let lostFinal = 0;
    let sameFinal = 0;
    let gainedFinal = 0;

    for (const r of filteredRows) {
      if (r.resultst !== null && r.resultst !== undefined && Number.isFinite(Number(r.resultst))) {
        const d = Number(r.resultst);
        if (d < 0) lostRound1 += 1;
        else if (d === 0) sameRound1 += 1;
        else gainedRound1 += 1;
      }
      if (
        r.resultfinish !== null &&
        r.resultfinish !== undefined &&
        Number.isFinite(Number(r.resultfinish))
      ) {
        const d = Number(r.resultfinish);
        if (d < 0) lostFinal += 1;
        else if (d === 0) sameFinal += 1;
        else gainedFinal += 1;
      }
    }

    return {
      total,
      statusCounts,
      sexCounts,
      bmiCategories,
      bpCategories,
      dmPositive,
      htPositive,
      ageStat,
      fbsStat,
      sysStat,
      diaStat,
      roundTimeline,
      totalBevStat,
      perBevStat,
      totalFiStat,
      perFiStat,
      resultStStat,
      resultFinishStat,
      lostRound1,
      sameRound1,
      gainedRound1,
      lostFinal,
      sameFinal,
      gainedFinal,
    };
  }, [filteredRows]);

  const handleResetFilters = () => {
    setTeamFilter('ALL');
    setPositionFilter('ALL');
    setDeptFilter('ALL');
    setStatusFilter('ALL');
  };

  const handleExportCsv = () => {
    const header =
      '\uFEFFHN,ชื่อ-นามสกุล,ตำแหน่ง,หน่วยงาน,ทีม,เพศ,อายุ,น้ำหนัก ธค.,BMI ธค.,น้ำหนัก(1),BMI(1),น้ำหนัก(2),BMI(2),น้ำหนัก(3),BMI(3),น้ำหนัก(4),BMI(4),คะแนนรอบแรก,ร้อยละรอบแรก,คะแนนรอบสุดท้าย,ร้อยละรอบสุดท้าย,สรุปผลรอบแรก,สรุปผลรอบสุดท้าย,แปลผลBMI,แปลผลความดัน,สถานะ\n';
    const body = sortedDeptAscRows
      .map((r) => {
        const cols = [
          r.hn,
          formatFullName(r),
          r.position || '',
          r.dept || '',
          r.team || '',
          r.sex || '',
          r.age ?? '',
          r.beforeweight ?? '',
          r.beforebmi ?? '',
          r.weight01 ?? '',
          r.bmi01 ?? '',
          r.weight02 ?? '',
          r.bmi02 ?? '',
          r.weight03 ?? '',
          r.bmi03 ?? '',
          r.weight04 ?? '',
          r.bmi04 ?? '',
          r.totalbev ?? '',
          r.perbev ?? '',
          r.totalfi ?? '',
          r.perfi ?? '',
          r.resultst ?? '',
          r.resultfinish ?? '',
          r.rebmi || '',
          r.rebp || '',
          r.status || 'ปกติ',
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
    a.download = `bmi_summary_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    const excelRows = sortedDeptAscRows.map((r) => ({
      HN: r.hn,
      'ชื่อ-นามสกุล': formatFullName(r),
      ตำแหน่ง: r.position || '',
      หน่วยงาน: r.dept || '',
      ทีม: r.team || '',
      เพศ: r.sex || '',
      อายุ: r.age ?? '',
      'น้ำหนัก ธ.ค.': r.beforeweight ?? '',
      'BMI ธ.ค.': r.beforebmi ?? '',
      'น้ำหนัก(1)': r.weight01 ?? '',
      'BMI(1)': r.bmi01 ?? '',
      'น้ำหนัก(2)': r.weight02 ?? '',
      'BMI(2)': r.bmi02 ?? '',
      'น้ำหนัก(3)': r.weight03 ?? '',
      'BMI(3)': r.bmi03 ?? '',
      'น้ำหนัก(4)': r.weight04 ?? '',
      'BMI(4)': r.bmi04 ?? '',
      คะแนนรอบแรก: r.totalbev ?? '',
      ร้อยละรอบแรก: r.perbev ?? '',
      คะแนนรอบสุดท้าย: r.totalfi ?? '',
      ร้อยละรอบสุดท้าย: r.perfi ?? '',
      สรุปผลรอบแรก: r.resultst ?? '',
      สรุปผลรอบสุดท้าย: r.resultfinish ?? '',
      'แปลผล BMI': r.rebmi || '',
      แปลผลความดัน: r.rebp || '',
      สถานะ: r.status || 'ปกติ',
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelRows);
    ws['!cols'] = [
      { wch: 10 }, // HN
      { wch: 24 }, // ชื่อ-นามสกุล
      { wch: 20 }, // ตำแหน่ง
      { wch: 22 }, // หน่วยงาน
      { wch: 14 }, // ทีม
      { wch: 8 },  // เพศ
      { wch: 8 },  // อายุ
      { wch: 12 }, // น้ำหนัก ธ.ค.
      { wch: 10 }, // BMI ธ.ค.
      { wch: 11 }, // น้ำหนัก(1)
      { wch: 10 }, // BMI(1)
      { wch: 11 }, // น้ำหนัก(2)
      { wch: 10 }, // BMI(2)
      { wch: 11 }, // น้ำหนัก(3)
      { wch: 10 }, // BMI(3)
      { wch: 11 }, // น้ำหนัก(4)
      { wch: 10 }, // BMI(4)
      { wch: 12 }, // คะแนนรอบแรก
      { wch: 12 }, // ร้อยละรอบแรก
      { wch: 14 }, // คะแนนรอบสุดท้าย
      { wch: 14 }, // ร้อยละรอบสุดท้าย
      { wch: 12 }, // สรุปผลรอบแรก
      { wch: 14 }, // สรุปผลรอบสุดท้าย
      { wch: 20 }, // แปลผล BMI
      { wch: 20 }, // แปลผลความดัน
      { wch: 12 }, // สถานะ
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'รายบุคคลตามตัวกรอง');
    XLSX.writeFile(wb, 'bmi_individual_report.xlsx');
  };

  const handlePrintPortraitA4 = () => {
    window.print();
  };

  return (
    <section className="space-y-5 print:space-y-0">
      {/* Header & Multi-Filter Controls */}
      <div className="bg-white border border-[#f3c4da] rounded-2xl p-4 sm:p-5 space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#831843]">
              รายงานผลติดตามBMI (สรุปผลตามประเภทข้อมูล)
            </h2>
            <p className="text-sm text-[#9d174d] mt-0.5">
              กรองตามทีม ตำแหน่ง หน่วยงาน และสถานะ เพื่อสรุปผลตามประเภทข้อมูล น้ำหนัก BMI พฤติกรรม และความเสี่ยง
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
              onClick={handlePrintPortraitA4}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fdf2f7] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์รายบุคคล (A4 แนวตั้ง)</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] hover:bg-[#fce7f3] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>ส่งออก CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] hover:bg-[#fce7f3] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>ส่งออก .xlsx</span>
            </button>
            <button
              type="button"
              onClick={fetchRows}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#831843] mb-1">
              ทีม (team)
            </label>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">ทุกทีม ({filterOptions.teams.length})</option>
              {filterOptions.teams.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#831843] mb-1">
              ตำแหน่ง (position)
            </label>
            <select
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">ทุกตำแหน่ง ({filterOptions.positions.length})</option>
              {filterOptions.positions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#831843] mb-1">
              หน่วยงาน (dept)
            </label>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">ทุกหน่วยงาน ({filterOptions.depts.length})</option>
              {filterOptions.depts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#831843] mb-1">
              สถานะ (status)
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">ทุกสถานะ ({filterOptions.statuses.length})</option>
              {filterOptions.statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {permissionError && (
        <div className="bg-[#fef9ec] border border-[#ebd29a] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 print:hidden">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#78350f]">
                ยังไม่ได้เปิดสิทธิ์เข้าถึงตาราง tblbmi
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
          เกิดข้อผิดพลาด: {generalError}
        </div>
      )}

      {/* Summary Category Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 print:hidden">
        {/* Category 1: ข้อมูลทั่วไป & สถานะ */}
        <div className="bg-white border border-[#f3c4da] rounded-2xl p-4 space-y-3">
          <div className="text-xs font-semibold text-[#9d174d]">
            1. ข้อมูลทั่วไปและสถานะ
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono text-[#831843] tabular-nums">
              {summary.total.toLocaleString()} คน
            </span>
            <span className="text-xs text-[#6b7280] tabular-nums">
              อายุเฉลี่ย {formatNum(summary.ageStat.avg, 1)} ปี
            </span>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-[#fbe8f2] text-xs">
            {summary.statusCounts.map((st) => (
              <div key={st.label} className="flex items-center justify-between">
                <span className="text-[#374151]">{st.label}</span>
                <span className="font-mono text-[#831843] tabular-nums">
                  {st.count.toLocaleString()} ({st.pct}%)
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between pt-1 border-t border-[#fbe8f2]">
              <span className="text-[#374151]">เพศ (แยกกลุ่ม)</span>
              <span className="font-mono text-[#4b5563] tabular-nums">
                {summary.sexCounts.map((s) => `${s.label} ${s.count}`).join(' / ') || '-'}
              </span>
            </div>
          </div>
        </div>

        {/* Category 2: กลุ่มโรคเรื้อรัง & ความดัน/FBS */}
        <div className="bg-white border border-[#f3c4da] rounded-2xl p-4 space-y-3">
          <div className="text-xs font-semibold text-[#9d174d]">
            2. ความดันโลหิต FBS และโรคประจำตัว
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[#fdf2f7]">
              <div className="text-[#9d174d]">เบาหวาน (DM)</div>
              <div className="text-base font-bold font-mono text-[#831843] tabular-nums mt-0.5">
                {summary.dmPositive.toLocaleString()} คน
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#fdf2f7]">
              <div className="text-[#9d174d]">ความดันสูง (HT)</div>
              <div className="text-base font-bold font-mono text-[#831843] tabular-nums mt-0.5">
                {summary.htPositive.toLocaleString()} คน
              </div>
            </div>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-[#fbe8f2] text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#374151]">ค่าเฉลี่ย BP (SBP / DBP)</span>
              <span className="font-mono font-medium text-[#831843] tabular-nums">
                {formatNum(summary.sysStat.avg, 0)} / {formatNum(summary.diaStat.avg, 0)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#374151]">ค่าเฉลี่ย FBS</span>
              <span className="font-mono font-medium text-[#831843] tabular-nums">
                {formatNum(summary.fbsStat.avg, 1)} mg/dL
              </span>
            </div>
          </div>
        </div>

        {/* Category 3: สรุปผลน้ำหนักรอบแรก & รอบสุดท้าย */}
        <div className="bg-white border border-[#f3c4da] rounded-2xl p-4 space-y-3">
          <div className="text-xs font-semibold text-[#9d174d]">
            3. สรุปผลเปลี่ยนแปลงน้ำหนัก (เทียบ ธ.ค.)
          </div>
          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[#fdf2f7] space-y-1">
              <div className="flex items-center justify-between font-medium text-[#831843]">
                <span>สรุปผลรอบแรก (ครั้งที่ 2 - ธ.ค.)</span>
                <span className="font-mono tabular-nums">
                  เฉลี่ย {formatSigned(summary.resultStStat.avg)} กก.
                </span>
              </div>
              <div className="text-[#4b5563] font-mono tabular-nums">
                ลด {summary.lostRound1} · คงที่ {summary.sameRound1} · เพิ่ม {summary.gainedRound1}
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[#fce7f3] space-y-1">
              <div className="flex items-center justify-between font-medium text-[#831843]">
                <span>สรุปผลรอบสุดท้าย (ครั้งที่ 4 - ธ.ค.)</span>
                <span className="font-mono tabular-nums">
                  เฉลี่ย {formatSigned(summary.resultFinishStat.avg)} กก.
                </span>
              </div>
              <div className="text-[#4b5563] font-mono tabular-nums">
                ลด {summary.lostFinal} · คงที่ {summary.sameFinal} · เพิ่ม {summary.gainedFinal}
              </div>
            </div>
          </div>
        </div>

        {/* Category 4: สรุปพฤติกรรมสุขภาพ */}
        <div className="bg-white border border-[#f3c4da] rounded-2xl p-4 space-y-3">
          <div className="text-xs font-semibold text-[#9d174d]">
            4. คะแนนพฤติกรรมสุขภาพ (รอบแรก vs รอบสุดท้าย)
          </div>
          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[#fdf2f7] flex items-center justify-between">
              <div>
                <div className="text-[#9d174d]">คะแนนรอบแรก (เต็ม 35)</div>
                <div className="text-base font-bold font-mono text-[#831843] tabular-nums">
                  {formatNum(summary.totalBevStat.avg)} คะแนน
                </div>
              </div>
              <div className="text-right">
                <div className="text-[#9d174d]">ร้อยละรอบแรก</div>
                <div className="text-base font-bold font-mono text-[#be185d] tabular-nums">
                  {formatNum(summary.perBevStat.avg)}%
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[#fce7f3] flex items-center justify-between">
              <div>
                <div className="text-[#9d174d]">คะแนนรอบสุดท้าย (เต็ม 35)</div>
                <div className="text-base font-bold font-mono text-[#831843] tabular-nums">
                  {formatNum(summary.totalFiStat.avg)} คะแนน
                </div>
              </div>
              <div className="text-right">
                <div className="text-[#9d174d]">ร้อยละรอบสุดท้าย</div>
                <div className="text-base font-bold font-mono text-[#be185d] tabular-nums">
                  {formatNum(summary.perFiStat.avg)}%
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Category Breakdowns: BMI Categories, BP Categories & Timeline Averages */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 print:hidden">
        {/* BMI Category Table */}
        <div className="bg-white border border-[#f3c4da] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 bg-[#fce7f3] border-b border-[#f3c4da] text-sm font-semibold text-[#831843]">
            สรุปตามกลุ่มแปลผลดัชนีมวลกาย (BMI)
          </div>
          <div className="divide-y divide-[#fbe8f2] text-sm">
            {summary.bmiCategories.length === 0 ? (
              <div className="p-6 text-center text-[#9d174d]">ไม่มีข้อมูล</div>
            ) : (
              summary.bmiCategories.map((item) => (
                <div
                  key={item.label}
                  className="px-4 py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-[#1f2937] truncate">{item.label}</span>
                  <span className="font-mono text-xs font-semibold text-[#831843] tabular-nums whitespace-nowrap">
                    {item.count.toLocaleString()} คน ({item.pct}%)
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* BP Category Table */}
        <div className="bg-white border border-[#f3c4da] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 bg-[#fce7f3] border-b border-[#f3c4da] text-sm font-semibold text-[#831843]">
            สรุปตามกลุ่มแปลผลความดันโลหิต
          </div>
          <div className="divide-y divide-[#fbe8f2] text-sm">
            {summary.bpCategories.length === 0 ? (
              <div className="p-6 text-center text-[#9d174d]">ไม่มีข้อมูล</div>
            ) : (
              summary.bpCategories.map((item) => (
                <div
                  key={item.label}
                  className="px-4 py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-[#1f2937] truncate">{item.label}</span>
                  <span className="font-mono text-xs font-semibold text-[#831843] tabular-nums whitespace-nowrap">
                    {item.count.toLocaleString()} คน ({item.pct}%)
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Weight & BMI Progression Across Rounds */}
        <div className="bg-white border border-[#f3c4da] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 bg-[#fce7f3] border-b border-[#f3c4da] text-sm font-semibold text-[#831843]">
            ค่าเฉลี่ยน้ำหนักและ BMI รายครั้ง
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#fdf2f7] border-b border-[#f3c4da] text-[#9d174d]">
                <th className="py-2.5 px-3">รอบติดตาม</th>
                <th className="py-2.5 px-3 text-right">จำนวน (คน)</th>
                <th className="py-2.5 px-3 text-right">นน. เฉลี่ย</th>
                <th className="py-2.5 px-3 text-right">BMI เฉลี่ย</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#fbe8f2]">
              {summary.roundTimeline.map((item) => (
                <tr key={item.label}>
                  <td className="py-2.5 px-3 font-medium text-[#1f2937]">
                    {item.label}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#4b5563] tabular-nums">
                    {item.weight.n.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#831843] tabular-nums">
                    {formatNum(item.weight.avg)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#be185d] font-semibold tabular-nums">
                    {formatNum(item.bmi.avg)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Cohort Table (A4 Portrait Printable) */}
      <div className="bg-white border border-[#f3c4da] rounded-2xl overflow-hidden print:border-0 print:rounded-none print:overflow-visible">
        {/* Print-only A4 Portrait Header */}
        <div className="hidden print:block pb-2.5 mb-2.5 border-b border-[#d1d5db]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-[15px] font-bold text-[#831843]">
                รายงานผลการติดตาม — รายละเอียดข้อมูลรายบุคคลตามตัวกรอง
              </h1>
              <p className="text-[11px] text-[#374151] mt-0.5">
                ทีม: <span className="font-semibold">{teamFilter === 'ALL' ? 'ทุกทีม' : teamFilter}</span>
                {' · '}ตำแหน่ง: <span className="font-semibold">{positionFilter === 'ALL' ? 'ทุกตำแหน่ง' : positionFilter}</span>
                {' · '}หน่วยงาน: <span className="font-semibold">{deptFilter === 'ALL' ? 'ทุกหน่วยงาน' : deptFilter}</span>
                {' · '}สถานะ: <span className="font-semibold">{statusFilter === 'ALL' ? 'ทุกสถานะ' : statusFilter}</span>
                {' · '}เรียงตามหน่วยงาน: <span className="font-semibold">มากไปน้อย</span>
              </p>
            </div>
            <div className="text-right text-[10.5px] text-[#4b5563] shrink-0">
              <div className="font-semibold text-[#831843] tabular-nums">
                จำนวนทั้งหมด {filteredRows.length.toLocaleString()} รายการ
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

        {/* Screen Header */}
        <div className="px-5 py-3.5 bg-[#fdf2f7] border-b border-[#f3c4da] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-sm font-semibold text-[#831843]">
              รายละเอียดข้อมูลรายบุคคลตามตัวกรอง
            </span>
            <span className="text-xs text-[#9d174d]">
              (เรียงตามหน่วยงานจากน้อยไปมาก)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-mono font-semibold text-[#be185d] tabular-nums">
              ทั้งหมด {filteredRows.length.toLocaleString()} รายการ
            </span>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fce7f3] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>ส่งออก .xlsx</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPortraitA4}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fce7f3] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์ (A4 แนวตั้ง)</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[520px] print:max-h-none print:overflow-visible">
          <table className="w-full text-left border-collapse lg:table-fixed print:table-fixed print:w-full print:text-[9.5px] print:leading-snug">
            <thead className="sticky top-0 z-10 print:static">
              <tr className="bg-[#fce7f3] border-b border-[#f3c4da] text-xs font-semibold text-[#831843] print:text-[9.5px] print:bg-[#fce7f3]">
                <th className="py-3 px-3 w-[84px] whitespace-nowrap print:w-[8%] print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  HN
                </th>
                <th className="py-3 px-3 w-[18%] whitespace-nowrap print:w-[17%] print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ชื่อ-นามสกุล
                </th>
                <th className="py-3 px-3 w-[14%] whitespace-nowrap print:w-[13%] print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  หน่วยงาน
                </th>
                <th className="py-3 px-3 w-[11%] whitespace-nowrap print:w-[11%] print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ตำแหน่ง
                </th>
                <th className="py-3 px-3 w-[9%] whitespace-nowrap print:w-[8%] print:px-1.5 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ทีม
                </th>
                <th className="py-3 px-3 w-[10%] text-right whitespace-nowrap print:w-[10%] print:px-1 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ธ.ค. (BMI)
                </th>
                <th className="py-3 px-3 w-[10%] text-right whitespace-nowrap print:w-[10%] print:px-1 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ครั้ง 2 (BMI)
                </th>
                <th className="py-3 px-3 w-[10%] text-right whitespace-nowrap print:w-[10%] print:px-1 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ครั้ง 4 (BMI)
                </th>
                <th className="py-3 px-3 w-[10%] text-right whitespace-nowrap print:w-[7%] print:px-1 print:py-1.5 print:border print:border-[#e5e7eb]">
                  ผลรอบท้าย
                </th>
                <th className="py-3 px-3 w-[76px] whitespace-nowrap print:w-[6%] print:px-1 print:py-1.5 print:border print:border-[#e5e7eb]">
                  สถานะ
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#fbe8f2] text-sm print:hidden">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 10 }).map((__, colIdx) => (
                      <td key={colIdx} className="py-3.5 px-3">
                        <div className="h-4 bg-[#fce7f3] rounded w-full" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : sortedDeptAscRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-4 text-center text-[#9d174d]">
                    ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                sortedDeptAscRows.map((row) => (
                  <tr key={String(row.hn)} className="hover:bg-[#fdf2f7]">
                    <td className="py-2.5 px-3 font-mono text-xs text-[#831843] tabular-nums whitespace-nowrap">
                      {row.hn}
                    </td>
                    <td
                      className="py-2.5 px-3 font-medium text-[#1f2937] truncate"
                      title={formatFullName(row)}
                    >
                      {formatFullName(row)}
                    </td>
                    <td
                      className="py-2.5 px-3 text-[#4b5563] truncate"
                      title={row.dept || ''}
                    >
                      {row.dept || '-'}
                    </td>
                    <td
                      className="py-2.5 px-3 text-[#4b5563] truncate"
                      title={row.position || ''}
                    >
                      {row.position || '-'}
                    </td>
                    <td
                      className="py-2.5 px-3 text-[#831843] truncate"
                      title={row.team || ''}
                    >
                      {row.team || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                      {row.beforeweight ?? '-'} ({row.beforebmi ?? '-'})
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                      {row.weight02 ?? '-'} ({row.bmi02 ?? '-'})
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                      {row.weight04 ?? '-'} ({row.bmi04 ?? '-'})
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span
                        className={
                          row.resultfinish != null && Number(row.resultfinish) < 0
                            ? 'text-[#be185d] font-semibold'
                            : 'text-[#374151]'
                        }
                      >
                        {formatSigned(row.resultfinish)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#9d174d] whitespace-nowrap">
                      {row.status || 'ปกติ'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tbody className="hidden print:table-row-group divide-y divide-[#fbe8f2] text-[9px]">
              {sortedDeptDescRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 px-4 text-center text-[#9d174d]">
                    ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                sortedDeptDescRows.map((row) => (
                  <tr key={`print-${String(row.hn)}`}>
                    <td className="font-mono text-[9px] text-[#831843] tabular-nums whitespace-nowrap px-1.5 py-1 align-top border border-[#e5e7eb]">
                      {row.hn}
                    </td>
                    <td className="font-medium text-[#1f2937] whitespace-normal break-words px-1.5 py-1 align-top border border-[#e5e7eb]">
                      {formatFullName(row)}
                    </td>
                    <td className="text-[#4b5563] whitespace-normal break-words px-1.5 py-1 align-top border border-[#e5e7eb]">
                      {row.dept || '-'}
                    </td>
                    <td className="text-[#4b5563] whitespace-normal break-words px-1.5 py-1 align-top border border-[#e5e7eb]">
                      {row.position || '-'}
                    </td>
                    <td className="text-[#831843] whitespace-normal break-words px-1.5 py-1 align-top border border-[#e5e7eb]">
                      {row.team || '-'}
                    </td>
                    <td className="text-right font-mono text-[8.5px] text-[#374151] tabular-nums whitespace-nowrap px-1 py-1 align-top border border-[#e5e7eb]">
                      {row.beforeweight ?? '-'} ({row.beforebmi ?? '-'})
                    </td>
                    <td className="text-right font-mono text-[8.5px] text-[#374151] tabular-nums whitespace-nowrap px-1 py-1 align-top border border-[#e5e7eb]">
                      {row.weight02 ?? '-'} ({row.bmi02 ?? '-'})
                    </td>
                    <td className="text-right font-mono text-[8.5px] text-[#374151] tabular-nums whitespace-nowrap px-1 py-1 align-top border border-[#e5e7eb]">
                      {row.weight04 ?? '-'} ({row.bmi04 ?? '-'})
                    </td>
                    <td className="text-right font-mono text-[8.5px] tabular-nums whitespace-nowrap px-1 py-1 align-top border border-[#e5e7eb]">
                      <span
                        className={
                          row.resultfinish != null && Number(row.resultfinish) < 0
                            ? 'text-[#be185d] font-semibold'
                            : 'text-[#374151]'
                        }
                      >
                        {formatSigned(row.resultfinish)}
                      </span>
                    </td>
                    <td className="text-[8.5px] text-[#9d174d] whitespace-normal px-1 py-1 align-top border border-[#e5e7eb]">
                      {row.status || 'ปกติ'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
