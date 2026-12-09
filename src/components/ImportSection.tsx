import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import Swal from 'sweetalert2';
import {
  Upload,
  FileSpreadsheet,
  Download,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ClipboardPaste,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { showSaveErrorAlert, showSaveSuccessAlert } from '../lib/alerts';
import type { TblMeet } from '../types/database';

interface ImportSectionProps {
  onImportSuccess?: () => void;
  onGoToMeetings?: () => void;
}

type ImportSourceTab = 'file' | 'paste';
type ImportMode = 'upsert' | 'insert';

const BATCH_SIZE = 100;

const HEADER_ALIASES: Record<keyof TblMeet, string[]> = {
  idappoint: ['idappoint', 'id_appoint', 'appointid', 'appoint_id', 'id', 'รหัสนัด'],
  hn: ['hn', 'pt_hn', 'patient_hn'],
  fname: ['fname', 'fullname', 'full_name', 'ptname', 'name', 'ชื่อ-นามสกุล', 'ชื่อสกุล', 'ชื่อ'],
  appointdate: ['appointdate', 'appoint_date', 'nextdate', 'next_date', 'date', 'วันนัด'],
  appoint_time: ['appoint_time', 'appointtime', 'time', 'เวลานัด'],
  appoint_dept: ['appoint_dept', 'appointdept', 'dept', 'deptcode', 'dept_code', 'รหัสแผนก', 'รหัสคลินิก'],
  deptDesc: ['deptdesc', 'dept_desc', 'deptname', 'clinic', 'คลินิก', 'ชื่อคลินิก'],
  status: ['status', 'appoint_status', 'สถานะ'],
  result: ['result', 'note', 'outcome', 'ผล', 'ผลการติดตาม'],
};

function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function findFieldForHeader(header: string): keyof TblMeet | null {
  const norm = normalizeKey(header);
  for (const [field, aliases] of Object.entries(HEADER_ALIASES) as Array<
    [keyof TblMeet, string[]]
  >) {
    if (aliases.some((a) => normalizeKey(a) === norm)) {
      return field;
    }
  }
  return null;
}

function normalizeDateValue(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const y = parsed.y > 2400 ? parsed.y - 543 : parsed.y;
      return `${y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  const str = String(raw).trim();
  if (!str) return null;

  // YYYY-MM-DD (or BE YYYY-MM-DD)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(str);
  if (isoMatch) {
    let y = Number(isoMatch[1]);
    if (y > 2400) y -= 543;
    return `${y}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY (handles Thai BE years like 2569)
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(str);
  if (dmyMatch) {
    let y = Number(dmyMatch[3]);
    if (y > 2400) y -= 543;
    return `${y}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  return str;
}

function normalizeTimeValue(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && raw >= 0 && raw < 1) {
    const totalMinutes = Math.round(raw * 24 * 60);
    const hh = Math.floor(totalMinutes / 60);
    const mm = totalMinutes % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  const str = String(raw).trim();
  return str || null;
}

function mapRawRowToTblMeet(rawRow: Record<string, unknown>, rowIndex: number): TblMeet {
  const mapped: Partial<Record<keyof TblMeet, unknown>> = {};

  for (const [key, value] of Object.entries(rawRow)) {
    const field = findFieldForHeader(key);
    if (field) {
      mapped[field] = value;
    }
  }

  const rawId = mapped.idappoint;
  const idStr =
    rawId !== undefined && rawId !== null && String(rawId).trim() !== ''
      ? String(rawId).trim()
      : `IMP${Date.now().toString().slice(-6)}${String(rowIndex + 1).padStart(4, '0')}`;

  const rawHn = mapped.hn;
  let hnVal: number | string = '';
  if (rawHn !== undefined && rawHn !== null && String(rawHn).trim() !== '') {
    const trimmedHn = String(rawHn).trim();
    hnVal = /^\d+$/.test(trimmedHn) ? Number(trimmedHn) : trimmedHn;
  }

  const strOrNull = (v: unknown): string | null => {
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    return s === '' ? null : s;
  };

  return {
    idappoint: idStr,
    hn: hnVal,
    fname: strOrNull(mapped.fname),
    appointdate: normalizeDateValue(mapped.appointdate),
    appoint_time: normalizeTimeValue(mapped.appoint_time),
    appoint_dept: strOrNull(mapped.appoint_dept),
    deptDesc: strOrNull(mapped.deptDesc),
    status: strOrNull(mapped.status),
    result: strOrNull(mapped.result),
  };
}

function decodeTextBuffer(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  // If replacement char appears, fallback to Thai Windows-874 encoding
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('windows-874').decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8.replace(/^\uFEFF/, '');
}

export function ImportSection({ onImportSuccess, onGoToMeetings }: ImportSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceTab, setSourceTab] = useState<ImportSourceTab>('file');
  const [importMode, setImportMode] = useState<ImportMode>('upsert');
  const [fileName, setFileName] = useState<string>('');
  const [pasteText, setPasteText] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<TblMeet[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [lastImportedCount, setLastImportedCount] = useState<number | null>(null);

  const processObjects = (rawObjects: Record<string, unknown>[], sourceLabel: string) => {
    const nonEmpty = rawObjects.filter((obj) =>
      Object.values(obj).some((v) => v !== null && v !== undefined && String(v).trim() !== '')
    );
    if (nonEmpty.length === 0) {
      setParseError('ไม่พบข้อมูลแถวที่สามารถนำเข้าได้ กรุณาตรวจสอบหัวตาราง (Header)');
      setParsedRows([]);
      return;
    }

    const mapped = nonEmpty.map((row, idx) => mapRawRowToTblMeet(row, idx));
    setParsedRows(mapped);
    setFileName(sourceLabel);
    setParseError(null);
    setLastImportedCount(null);
  };

  const handleFile = async (file: File) => {
    setParseError(null);
    setLastImportedCount(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';

    try {
      if (ext === 'json') {
        const buffer = await file.arrayBuffer();
        const text = decodeTextBuffer(buffer);
        const json = JSON.parse(text);
        const arr = Array.isArray(json)
          ? json
          : Array.isArray(json?.data)
            ? json.data
            : Array.isArray(json?.rows)
              ? json.rows
              : null;
        if (!arr) {
          setParseError('ไฟล์ JSON ต้องเป็น Array ของข้อมูล tblMeet');
          return;
        }
        processObjects(arr as Record<string, unknown>[], file.name);
        return;
      }

      if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
        const buffer = await file.arrayBuffer();
        const text = decodeTextBuffer(buffer);
        const wb = XLSX.read(text, { type: 'string' });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
          defval: '',
        });
        processObjects(rows, file.name);
        return;
      }

      // Excel .xlsx / .xls
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: '',
      });
      processObjects(rows, file.name);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? `ไม่สามารถอ่านไฟล์ได้: ${err.message}`
          : 'ไม่สามารถอ่านไฟล์ได้ กรุณาตรวจสอบรูปแบบไฟล์'
      );
      setParsedRows([]);
    }
  };

  const handleParsePaste = () => {
    const trimmed = pasteText.trim();
    if (!trimmed) {
      setParseError('กรุณาวางข้อมูล CSV, TSV หรือ JSON ก่อนกดตรวจสอบข้อมูล');
      return;
    }

    try {
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        const json = JSON.parse(trimmed);
        const arr = Array.isArray(json)
          ? json
          : Array.isArray(json?.data)
            ? json.data
            : null;
        if (!arr) {
          setParseError('ข้อมูล JSON ต้องเป็น Array ของรายการ tblMeet');
          return;
        }
        processObjects(arr as Record<string, unknown>[], 'ข้อมูลที่วาง (JSON)');
        return;
      }

      const wb = XLSX.read(trimmed, { type: 'string' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: '',
      });
      processObjects(rows, 'ข้อมูลที่วาง (CSV/TSV)');
    } catch (err) {
      setParseError(
        err instanceof Error
          ? `ไม่สามารถแปลงข้อมูลที่วางได้: ${err.message}`
          : 'รูปแบบข้อมูลไม่ถูกต้อง'
      );
      setParsedRows([]);
    }
  };

  const handleDownloadTemplate = () => {
    const csvContent =
      '\uFEFFidappoint,hn,fname,appointdate,appoint_time,appoint_dept,deptDesc,status,result\n' +
      'APT261209001,693187,นาย พัสกร ทองพูล,2026-12-15,09:00,D01,คลินิกสุขภาพบุคลากร,รอนัด,\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tblMeet_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClear = () => {
    setParsedRows([]);
    setFileName('');
    setParseError(null);
    setLastImportedCount(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImportAppoint = async () => {
    if (parsedRows.length === 0) {
      await showSaveErrorAlert(
        'ยังไม่มีข้อมูลสำหรับนำเข้า',
        'กรุณาเลือกไฟล์ tblMeet (.xlsx, .csv, .json) หรือวางข้อมูลก่อนกดปุ่มนำเข้า appoint'
      );
      return;
    }

    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ยืนยันการนำเข้า appoint',
      text: `ต้องการนำเข้าข้อมูลจาก tblMeet จำนวน ${parsedRows.length.toLocaleString()} รายการ เข้าสู่ตาราง tblMeet บน Supabase ใช่หรือไม่?`,
      showCancelButton: true,
      confirmButtonText: 'นำเข้า appoint',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#1b6b4a',
      cancelButtonColor: '#64748b',
      reverseButtons: true,
    });

    if (!confirm.isConfirmed) return;

    Swal.fire({
      title: 'กำลังนำเข้าข้อมูล appoint...',
      text: `กำลังเตรียมข้อมูล 0 / ${parsedRows.length.toLocaleString()} รายการ`,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    let importedTotal = 0;

    try {
      for (let i = 0; i < parsedRows.length; i += BATCH_SIZE) {
        const batch = parsedRows.slice(i, i + BATCH_SIZE).map((r) => ({
          idappoint: r.idappoint,
          hn: r.hn === '' ? null : r.hn,
          fname: r.fname,
          appointdate: r.appointdate,
          appoint_time: r.appoint_time,
          appoint_dept: r.appoint_dept,
          deptDesc: r.deptDesc,
          status: r.status,
          result: r.result,
        }));

        const query =
          importMode === 'upsert'
            ? supabase.from('tblMeet').upsert(batch, { onConflict: 'idappoint' })
            : supabase.from('tblMeet').insert(batch);

        const { error } = await query;
        if (error) {
          const parsedErr = parseSupabaseError(error);
          await showSaveErrorAlert(
            'นำเข้า appoint ไม่สำเร็จ',
            `หยุดที่ชุดข้อมูลแถวที่ ${i + 1}-${Math.min(i + BATCH_SIZE, parsedRows.length)}: ${parsedErr.message}`
          );
          return;
        }

        importedTotal += batch.length;
        Swal.update({
          text: `กำลังบันทึกเข้า tblMeet: ${importedTotal.toLocaleString()} / ${parsedRows.length.toLocaleString()} รายการ`,
        });
      }

      setLastImportedCount(importedTotal);
      onImportSuccess?.();

      await showSaveSuccessAlert(
        'นำเข้า appoint สำเร็จ',
        `นำเข้าข้อมูลเข้าตาราง tblMeet จำนวน ${importedTotal.toLocaleString()} รายการเรียบร้อยแล้ว`
      );
    } catch (err) {
      const parsedErr = parseSupabaseError(err);
      await showSaveErrorAlert('นำเข้า appoint ไม่สำเร็จ', parsedErr.message);
    }
  };

  const previewRows = parsedRows.slice(0, 100);

  return (
    <section className="space-y-5">
      {/* Header & Action Bar */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">
              นำเข้าข้อมูลการนัดหมาย (tblMeet)
            </h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              นำเข้าข้อมูลจากไฟล์ tblMeet (.xlsx, .xls, .csv, .json) หรือวางข้อมูลเพื่อบันทึกลงตาราง tblMeet บน Supabase
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-[#f4faf6] text-[#1e4332] hover:bg-[#e3f2e8] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>ไฟล์ตัวอย่าง CSV</span>
            </button>
            <button
              type="button"
              onClick={handleImportAppoint}
              disabled={parsedRows.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>นำเข้า appoint</span>
            </button>
          </div>
        </div>

        {/* Source & Mode Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#ebf4ee]">
          <div className="inline-flex items-center gap-1 p-1 bg-[#eef7f1] rounded-xl border border-[#d4e7db] self-start">
            <button
              type="button"
              onClick={() => setSourceTab('file')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                sourceTab === 'file'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>เลือกไฟล์ tblMeet</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceTab('paste')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                sourceTab === 'paste'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              <ClipboardPaste className="w-4 h-4" />
              <span>วางข้อมูล (CSV/JSON)</span>
            </button>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#eef7f1] rounded-xl border border-[#d4e7db] self-start">
            <button
              type="button"
              onClick={() => setImportMode('upsert')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                importMode === 'upsert'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              เพิ่มใหม่ + อัปเดตรหัสซ้ำ (Upsert)
            </button>
            <button
              type="button"
              onClick={() => setImportMode('insert')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                importMode === 'insert'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              เพิ่มใหม่ทั้งหมด (Insert)
            </button>
          </div>
        </div>
      </div>

      {/* File Dropzone or Paste Box */}
      {sourceTab === 'file' ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleFile(dropped);
          }}
          className={`bg-white border-2 border-dashed rounded-2xl p-8 text-center transition-colors ${
            isDragging
              ? 'border-[#1b6b4a] bg-[#eaf6ef]'
              : 'border-[#bddcc9] hover:border-[#78b896]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.tsv,.txt,.json"
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) handleFile(picked);
            }}
          />

          <div className="max-w-md mx-auto space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#eaf6ef] text-[#1b6b4a] flex items-center justify-center mx-auto">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <p className="text-base font-semibold text-[#163024]">
                ลากไฟล์ tblMeet มาวางที่นี่ หรือเลือกไฟล์จากเครื่อง
              </p>
              <p className="text-sm text-[#4e705f] mt-1">
                รองรับไฟล์ .xlsx, .xls, .csv (UTF-8 / Windows-874) และ .json ที่มีคอลัมน์ idappoint, hn, fname, appointdate, appoint_time, appoint_dept, deptDesc, status, result
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors"
              >
                เลือกไฟล์ tblMeet
              </button>
              {parsedRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] bg-white text-[#b91c1c] hover:bg-[#fef2f2]"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>ล้างข้อมูล</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#d4e7db] rounded-2xl p-5 space-y-3">
          <label className="block text-sm font-medium text-[#163024]">
            วางข้อมูลจาก tblMeet (CSV / Tab-delimited จาก Excel / JSON Array)
          </label>
          <textarea
            rows={7}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={`idappoint,hn,fname,appointdate,appoint_time,appoint_dept,deptDesc,status,result\nAPT001,693187,นาย พัสกร ทองพูล,2026-12-15,09:00,D01,คลินิกทั่วไป,รอนัด,`}
            className="w-full p-3.5 text-xs font-mono rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
          />
          <div className="flex items-center justify-end gap-2.5">
            {parsedRows.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPasteText('');
                  handleClear();
                }}
                className="px-3.5 py-2 text-sm font-medium rounded-xl border border-[#cde3d5] text-[#4e705f] hover:bg-[#f2f9f5]"
              >
                ล้างข้อความ
              </button>
            )}
            <button
              type="button"
              onClick={handleParsePaste}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors"
            >
              ตรวจสอบข้อมูลที่วาง
            </button>
          </div>
        </div>
      )}

      {/* Error / Success Notices */}
      {parseError && (
        <div className="bg-[#fef2f2] border border-[#fecaca] rounded-2xl p-4 flex items-start gap-3 text-sm text-[#991b1b]">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{parseError}</span>
        </div>
      )}

      {lastImportedCount !== null && (
        <div className="bg-[#eef9f2] border border-[#a9dfc0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-medium text-[#145339]">
            <CheckCircle2 className="w-5 h-5 text-[#15803d] shrink-0" />
            <span>
              นำเข้าข้อมูลจำนวน {lastImportedCount.toLocaleString()} รายการ เข้าสู่ตาราง tblMeet เรียบร้อยแล้ว
            </span>
          </div>
          {onGoToMeetings && (
            <button
              type="button"
              onClick={onGoToMeetings}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] whitespace-nowrap shrink-0"
            >
              <span>ดูข้อมูลใน tblMeete</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Preview Table */}
      {parsedRows.length > 0 && (
        <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#f4faf6] border-b border-[#d4e7db] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-[#163024]">
              <span className="font-semibold">ตัวอย่างข้อมูลพร้อมนำเข้า:</span>{' '}
              <span className="text-[#4e705f]">{fileName}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-[#1b6b4a] font-semibold tabular-nums">
                พร้อมนำเข้า {parsedRows.length.toLocaleString()} รายการ
                {parsedRows.length > 100 ? ' (แสดง 100 แถวแรก)' : ''}
              </span>
              <button
                type="button"
                onClick={handleImportAppoint}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>นำเข้า appoint</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#eef7f1] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d]">
                  <th className="py-3 px-4 whitespace-nowrap">#</th>
                  <th className="py-3 px-4 whitespace-nowrap">idappoint</th>
                  <th className="py-3 px-4 whitespace-nowrap">HN</th>
                  <th className="py-3 px-4 whitespace-nowrap">ชื่อ-นามสกุล</th>
                  <th className="py-3 px-4 whitespace-nowrap">วันนัด</th>
                  <th className="py-3 px-4 whitespace-nowrap">เวลานัด</th>
                  <th className="py-3 px-4 whitespace-nowrap">appoint_dept</th>
                  <th className="py-3 px-4 whitespace-nowrap">คลินิก</th>
                  <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                  <th className="py-3 px-4 whitespace-nowrap">ผล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eaf3ed] text-sm">
                {previewRows.map((row, idx) => (
                  <tr key={`${row.idappoint}-${idx}`} className="hover:bg-[#f4faf6]">
                    <td className="py-2.5 px-4 font-mono text-xs text-[#618472] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#2a503d] tabular-nums whitespace-nowrap">
                      {row.idappoint}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                      {row.hn === '' ? '-' : row.hn}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#163024] whitespace-nowrap">
                      {row.fname || '-'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#2a503d] tabular-nums whitespace-nowrap">
                      {row.appointdate || '-'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#2a503d] tabular-nums whitespace-nowrap">
                      {row.appoint_time || '-'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#4e705f] whitespace-nowrap">
                      {row.appoint_dept || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-[#2a503d] whitespace-nowrap">
                      {row.deptDesc || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-[#1b6b4a] whitespace-nowrap">
                      {row.status || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-[#355948] max-w-[200px] truncate">
                      {row.result || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
