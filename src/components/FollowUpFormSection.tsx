import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  ShieldAlert,
  RotateCcw,
  Save,
  ChevronDown,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { confirmDeleteAlert, executeWithSavingAlert } from '../lib/alerts';
import type { TblFollow, TblFollowResult, TblPat } from '../types/database';

interface FollowUpFormSectionProps {
  conditionType: 'dm' | 'ht';
  onOpenSqlSetup: () => void;
}

const FOLLOW_PLACE_OPTIONS = ['โรงพยาบาลพัทลุง', 'โรงพยาบาลอื่น', 'คลินิก'] as const;

function generateIdFollow(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(now.getFullYear()).slice(-2)}${pad(now.getMonth() + 1)}${pad(
    now.getDate()
  )}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function getTodayDateString(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function FollowUpFormSection({
  conditionType,
  onOpenSqlSetup,
}: FollowUpFormSectionProps) {
  const isDm = conditionType === 'dm';
  const title = isDm ? 'ติดตามเบาหวาน' : 'ติดตามความดัน';
  const conditionText = isDm ? 'dm = "y"' : 'ht = "y"';

  // Pink theme for DM, Blue theme for HT
  const theme = isDm
    ? {
        formCard: 'bg-[#fdf2f7] border-[#f3c4da]',
        formHeader: 'bg-[#fce7f3] border-[#f3c4da] text-[#831843]',
        formSubtext: 'text-[#9d174d]',
        label: 'text-[#831843]',
        input:
          'border-[#eebcd3] bg-white text-[#1f2937] focus:ring-[#db2777]/20 focus:border-[#be185d]',
        readonlyInput: 'border-[#eebcd3] bg-[#fae8f1] text-[#831843]',
        primaryBtn: 'bg-[#be185d] hover:bg-[#9d174d] text-white',
        secondaryBtn:
          'border-[#eebcd3] bg-white text-[#831843] hover:bg-[#fce7f3]',
        dropdownHover: 'hover:bg-[#fce7f3] hover:text-[#831843]',
        tableHeader: 'bg-[#fce7f3] border-[#f3c4da] text-[#831843]',
        rowHover: 'hover:bg-[#fdf2f7]',
        segWrap: 'bg-[#fce7f3] border-[#f3c4da]',
        segActive: 'bg-white text-[#831843] shadow-xs',
        segIdle: 'text-[#9d174d] hover:text-[#831843]',
        editIconBtn: 'text-[#be185d] hover:bg-[#fce7f3]',
      }
    : {
        formCard: 'bg-[#f0f8ff] border-[#bae0fd]',
        formHeader: 'bg-[#e0f2fe] border-[#bae0fd] text-[#0c4a6e]',
        formSubtext: 'text-[#0369a1]',
        label: 'text-[#0c4a6e]',
        input:
          'border-[#b6dcfb] bg-white text-[#1f2937] focus:ring-[#0284c7]/20 focus:border-[#0369a1]',
        readonlyInput: 'border-[#b6dcfb] bg-[#e6f4fe] text-[#0c4a6e]',
        primaryBtn: 'bg-[#0369a1] hover:bg-[#075985] text-white',
        secondaryBtn:
          'border-[#b6dcfb] bg-white text-[#0c4a6e] hover:bg-[#e0f2fe]',
        dropdownHover: 'hover:bg-[#e0f2fe] hover:text-[#0c4a6e]',
        tableHeader: 'bg-[#e0f2fe] border-[#bae0fd] text-[#0c4a6e]',
        rowHover: 'hover:bg-[#f0f8ff]',
        segWrap: 'bg-[#e0f2fe] border-[#bae0fd]',
        segActive: 'bg-white text-[#0c4a6e] shadow-xs',
        segIdle: 'text-[#0369a1] hover:text-[#0c4a6e]',
        editIconBtn: 'text-[#0369a1] hover:bg-[#e0f2fe]',
      };

  const formCardRef = useRef<HTMLDivElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const ncdColumnKeyRef = useRef<'ncd' | 'ืncd'>('ncd');

  const [eligiblePatients, setEligiblePatients] = useState<
    Array<Pick<TblPat, 'hn' | 'fname' | 'dept'>>
  >([]);
  const [dischargedHns, setDischargedHns] = useState<Set<string>>(new Set());
  const [followResults, setFollowResults] = useState<TblFollowResult[]>([]);
  const [followRows, setFollowRows] = useState<TblFollow[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [idfollow, setIdfollow] = useState<string>(() => generateIdFollow());
  const [hn, setHn] = useState<string>('');
  const [fname, setFname] = useState<string>('');
  const [followplace, setFollowplace] = useState<string>(FOLLOW_PLACE_OPTIONS[0]);
  const [followresult, setFollowresult] = useState<string>('');
  const [ect, setEct] = useState<string>('');
  const [followdate, setFollowdate] = useState<string>(() => getTodayDateString());

  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'conditionOnly' | 'all'>('conditionOnly');

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const resetForm = useCallback(() => {
    setIsEditing(false);
    setIdfollow(generateIdFollow());
    setHn('');
    setFname('');
    setFollowplace(FOLLOW_PLACE_OPTIONS[0]);
    setFollowresult((prev) => prev || followResults[0]?.followresult || '');
    setEct('');
    setFollowdate(getTodayDateString());
  }, [followResults]);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      // 1. Load discharged HNs (tblpat.status = "จำหน่าย") so they are excluded everywhere
      const dischargedSet = new Set<string>();
      let disOffset = 0;
      while (true) {
        const { data: disData, error: disErr } = await supabase
          .from('tblpat')
          .select('hn')
          .eq('status', 'จำหน่าย')
          .range(disOffset, disOffset + 999);
        if (disErr) break; // Column may not exist yet or permission handled below
        const disChunk = (disData || []) as Array<{ hn: number | string }>;
        for (const d of disChunk) {
          dischargedSet.add(String(d.hn).trim());
        }
        if (disChunk.length < 1000) break;
        disOffset += 1000;
      }

      // 2. Load eligible tblpat patients (dm='y' or ht='y') excluding status="จำหน่าย"
      const patList: Array<Pick<TblPat, 'hn' | 'fname' | 'dept'>> = [];
      let offset = 0;
      const limit = 1000;
      while (true) {
        const { data: patData, error: patError } = await supabase
          .from('tblpat')
          .select('*')
          .ilike(conditionType, 'y')
          .order('fname', { ascending: true })
          .range(offset, offset + limit - 1);

        if (patError) {
          const parsed = parseSupabaseError(patError);
          if (parsed.isPermissionDenied) setPermissionError(parsed.message);
          else setGeneralError(parsed.message);
          setLoading(false);
          return;
        }
        const chunk = (patData || []) as Array<
          Pick<TblPat, 'hn' | 'fname' | 'dept'> & { status?: string | null }
        >;
        for (const p of chunk) {
          if ((p.status || '').trim() === 'จำหน่าย') {
            dischargedSet.add(String(p.hn).trim());
            continue;
          }
          patList.push({ hn: p.hn, fname: p.fname, dept: p.dept });
        }
        if (chunk.length < limit) break;
        offset += limit;
      }
      setDischargedHns(dischargedSet);
      setEligiblePatients(patList);

      // 2. Load tblfollowresult options and tblfollow records
      const [resResult, followRes] = await Promise.all([
        supabase
          .from('tblfollowresult')
          .select('followresult')
          .order('followresult', { ascending: true }),
        supabase
          .from('tblfollow')
          .select('*')
          .order('followdate', { ascending: false })
          .order('idfollow', { ascending: false })
          .limit(500),
      ]);

      if (resResult.error) {
        const parsed = parseSupabaseError(resResult.error);
        if (parsed.isPermissionDenied) {
          setPermissionError(parsed.message);
        } else {
          setGeneralError(parsed.message);
        }
      } else {
        const options = (resResult.data || []) as TblFollowResult[];
        setFollowResults(options);
        if (options.length > 0) {
          setFollowresult((prev) => prev || options[0].followresult);
        }
      }

      if (followRes.error) {
        const parsed = parseSupabaseError(followRes.error);
        if (parsed.isPermissionDenied) {
          setPermissionError(parsed.message);
        } else {
          setGeneralError(parsed.message);
        }
        setFollowRows([]);
      } else {
        const rawList = (followRes.data || []) as Array<Record<string, unknown>>;
        if (rawList.length > 0) {
          const sample = rawList[0];
          if ('ncd' in sample) {
            ncdColumnKeyRef.current = 'ncd';
          } else if ('ืncd' in sample) {
            ncdColumnKeyRef.current = 'ืncd';
          }
        }
        const normalized: TblFollow[] = rawList.map((r) => ({
          idfollow: String(r.idfollow ?? ''),
          hn: (r.hn as number | string) ?? '',
          fname: (r.fname as string | null) ?? null,
          followplace: (r.followplace as string | null) ?? null,
          followresult: (r.followresult as string | null) ?? null,
          ect: (r.ect as string | null) ?? null,
          followdate: (r.followdate as string | null) ?? null,
          ncd: (r.ncd as string | null) ?? (r['ืncd'] as string | null) ?? null,
        }));
        setFollowRows(normalized);
      }
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, [conditionType]);

  useEffect(() => {
    setIsEditing(false);
    setIdfollow(generateIdFollow());
    setHn('');
    setFname('');
    setFollowplace(FOLLOW_PLACE_OPTIONS[0]);
    setEct('');
    setFollowdate(getTodayDateString());
    fetchAllData();
  }, [fetchAllData]);

  const eligibleHnSet = useMemo(
    () => new Set(eligiblePatients.map((p) => Number(p.hn))),
    [eligiblePatients]
  );

  const matchingPatients = useMemo(() => {
    const q = fname.trim().toLowerCase();
    // If a patient is already selected (hn is populated) and fname matches them, show full list on dropdown open
    const selectedExact =
      hn.trim() !== '' &&
      eligiblePatients.some((p) => String(p.hn) === hn.trim() && p.fname === fname);
    if (!q || selectedExact) {
      return eligiblePatients.slice(0, 50);
    }
    return eligiblePatients
      .filter(
        (p) => p.fname.toLowerCase().includes(q) || String(p.hn).includes(q)
      )
      .slice(0, 50);
  }, [eligiblePatients, fname, hn]);

  const handleSelectPatient = (p: Pick<TblPat, 'hn' | 'fname' | 'dept'>) => {
    setHn(String(p.hn));
    setFname(p.fname);
    setPickerOpen(false);
  };

  const filteredTableRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return followRows.filter((r) => {
      if (dischargedHns.has(String(r.hn).trim())) {
        return false;
      }
      if (scopeFilter === 'conditionOnly') {
        if (r.ncd) {
          if (r.ncd.toLowerCase() !== conditionType) return false;
        } else if (eligiblePatients.length > 0) {
          if (!eligibleHnSet.has(Number(r.hn))) return false;
        }
      }
      if (!q) return true;
      return (
        r.idfollow.toLowerCase().includes(q) ||
        String(r.hn).toLowerCase().includes(q) ||
        (r.fname || '').toLowerCase().includes(q) ||
        (r.followplace || '').toLowerCase().includes(q) ||
        (r.followresult || '').toLowerCase().includes(q) ||
        (r.ect || '').toLowerCase().includes(q) ||
        (r.ncd || '').toLowerCase().includes(q) ||
        (r.followdate || '').toLowerCase().includes(q)
      );
    });
  }, [followRows, dischargedHns, scopeFilter, conditionType, eligiblePatients.length, eligibleHnSet, searchTerm]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hn.trim()) {
      await executeWithSavingAlert(
        async () => ({
          error: {
            message: 'กรุณาเลือก ชื่อ-นามสกุล จากรายการค้นหาเพื่อให้ระบบดึงรหัส HN อัตโนมัติ',
          },
        }),
        { errorTitle: 'ยังไม่ได้เลือกรายชื่อ' }
      );
      return;
    }
    const finalId = isEditing ? idfollow.trim() : idfollow.trim() || generateIdFollow();
    const hnNum = /^\d+$/.test(hn.trim()) ? Number(hn.trim()) : hn.trim();

    const baseFields = {
      idfollow: finalId,
      hn: hnNum,
      fname: fname.trim() || null,
      followplace: followplace.trim() || null,
      followresult: followresult.trim() || null,
      ect: ect.trim() || null,
      followdate: followdate.trim() || null,
    };

    const writeRecord = async (ncdColKey: 'ncd' | 'ืncd') => {
      const payload = { ...baseFields, [ncdColKey]: conditionType };
      if (!isEditing) {
        return await supabase.from('tblfollow').insert([payload]).select();
      }
      const { idfollow: _id, ...updates } = payload;
      return await supabase
        .from('tblfollow')
        .update(updates)
        .eq('idfollow', finalId)
        .select();
    };

    const res = await executeWithSavingAlert(
      async () => {
        const primaryKey = ncdColumnKeyRef.current;
        const firstAttempt = await writeRecord(primaryKey);
        if (firstAttempt.error) {
          const errCode = (firstAttempt.error as { code?: string }).code;
          const errMsg = (firstAttempt.error as { message?: string }).message || '';
          const missingCol = errCode === '42703' || errCode === 'PGRST204' || errMsg.includes('Could not find');
          if (missingCol) {
            const fallbackKey: 'ncd' | 'ืncd' = primaryKey === 'ncd' ? 'ืncd' : 'ncd';
            const retryAttempt = await writeRecord(fallbackKey);
            if (!retryAttempt.error) {
              ncdColumnKeyRef.current = fallbackKey;
            }
            return retryAttempt;
          }
        }
        return firstAttempt;
      },
      {
        loadingTitle: `กำลังบันทึกข้อมูล${title} (tblfollow)...`,
        successTitle: isEditing ? 'แก้ไขข้อมูลติดตามสำเร็จ' : 'บันทึกข้อมูลติดตามสำเร็จ',
        successText: `${baseFields.fname || baseFields.hn} · ${baseFields.followresult || '-'} (ncd: ${conditionType})`,
        errorTitle: 'บันทึกข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      resetForm();
      fetchAllData();
    } else if (res.isPermissionDenied) {
      setPermissionError(
        'ยังไม่ได้เปิดสิทธิ์เข้าถึงตาราง tblfollow หรือ Row Level Security (RLS)'
      );
    }
  };

  const handleEditRow = (row: TblFollow) => {
    setIsEditing(true);
    setIdfollow(row.idfollow);
    setHn(String(row.hn ?? ''));
    setFname(row.fname ?? '');
    setFollowplace(row.followplace || FOLLOW_PLACE_OPTIONS[0]);
    setFollowresult(row.followresult ?? '');
    setEct(row.ect ?? '');
    setFollowdate(row.followdate || getTodayDateString());
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDeleteRow = async (row: TblFollow) => {
    const confirmed = await confirmDeleteAlert(
      `${row.fname || row.hn} (${row.followdate || row.idfollow})`
    );
    if (!confirmed) return;

    const res = await executeWithSavingAlert(
      async () =>
        await supabase.from('tblfollow').delete().eq('idfollow', row.idfollow),
      {
        loadingTitle: 'กำลังลบข้อมูลติดตาม...',
        successTitle: 'ลบข้อมูลสำเร็จ',
        successText: `ลบรายการ ${row.idfollow} เรียบร้อยแล้ว`,
        errorTitle: 'ลบข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      if (isEditing && idfollow === row.idfollow) {
        resetForm();
      }
      fetchAllData();
    }
  };

  return (
    <section className="space-y-5">
      {/* Permission Alert */}
      {permissionError && (
        <div className="bg-[#fef9ec] border border-[#ebd29a] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-[#78350f]">
                ตาราง tblfollow หรือ tblfollowresult ยังไม่ได้เปิดสิทธิ์เข้าถึงและ RLS Policy
              </h3>
              <p className="text-sm text-[#92400e]">{permissionError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSqlSetup}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-[#b45309] text-white hover:bg-[#92400e] transition-colors whitespace-nowrap shrink-0"
            >
              เปิดดูคำสั่ง SQL & RLS
            </button>
            <button
              type="button"
              onClick={fetchAllData}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-[#e3c37f] bg-white text-[#78350f] hover:bg-[#fef3c7] transition-colors whitespace-nowrap shrink-0"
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

      {/* Colored Follow-Up Form (Pink for DM, Blue for HT) */}
      <div
        ref={formCardRef}
        className={`border rounded-2xl overflow-visible ${theme.formCard}`}
      >
        <div
          className={`px-5 py-4 border-b rounded-t-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${theme.formHeader}`}
        >
          <div>
            <h2 className="text-xl font-semibold">
              {title} — {isEditing ? 'แก้ไขรายการติดตาม' : 'บันทึกการติดตามใหม่'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetForm}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${theme.secondaryBtn}`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isEditing ? 'ยกเลิกแก้ไข / เพิ่มใหม่' : 'รีเฟรชรหัส idfollow'}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* idfollow */}
            <div className="md:col-span-3">
              <label className={`block text-xs font-semibold mb-1 ${theme.label}`}>
                รหัสติดตาม (idfollow)
              </label>
              <input
                type="text"
                readOnly
                value={idfollow}
                className={`w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border ${theme.readonlyInput}`}
              />
            </div>

            {/* fname searchable from tblpat */}
            <div className="md:col-span-5 relative" ref={pickerRef}>
              <label className={`block text-xs font-semibold mb-1 ${theme.label}`}>
                ชื่อ-นามสกุล ({conditionText}) <span className="text-[#b91c1c]">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={fname}
                  onFocus={() => setPickerOpen(true)}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setFname(nextVal);
                    const exact = eligiblePatients.find((p) => p.fname === nextVal);
                    setHn(exact ? String(exact.hn) : '');
                    setPickerOpen(true);
                  }}
                  placeholder={`พิมพ์ค้นหาชื่อ-นามสกุล หรือเลือกจากรายชื่อ ${conditionText}...`}
                  className={`w-full pl-3.5 pr-9 py-2.5 text-sm rounded-xl border focus:outline-none focus:ring-2 ${theme.input}`}
                />
                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  aria-label="แสดงรายชื่อจาก tblpat"
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded ${theme.label}`}
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>

              {pickerOpen && (
                <div className="absolute z-30 mt-1.5 w-full bg-white border border-[#d4e7db] rounded-xl shadow-lg max-h-64 overflow-y-auto">
                  {eligiblePatients.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-[#64748b]">
                      ไม่พบรายชื่อใน tblpat ที่มีเงื่อนไข {conditionText}
                    </div>
                  ) : matchingPatients.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-[#64748b]">
                      ไม่พบรายชื่อที่ตรงกับ "{fname}"
                    </div>
                  ) : (
                    matchingPatients.map((p) => (
                      <button
                        key={p.hn}
                        type="button"
                        onClick={() => handleSelectPatient(p)}
                        className={`w-full text-left px-3.5 py-2 text-sm flex items-center justify-between gap-3 border-b border-[#f1f5f9] last:border-b-0 transition-colors ${theme.dropdownHover}`}
                      >
                        <span className="font-medium text-[#163024] truncate">
                          {p.fname}
                        </span>
                        <span className="text-xs font-mono text-[#64748b] tabular-nums shrink-0">
                          HN: {p.hn}
                          {p.dept ? ` · ${p.dept}` : ''}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* hn (read-only, synced with selected fname) */}
            <div className="md:col-span-2">
              <label className={`block text-xs font-semibold mb-1 ${theme.label}`}>
                HN
              </label>
              <input
                type="text"
                readOnly
                value={hn}
                placeholder="แสดงอัตโนมัติ"
                className={`w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border ${theme.readonlyInput}`}
              />
            </div>

            {/* ncd (auto-set: dm or ht) */}
            <div className="md:col-span-2">
              <label className={`block text-xs font-semibold mb-1 ${theme.label}`}>
                กลุ่มโรค (ncd)
              </label>
              <input
                type="text"
                readOnly
                value={conditionType}
                className={`w-full px-3.5 py-2.5 text-sm font-mono font-semibold rounded-xl border ${theme.readonlyInput}`}
              />
            </div>

            {/* followplace */}
            <div className="md:col-span-3">
              <label className={`block text-xs font-semibold mb-1 ${theme.label}`}>
                สถานที่รับยา <span className="text-[#b91c1c]">*</span>
              </label>
              <select
                required
                value={followplace}
                onChange={(e) => setFollowplace(e.target.value)}
                className={`w-full px-3.5 py-2.5 text-sm rounded-xl border focus:outline-none focus:ring-2 ${theme.input}`}
              >
                {FOLLOW_PLACE_OPTIONS.map((place) => (
                  <option key={place} value={place}>
                    {place}
                  </option>
                ))}
              </select>
            </div>

            {/* followresult */}
            <div className="md:col-span-3">
              <label className={`block text-xs font-semibold mb-1 ${theme.label}`}>
                ผลติดตาม <span className="text-[#b91c1c]">*</span>
              </label>
              {followResults.length > 0 ? (
                <select
                  required
                  value={followresult}
                  onChange={(e) => setFollowresult(e.target.value)}
                  className={`w-full px-3.5 py-2.5 text-sm rounded-xl border focus:outline-none focus:ring-2 ${theme.input}`}
                >
                  <option value="">-- เลือกผลติดตาม --</option>
                  {followResults.map((opt) => (
                    <option key={opt.followresult} value={opt.followresult}>
                      {opt.followresult}
                    </option>
                  ))}
                  {followresult &&
                    !followResults.some((o) => o.followresult === followresult) && (
                      <option value={followresult}>{followresult}</option>
                    )}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={followresult}
                  onChange={(e) => setFollowresult(e.target.value)}
                  placeholder="ระบุผลติดตาม (หรือเพิ่มในเมนูสาเหตุติดตาม)"
                  className={`w-full px-3.5 py-2.5 text-sm rounded-xl border focus:outline-none focus:ring-2 ${theme.input}`}
                />
              )}
            </div>

            {/* ect (รายละเอียดเพิ่มเติม - optional) */}
            <div className="md:col-span-3">
              <label className={`block text-xs font-semibold mb-1 ${theme.label}`}>
                รายละเอียดเพิ่มเติม
              </label>
              <input
                type="text"
                value={ect}
                onChange={(e) => setEct(e.target.value)}
                placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)"
                className={`w-full px-3.5 py-2.5 text-sm rounded-xl border focus:outline-none focus:ring-2 ${theme.input}`}
              />
            </div>

            {/* followdate */}
            <div className="md:col-span-3">
              <label className={`block text-xs font-semibold mb-1 ${theme.label}`}>
                วันที่ติดตาม (followdate) <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="date"
                required
                value={followdate}
                onChange={(e) => setFollowdate(e.target.value)}
                className={`w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border focus:outline-none focus:ring-2 ${theme.input}`}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="submit"
              className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap ${theme.primaryBtn}`}
            >
              <Save className="w-4 h-4" />
              <span>{isEditing ? 'บันทึกการแก้ไข' : 'บันทึกข้อมูลติดตาม'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Search & Data Table */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#e5f1ea] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหา idfollow, HN, ชื่อ-นามสกุล, สถานที่รับยา, ผลติดตาม หรือวันที่..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] placeholder:text-[#7a9989] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className={`inline-flex items-center gap-1 p-1 rounded-xl border ${theme.segWrap}`}>
              <button
                type="button"
                onClick={() => setScopeFilter('conditionOnly')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  scopeFilter === 'conditionOnly' ? theme.segActive : theme.segIdle
                }`}
              >
                เฉพาะกลุ่ม {conditionText}
              </button>
              <button
                type="button"
                onClick={() => setScopeFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  scopeFilter === 'all' ? theme.segActive : theme.segIdle
                }`}
              >
                ทั้งหมดใน tblfollow
              </button>
            </div>

            <button
              type="button"
              onClick={fetchAllData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#1e4332] hover:bg-[#e3f2e8] transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className={`border-b text-xs font-semibold ${theme.tableHeader}`}>
                <th className="py-3 px-4 whitespace-nowrap">idfollow</th>
                <th className="py-3 px-4 whitespace-nowrap">HN</th>
                <th className="py-3 px-4 whitespace-nowrap">ชื่อ-นามสกุล</th>
                <th className="py-3 px-4 whitespace-nowrap">สถานที่รับยา</th>
                <th className="py-3 px-4 whitespace-nowrap">ผลติดตาม</th>
                <th className="py-3 px-4 whitespace-nowrap">รายละเอียดเพิ่มเติม</th>
                <th className="py-3 px-4 whitespace-nowrap">ncd</th>
                <th className="py-3 px-4 whitespace-nowrap">วันที่ติดตาม</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-[#eaf3ed] text-sm transition-opacity duration-150 ${
                loading && filteredTableRows.length > 0 ? 'opacity-60' : ''
              }`}
            >
              {loading && filteredTableRows.length === 0 ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 9 }).map((__, col) => (
                      <td key={col} className="py-3.5 px-4">
                        <div className="h-4 bg-[#f1f5f9] rounded w-full max-w-[110px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filteredTableRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center text-[#5b7f6d]">
                    {permissionError
                      ? 'รอการเปิดสิทธิ์เข้าถึงตาราง tblfollow ใน Supabase'
                      : `ไม่พบข้อมูลการ${title}ในตาราง tblfollow`}
                  </td>
                </tr>
              ) : (
                filteredTableRows.map((row) => (
                  <tr key={row.idfollow} className={`transition-colors ${theme.rowHover}`}>
                    <td className="py-3 px-4 font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                      {row.idfollow}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                      {row.hn}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#163024] whitespace-nowrap">
                      {row.fname || '-'}
                    </td>
                    <td className="py-3 px-4 text-[#334155] whitespace-nowrap">
                      {row.followplace || '-'}
                    </td>
                    <td className="py-3 px-4 text-[#163024] whitespace-nowrap">
                      {row.followresult || '-'}
                    </td>
                    <td className="py-3 px-4 text-[#334155] max-w-[200px] truncate" title={row.ect || ''}>
                      {row.ect || '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#334155] whitespace-nowrap">
                      {row.ncd || '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#334155] tabular-nums whitespace-nowrap">
                      {row.followdate || '-'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditRow(row)}
                          title="แก้ไข"
                          className={`p-2 rounded-lg transition-colors ${theme.editIconBtn}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row)}
                          title="ลบ"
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
    </section>
  );
}
