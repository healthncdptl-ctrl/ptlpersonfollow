import { useState } from 'react';
import { Copy, Check, Download, ShieldCheck } from 'lucide-react';
import { ModalShell } from './ModalShell';
import { SUPABASE_RLS_SQL } from '../lib/sqlSetup';
import { showSaveSuccessAlert } from '../lib/alerts';

interface SqlSetupModalProps {
  open: boolean;
  onClose: () => void;
}

export function SqlSetupModal({ open, onClose }: SqlSetupModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_RLS_SQL);
      setCopied(true);
      await showSaveSuccessAlert(
        'คัดลอกสคริปต์ SQL สำเร็จ',
        'นำไปวางใน Supabase SQL Editor แล้วกด Run เพื่อเปิดสิทธิ์และ RLS ทั้ง 4 ตาราง'
      );
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([SUPABASE_RLS_SQL], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'supabase_rls_setup.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="สคริปต์เปิดสิทธิ์ Schema และ RLS Policy (Supabase)"
      subtitle="สำหรับเปิดสิทธิ์เพิ่ม ลบ แก้ไข ค้นหา ในตาราง tblpat, tblMeet, tblCal และ tblnoteex"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="p-4 rounded-xl bg-[#eef7f1] border border-[#cde3d5] text-sm text-[#1e4332] space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-[#145339]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>ขั้นตอนการเปิดสิทธิ์บน Supabase</span>
          </div>
          <ol className="list-decimal list-inside space-y-1 text-[#355948]">
            <li>กดปุ่ม "คัดลอกคำสั่ง SQL" ด้านล่าง</li>
            <li>เปิดหน้าต่าง Supabase Dashboard ของโปรเจกต์ แล้วไปที่เมนู SQL Editor</li>
            <li>วางคำสั่ง SQL แล้วกด Run จากนั้นกลับมาที่หน้านี้แล้วกด "โหลดข้อมูลใหม่"</li>
          </ol>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-mono text-[#4e705f]">
            public.tblpat · public.tblMeet · public.tblCal · public.tblnoteex
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-[#c5dfd0] bg-white text-[#1e4332] hover:bg-[#f2f9f5] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>ดาวน์โหลด .sql</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอกคำสั่ง SQL'}</span>
            </button>
          </div>
        </div>

        <pre className="p-4 rounded-xl bg-[#10261c] text-[#d9efe2] text-xs font-mono leading-relaxed overflow-x-auto max-h-96 border border-[#244c3a]">
          {SUPABASE_RLS_SQL}
        </pre>
      </div>
    </ModalShell>
  );
}
