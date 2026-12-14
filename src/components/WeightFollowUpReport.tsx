import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Download,
  ShieldAlert,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import {
  FOLLOW_SUB_STAGES,
  type FollowSubStageKey,
  formatFullName,
  isStageCompleted,
} from '../lib/bmiUtils';
import type { TblBmi } from '../types/database';

interface WeightFollowUpReportProps {
  onOpenSqlSetup?: () => void;
}

type StageFilter = 'ALL_MISSING' | FollowSubStageKey;

function isMissingTableError(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    String(err.message || '').toLowerCase().includes('could not find the table')
  );
}

export function WeightFollowUpReport({ onOpenSqlSetup }: WeightFollowUpReportProps) {
  const [rows, setRows] = useState<TblBmi[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [selectedTeam, setSelectedTeam] = useState('ALL');
  const [stageFilter, setStageFilter] = useState<StageFilter>('round1');
  const [searchTerm, setSearchTerm] = useState('');

  const fetchRows = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      const { data, error } = await supabase
        .from('tblbmi')
        .select('*')
        .order('team', { ascending: true })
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

  const teamOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const t = (r.team || '').trim();
      if (t) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [rows]);

  const teamScopedRows = useMemo(() => {
    if (selectedTeam === 'ALL') return rows;
    return rows.filter((r) => (r.team || '').trim() === selectedTeam);
  }, [rows, selectedTeam]);

  const stageCounts = useMemo(() => {
    return FOLLOW_SUB_STAGES.map((stage) => {
      let followed = 0;
      let missing = 0;
      for (const r of teamScopedRows) {
        if (isStageCompleted(r, stage.key)) {
          followed += 1;
        } else {
          missing += 1;
        }
      }
      return {
        ...stage,
        followed,
        missing,
        total: teamScopedRows.length,
      };
    });
  }, [teamScopedRows]);

  const unfollowedRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return teamScopedRows
      .map((row) => {
        const missingStages = FOLLOW_SUB_STAGES.filter(
          (st) => !isStageCompleted(row, st.key)
        );
        return { row, missingStages };
      })
      .filter(({ row, missingStages }) => {
        if (stageFilter === 'ALL_MISSING') {
          if (missingStages.length === 0) return false;
        } else {
          if (!missingStages.some((st) => st.key === stageFilter)) return false;
        }

        if (!q) return true;
        const hay = [
          row.hn,
          row.title,
          row.fname,
          row.lname,
          row.dept,
          row.position,
          row.team,
          row.mobile,
        ]
          .map((v) => String(v ?? '').toLowerCase())
          .join(' ');
        return hay.includes(q);
      });
  }, [teamScopedRows, stageFilter, searchTerm]);

  const handleExportCsv = () => {
    const header =
      '\uFEFFHN,ชื่อ-นามสกุล,ตำแหน่ง,หน่วยงาน,ทีม,เบอร์ติดต่อ,สถานะ,หัวข้อย่อยที่ยังไม่ได้รับการติดตาม\n';
    const body = unfollowedRecords
      .map(({ row, missingStages }) => {
        const cols = [
          row.hn,
          formatFullName(row),
          row.position || '',
          row.dept || '',
          row.team || '',
          row.mobile || '',
          row.status || 'ปกติ',
          missingStages.map((s) => s.label).join(' / '),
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
    a.download = `unfollowed_weight_${selectedTeam === 'ALL' ? 'all_teams' : selectedTeam}_${stageFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeStageInfo = FOLLOW_SUB_STAGES.find((s) => s.key === stageFilter);

  return (
    <section className="space-y-5">
      {/* Header & Team Filter */}
      <div className="bg-white border border-[#f3c4da] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#831843]">
              รายงานผลติดตาม (รายชื่อที่ไม่ได้รับการติดตาม)
            </h2>
            <p className="text-sm text-[#9d174d] mt-0.5">
              เลือกทีมและหัวข้อย่อยการติดตามเพื่อตรวจสอบรายชื่อบุคลากรที่ยังไม่ได้รับการติดตามในแต่ละครั้ง
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={unfollowedRecords.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] hover:bg-[#fce7f3] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>ส่งออก CSV</span>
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#831843] mb-1">
              เลือกทีม (team)
            </label>
            <select
              value={selectedTeam}
              onChange={(e) => setSelectedTeam(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#831843] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
            >
              <option value="ALL">ทุกทีม ({rows.length.toLocaleString()} คน)</option>
              {teamOptions.map((t) => (
                <option key={t} value={t}>
                  ทีม: {t}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#831843] mb-1">
              ค้นหารายชื่อ
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#9d174d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหา HN, ชื่อ, นามสกุล, หน่วยงาน, ตำแหน่ง..."
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#eebcd3] bg-[#fdf2f7] text-[#1f2937] placeholder:text-[#b87b97] focus:outline-none focus:ring-2 focus:ring-[#db2777]/20 focus:border-[#be185d]"
              />
            </div>
          </div>
        </div>
      </div>

      {permissionError && (
        <div className="bg-[#fef9ec] border border-[#ebd29a] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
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
        <div className="bg-[#fef2f2] border border-[#fecaca] rounded-2xl p-4 text-sm text-[#991b1b]">
          เกิดข้อผิดพลาด: {generalError}
        </div>
      )}

      {/* Sub-section Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {stageCounts.map((st) => {
          const isActive = stageFilter === st.key;
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setStageFilter(st.key)}
              className={`text-left p-3.5 rounded-2xl border transition-colors ${
                isActive
                  ? 'bg-[#be185d] border-[#be185d] text-white'
                  : 'bg-white border-[#f3c4da] text-[#831843] hover:bg-[#fdf2f7]'
              }`}
            >
              <div className="text-xs font-semibold truncate">{st.label}</div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-xl font-bold font-mono tabular-nums">
                  {st.missing.toLocaleString()}
                </span>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    isActive ? 'text-[#fce7f3]' : 'text-[#9d174d]'
                  }`}
                >
                  ติดตามแล้ว {st.followed.toLocaleString()}
                </span>
              </div>
              <div
                className={`text-[11px] mt-1 truncate ${
                  isActive ? 'text-[#fbcfe8]' : 'text-[#6b7280]'
                }`}
              >
                ไม่ได้รับการติดตาม (คน)
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setStageFilter('ALL_MISSING')}
          className={`text-left p-3.5 rounded-2xl border transition-colors ${
            stageFilter === 'ALL_MISSING'
              ? 'bg-[#831843] border-[#831843] text-white'
              : 'bg-white border-[#f3c4da] text-[#831843] hover:bg-[#fdf2f7]'
          }`}
        >
          <div className="text-xs font-semibold truncate">รวมทุกหัวข้อย่อย</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold font-mono tabular-nums">
              {teamScopedRows
                .filter((r) => FOLLOW_SUB_STAGES.some((s) => !isStageCompleted(r, s.key)))
                .length.toLocaleString()}
            </span>
            <span
              className={`text-xs font-mono tabular-nums ${
                stageFilter === 'ALL_MISSING' ? 'text-[#fce7f3]' : 'text-[#9d174d]'
              }`}
            >
              / {teamScopedRows.length.toLocaleString()}
            </span>
          </div>
          <div
            className={`text-[11px] mt-1 truncate ${
              stageFilter === 'ALL_MISSING' ? 'text-[#fbcfe8]' : 'text-[#6b7280]'
            }`}
          >
            ยังขาดอย่างน้อย 1 ครั้ง
          </div>
        </button>
      </div>

      {/* Unfollowed Staff Table */}
      <div className="bg-white border border-[#f3c4da] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#fdf2f7] border-b border-[#f3c4da] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm text-[#831843]">
            <AlertCircle className="w-4 h-4 text-[#be185d] shrink-0" />
            <span className="font-semibold">
              รายชื่อที่ไม่ได้รับการติดตาม:{' '}
              {stageFilter === 'ALL_MISSING'
                ? 'หัวข้อย่อยใดหัวข้อย่อยหนึ่ง'
                : activeStageInfo?.label}
            </span>
            {activeStageInfo && (
              <span className="text-xs text-[#9d174d] hidden md:inline">
                ({activeStageInfo.description})
              </span>
            )}
          </div>
          <span className="text-xs font-mono font-semibold text-[#be185d] tabular-nums">
            พบ {unfollowedRecords.length.toLocaleString()} คน
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse lg:table-fixed">
            <thead>
              <tr className="bg-[#fce7f3] border-b border-[#f3c4da] text-xs font-semibold text-[#831843]">
                <th className="py-3 px-3 w-[56px] text-center">#</th>
                <th className="py-3 px-3 w-[88px] whitespace-nowrap">HN</th>
                <th className="py-3 px-3 w-[20%] whitespace-nowrap">ชื่อ-นามสกุล</th>
                <th className="py-3 px-3 w-[15%] whitespace-nowrap">ตำแหน่ง</th>
                <th className="py-3 px-3 w-[16%] whitespace-nowrap">หน่วยงาน</th>
                <th className="py-3 px-3 w-[11%] whitespace-nowrap">ทีม</th>
                <th className="py-3 px-3 w-[110px] whitespace-nowrap">เบอร์ติดต่อ</th>
                <th className="py-3 px-3 w-[76px] whitespace-nowrap">สถานะ</th>
                <th className="py-3 px-3 whitespace-nowrap">หัวข้อย่อยที่ยังไม่ได้รับการติดตาม</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#fbe8f2] text-sm">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 9 }).map((__, colIdx) => (
                      <td key={colIdx} className="py-3.5 px-3">
                        <div className="h-4 bg-[#fce7f3] rounded w-full" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : unfollowedRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center text-[#15803d]">
                    <div className="inline-flex items-center gap-2 font-medium">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>
                        {teamScopedRows.length === 0
                          ? 'ยังไม่มีข้อมูลในกลุ่มที่เลือก'
                          : 'ทุกคนในทีมที่เลือกได้รับการติดตามในหัวข้อย่อยนี้ครบถ้วนแล้ว'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                unfollowedRecords.map(({ row, missingStages }, idx) => (
                  <tr key={String(row.hn)} className="hover:bg-[#fdf2f7]">
                    <td className="py-2.5 px-3 text-center font-mono text-xs text-[#9d174d] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs font-medium text-[#831843] tabular-nums whitespace-nowrap">
                      {row.hn}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#1f2937] truncate" title={formatFullName(row)}>
                      {formatFullName(row)}
                    </td>
                    <td className="py-2.5 px-3 text-[#4b5563] truncate" title={row.position || ''}>
                      {row.position || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-[#4b5563] truncate" title={row.dept || ''}>
                      {row.dept || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-[#831843] truncate" title={row.team || ''}>
                      {row.team || '-'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-[#4b5563] tabular-nums whitespace-nowrap">
                      {row.mobile || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#9d174d] whitespace-nowrap">
                      {row.status || 'ปกติ'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#b91c1c]">
                      {missingStages.map((s) => s.label).join(' · ')}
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
