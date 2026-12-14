import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  ShieldAlert,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { confirmDeleteAlert, executeWithSavingAlert } from '../lib/alerts';
import { ModalShell } from './ModalShell';
import type { TblPosition } from '../types/database';

interface PositionSectionProps {
  onOpenSqlSetup: () => void;
  onCountChange?: (count: number) => void;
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

export function PositionSection({
  onOpenSqlSetup,
  onCountChange,
}: PositionSectionProps) {
  const [rows, setRows] = useState<TblPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [originalPosition, setOriginalPosition] = useState<string | null>(null);
  const [position, setPosition] = useState('');

  const tableNameRef = useRef<'tblposition' | 'tblpositon'>('tblposition');
  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  const fetchPositions = useCallback(async () => {
    setLoading(true);
    setPermissionError(null);
    setGeneralError(null);

    const runQuery = async (tbl: 'tblposition' | 'tblpositon') => {
      let q = supabase
        .from(tbl)
        .select('position', { count: 'exact' })
        .order('position', { ascending: true });
      if (searchTerm.trim()) {
        q = q.ilike('position', `%${searchTerm.trim()}%`);
      }
      return await q;
    };

    try {
      let res = await runQuery(tableNameRef.current);
      if (res.error && isMissingTableError(res.error)) {
        const altTable =
          tableNameRef.current === 'tblposition' ? 'tblpositon' : 'tblposition';
        const retry = await runQuery(altTable);
        if (!retry.error) {
          tableNameRef.current = altTable;
          res = retry;
        }
      }

      if (res.error) {
        const parsed = parseSupabaseError(res.error);
        if (parsed.isPermissionDenied || isMissingTableError(res.error)) {
          setPermissionError(parsed.message);
        } else {
          setGeneralError(parsed.message);
        }
        setRows([]);
        onCountChangeRef.current?.(0);
      } else {
        const list = (res.data || []) as TblPosition[];
        setRows(list);
        onCountChangeRef.current?.(res.count ?? list.length);
      }
    } catch (err) {
      setGeneralError(parseSupabaseError(err).message);
    } finally {
      setLoading(false);
    }
  }, [searchTerm]);

  useEffect(() => {
    fetchPositions();
  }, [fetchPositions]);

  const openCreateModal = () => {
    setOriginalPosition(null);
    setPosition('');
    setModalOpen(true);
  };

  const openEditModal = (item: TblPosition) => {
    setOriginalPosition(item.position);
    setPosition(item.position);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = position.trim();
    if (!cleaned) return;

    const isCreate = originalPosition === null;
    const res = await executeWithSavingAlert(
      async () => {
        const tbl = tableNameRef.current;
        if (isCreate) {
          return await supabase
            .from(tbl)
            .insert([{ position: cleaned }])
            .select();
        }
        return await supabase
          .from(tbl)
          .update({ position: cleaned })
          .eq('position', originalPosition)
          .select();
      },
      {
        loadingTitle: `กำลังบันทึกข้อมูลตำแหน่ง (${tableNameRef.current})...`,
        successTitle: isCreate ? 'เพิ่มตำแหน่งสำเร็จ' : 'แก้ไขตำแหน่งสำเร็จ',
        successText: `บันทึก "${cleaned}" เรียบร้อยแล้ว`,
        errorTitle: 'บันทึกข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      setModalOpen(false);
      fetchPositions();
    } else if (res.isPermissionDenied) {
      setPermissionError(
        'ยังไม่ได้เปิดสิทธิ์เข้าถึงตาราง tblposition หรือ Row Level Security (RLS)'
      );
    }
  };

  const handleDelete = async (item: TblPosition) => {
    const confirmed = await confirmDeleteAlert(item.position);
    if (!confirmed) return;

    const res = await executeWithSavingAlert(
      async () =>
        await supabase
          .from(tableNameRef.current)
          .delete()
          .eq('position', item.position),
      {
        loadingTitle: 'กำลังลบข้อมูลตำแหน่ง...',
        successTitle: 'ลบข้อมูลสำเร็จ',
        successText: `ลบตำแหน่ง "${item.position}" ออกจากระบบแล้ว`,
        errorTitle: 'ลบข้อมูลไม่สำเร็จ',
      }
    );

    if (res.ok) {
      fetchPositions();
    }
  };

  return (
    <section className="space-y-5">
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">
              ตำแหน่ง (tblposition)
            </h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              เพิ่ม ลบ แก้ไข และค้นหารายการตำแหน่งสำหรับใช้เป็นตัวเลือกในทะเบียนบุคลากร
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={fetchPositions}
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
              <span>เพิ่มตำแหน่ง</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#5b7f6d] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาตำแหน่ง..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] placeholder:text-[#7a9989] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
          />
        </div>
      </div>

      {permissionError && (
        <div className="bg-[#fef9ec] border border-[#ebd29a] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-[#78350f]">
                ยังไม่ได้สร้างหรือเปิดสิทธิ์ตาราง tblposition
              </h3>
              <p className="text-sm text-[#92400e]">{permissionError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSqlSetup}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-[#b45309] text-white hover:bg-[#92400e] whitespace-nowrap"
            >
              เปิดดูคำสั่ง SQL & RLS
            </button>
            <button
              type="button"
              onClick={fetchPositions}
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

      <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#eef7f1] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d]">
                <th className="py-3 px-4 w-16 text-center">#</th>
                <th className="py-3 px-4">ตำแหน่ง</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">จัดการ</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-[#eaf3ed] text-sm transition-opacity duration-150 ${
                loading && rows.length > 0 ? 'opacity-60' : ''
              }`}
            >
              {loading && rows.length === 0 ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[#eaf4ee] rounded w-8 mx-auto" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[#eaf4ee] rounded w-56" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[#eaf4ee] rounded w-16 ml-auto" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-12 px-4 text-center text-[#5b7f6d]">
                    {permissionError
                      ? 'รอการสร้างหรือเปิดสิทธิ์ตาราง tblposition ใน Supabase'
                      : 'ไม่พบข้อมูลตำแหน่งในตาราง tblposition'}
                  </td>
                </tr>
              ) : (
                rows.map((item, idx) => (
                  <tr
                    key={item.position}
                    className="hover:bg-[#f4faf6] transition-colors"
                  >
                    <td className="py-3 px-4 text-center font-mono text-xs text-[#5b7f6d] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#163024]">
                      {item.position}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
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
      </div>

      <ModalShell
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          originalPosition === null
            ? 'เพิ่มตำแหน่ง (tblposition)'
            : 'แก้ไขตำแหน่ง (tblposition)'
        }
        subtitle="ระบุชื่อตำแหน่งสำหรับใช้เป็นตัวเลือกในระบบ"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#355948] mb-1">
              ตำแหน่ง <span className="text-[#b91c1c]">*</span>
            </label>
            <input
              type="text"
              required
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              placeholder="เช่น พยาบาลวิชาชีพ, นักวิชาการสาธารณสุข, แพทย์"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#cde3d5] bg-white text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#e5f1ea]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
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
