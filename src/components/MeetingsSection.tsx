import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  Plus,
  Pencil,
  Eye,
  Trash2,
  ShieldAlert,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { confirmDeleteAlert, executeWithSavingAlert } from '../lib/alerts';
import { ModalShell } from './ModalShell';
import type { TblMeet } from '../types/database';

interface MeetingsSectionProps {
  onOpenSqlSetup: () => void;
  onCountChange?: (count: number) => void;
}

const PAGE_SIZE = 25;

const EMPTY_FORM: TblMeet = {
  idappoint: '',
  hn: '',
  fname: '',
  appointdate: '',
  appoint_time: '',
  appoint_dept: '',
  deptDesc: '',
  status: 'รอนัด',
  result: '',
};

const STATUS_SUGGESTIONS = ['รอนัด', 'มาตามนัด', 'เลื่อนนัด', 'ยกเลิกนัด', 'ไม่มาตามนัด'];

function renderStatusInline(status: string | null) {
  const val = (status || '-').trim();
  const lower = val.toLowerCase();

  if (val === '-' || val === '') {
    return <span className="text-[#6e8a7b]">-</span>;
  }
  if (lower.includes('มาตามนัด') || lower.includes('สำเร็จ') || lower.includes('เสร็จ') || lower === 'done' || lower === 'completed') {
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

export function MeetingsSection({ onOpenSqlSetup, onCountChange }: MeetingsSectionProps) {
  const [rows, setRows] = useState<TblMeet[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');

  const [viewingItem, setViewingItem] = useState<TblMeet | null>(null);
  const [editingOpen, setEditingOpen] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [form, setForm] = useState<TblMeet>(EMPTY_FORM);
  const [hnLookupLoading, setHnLookupLoading] = useState(false);

  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchMeetings = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    try {
      let query = supabase
        .from('tblMeet')
        .select(
          'idappoint,hn,fname,appointdate,appoint_time,appoint_dept,deptDesc,status,result',
          { count: 'exact' }
        )
        .order('appointdate', { ascending: false })
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

      if (debouncedSearch) {
        const numericCheck = /^\d+$/.test(debouncedSearch);
        if (numericCheck) {
          query = query.or(
            `idappoint.ilike.%${debouncedSearch}%,fname.ilike.%${debouncedSearch}%,deptDesc.ilike.%${debouncedSearch}%,hn.eq.${debouncedSearch}`
          );
        } else {
          query = query.or(
            `idappoint.ilike.%${debouncedSearch}%,fname.ilike.%${debouncedSearch}%,deptDesc.ilike.%${debouncedSearch}%,result.ilike.%${debouncedSearch}%`
          );
        }
      }

      if (statusFilter !== 'ALL') {
        query = query.eq('status', statusFilter);
      }

      if (dateFilter) {
        query = query.eq('appointdate', dateFilter);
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
        const list = (data || []) as TblMeet[];
        setRows(list);
        const total = count ?? list.length;
        setTotalCount(total);
        onCountChangeRef.current?.(total);
      }
    } catch (err) {
      const parsed = parseSupabaseError(err);
      setGeneralError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, dateFilter]);

  useEffect(() => {
    fetchMeetings();
  }, [fetchMeetings]);

  const distinctStatuses = useMemo(() => {
    const set = new Set<string>(STATUS_SUGGESTIONS);
    rows.forEach((r) => {
      if (r.status && r.status.trim()) set.add(r.status.trim());
    });
    return Array.from(set);
  }, [rows]);

  const openCreateModal = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const autoId = `APT${String(now.getFullYear()).slice(-2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    setIsNewRecord(true);
    setForm({
      ...EMPTY_FORM,
      idappoint: autoId,
      appointdate: now.toISOString().slice(0, 10),
      appoint_time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    });
    setEditingOpen(true);
  };

  const openEditModal = (item: TblMeet) => {
    setIsNewRecord(false);
    setForm({
      idappoint: item.idappoint ?? '',
      hn: item.hn ?? '',
      fname: item.fname ?? '',
      appointdate: item.appointdate ?? '',
      appoint_time: item.appoint_time ?? '',
      appoint_dept: item.appoint_dept ?? '',
      deptDesc: item.deptDesc ?? '',
      status: item.status ?? '',
      result: item.result ?? '',
    });
    setEditingOpen(true);
  };

  const handleLookupHn = async () => {
    const hnStr = String(form.hn || '').trim();
    if (!hnStr) return;
    setHnLookupLoading(true);
    try {
      const { data } = await supabase
        .from('tblpat')
        .select('hn, fname, dept')
        .eq('hn', Number(hnStr))
        .maybeSingle();
      if (data) {
        setForm((prev) => ({
          ...prev,
          fname: data.fname || prev.fname,
          deptDesc: prev.deptDesc || data.dept || '',
        }));
      }
    } finally {
      setHnLookupLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      idappoint: String(form.idappoint).trim(),
      hn: form.hn === '' ? null : Number(form.hn) || String(form.hn).trim(),
      fname: form.fname?.trim() || null,
      appointdate: form.appointdate?.trim() || null,
      appoint_time: form.appoint_time?.trim() || null,
      appoint_dept: form.appoint_dept?.trim() || null,
      deptDesc: form.deptDesc?.trim() || null,
      status: form.status?.trim() || null,
      result: form.result?.trim() || null,
    };

    const res = await executeWithSavingAlert(
      async () => {
        if (isNewRecord) {
          return await supabase.from('tblMeet').insert([payload]).select();
        }
        return await supabase
          .from('tblMeet')
          .update({
            hn: payload.hn,
            fname: payload.fname,
            appointdate: payload.appointdate,
            appoint_time: payload.appoint_time,
            appoint_dept: payload.appoint_dept,
            deptDesc: payload.deptDesc,
            status: payload.status,
            result: payload.result,
          })
          .eq('idappoint', payload.idappoint)
          .select();
      },
      {
        loadingTitle: 'กำลังบันทึกข้อมูลการนัด (tblMeete)...',
        successTitle: isNewRecord ? 'เพิ่มข้อมูลการนัดสำเร็จ' : 'แก้ไขข้อมูลการนัดสำเร็จ',
        successText: `บันทึกรายการ ${payload.fname || payload.idappoint} เรียบร้อยแล้ว`,
        errorTitle: 'บันทึกข้อมูลการนัดไม่สำเร็จ',
      }
    );

    if (res.ok) {
      setEditingOpen(false);
      fetchMeetings();
    } else if (res.isPermissionDenied) {
      setPermissionError(
        'ยังไม่ได้เปิดสิทธิ์เข้าถึงตาราง tblMeet หรือ Row Level Security (RLS)'
      );
    }
  };

  const handleDelete = async (item: TblMeet) => {
    const confirmed = await confirmDeleteAlert(
      `${item.fname || item.idappoint} (${item.appointdate || '-'})`
    );
    if (!confirmed) return;

    const res = await executeWithSavingAlert(
      async () =>
        await supabase.from('tblMeet').delete().eq('idappoint', item.idappoint),
      {
        loadingTitle: 'กำลังลบข้อมูลการนัด...',
        successTitle: 'ลบข้อมูลสำเร็จ',
        successText: `ลบรายการนัด ${item.idappoint} ออกจากระบบแล้ว`,
        errorTitle: 'ลบข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      fetchMeetings();
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <section className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-semibold text-[#163024]">
                ติดตามการนัด — tblMeete
              </h2>
            </div>
            <p className="text-sm text-[#4e705f] mt-0.5">
              อ่าน ค้นหา และแก้ไขข้อมูลการนัดหมาย (รหัสนัด · HN · ชื่อ-นามสกุล · วันนัด · เวลานัด · คลินิก · สถานะ · ผล)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={fetchMeetings}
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
              <span>เพิ่มนัดหมาย</span>
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหา ชื่อ-นามสกุล, HN, รหัสนัด, คลินิก หรือ ผล..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] placeholder:text-[#7a9989] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
            />
          </div>
          <div className="md:col-span-3">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(0);
              }}
              aria-label="กรองตามวันนัด"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              aria-label="กรองตามสถานะ"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
            >
              <option value="ALL">สถานะทั้งหมด</option>
              {distinctStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {(dateFilter || statusFilter !== 'ALL' || searchTerm) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4e705f] pt-1 border-t border-[#ebf4ee]">
            <span>
              แสดงผลลัพธ์ {totalCount.toLocaleString()} รายการ
              {dateFilter ? ` · วันนัด ${dateFilter}` : ''}
              {statusFilter !== 'ALL' ? ` · สถานะ ${statusFilter}` : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setDebouncedSearch('');
                setStatusFilter('ALL');
                setDateFilter('');
                setPage(0);
              }}
              className="text-[#1b6b4a] hover:underline font-medium"
            >
              ล้างตัวกรองทั้งหมด
            </button>
          </div>
        )}
      </div>

      {/* Permission Notice (42501) */}
      {permissionError && (
        <div className="bg-[#fef9ec] border border-[#ebd29a] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-[#78350f]">
                ตาราง tblMeet (tblMeete) ยังไม่ได้เปิดสิทธิ์เข้าถึงหรือตั้งค่า RLS Policy
              </h3>
              <p className="text-sm text-[#92400e]">
                {permissionError} — กรุณานำคำสั่ง SQL ไปรันใน Supabase SQL Editor เพื่อเปิดสิทธิ์ SELECT, INSERT, UPDATE, DELETE สำหรับ role anon และ authenticated
              </p>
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
              onClick={fetchMeetings}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-[#e3c37f] bg-white text-[#78350f] hover:bg-[#fef3c7] transition-colors whitespace-nowrap shrink-0"
            >
              ลองโหลดใหม่
            </button>
          </div>
        </div>
      )}

      {generalError && !permissionError && (
        <div className="bg-[#fef2f2] border border-[#fecaca] rounded-2xl p-4 text-sm text-[#991b1b]">
          เกิดข้อผิดพลาดในการโหลดข้อมูล tblMeete: {generalError}
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#eef7f1] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d]">
                <th className="py-3 px-4 whitespace-nowrap">idappoint</th>
                <th className="py-3 px-4 whitespace-nowrap">HN</th>
                <th className="py-3 px-4 whitespace-nowrap">ชื่อ-นามสกุล</th>
                <th className="py-3 px-4 whitespace-nowrap">วันนัด</th>
                <th className="py-3 px-4 whitespace-nowrap">เวลานัด</th>
                <th className="py-3 px-4 whitespace-nowrap">รหัสแผนก</th>
                <th className="py-3 px-4 whitespace-nowrap">คลินิก</th>
                <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                <th className="py-3 px-4 whitespace-nowrap">ผล</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-[#eaf3ed] text-sm transition-opacity duration-150 ${loading && rows.length > 0 ? 'opacity-60' : ''}`}>
              {loading && rows.length === 0 ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {Array.from({ length: 10 }).map((__, col) => (
                      <td key={col} className="py-3.5 px-4">
                        <div className="h-4 bg-[#eaf4ee] rounded w-full max-w-[110px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-4 text-center">
                    <div className="max-w-md mx-auto space-y-2">
                      <p className="text-base font-medium text-[#1e4332]">
                        {permissionError
                          ? 'รอการเปิดสิทธิ์เข้าถึงตาราง tblMeet ใน Supabase'
                          : 'ไม่พบข้อมูลการนัดในตาราง tblMeete'}
                      </p>
                      <p className="text-sm text-[#5b7f6d]">
                        {permissionError
                          ? 'หลังจากรันคำสั่ง SQL เปิดสิทธิ์แล้ว ข้อมูลการนัดหมายจะแสดงที่นี่ทันที'
                          : 'ลองเปลี่ยนคำค้นหา ล้างตัวกรอง หรือเพิ่มนัดหมายใหม่'}
                      </p>
                      {!permissionError && (
                        <button
                          type="button"
                          onClick={openCreateModal}
                          className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                          <span>เพิ่มรายการนัดหมายแรก</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((item) => (
                  <tr
                    key={item.idappoint}
                    className="hover:bg-[#f4faf6] transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs text-[#355948] tabular-nums whitespace-nowrap">
                      {item.idappoint}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                      {item.hn ?? '-'}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#163024] whitespace-nowrap">
                      {item.fname || '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#2a503d] tabular-nums whitespace-nowrap">
                      {item.appointdate || '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#2a503d] tabular-nums whitespace-nowrap">
                      {item.appoint_time || '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#4e705f] whitespace-nowrap">
                      {item.appoint_dept || '-'}
                    </td>
                    <td className="py-3 px-4 text-[#2a503d] whitespace-nowrap">
                      {item.deptDesc || '-'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {renderStatusInline(item.status)}
                    </td>
                    <td className="py-3 px-4 text-[#355948] max-w-[220px] truncate" title={item.result || ''}>
                      {item.result || '-'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingItem(item)}
                          title="อ่านรายละเอียด"
                          className="p-2 rounded-lg text-[#4e705f] hover:text-[#163024] hover:bg-[#e1f1e7] transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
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

        {/* Pagination */}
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
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#cde3d5] bg-white text-[#1e4332] disabled:opacity-40 hover:bg-[#eef7f1] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>ก่อนหน้า</span>
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#cde3d5] bg-white text-[#1e4332] disabled:opacity-40 hover:bg-[#eef7f1] transition-colors"
              >
                <span>ถัดไป</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Read Details Modal */}
      <ModalShell
        open={Boolean(viewingItem)}
        onClose={() => setViewingItem(null)}
        title="รายละเอียดการนัดหมาย (tblMeete)"
        subtitle={viewingItem ? `รหัสนัด: ${viewingItem.idappoint}` : ''}
      >
        {viewingItem && (
          <div className="space-y-5">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-3.5 rounded-xl bg-[#f4faf6] border border-[#dcece2]">
                <dt className="text-xs text-[#5b7f6d]">รหัสนัด (idappoint)</dt>
                <dd className="font-mono font-medium text-[#163024] mt-0.5 tabular-nums">
                  {viewingItem.idappoint}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f4faf6] border border-[#dcece2]">
                <dt className="text-xs text-[#5b7f6d]">HN</dt>
                <dd className="font-mono font-medium text-[#163024] mt-0.5 tabular-nums">
                  {viewingItem.hn ?? '-'}
                </dd>
              </div>
              <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#f4faf6] border border-[#dcece2]">
                <dt className="text-xs text-[#5b7f6d]">ชื่อ-นามสกุล</dt>
                <dd className="font-semibold text-base text-[#163024] mt-0.5">
                  {viewingItem.fname || '-'}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f4faf6] border border-[#dcece2]">
                <dt className="text-xs text-[#5b7f6d]">วันนัด</dt>
                <dd className="font-mono font-medium text-[#163024] mt-0.5 tabular-nums">
                  {viewingItem.appointdate || '-'}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f4faf6] border border-[#dcece2]">
                <dt className="text-xs text-[#5b7f6d]">เวลานัด</dt>
                <dd className="font-mono font-medium text-[#163024] mt-0.5 tabular-nums">
                  {viewingItem.appoint_time || '-'}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f4faf6] border border-[#dcece2]">
                <dt className="text-xs text-[#5b7f6d]">รหัสคลินิก (appoint_dept)</dt>
                <dd className="font-mono text-[#163024] mt-0.5">
                  {viewingItem.appoint_dept || '-'}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f4faf6] border border-[#dcece2]">
                <dt className="text-xs text-[#5b7f6d]">คลินิก</dt>
                <dd className="font-medium text-[#163024] mt-0.5">
                  {viewingItem.deptDesc || '-'}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f4faf6] border border-[#dcece2]">
                <dt className="text-xs text-[#5b7f6d]">สถานะ</dt>
                <dd className="mt-1">{renderStatusInline(viewingItem.status)}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f4faf6] border border-[#dcece2]">
                <dt className="text-xs text-[#5b7f6d]">ผล</dt>
                <dd className="text-[#163024] mt-0.5">{viewingItem.result || '-'}</dd>
              </div>
            </dl>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#e5f1ea]">
              <button
                type="button"
                onClick={() => setViewingItem(null)}
                className="px-4 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-white text-[#1e4332] hover:bg-[#f2f9f5]"
              >
                ปิด
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = viewingItem;
                  setViewingItem(null);
                  openEditModal(target);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339]"
              >
                <Pencil className="w-4 h-4" />
                <span>แก้ไขรายการนี้</span>
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Edit / Create Modal */}
      <ModalShell
        open={editingOpen}
        onClose={() => setEditingOpen(false)}
        title={isNewRecord ? 'เพิ่มข้อมูลการนัดหมาย (tblMeete)' : 'แก้ไขข้อมูลการนัดหมาย (tblMeete)'}
        subtitle="ระบุรายละเอียดให้ครบถ้วน ระบบจะแสดงสถานะผ่าน Sweet Alert ขณะบันทึก"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                รหัสนัด (idappoint) <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="text"
                required
                readOnly={!isNewRecord}
                value={form.idappoint}
                onChange={(e) => setForm({ ...form, idappoint: e.target.value })}
                className={`w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] ${
                  !isNewRecord ? 'bg-[#eef6f1] text-[#5b7f6d]' : 'bg-white text-[#163024]'
                } focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                HN <span className="text-[#b91c1c]">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={form.hn}
                  onChange={(e) => setForm({ ...form, hn: e.target.value })}
                  placeholder="ระบุรหัส HN"
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
                />
                <button
                  type="button"
                  onClick={handleLookupHn}
                  disabled={hnLookupLoading}
                  className="px-3 py-2 text-xs font-medium rounded-xl border border-[#cde3d5] bg-[#f2f9f5] text-[#1b6b4a] hover:bg-[#e1f1e7] whitespace-nowrap shrink-0"
                >
                  {hnLookupLoading ? 'กำลังหา...' : 'ดึงชื่อ'}
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#355948] mb-1">
                ชื่อ-นามสกุล <span className="text-[#b91c1c]">*</span>
              </label>
              <input
                type="text"
                required
                value={form.fname || ''}
                onChange={(e) => setForm({ ...form, fname: e.target.value })}
                placeholder="ชื่อ-นามสกุล บุคลากร"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                วันนัด
              </label>
              <input
                type="date"
                value={form.appointdate || ''}
                onChange={(e) => setForm({ ...form, appointdate: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                เวลานัด
              </label>
              <input
                type="text"
                value={form.appoint_time || ''}
                onChange={(e) => setForm({ ...form, appoint_time: e.target.value })}
                placeholder="เช่น 09:00"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                รหัสคลินิก (appoint_dept)
              </label>
              <input
                type="text"
                value={form.appoint_dept || ''}
                onChange={(e) => setForm({ ...form, appoint_dept: e.target.value })}
                placeholder="รหัสแผนก/คลินิก"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                คลินิก
              </label>
              <input
                type="text"
                value={form.deptDesc || ''}
                onChange={(e) => setForm({ ...form, deptDesc: e.target.value })}
                placeholder="ชื่อคลินิก / แผนก"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#355948] mb-1">
                สถานะ
              </label>
              <input
                type="text"
                list="tblmeete-status-list"
                value={form.status || ''}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                placeholder="เช่น รอนัด, มาตามนัด, เลื่อนนัด"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
              <datalist id="tblmeete-status-list">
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
                value={form.result || ''}
                onChange={(e) => setForm({ ...form, result: e.target.value })}
                placeholder="ผลการติดตาม / หมายเหตุ"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#e5f1ea]">
            <button
              type="button"
              onClick={() => setEditingOpen(false)}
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
