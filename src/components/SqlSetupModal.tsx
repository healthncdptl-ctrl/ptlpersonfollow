import { useEffect, useState } from 'react';
import { Copy, Check, Download, ShieldCheck } from 'lucide-react';
import { ModalShell } from './ModalShell';
import {
  SUPABASE_BMI_RLS_SQL,
  SUPABASE_FOLLOW_RLS_SQL,
  SUPABASE_ORG_RLS_SQL,
  SUPABASE_POSITION_RLS_SQL,
  SUPABASE_RLS_SQL,
  SUPABASE_WEEKLY_WEIGHT_RLS_SQL,
} from '../lib/sqlSetup';
import { showSaveSuccessAlert } from '../lib/alerts';

export type SqlScriptTab = 'tblbmi' | 'tblweight' | 'tblposition' | 'org' | 'follow' | 'all';

interface SqlSetupModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: SqlScriptTab;
}

export function SqlSetupModal({
  open,
  onClose,
  defaultTab = 'tblbmi',
}: SqlSetupModalProps) {
  const [copied, setCopied] = useState(false);
  const [scriptTab, setScriptTab] = useState<SqlScriptTab>(defaultTab);

  useEffect(() => {
    if (open) {
      setScriptTab(defaultTab);
    }
  }, [open, defaultTab]);

  const activeSql =
    scriptTab === 'tblbmi'
      ? SUPABASE_BMI_RLS_SQL
      : scriptTab === 'tblweight'
        ? SUPABASE_WEEKLY_WEIGHT_RLS_SQL
        : scriptTab === 'tblposition'
          ? SUPABASE_POSITION_RLS_SQL
          : scriptTab === 'org'
            ? SUPABASE_ORG_RLS_SQL
            : scriptTab === 'follow'
              ? SUPABASE_FOLLOW_RLS_SQL
              : SUPABASE_RLS_SQL;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeSql);
      setCopied(true);
      await showSaveSuccessAlert(
        'คัดลอกสคริปต์ SQL สำเร็จ',
        'นำไปวางใน Supabase SQL Editor แล้วกด Run เพื่อเปิดสิทธิ์และ RLS'
      );
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([activeSql], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      scriptTab === 'tblbmi'
        ? 'supabase_tblbmi_rls_setup.sql'
        : scriptTab === 'tblweight'
          ? 'supabase_tblweight_rls_setup.sql'
          : scriptTab === 'tblposition'
            ? 'supabase_tblposition_rls_setup.sql'
            : scriptTab === 'org'
              ? 'supabase_position_dept_setup.sql'
              : scriptTab === 'follow'
                ? 'supabase_follow_rls_setup.sql'
                : 'supabase_rls_setup.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="สคริปต์เปิดสิทธิ์ Schema และ RLS Policy (Supabase)"
      subtitle="สำหรับเปิดสิทธิ์เพิ่ม ลบ แก้ไข ค้นหา ในตาราง tblbmi, tblposition, tbldept, tblfollow, tblfollowresult และตารางทั้งหมด"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="p-4 rounded-xl bg-[#eef7f1] border border-[#cde3d5] text-sm text-[#1e4332] space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-[#145339]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>ขั้นตอนการเปิดสิทธิ์บน Supabase</span>
          </div>
          <ol className="list-decimal list-inside space-y-1 text-[#355948]">
            <li>เลือกชุดคำสั่ง SQL ที่ต้องการ แล้วกดปุ่ม "คัดลอกคำสั่ง SQL"</li>
            <li>เปิดหน้าต่าง Supabase Dashboard ของโปรเจกต์ แล้วไปที่เมนู SQL Editor</li>
            <li>วางคำสั่ง SQL แล้วกด Run จากนั้นกลับมาที่หน้านี้แล้วกด "รีเฟรช"</li>
          </ol>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#eef7f1] rounded-xl border border-[#d4e7db]">
            <button
              type="button"
              onClick={() => setScriptTab('tblbmi')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                scriptTab === 'tblbmi'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              tblbmi (ติดตามน้ำหนัก)
            </button>
            <button
              type="button"
              onClick={() => setScriptTab('tblweight')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                scriptTab === 'tblweight'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              tblweight (รายสัปดาห์)
            </button>
            <button
              type="button"
              onClick={() => setScriptTab('tblposition')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                scriptTab === 'tblposition'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              tblposition (ตำแหน่ง)
            </button>
            <button
              type="button"
              onClick={() => setScriptTab('org')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                scriptTab === 'org'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              tblposition & tbldept
            </button>
            <button
              type="button"
              onClick={() => setScriptTab('follow')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                scriptTab === 'follow'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              tblfollow & tblfollowresult
            </button>
            <button
              type="button"
              onClick={() => setScriptTab('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                scriptTab === 'all'
                  ? 'bg-white text-[#145339] shadow-xs'
                  : 'text-[#4e705f] hover:text-[#163024]'
              }`}
            >
              ทุกตาราง (9 ตาราง)
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border border-[#c5dfd0] bg-white text-[#1e4332] hover:bg-[#f2f9f5] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>ดาวน์โหลด .sql</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอกคำสั่ง SQL'}</span>
            </button>
          </div>
        </div>

        <pre className="p-4 rounded-xl bg-[#10261c] text-[#d9efe2] text-xs font-mono leading-relaxed overflow-x-auto max-h-96 border border-[#244c3a]">
          {activeSql}
        </pre>
      </div>
    </ModalShell>
  );
}
