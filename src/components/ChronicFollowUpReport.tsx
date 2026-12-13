import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Pencil,
  Download,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  ChevronsUpDown,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { executeWithSavingAlert } from '../lib/alerts';
import { ModalShell } from './ModalShell';
import type { TblMeet, TblPat } from '../types/database';

interface ChronicFollowUpReportProps {
  conditionType: 'dm' | 'ht';
}

interface JoinedPatientReportRow {
  hn: number;
  fname: string;
  dept: string | null;
  appointments: TblMeet[];
}

const STATUS_SUGGESTIONS = ['รอนัด', 'มาตามนัด', 'เลื่อนนัด', 'ยกเลิกนัด', 'ไม่มาตามนัด'];

function renderStatusInline(status: string | null) {
  const val = (status || '-').trim();
  const lower = val.toLowerCase();

  if (val === '-' || val === '') {
    return <span className="text-[#6e8a7b]">-</span>;
  }
  if (
    lower.includes('มาตามนัด') ||
    lower.includes('สำเร็จ') ||
    lower.includes('เสร็จ') ||
    lower === 'done' ||
    lower === 'completed'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#15803d] font-medium">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>{val}</span>
      </span>
    );
  }
  if (lower.includes('ยกเลิก') || lower.includes('ไม่มา') || lower.includes('ขาด')) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#b91c1c] font-medium">
        <XCircle className="w-4 h-4 shrink-0" />
        <span>{val}</span>
      </span>
    );
  }
  if (lower.includes('เลื่อน')) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#b45309] font-medium">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{val}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[#1b6b4a] font-medium">
      <Clock className="w-4 h-4 shrink-0" />
      <span>{val}</span>
    </span>
  );
}

export function ChronicFollowUpReport({ conditionType }: ChronicFollowUpReportProps) {
  const isDm = conditionType === 'dm';
  const title = isDm ? 'รายงานติดตามนัดเบาหวาน' : 'รายงานติดตามนัดความดัน';
  const fieldLabel = isDm ? 'dm = "y"' : 'ht = "y"';

  const [patients, setPatients] = useState<
    Array<Pick<TblPat, 'hn' | 'fname' | 'dept' | 'dm' | 'ht'>>
  >([]);
  const [meetingsByHn, setMeetingsByHn] = useState<Map<number, TblMeet[]>>(new Map());
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [joinMode, setJoinMode] = useState<'matchedOnly' | 'includeZero'>('matchedOnly');
  const [expandedHns, setExpandedHns] = useState<Set<number>>(new Set());

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState<TblMeet | null>(null);

  const fetchReportData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      // 1. Fetch all tblpat where dm='y' or ht='y' (case-insensitive)
      const allPat: Array<Pick<TblPat, 'hn' | 'fname' | 'dept' | 'dm' | 'ht'>> = [];
      let offset = 0;
      const batchLimit = 1000;

      while (true) {
        const { data, error } = await supabase
          .from('tblpat')
          .select('hn,fname,dept,dm,ht')
          .ilike(conditionType, 'y')
          .order('hn', { ascending: true })
          .range(offset, offset + batchLimit - 1);

        if (error) {
          setErrorMsg(parseSupabaseError(error).message);
          setLoading(false);
          return;
        }

        const chunk = (data || []) as Array<Pick<TblPat, 'hn' | 'fname' | 'dept' | 'dm' | 'ht'>>;
        allPat.push(...chunk);
        if (chunk.length < batchLimit) break;
        offset += batchLimit;
      }

      // 2. Fetch matching tblMeet rows where tblpat.hn = tblMeet.hn
      const map = new Map<number, TblMeet[]>();
      const hnList = allPat.map((p) => p.hn);

      for (let i = 0; i < hnList.length; i += 100) {
        const hnChunk = hnList.slice(i, i + 100);
        const { data: meetData, error: meetError } = await supabase
          .from('tblMeet')
          .select(
            'idappoint,hn,fname,appointdate,appoint_time,appoint_dept,deptDesc,status,result'
          )
          .in('hn', hnChunk)
          .order('appointdate', { ascending: false });

        if (meetError) {
          setErrorMsg(parseSupabaseError(meetError).message);
          setLoading(false);
          return;
        }

        for (const m of (meetData || []) as TblMeet[]) {
          const hnKey = Number(m.hn);
          if (!Number.isFinite(hnKey)) continue;
          const existing = map.get(hnKey);
          if (existing) {
            existing.push(m);
          } else {
            map.set(hnKey, [m]);
          }
        }
      }

      setPatients(allPat);
      setMeetingsByHn(map);
    } catch (err) {
      setErrorMsg(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, [conditionType]);

  useEffect(() => {
    setExpandedHns(new Set());
    fetchReportData();
  }, [fetchReportData]);

  const joinedRows = useMemo<JoinedPatientReportRow[]>(() => {
    const q = searchTerm.trim().toLowerCase();

    return patients
      .map((p) => ({
        hn: p.hn,
        fname: p.fname,
        dept: p.dept,
        appointments: meetingsByHn.get(p.hn) || [],
      }))
      .filter((row) => {
        if (joinMode === 'matchedOnly' && row.appointments.length === 0) {
          return false;
        }
        if (!q) return true;
        return (
          String(row.hn).includes(q) ||
          row.fname.toLowerCase().includes(q) ||
          (row.dept || '').toLowerCase().includes(q)
        );
      });
  }, [patients, meetingsByHn, joinMode, searchTerm]);

  const totalAppointmentsCount = useMemo(
    () => joinedRows.reduce((sum, r) => sum + r.appointments.length, 0),
    [joinedRows]
  );

  const matchedPatientsCount = useMemo(
    () => patients.filter((p) => (meetingsByHn.get(p.hn)?.length || 0) > 0).length,
    [patients, meetingsByHn]
  );

  const toggleExpand = (hn: number) => {
    setExpandedHns((prev) => {
      const next = new Set(prev);
      if (next.has(hn)) next.delete(hn);
      else next.add(hn);
      return next;
    });
  };

  const toggleExpandAll = () => {
    const rowsWithApps = joinedRows.filter((r) => r.appointments.length > 0);
    if (rowsWithApps.length === 0) return;
    const allExpanded = rowsWithApps.every((r) => expandedHns.has(r.hn));
    if (allExpanded) {
      setExpandedHns(new Set());
    } else {
      setExpandedHns(new Set(rowsWithApps.map((r) => r.hn)));
    }
  };

  const openEditAppointment = (appt: TblMeet) => {
    setEditForm({ ...appt });
    setEditModalOpen(true);
  };

  const handleSaveAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm) return;

    const payload = {
      fname: editForm.fname?.trim() || null,
      appointdate: editForm.appointdate?.trim() || null,
      appoint_time: editForm.appoint_time?.trim() || null,
      appoint_dept: editForm.appoint_dept?.trim() || null,
      deptDesc: editForm.deptDesc?.trim() || null,
      status: editForm.status?.trim() || null,
      result: editForm.result?.trim() || null,
    };

    const res = await executeWithSavingAlert(
      async () =>
        await supabase
          .from('tblMeet')
          .update(payload)
          .eq('idappoint', editForm.idappoint)
          .select(),
      {
        loadingTitle: 'กำลังบันทึกการแก้ไขนัดหมาย...',
        successTitle: 'แก้ไขข้อมูลการนัดสำเร็จ',
        successText: `อัปเดตรายการนัด ${editForm.idappoint} เรียบร้อยแล้ว`,
        errorTitle: 'แก้ไขข้อมูลการนัดไม่สำเร็จ',
      }
    );

    if (res.ok) {
      setEditModalOpen(false);
      fetchReportData();
    }
  };

  const handleExportCsv = () => {
    const header = 'hn,fname,dept,appoint_count\n';
    const body = joinedRows
      .map((r) => {
        const escape = (s: string) => `"${s.replace(/"/g, '""')}"`;
        return `${r.hn},${escape(r.fname)},${escape(r.dept || '')},${r.appointments.length}`;
      })
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + body], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `report_${conditionType}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">{title}</h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              เชื่อมข้อมูล tblpat.hn = tblMeet.hn · เงื่อนไข{' '}
              <span className="font-mono text-[#145339] font-medium">{fieldLabel}</span>{' '}
              · แสดง hn, fname, dept, จำนวนครั้งนัด และรายการแก้ไขการนัด
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleExpandAll}
              disabled={joinedRows.every((r) => r.appointments.length === 0)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#1e4332] hover:bg-[#e3f2e8] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <ChevronsUpDown className="w-4 h-4" />
              <span>ขยาย/ยุบรายการนัด</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={joinedRows.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#1e4332] hover:bg-[#e3f2e8] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>ส่งออก CSV</span>
            </button>
            <button
              type="button"
              onClick={fetchReportData}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>รีเฟรชรายงาน</span>
            </button>
          </div>
        </div>

        {/* Filter & Search Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหา HN, ชื่อ-นามสกุล (fname) หรือ แผนก (dept)..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] placeholder:text-[#7a9989] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#eef7f1] rounded-xl border border-[#d4e7db] self-start shrink-0">
            <button
              type="button"
              onClick={() => setJoinMode('matchedOnly')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                joinMode === 'matchedOnly'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              เฉพาะที่มีนัด (tblpat.hn = tblMeet.hn)
            </button>
            <button
              type="button"
              onClick={() => setJoinMode('includeZero')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                joinMode === 'includeZero'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              ทั้งหมดที่เข้าเงื่อนไข ({patients.length})
            </button>
          </div>
        </div>

        {/* Clean Unboxed Report Totals */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#4e705f] pt-2 border-t border-[#ebf4ee]">
          <span>
            เข้าเงื่อนไข {fieldLabel}:{' '}
            <strong className="font-mono text-[#163024] tabular-nums">
              {patients.length.toLocaleString()}
            </strong>{' '}
            คน
          </span>
          <span aria-hidden="true">·</span>
          <span>
            พบรายการนัดใน tblMeet:{' '}
            <strong className="font-mono text-[#1b6b4a] tabular-nums">
              {matchedPatientsCount.toLocaleString()}
            </strong>{' '}
            คน
          </span>
          <span aria-hidden="true">·</span>
          <span>
            จำนวนครั้งนัดรวมในตาราง:{' '}
            <strong className="font-mono text-[#163024] tabular-nums">
              {totalAppointmentsCount.toLocaleString()}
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

      {/* Report Table */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto lg:overflow-x-visible">
          <table className="w-full text-left border-collapse lg:table-fixed">
            <thead>
              <tr className="bg-[#eef7f1] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d]">
                <th className="py-2.5 px-2 w-8" />
                <th className="py-2.5 px-3 w-[84px] whitespace-nowrap">HN</th>
                <th className="py-2.5 px-3 lg:w-[28%] whitespace-nowrap">ชื่อ-นามสกุล</th>
                <th className="py-2.5 px-3 lg:w-[24%] whitespace-nowrap">แผนก</th>
                <th className="py-2.5 px-3 w-[110px] text-right whitespace-nowrap">จำนวนครั้งนัด</th>
                <th className="py-2.5 px-3 w-[180px] text-right whitespace-nowrap">รายการแก้ไขการนัด</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-[#eaf3ed] text-sm transition-opacity duration-150 ${
                loading && joinedRows.length > 0 ? 'opacity-60' : ''
              }`}
            >
              {loading && joinedRows.length === 0 ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 6 }).map((__, col) => (
                      <td key={col} className="py-3 px-3">
                        <div className="h-4 bg-[#eaf4ee] rounded w-full max-w-[100px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : joinedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center">
                    <div className="max-w-lg mx-auto space-y-1.5">
                      <p className="text-base font-medium text-[#1e4332]">
                        {patients.length === 0
                          ? `ไม่พบข้อมูลบุคลากรใน tblpat ที่มีเงื่อนไข ${fieldLabel}`
                          : 'ไม่พบข้อมูลบุคลากรที่มีการนัดหมายตรงกัน (tblpat.hn = tblMeet.hn)'}
                      </p>
                      <p className="text-sm text-[#5b7f6d]">
                        {patients.length === 0
                          ? `กรุณาระบุค่า "${conditionType}" เป็น "y" ในเมนูทะเบียนบุคลากร (tblpat) เพื่อแสดงผลในรายงานนี้`
                          : 'ลองสลับตัวกรองเป็น "ทั้งหมดที่เข้าเงื่อนไข" หรือนำเข้าข้อมูลนัดหมายในเมนูนำเข้าข้อมูล'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                joinedRows.map((row) => {
                  const isExpanded = expandedHns.has(row.hn);
                  return (
                    <React.Fragment key={row.hn}>
                      <tr
                        onClick={() => row.appointments.length > 0 && toggleExpand(row.hn)}
                        className={`transition-colors ${
                          row.appointments.length > 0
                            ? 'cursor-pointer hover:bg-[#f4faf6]'
                            : 'hover:bg-[#fafdfb]'
                        } ${isExpanded ? 'bg-[#f1f9f4]' : ''}`}
                      >
                        <td className="py-2.5 px-2 text-[#4e705f]">
                          {row.appointments.length > 0 ? (
                            isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-[#1b6b4a]" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                          {row.hn}
                        </td>
                        <td
                          className="py-2.5 px-3 font-medium text-[#163024] max-w-[200px] lg:max-w-none truncate"
                          title={row.fname}
                        >
                          {row.fname}
                        </td>
                        <td
                          className="py-2.5 px-3 text-xs text-[#355948] max-w-[160px] lg:max-w-none truncate"
                          title={row.dept || '-'}
                        >
                          {row.dept || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold text-[#1b6b4a] tabular-nums whitespace-nowrap">
                          {row.appointments.length.toLocaleString()} ครั้ง
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {row.appointments.length > 0 ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(row.hn);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border border-[#c5dfd0] bg-white text-[#145339] hover:bg-[#e3f2e8] transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>
                                {isExpanded
                                  ? 'ซ่อนรายการนัด'
                                  : `แสดง/แก้ไข (${row.appointments.length})`}
                              </span>
                            </button>
                          ) : (
                            <span className="text-xs text-[#7a9989]">ไม่มีรายการนัด</span>
                          )}
                        </td>
                      </tr>

                      {isExpanded && row.appointments.length > 0 && (
                        <tr className="bg-[#f7fbf9]">
                          <td colSpan={6} className="px-3 sm:px-5 py-3.5 border-t border-[#e1efe6]">
                            <div className="bg-white border border-[#d4e7db] rounded-xl overflow-hidden">
                              <div className="px-4 py-2.5 bg-[#eef7f1] border-b border-[#d4e7db] flex items-center justify-between gap-2 text-xs font-semibold text-[#2a503d]">
                                <span className="truncate">
                                  รายการนัดหมายของ {row.fname} (HN: {row.hn})
                                </span>
                                <span className="font-mono tabular-nums shrink-0">
                                  {row.appointments.length} รายการ
                                </span>
                              </div>
                              <div className="overflow-x-auto lg:overflow-x-visible">
                                <table className="w-full text-left border-collapse text-xs lg:table-fixed">
                                  <thead>
                                    <tr className="border-b border-[#e5f1ea] text-[#4e705f] bg-[#fafdfb]">
                                      <th className="py-2 px-2.5 w-[108px] whitespace-nowrap">idappoint</th>
                                      <th className="py-2 px-2.5 w-[92px] whitespace-nowrap">วันนัด</th>
                                      <th className="py-2 px-2 w-[72px] whitespace-nowrap">เวลานัด</th>
                                      <th className="py-2 px-2.5 lg:w-[20%] whitespace-nowrap">คลินิก</th>
                                      <th className="py-2 px-2.5 w-[110px] whitespace-nowrap">สถานะ</th>
                                      <th className="py-2 px-2.5 whitespace-nowrap">ผล</th>
                                      <th className="py-2 px-2.5 w-[116px] text-right whitespace-nowrap">
                                        แก้ไข
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[#eef5f0]">
                                    {row.appointments.map((appt) => (
                                      <tr
                                        key={appt.idappoint}
                                        className="hover:bg-[#f4faf6]"
                                      >
                                        <td className="py-2 px-2.5 font-mono text-[#355948] tabular-nums whitespace-nowrap truncate">
                                          {appt.idappoint}
                                        </td>
                                        <td className="py-2 px-2.5 font-mono text-[#163024] tabular-nums whitespace-nowrap">
                                          {appt.appointdate || '-'}
                                        </td>
                                        <td className="py-2 px-2 font-mono text-[#163024] tabular-nums whitespace-nowrap">
                                          {appt.appoint_time || '-'}
                                        </td>
                                        <td
                                          className="py-2 px-2.5 text-[#2a503d] truncate"
                                          title={appt.deptDesc || appt.appoint_dept || ''}
                                        >
                                          {appt.deptDesc || appt.appoint_dept || '-'}
                                        </td>
                                        <td className="py-2 px-2.5 whitespace-nowrap">
                                          {renderStatusInline(appt.status)}
                                        </td>
                                        <td
                                          className="py-2 px-2.5 text-[#355948] truncate"
                                          title={appt.result || ''}
                                        >
                                          {appt.result || '-'}
                                        </td>
                                        <td className="py-2 px-2.5 text-right whitespace-nowrap">
                                          <button
                                            type="button"
                                            onClick={() => openEditAppointment(appt)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors font-medium"
                                          >
                                            <Pencil className="w-3 h-3" />
                                            <span>แก้ไขการนัด</span>
                                          </button>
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

      {/* Edit Appointment Modal */}
      <ModalShell
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title={`แก้ไขรายการนัดหมาย (${isDm ? 'ติดตามเบาหวาน' : 'ติดตามความดัน'})`}
        subtitle={editForm ? `รหัสนัด: ${editForm.idappoint} · HN: ${editForm.hn}` : ''}
      >
        {editForm && (
          <form onSubmit={handleSaveAppointment} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">
                  รหัสนัด (idappoint)
                </label>
                <input
                  type="text"
                  readOnly
                  value={editForm.idappoint}
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-[#eef6f1] text-[#5b7f6d]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">HN</label>
                <input
                  type="text"
                  readOnly
                  value={editForm.hn}
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-[#eef6f1] text-[#5b7f6d]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#355948] mb-1">
                  ชื่อ-นามสกุล
                </label>
                <input
                  type="text"
                  value={editForm.fname || ''}
                  onChange={(e) => setEditForm({ ...editForm, fname: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">
                  วันนัด
                </label>
                <input
                  type="date"
                  value={editForm.appointdate || ''}
                  onChange={(e) =>
                    setEditForm({ ...editForm, appointdate: e.target.value })
                  }
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">
                  เวลานัด
                </label>
                <input
                  type="text"
                  value={editForm.appoint_time || ''}
                  onChange={(e) =>
                    setEditForm({ ...editForm, appoint_time: e.target.value })
                  }
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">
                  รหัสคลินิก (appoint_dept)
                </label>
                <input
                  type="text"
                  value={editForm.appoint_dept || ''}
                  onChange={(e) =>
                    setEditForm({ ...editForm, appoint_dept: e.target.value })
                  }
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">
                  คลินิก
                </label>
                <input
                  type="text"
                  value={editForm.deptDesc || ''}
                  onChange={(e) => setEditForm({ ...editForm, deptDesc: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">
                  สถานะ
                </label>
                <input
                  type="text"
                  list="report-status-suggestions"
                  value={editForm.status || ''}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  placeholder="เช่น รอนัด, มาตามนัด, เลื่อนนัด"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
                <datalist id="report-status-suggestions">
                  {STATUS_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#355948] mb-1">
                  ผล
                </label>
                <input
                  type="text"
                  value={editForm.result || ''}
                  onChange={(e) => setEditForm({ ...editForm, result: e.target.value })}
                  placeholder="ผลการติดตาม / หมายเหตุ"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#e5f1ea]">
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="px-4 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-white text-[#1e4332] hover:bg-[#f2f9f5]"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors"
              >
                บันทึกการแก้ไข
              </button>
            </div>
          </form>
        )}
      </ModalShell>
    </section>
  );
}
