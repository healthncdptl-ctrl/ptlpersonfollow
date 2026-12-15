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
  CalendarClock,
  Users,
  Briefcase,
  Building2,
  Scale,
  RefreshCw,
} from 'lucide-react';
import { supabase, parseSupabaseError } from '../lib/supabase';
import { showSaveErrorAlert, showSaveSuccessAlert } from '../lib/alerts';
import {
  computeBehaviorTotals,
  computeBmi,
  FINAL_BEHAVIOR_QUESTIONS,
  interpretAsianBmi,
  interpretBloodPressure,
  normalizeFrequencyOption,
  ROUND1_BEHAVIOR_QUESTIONS,
} from '../lib/bmiUtils';
import type { TblBmi, TblDept, TblMeet, TblPat, TblPosition } from '../types/database';

interface ImportSectionProps {
  onImportMeetSuccess?: () => void;
  onImportPatSuccess?: () => void;
  onImportPositionSuccess?: () => void;
  onImportDeptSuccess?: () => void;
  onImportBmiSuccess?: () => void;
  onGoToMeetings?: () => void;
  onGoToStaff?: () => void;
  onGoToPosition?: () => void;
  onGoToDept?: () => void;
  onGoToBmi?: () => void;
  patCount?: number | null;
}

type ImportTarget =
  | 'tblMeet'
  | 'tblpat'
  | 'tblposition'
  | 'tbldept'
  | 'tblbmi'
  | 'tblbmixUpdate';
type ImportSourceTab = 'file' | 'paste';
type ImportMode = 'upsert' | 'insert';

interface TblBmiMixUpdateRow {
  hn: number | string;
  beforeweight: number | null;
  beforebmi: number | null;
  f01: string | null;
  f02: string | null;
  f03: string | null;
  f04: string | null;
  f05: string | null;
  ex01: string | null;
  ex02: string | null;
  totalbev: number | null;
  perbev: number | null;
}

const BATCH_SIZE = 100;

const MEET_HEADER_ALIASES: Record<keyof TblMeet, string[]> = {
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

const PAT_HEADER_ALIASES: Record<keyof TblPat, string[]> = {
  hn: ['hn', 'pt_hn', 'patient_hn'],
  fname: ['fname', 'fullname', 'full_name', 'ptname', 'name', 'ชื่อ-นามสกุล', 'ชื่อสกุล', 'ชื่อ'],
  dept: ['dept', 'department', 'แผนก', 'หน่วยงาน'],
  position: ['position', 'pos', 'ตำแหน่ง'],
  mobile: ['mobile', 'tel', 'phone', 'เบอร์โทร', 'โทรศัพท์'],
  sex: ['sex', 'gender', 'เพศ'],
  age: ['age', 'อายุ'],
  dis: ['dis', 'disease', 'โรคประจำตัว'],
  hight: ['hight', 'height', 'ส่วนสูง'],
  weight: ['weight', 'น้ำหนัก'],
  bmi: ['bmi'],
  diastolic: ['diastolic', 'dia', 'dbp', 'ความดันล่าง'],
  systolic: ['systolic', 'sys', 'sbp', 'ความดันบน'],
  dm: ['dm', 'diabetes', 'เบาหวาน'],
  ht: ['ht', 'hypertension', 'ความดัน'],
  status: ['status', 'การจำหน่าย', 'จำหน่าย', 'สถานะ'],
};

const POSITION_HEADER_ALIASES: Record<keyof TblPosition, string[]> = {
  position: ['position', 'pos', 'positionname', 'ตำแหน่ง', 'ชื่อตำแหน่ง'],
};

const DEPT_HEADER_ALIASES: Record<keyof TblDept, string[]> = {
  dept: ['dept', 'department', 'deptname', 'หน่วยงาน', 'ชื่อหน่วยงาน', 'แผนก'],
  status: ['status', 'สถานะ', 'การจำหน่าย'],
};

const BMI_HEADER_ALIASES: Record<keyof TblBmi, string[]> = {
  hn: ['hn', 'pt_hn', 'patient_hn'],
  title: ['title', 'คำนำหน้า', 'คำนำหน้าชื่อ'],
  fname: ['fname', 'firstname', 'first_name', 'ชื่อ'],
  lname: ['lname', 'lastname', 'last_name', 'นามสกุล'],
  position: ['position', 'pos', 'ตำแหน่ง'],
  dept: ['dept', 'department', 'หน่วยงาน', 'แผนก'],
  mobile: ['mobile', 'tel', 'phone', 'เบอร์ติดต่อ', 'เบอร์โทร', 'โทรศัพท์'],
  team: ['team', 'ทีม'],
  sex: ['sex', 'gender', 'เพศ'],
  age: ['age', 'อายุ'],
  hight: ['hight', 'height', 'ส่วนสูง'],
  weight: ['weight', 'น้ำหนัก'],
  bmi: ['bmi', 'ดัชนีมวลกาย'],
  rebmi: ['rebmi', 're_bmi', 'แปลผลดัชนีมวลกาย', 'แปลผลbmi'],
  systolic: ['systolic', 'sys', 'sbp'],
  diastolic: ['diastolic', 'dia', 'dbp'],
  fbs: ['fbs'],
  dm: ['dm', 'โรคเบาหวาน', 'เบาหวาน'],
  rebp: ['rebp', 're_bp', 'แปลผลความดัน'],
  ht: ['ht', 'โรคความดันโลหิตสูง', 'ความดันโลหิตสูง'],
  beforeweight: ['beforeweight', 'before_weight', 'น้ำหนักธค', 'น้ำหนักธค.'],
  beforebmi: ['beforebmi', 'before_bmi', 'bmiธค', 'bmiธค.'],
  f01: ['f01'],
  f02: ['f02'],
  f03: ['f03'],
  f04: ['f04'],
  f05: ['f05'],
  ex01: ['ex01'],
  ex02: ['ex02'],
  totalbev: ['totalbev', 'total_bev', 'คะแนนรอบแรก'],
  perbev: ['perbev', 'per_bev', 'ร้อยละพฤติกรรมรอบแรก'],
  weight01: ['weight01', 'weight1', 'น้ำหนัก(1)', 'น้ำหนัก1'],
  bmi01: ['bmi01', 'bmi1', 'bmi(1)'],
  weight02: ['weight02', 'weight2', 'น้ำหนัก(2)', 'น้ำหนัก2'],
  bmi02: ['bmi02', 'bmi2', 'bmi(2)'],
  weight03: ['weight03', 'weight3', 'น้ำหนัก(3)', 'น้ำหนัก3'],
  bmi03: ['bmi03', 'bmi3', 'bmi(3)'],
  weight04: ['weight04', 'weight4', 'น้ำหนัก(4)', 'น้ำหนัก4'],
  bmi04: ['bmi04', 'bmi4', 'bmi(4)'],
  sf01: ['sf01'],
  sf02: ['sf02'],
  sf03: ['sf03'],
  sf04: ['sf04'],
  sf05: ['sf05'],
  sex01: ['sex01'],
  sex02: ['sex02'],
  totalfi: ['totalfi', 'total_fi', 'คะแนนรอบสุดท้าย'],
  perfi: ['perfi', 'per_fi', 'ร้อยละพฤติกรรมรอบสุดท้าย'],
  resultst: ['resultst', 'result_st', 'สรุปผลรอบแรก'],
  resultfinish: ['resultfinish', 'result_finish', 'สรุปผลรอบสุดท้าย'],
  status: ['status', 'สถานะ'],
};

const BMI_MIX_UPDATE_HEADER_ALIASES: Record<keyof TblBmiMixUpdateRow, string[]> = {
  hn: BMI_HEADER_ALIASES.hn,
  beforeweight: BMI_HEADER_ALIASES.beforeweight,
  beforebmi: BMI_HEADER_ALIASES.beforebmi,
  f01: BMI_HEADER_ALIASES.f01,
  f02: BMI_HEADER_ALIASES.f02,
  f03: BMI_HEADER_ALIASES.f03,
  f04: BMI_HEADER_ALIASES.f04,
  f05: BMI_HEADER_ALIASES.f05,
  ex01: BMI_HEADER_ALIASES.ex01,
  ex02: BMI_HEADER_ALIASES.ex02,
  totalbev: BMI_HEADER_ALIASES.totalbev,
  perbev: BMI_HEADER_ALIASES.perbev,
};

function isMissingTableError(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    String(err.message || '').toLowerCase().includes('could not find the table')
  );
}

function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function findFieldForHeader<T extends string>(
  header: string,
  aliasesMap: Record<T, string[]>
): T | null {
  const norm = normalizeKey(header);
  for (const [field, aliases] of Object.entries(aliasesMap) as Array<[T, string[]]>) {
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

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(str);
  if (isoMatch) {
    let y = Number(isoMatch[1]);
    if (y > 2400) y -= 543;
    return `${y}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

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

function toStrOrNull(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function toNumOrNull(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(String(v).trim());
  return Number.isFinite(n) ? n : null;
}

function mapRawRowToTblMeet(rawRow: Record<string, unknown>, rowIndex: number): TblMeet {
  const mapped: Partial<Record<keyof TblMeet, unknown>> = {};
  for (const [key, value] of Object.entries(rawRow)) {
    const field = findFieldForHeader(key, MEET_HEADER_ALIASES);
    if (field) mapped[field] = value;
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

  return {
    idappoint: idStr,
    hn: hnVal,
    fname: toStrOrNull(mapped.fname),
    appointdate: normalizeDateValue(mapped.appointdate),
    appoint_time: normalizeTimeValue(mapped.appoint_time),
    appoint_dept: toStrOrNull(mapped.appoint_dept),
    deptDesc: toStrOrNull(mapped.deptDesc),
    status: toStrOrNull(mapped.status),
    result: toStrOrNull(mapped.result),
  };
}

function mapRawRowToTblPat(rawRow: Record<string, unknown>): TblPat | null {
  const mapped: Partial<Record<keyof TblPat, unknown>> = {};
  for (const [key, value] of Object.entries(rawRow)) {
    const field = findFieldForHeader(key, PAT_HEADER_ALIASES);
    if (field) mapped[field] = value;
  }

  const hnNum = toNumOrNull(mapped.hn);
  if (hnNum === null) return null;

  const hight = toNumOrNull(mapped.hight);
  const weight = toNumOrNull(mapped.weight);
  let bmi = toNumOrNull(mapped.bmi);
  if (bmi === null && hight && weight && hight > 0) {
    const m = hight / 100;
    bmi = Number((weight / (m * m)).toFixed(2));
  }

  return {
    hn: hnNum,
    fname: toStrOrNull(mapped.fname) || '-',
    dept: toStrOrNull(mapped.dept),
    position: toStrOrNull(mapped.position),
    mobile: toStrOrNull(mapped.mobile),
    sex: toStrOrNull(mapped.sex),
    age: toNumOrNull(mapped.age),
    dis: toStrOrNull(mapped.dis),
    hight,
    weight,
    bmi,
    diastolic: toNumOrNull(mapped.diastolic),
    systolic: toNumOrNull(mapped.systolic),
    dm: toStrOrNull(mapped.dm),
    ht: toStrOrNull(mapped.ht),
    ...(mapped.status !== undefined ? { status: toStrOrNull(mapped.status) } : {}),
  };
}

function mapRawRowToTblPosition(rawRow: Record<string, unknown>): TblPosition | null {
  const mapped: Partial<Record<keyof TblPosition, unknown>> = {};
  for (const [key, value] of Object.entries(rawRow)) {
    const field = findFieldForHeader(key, POSITION_HEADER_ALIASES);
    if (field) mapped[field] = value;
  }

  let pos = toStrOrNull(mapped.position);
  if (!pos) {
    const firstNonEmpty = Object.values(rawRow)
      .map((v) => toStrOrNull(v))
      .find((v) => v !== null);
    pos = firstNonEmpty ?? null;
  }

  if (!pos) return null;
  return { position: pos };
}

function mapRawRowToTblDept(rawRow: Record<string, unknown>): TblDept | null {
  const mapped: Partial<Record<keyof TblDept, unknown>> = {};
  for (const [key, value] of Object.entries(rawRow)) {
    const field = findFieldForHeader(key, DEPT_HEADER_ALIASES);
    if (field) mapped[field] = value;
  }

  const dept = toStrOrNull(mapped.dept);
  if (!dept) return null;

  const rawStatus = toStrOrNull(mapped.status);
  const status = rawStatus === 'จำหน่าย' ? 'จำหน่าย' : rawStatus || 'ใช้งาน';

  return {
    dept,
    status,
  };
}

function mapRawRowToTblBmi(rawRow: Record<string, unknown>): TblBmi | null {
  const mapped: Partial<Record<keyof TblBmi, unknown>> = {};
  for (const [key, value] of Object.entries(rawRow)) {
    const field = findFieldForHeader(key, BMI_HEADER_ALIASES);
    if (field) mapped[field] = value;
  }

  const rawHn = toStrOrNull(mapped.hn);
  if (!rawHn) return null;
  const hn: number | string = /^\d+$/.test(rawHn) ? Number(rawHn) : rawHn;

  const hight = toNumOrNull(mapped.hight);
  const weight = toNumOrNull(mapped.weight);
  const bmi = toNumOrNull(mapped.bmi) ?? computeBmi(weight, hight);
  const rebmi = toStrOrNull(mapped.rebmi) || (bmi !== null ? interpretAsianBmi(bmi) : null);

  const systolic = toNumOrNull(mapped.systolic);
  const diastolic = toNumOrNull(mapped.diastolic);
  const rebp =
    toStrOrNull(mapped.rebp) ||
    (systolic !== null && diastolic !== null
      ? interpretBloodPressure(systolic, diastolic)
      : null);

  const beforeweight = toNumOrNull(mapped.beforeweight);
  const beforebmi = toNumOrNull(mapped.beforebmi) ?? computeBmi(beforeweight, hight);

  const weight01 = toNumOrNull(mapped.weight01);
  const bmi01 = toNumOrNull(mapped.bmi01) ?? computeBmi(weight01, hight);
  const weight02 = toNumOrNull(mapped.weight02);
  const bmi02 = toNumOrNull(mapped.bmi02) ?? computeBmi(weight02, hight);
  const weight03 = toNumOrNull(mapped.weight03);
  const bmi03 = toNumOrNull(mapped.bmi03) ?? computeBmi(weight03, hight);
  const weight04 = toNumOrNull(mapped.weight04);
  const bmi04 = toNumOrNull(mapped.bmi04) ?? computeBmi(weight04, hight);

  const normOpt = (v: unknown): string | null => {
    const s = toStrOrNull(v);
    return s ? normalizeFrequencyOption(s) : null;
  };

  const f01 = normOpt(mapped.f01);
  const f02 = normOpt(mapped.f02);
  const f03 = normOpt(mapped.f03);
  const f04 = normOpt(mapped.f04);
  const f05 = normOpt(mapped.f05);
  const ex01 = normOpt(mapped.ex01);
  const ex02 = normOpt(mapped.ex02);

  const r1Totals = computeBehaviorTotals(
    {
      f01: f01 || '',
      f02: f02 || '',
      f03: f03 || '',
      f04: f04 || '',
      f05: f05 || '',
      ex01: ex01 || '',
      ex02: ex02 || '',
    },
    ROUND1_BEHAVIOR_QUESTIONS
  );
  const totalbev = toNumOrNull(mapped.totalbev) ?? r1Totals.total;
  const perbev = toNumOrNull(mapped.perbev) ?? r1Totals.percent;

  const sf01 = normOpt(mapped.sf01);
  const sf02 = normOpt(mapped.sf02);
  const sf03 = normOpt(mapped.sf03);
  const sf04 = normOpt(mapped.sf04);
  const sf05 = normOpt(mapped.sf05);
  const sex01 = normOpt(mapped.sex01);
  const sex02 = normOpt(mapped.sex02);

  const rfTotals = computeBehaviorTotals(
    {
      sf01: sf01 || '',
      sf02: sf02 || '',
      sf03: sf03 || '',
      sf04: sf04 || '',
      sf05: sf05 || '',
      sex01: sex01 || '',
      sex02: sex02 || '',
    },
    FINAL_BEHAVIOR_QUESTIONS
  );
  const totalfi = toNumOrNull(mapped.totalfi) ?? rfTotals.total;
  const perfi = toNumOrNull(mapped.perfi) ?? rfTotals.percent;

  const resultst =
    toNumOrNull(mapped.resultst) ??
    (weight02 !== null && beforeweight !== null
      ? Number((weight02 - beforeweight).toFixed(2))
      : null);

  const resultfinish =
    toNumOrNull(mapped.resultfinish) ??
    (weight04 !== null && beforeweight !== null
      ? Number((weight04 - beforeweight).toFixed(2))
      : null);

  return {
    hn,
    title: toStrOrNull(mapped.title),
    fname: toStrOrNull(mapped.fname),
    lname: toStrOrNull(mapped.lname),
    position: toStrOrNull(mapped.position),
    dept: toStrOrNull(mapped.dept),
    mobile: toStrOrNull(mapped.mobile),
    team: toStrOrNull(mapped.team),
    sex: toStrOrNull(mapped.sex),
    age: toNumOrNull(mapped.age),
    hight,
    weight,
    bmi,
    rebmi: rebmi || null,
    systolic,
    diastolic,
    fbs: toNumOrNull(mapped.fbs),
    dm: toStrOrNull(mapped.dm),
    rebp: rebp || null,
    ht: toStrOrNull(mapped.ht),
    beforeweight,
    beforebmi,
    f01,
    f02,
    f03,
    f04,
    f05,
    ex01,
    ex02,
    totalbev,
    perbev,
    weight01,
    bmi01,
    weight02,
    bmi02,
    weight03,
    bmi03,
    weight04,
    bmi04,
    sf01,
    sf02,
    sf03,
    sf04,
    sf05,
    sex01,
    sex02,
    totalfi,
    perfi,
    resultst,
    resultfinish,
    status: toStrOrNull(mapped.status) || 'ปกติ',
  };
}

function mapRawRowToTblBmiMixUpdate(rawRow: Record<string, unknown>): TblBmiMixUpdateRow | null {
  const mapped: Partial<Record<keyof TblBmiMixUpdateRow, unknown>> = {};
  for (const [key, value] of Object.entries(rawRow)) {
    const field = findFieldForHeader(key, BMI_MIX_UPDATE_HEADER_ALIASES);
    if (field) mapped[field] = value;
  }

  const rawHn = toStrOrNull(mapped.hn);
  if (!rawHn) return null;
  const hn: number | string = /^\d+$/.test(rawHn) ? Number(rawHn) : rawHn;

  const normOpt = (v: unknown): string | null => {
    const s = toStrOrNull(v);
    return s ? normalizeFrequencyOption(s) : null;
  };

  const beforeweight = toNumOrNull(mapped.beforeweight);
  const beforebmi = toNumOrNull(mapped.beforebmi);
  const f01 = normOpt(mapped.f01);
  const f02 = normOpt(mapped.f02);
  const f03 = normOpt(mapped.f03);
  const f04 = normOpt(mapped.f04);
  const f05 = normOpt(mapped.f05);
  const ex01 = normOpt(mapped.ex01);
  const ex02 = normOpt(mapped.ex02);

  const r1Totals = computeBehaviorTotals(
    {
      f01: f01 || '',
      f02: f02 || '',
      f03: f03 || '',
      f04: f04 || '',
      f05: f05 || '',
      ex01: ex01 || '',
      ex02: ex02 || '',
    },
    ROUND1_BEHAVIOR_QUESTIONS
  );

  const totalbev = toNumOrNull(mapped.totalbev) ?? r1Totals.total;
  const perbev = toNumOrNull(mapped.perbev) ?? r1Totals.percent;

  return {
    hn,
    beforeweight,
    beforebmi,
    f01,
    f02,
    f03,
    f04,
    f05,
    ex01,
    ex02,
    totalbev,
    perbev,
  };
}

function decodeTextBuffer(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('windows-874').decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8.replace(/^\uFEFF/, '');
}

export function ImportSection({
  onImportMeetSuccess,
  onImportPatSuccess,
  onImportPositionSuccess,
  onImportDeptSuccess,
  onImportBmiSuccess,
  onGoToMeetings,
  onGoToStaff,
  onGoToPosition,
  onGoToDept,
  onGoToBmi,
  patCount,
}: ImportSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [target, setTarget] = useState<ImportTarget>('tblMeet');
  const [sourceTab, setSourceTab] = useState<ImportSourceTab>('file');
  const [importMode, setImportMode] = useState<ImportMode>('upsert');
  const [fileName, setFileName] = useState<string>('');
  const [pasteText, setPasteText] = useState<string>('');
  const [parsedMeetRows, setParsedMeetRows] = useState<TblMeet[]>([]);
  const [parsedPatRows, setParsedPatRows] = useState<TblPat[]>([]);
  const [parsedPositionRows, setParsedPositionRows] = useState<TblPosition[]>([]);
  const [parsedDeptRows, setParsedDeptRows] = useState<TblDept[]>([]);
  const [parsedBmiRows, setParsedBmiRows] = useState<TblBmi[]>([]);
  const [parsedBmiMixRows, setParsedBmiMixRows] = useState<TblBmiMixUpdateRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [lastImportedCount, setLastImportedCount] = useState<number | null>(null);
  const [lastUnmatchedCount, setLastUnmatchedCount] = useState<number>(0);
  const [lastImportedTarget, setLastImportedTarget] = useState<ImportTarget | null>(null);

  const activeRowsCount =
    target === 'tblMeet'
      ? parsedMeetRows.length
      : target === 'tblpat'
        ? parsedPatRows.length
        : target === 'tblposition'
          ? parsedPositionRows.length
          : target === 'tbldept'
            ? parsedDeptRows.length
            : target === 'tblbmi'
              ? parsedBmiRows.length
              : parsedBmiMixRows.length;

  const resetParsedState = () => {
    setParsedMeetRows([]);
    setParsedPatRows([]);
    setParsedPositionRows([]);
    setParsedDeptRows([]);
    setParsedBmiRows([]);
    setParsedBmiMixRows([]);
    setFileName('');
    setParseError(null);
    setLastImportedCount(null);
    setLastUnmatchedCount(0);
    setLastImportedTarget(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleTargetSwitch = (nextTarget: ImportTarget) => {
    if (nextTarget === target) return;
    setTarget(nextTarget);
    setPasteText('');
    resetParsedState();
  };

  const processObjects = (rawObjects: Record<string, unknown>[], sourceLabel: string) => {
    const nonEmpty = rawObjects.filter((obj) =>
      Object.values(obj).some((v) => v !== null && v !== undefined && String(v).trim() !== '')
    );
    if (nonEmpty.length === 0) {
      setParseError('ไม่พบข้อมูลแถวที่สามารถนำเข้าได้ กรุณาตรวจสอบหัวตาราง (Header)');
      setParsedMeetRows([]);
      setParsedPatRows([]);
      setParsedPositionRows([]);
      setParsedDeptRows([]);
      setParsedBmiRows([]);
      setParsedBmiMixRows([]);
      return;
    }

    if (target === 'tblMeet') {
      const mapped = nonEmpty.map((row, idx) => mapRawRowToTblMeet(row, idx));
      setParsedMeetRows(mapped);
      setParsedPatRows([]);
      setParsedPositionRows([]);
      setParsedDeptRows([]);
      setParsedBmiRows([]);
      setParsedBmiMixRows([]);
    } else if (target === 'tblpat') {
      const mapped = nonEmpty
        .map((row) => mapRawRowToTblPat(row))
        .filter((r): r is TblPat => r !== null);
      if (mapped.length === 0) {
        setParseError('ไม่พบรหัส HN ที่ถูกต้องในไฟล์ tblpat กรุณาตรวจสอบคอลัมน์ hn');
        setParsedPatRows([]);
        return;
      }
      setParsedPatRows(mapped);
      setParsedMeetRows([]);
      setParsedPositionRows([]);
      setParsedDeptRows([]);
      setParsedBmiRows([]);
      setParsedBmiMixRows([]);
    } else if (target === 'tblposition') {
      const dedupMap = new Map<string, TblPosition>();
      for (const row of nonEmpty) {
        const mapped = mapRawRowToTblPosition(row);
        if (mapped) dedupMap.set(mapped.position, mapped);
      }
      const mapped = Array.from(dedupMap.values());
      if (mapped.length === 0) {
        setParseError('ไม่พบข้อมูลตำแหน่งในไฟล์ กรุณาตรวจสอบคอลัมน์ position หรือ ตำแหน่ง');
        setParsedPositionRows([]);
        return;
      }
      setParsedPositionRows(mapped);
      setParsedMeetRows([]);
      setParsedPatRows([]);
      setParsedDeptRows([]);
      setParsedBmiRows([]);
      setParsedBmiMixRows([]);
    } else if (target === 'tbldept') {
      const dedupMap = new Map<string, TblDept>();
      for (const row of nonEmpty) {
        const mapped = mapRawRowToTblDept(row);
        if (mapped) dedupMap.set(mapped.dept, mapped);
      }
      const mapped = Array.from(dedupMap.values());
      if (mapped.length === 0) {
        setParseError('ไม่พบชื่อหน่วยงานในไฟล์ กรุณาตรวจสอบคอลัมน์ dept หรือ หน่วยงาน');
        setParsedDeptRows([]);
        return;
      }
      setParsedDeptRows(mapped);
      setParsedMeetRows([]);
      setParsedPatRows([]);
      setParsedPositionRows([]);
      setParsedBmiRows([]);
      setParsedBmiMixRows([]);
    } else if (target === 'tblbmi') {
      const dedupMap = new Map<string, TblBmi>();
      for (const row of nonEmpty) {
        const mapped = mapRawRowToTblBmi(row);
        if (mapped) dedupMap.set(String(mapped.hn), mapped);
      }
      const mapped = Array.from(dedupMap.values());
      if (mapped.length === 0) {
        setParseError('ไม่พบรหัส HN ที่ถูกต้องในไฟล์ tblbmi.xlsx กรุณาตรวจสอบคอลัมน์ hn');
        setParsedBmiRows([]);
        return;
      }
      setParsedBmiRows(mapped);
      setParsedMeetRows([]);
      setParsedPatRows([]);
      setParsedPositionRows([]);
      setParsedDeptRows([]);
      setParsedBmiMixRows([]);
    } else {
      const dedupMap = new Map<string, TblBmiMixUpdateRow>();
      for (const row of nonEmpty) {
        const mapped = mapRawRowToTblBmiMixUpdate(row);
        if (mapped) dedupMap.set(String(mapped.hn), mapped);
      }
      const mapped = Array.from(dedupMap.values());
      if (mapped.length === 0) {
        setParseError('ไม่พบรหัส HN ที่ถูกต้องในชีต tblbmix กรุณาตรวจสอบคอลัมน์ hn');
        setParsedBmiMixRows([]);
        return;
      }
      setParsedBmiMixRows(mapped);
      setParsedMeetRows([]);
      setParsedPatRows([]);
      setParsedPositionRows([]);
      setParsedDeptRows([]);
      setParsedBmiRows([]);
    }

    setFileName(sourceLabel);
    setParseError(null);
    setLastImportedCount(null);
    setLastUnmatchedCount(0);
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
          setParseError(`ไฟล์ JSON ต้องเป็น Array ของข้อมูล ${target}`);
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

      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      let selectedSheetName = wb.SheetNames[0];
      if (target === 'tblbmixUpdate') {
        const bmiMixSheet = wb.SheetNames.find(
          (name) => name.trim().toLowerCase() === 'tblbmix'
        );
        if (!bmiMixSheet) {
          setParseError(
            `ไม่พบชีตชื่อ "tblbmix" ในไฟล์ ${file.name} (พบชีต: ${wb.SheetNames.join(', ') || 'ไม่มี'})`
          );
          setParsedBmiMixRows([]);
          return;
        }
        selectedSheetName = bmiMixSheet;
      }
      const targetSheet = wb.Sheets[selectedSheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(targetSheet, {
        defval: '',
      });
      processObjects(
        rows,
        target === 'tblbmixUpdate'
          ? `${file.name} (Sheet: ${selectedSheetName})`
          : file.name
      );
    } catch (err) {
      setParseError(
        err instanceof Error
          ? `ไม่สามารถอ่านไฟล์ได้: ${err.message}`
          : 'ไม่สามารถอ่านไฟล์ได้ กรุณาตรวจสอบรูปแบบไฟล์'
      );
      setParsedMeetRows([]);
      setParsedPatRows([]);
      setParsedPositionRows([]);
      setParsedDeptRows([]);
      setParsedBmiRows([]);
      setParsedBmiMixRows([]);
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
          setParseError(`ข้อมูล JSON ต้องเป็น Array ของรายการ ${target}`);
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
      setParsedMeetRows([]);
      setParsedPatRows([]);
      setParsedPositionRows([]);
      setParsedDeptRows([]);
      setParsedBmiRows([]);
      setParsedBmiMixRows([]);
    }
  };

  const handleDownloadTemplate = () => {
    const csvContent =
      target === 'tblMeet'
        ? '\uFEFFidappoint,hn,fname,appointdate,appoint_time,appoint_dept,deptDesc,status,result\n' +
          'APT261209001,693187,นาย พัสกร ทองพูล,2026-12-15,09:00,D01,คลินิกสุขภาพบุคลากร,รอนัด,\n'
        : target === 'tblpat'
          ? '\uFEFFhn,fname,dept,position,mobile,sex,age,dis,hight,weight,bmi,diastolic,systolic,dm,ht,status\n' +
            '693187,นาย พัสกร ทองพูล,อายุรกรรม,พยาบาลวิชาชีพ,0812345678,ชาย,35,,172,68,22.99,80,120,n,n,ไม่จำหน่าย\n'
          : target === 'tblposition'
            ? '\uFEFFposition\nพยาบาลวิชาชีพ\nนักวิชาการสาธารณสุข\nแพทย์\n'
            : target === 'tbldept'
              ? '\uFEFFdept,status\nอายุรกรรม,ใช้งาน\nเวชศาสตร์ครอบครัว,ใช้งาน\n'
          : target === 'tblbmi'
            ? '\uFEFFhn,title,fname,lname,position,dept,mobile,team,sex,age,hight,weight,bmi,rebmi,systolic,diastolic,fbs,dm,rebp,ht,beforeweight,beforebmi,f01,f02,f03,f04,f05,ex01,ex02,totalbev,perbev,weight01,bmi01,weight02,bmi02,weight03,bmi03,weight04,bmi04,sf01,sf02,sf03,sf04,sf05,sex01,sex02,totalfi,perfi,resultst,resultfinish,status\n' +
              '693187,นาย,พัสกร,ทองพูล,พยาบาลวิชาชีพ,อายุรกรรม,0812345678,ทีม A,ชาย,35,172,70,23.66,น้ำหนักเกิน,120,80,95,n,ปกติ,n,70,23.66,4-5วัน,3วัน,3วัน,3วัน,6-7วัน,4-5วัน,6-7วัน,27,77.14,69,23.32,68,22.99,67.5,22.82,67,22.65,6-7วัน,1-2วัน,1-2วัน,1-2วัน,6-7วัน,6-7วัน,6-7วัน,32,91.43,-2,-3,ปกติ\n'
            : '\uFEFFhn,beforeweight,beforebmi,f01,f02,f03,f04,f05,ex01,ex02,totalbev,perbev\n' +
              '693187,70,23.66,4-5วัน,3วัน,3วัน,3วัน,6-7วัน,4-5วัน,6-7วัน,27,77.14\n';

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      target === 'tblposition'
        ? 'position_template.csv'
        : target === 'tbldept'
          ? 'dept_template.csv'
          : target === 'tblbmi'
            ? 'tblbmi_template.csv'
            : target === 'tblbmixUpdate'
              ? 'ptlriskbmi_tblbmix_template.csv'
              : `${target}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportAppoint = async () => {
    if (parsedMeetRows.length === 0) {
      await showSaveErrorAlert(
        'ยังไม่มีข้อมูลสำหรับนำเข้า',
        'กรุณาเลือกไฟล์ tblMeet (.xlsx, .csv, .json) หรือวางข้อมูลก่อนกดปุ่มนำเข้า appoint'
      );
      return;
    }

    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ยืนยันการนำเข้า appoint',
      text: `ต้องการนำเข้าข้อมูลจาก tblMeet จำนวน ${parsedMeetRows.length.toLocaleString()} รายการ เข้าสู่ตาราง tblMeet บน Supabase ใช่หรือไม่?`,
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
      text: `กำลังเตรียมข้อมูล 0 / ${parsedMeetRows.length.toLocaleString()} รายการ`,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    let importedTotal = 0;

    try {
      for (let i = 0; i < parsedMeetRows.length; i += BATCH_SIZE) {
        const batch = parsedMeetRows.slice(i, i + BATCH_SIZE).map((r) => ({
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
            `หยุดที่ชุดข้อมูลแถวที่ ${i + 1}-${Math.min(i + BATCH_SIZE, parsedMeetRows.length)}: ${parsedErr.message}`
          );
          return;
        }

        importedTotal += batch.length;
        Swal.update({
          text: `กำลังบันทึกเข้า tblMeet: ${importedTotal.toLocaleString()} / ${parsedMeetRows.length.toLocaleString()} รายการ`,
        });
      }

      setLastImportedCount(importedTotal);
      setLastImportedTarget('tblMeet');
      onImportMeetSuccess?.();

      await showSaveSuccessAlert(
        'นำเข้า appoint สำเร็จ',
        `นำเข้าข้อมูลเข้าตาราง tblMeet จำนวน ${importedTotal.toLocaleString()} รายการเรียบร้อยแล้ว`
      );
    } catch (err) {
      const parsedErr = parseSupabaseError(err);
      await showSaveErrorAlert('นำเข้า appoint ไม่สำเร็จ', parsedErr.message);
    }
  };

  const handleImportStaff = async () => {
    if (parsedPatRows.length === 0) {
      await showSaveErrorAlert(
        'ยังไม่มีข้อมูลบุคลากรสำหรับนำเข้า',
        'กรุณาเลือกไฟล์ tblpat (.xlsx, .csv, .json) หรือวางข้อมูลก่อนกดปุ่มนำเข้าบุคลากร'
      );
      return;
    }

    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ยืนยันการนำเข้าบุคลากร (tblpat)',
      text: `ต้องการนำเข้าข้อมูลจาก tblpat จำนวน ${parsedPatRows.length.toLocaleString()} รายการ เข้าสู่ตาราง tblpat บน Supabase ใช่หรือไม่?`,
      showCancelButton: true,
      confirmButtonText: 'นำเข้าบุคลากร',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#1b6b4a',
      cancelButtonColor: '#64748b',
      reverseButtons: true,
    });

    if (!confirm.isConfirmed) return;

    Swal.fire({
      title: 'กำลังนำเข้าข้อมูลบุคลากร...',
      text: `กำลังเตรียมข้อมูล 0 / ${parsedPatRows.length.toLocaleString()} รายการ`,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    let importedTotal = 0;

    try {
      for (let i = 0; i < parsedPatRows.length; i += BATCH_SIZE) {
        const batch = parsedPatRows.slice(i, i + BATCH_SIZE);

        const query =
          importMode === 'upsert'
            ? supabase.from('tblpat').upsert(batch, { onConflict: 'hn' })
            : supabase.from('tblpat').insert(batch);

        const { error } = await query;
        if (error) {
          const parsedErr = parseSupabaseError(error);
          await showSaveErrorAlert(
            'นำเข้าบุคลากรไม่สำเร็จ',
            `หยุดที่ชุดข้อมูลแถวที่ ${i + 1}-${Math.min(i + BATCH_SIZE, parsedPatRows.length)}: ${parsedErr.message}`
          );
          return;
        }

        importedTotal += batch.length;
        Swal.update({
          text: `กำลังบันทึกเข้า tblpat: ${importedTotal.toLocaleString()} / ${parsedPatRows.length.toLocaleString()} รายการ`,
        });
      }

      setLastImportedCount(importedTotal);
      setLastImportedTarget('tblpat');
      onImportPatSuccess?.();

      await showSaveSuccessAlert(
        'นำเข้าบุคลากรสำเร็จ',
        `นำเข้าข้อมูลเข้าตาราง tblpat จำนวน ${importedTotal.toLocaleString()} รายการเรียบร้อยแล้ว`
      );
    } catch (err) {
      const parsedErr = parseSupabaseError(err);
      await showSaveErrorAlert('นำเข้าบุคลากรไม่สำเร็จ', parsedErr.message);
    }
  };

  const handleDeleteAllTblPat = async () => {
    const countNote =
      patCount != null ? ` (ปัจจุบันมี ${patCount.toLocaleString()} รายการ)` : '';

    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'ยืนยันการลบข้อมูลตาราง tblpat',
      html: `คุณต้องการลบข้อมูลทั้งหมดในตาราง <b>tblpat</b>${countNote} ออกจากฐานข้อมูล Supabase ใช่หรือไม่?<br/><span style="font-size:0.85rem;color:#b91c1c;">การลบนี้ไม่สามารถย้อนกลับได้ กรุณาพิมพ์คำว่า <b>ลบทั้งหมด</b> เพื่อยืนยัน</span>`,
      input: 'text',
      inputPlaceholder: 'พิมพ์คำว่า ลบทั้งหมด',
      showCancelButton: true,
      confirmButtonText: 'ลบข้อมูล tblpat',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#b91c1c',
      cancelButtonColor: '#64748b',
      reverseButtons: true,
      preConfirm: (val) => {
        if (String(val || '').trim() !== 'ลบทั้งหมด') {
          Swal.showValidationMessage('กรุณาพิมพ์คำว่า "ลบทั้งหมด" เพื่อยืนยันการลบข้อมูล');
          return false;
        }
        return true;
      },
    });

    if (!confirm.isConfirmed) return;

    Swal.fire({
      title: 'กำลังลบข้อมูลตาราง tblpat...',
      text: 'กรุณารอสักครู่ ระบบกำลังลบข้อมูลออกจาก Supabase',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    try {
      const { error } = await supabase.from('tblpat').delete().not('hn', 'is', null);
      if (error) {
        const parsedErr = parseSupabaseError(error);
        await showSaveErrorAlert('ลบข้อมูล tblpat ไม่สำเร็จ', parsedErr.message);
        return;
      }

      onImportPatSuccess?.();
      await showSaveSuccessAlert(
        'ลบข้อมูล tblpat สำเร็จ',
        'ลบข้อมูลทั้งหมดในตาราง tblpat บน Supabase เรียบร้อยแล้ว'
      );
    } catch (err) {
      const parsedErr = parseSupabaseError(err);
      await showSaveErrorAlert('ลบข้อมูล tblpat ไม่สำเร็จ', parsedErr.message);
    }
  };

  const handleImportPosition = async () => {
    if (parsedPositionRows.length === 0) {
      await showSaveErrorAlert(
        'ยังไม่มีข้อมูลตำแหน่งสำหรับนำเข้า',
        'กรุณาเลือกไฟล์ position.xlsx (.xlsx, .csv, .json) หรือวางข้อมูลก่อนกดปุ่มนำเข้าตำแหน่ง'
      );
      return;
    }

    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ยืนยันการนำเข้าตำแหน่ง',
      text: `ต้องการนำเข้าข้อมูลตำแหน่ง จำนวน ${parsedPositionRows.length.toLocaleString()} รายการ เข้าสู่ตาราง tblposition บน Supabase ใช่หรือไม่?`,
      showCancelButton: true,
      confirmButtonText: 'นำเข้าตำแหน่ง',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#1b6b4a',
      cancelButtonColor: '#64748b',
      reverseButtons: true,
    });

    if (!confirm.isConfirmed) return;

    Swal.fire({
      title: 'กำลังนำเข้าข้อมูลตำแหน่ง...',
      text: `กำลังเตรียมข้อมูล 0 / ${parsedPositionRows.length.toLocaleString()} รายการ`,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    let importedTotal = 0;
    let activeTable: 'tblposition' | 'tblpositon' = 'tblposition';

    try {
      for (let i = 0; i < parsedPositionRows.length; i += BATCH_SIZE) {
        const batch = parsedPositionRows.slice(i, i + BATCH_SIZE);

        const runWrite = (tbl: 'tblposition' | 'tblpositon') =>
          importMode === 'upsert'
            ? supabase.from(tbl).upsert(batch, { onConflict: 'position' })
            : supabase.from(tbl).insert(batch);

        let { error } = await runWrite(activeTable);
        if (error && isMissingTableError(error)) {
          const altTable: 'tblposition' | 'tblpositon' =
            activeTable === 'tblposition' ? 'tblpositon' : 'tblposition';
          const retry = await runWrite(altTable);
          if (!retry.error) {
            activeTable = altTable;
            error = null;
          } else {
            error = retry.error;
          }
        }

        if (error) {
          const parsedErr = parseSupabaseError(error);
          await showSaveErrorAlert(
            'นำเข้าตำแหน่งไม่สำเร็จ',
            `หยุดที่ชุดข้อมูลแถวที่ ${i + 1}-${Math.min(i + BATCH_SIZE, parsedPositionRows.length)}: ${parsedErr.message}`
          );
          return;
        }

        importedTotal += batch.length;
        Swal.update({
          text: `กำลังบันทึกเข้า ${activeTable}: ${importedTotal.toLocaleString()} / ${parsedPositionRows.length.toLocaleString()} รายการ`,
        });
      }

      setLastImportedCount(importedTotal);
      setLastImportedTarget('tblposition');
      onImportPositionSuccess?.();

      await showSaveSuccessAlert(
        'นำเข้าตำแหน่งสำเร็จ',
        `นำเข้าข้อมูลเข้าตาราง ${activeTable} จำนวน ${importedTotal.toLocaleString()} รายการเรียบร้อยแล้ว`
      );
    } catch (err) {
      const parsedErr = parseSupabaseError(err);
      await showSaveErrorAlert('นำเข้าตำแหน่งไม่สำเร็จ', parsedErr.message);
    }
  };

  const handleImportDept = async () => {
    if (parsedDeptRows.length === 0) {
      await showSaveErrorAlert(
        'ยังไม่มีข้อมูลหน่วยงานสำหรับนำเข้า',
        'กรุณาเลือกไฟล์ dept.xlsx (.xlsx, .csv, .json) หรือวางข้อมูลก่อนกดปุ่มนำเข้าหน่วยงาน'
      );
      return;
    }

    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ยืนยันการนำเข้าหน่วยงาน',
      text: `ต้องการนำเข้าข้อมูลหน่วยงาน จำนวน ${parsedDeptRows.length.toLocaleString()} รายการ เข้าสู่ตาราง tbldept บน Supabase ใช่หรือไม่?`,
      showCancelButton: true,
      confirmButtonText: 'นำเข้าหน่วยงาน',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#1b6b4a',
      cancelButtonColor: '#64748b',
      reverseButtons: true,
    });

    if (!confirm.isConfirmed) return;

    Swal.fire({
      title: 'กำลังนำเข้าข้อมูลหน่วยงาน...',
      text: `กำลังเตรียมข้อมูล 0 / ${parsedDeptRows.length.toLocaleString()} รายการ`,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    let importedTotal = 0;

    try {
      for (let i = 0; i < parsedDeptRows.length; i += BATCH_SIZE) {
        const batch = parsedDeptRows.slice(i, i + BATCH_SIZE);

        const query =
          importMode === 'upsert'
            ? supabase.from('tbldept').upsert(batch, { onConflict: 'dept' })
            : supabase.from('tbldept').insert(batch);

        const { error } = await query;
        if (error) {
          const parsedErr = parseSupabaseError(error);
          await showSaveErrorAlert(
            'นำเข้าหน่วยงานไม่สำเร็จ',
            `หยุดที่ชุดข้อมูลแถวที่ ${i + 1}-${Math.min(i + BATCH_SIZE, parsedDeptRows.length)}: ${parsedErr.message}`
          );
          return;
        }

        importedTotal += batch.length;
        Swal.update({
          text: `กำลังบันทึกเข้า tbldept: ${importedTotal.toLocaleString()} / ${parsedDeptRows.length.toLocaleString()} รายการ`,
        });
      }

      setLastImportedCount(importedTotal);
      setLastImportedTarget('tbldept');
      onImportDeptSuccess?.();

      await showSaveSuccessAlert(
        'นำเข้าหน่วยงานสำเร็จ',
        `นำเข้าข้อมูลเข้าตาราง tbldept จำนวน ${importedTotal.toLocaleString()} รายการเรียบร้อยแล้ว`
      );
    } catch (err) {
      const parsedErr = parseSupabaseError(err);
      await showSaveErrorAlert('นำเข้าหน่วยงานไม่สำเร็จ', parsedErr.message);
    }
  };

  const handleImportBmi = async () => {
    if (parsedBmiRows.length === 0) {
      await showSaveErrorAlert(
        'ยังไม่มีข้อมูล BMI สำหรับนำเข้า',
        'กรุณาเลือกไฟล์ tblbmi.xlsx (.xlsx, .csv, .json) หรือวางข้อมูลก่อนกดปุ่มนำเข้าbmi'
      );
      return;
    }

    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ยืนยันการนำเข้าbmi (tblbmi)',
      text: `ต้องการนำเข้าข้อมูลจากไฟล์ tblbmi จำนวน ${parsedBmiRows.length.toLocaleString()} รายการ เข้าสู่ตาราง tblbmi บน Supabase ใช่หรือไม่?`,
      showCancelButton: true,
      confirmButtonText: 'นำเข้าbmi',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#be185d',
      cancelButtonColor: '#64748b',
      reverseButtons: true,
    });

    if (!confirm.isConfirmed) return;

    Swal.fire({
      title: 'กำลังนำเข้าข้อมูล tblbmi...',
      text: `กำลังเตรียมข้อมูล 0 / ${parsedBmiRows.length.toLocaleString()} รายการ`,
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    let importedTotal = 0;

    try {
      for (let i = 0; i < parsedBmiRows.length; i += BATCH_SIZE) {
        const batch = parsedBmiRows.slice(i, i + BATCH_SIZE);

        const query =
          importMode === 'upsert'
            ? supabase.from('tblbmi').upsert(batch, { onConflict: 'hn' })
            : supabase.from('tblbmi').insert(batch);

        const { error } = await query;
        if (error) {
          const parsedErr = parseSupabaseError(error);
          await showSaveErrorAlert(
            'นำเข้าbmi ไม่สำเร็จ',
            `หยุดที่ชุดข้อมูลแถวที่ ${i + 1}-${Math.min(i + BATCH_SIZE, parsedBmiRows.length)}: ${parsedErr.message}`
          );
          return;
        }

        importedTotal += batch.length;
        Swal.update({
          text: `กำลังบันทึกเข้า tblbmi: ${importedTotal.toLocaleString()} / ${parsedBmiRows.length.toLocaleString()} รายการ`,
        });
      }

      setLastImportedCount(importedTotal);
      setLastImportedTarget('tblbmi');
      onImportBmiSuccess?.();

      await showSaveSuccessAlert(
        'นำเข้าbmi สำเร็จ',
        `นำเข้าข้อมูลเข้าตาราง tblbmi จำนวน ${importedTotal.toLocaleString()} รายการเรียบร้อยแล้ว`
      );
    } catch (err) {
      const parsedErr = parseSupabaseError(err);
      await showSaveErrorAlert('นำเข้าbmi ไม่สำเร็จ', parsedErr.message);
    }
  };

  const handleImportBmiMixUpdate = async () => {
    if (parsedBmiMixRows.length === 0) {
      await showSaveErrorAlert(
        'ยังไม่มีข้อมูลสำหรับอัปเดต',
        'กรุณาเลือกไฟล์ ptlriskbmi_sorted_f01.xlsx (ชีต tblbmix) ก่อนกดปุ่มอัปเดตข้อมูลจาก tblbmix'
      );
      return;
    }

    const confirm = await Swal.fire({
      icon: 'question',
      title: 'ยืนยันการอัปเดต tblbmi จากชีต tblbmix',
      text: `ต้องการจับคู่ HN จากชีต tblbmix จำนวน ${parsedBmiMixRows.length.toLocaleString()} รายการ เพื่ออัปเดตฟิลด์ beforeweight, beforebmi, f01-f05, ex01-ex02, totalbev, perbev เข้าสู่ตาราง tblbmi ใช่หรือไม่?`,
      showCancelButton: true,
      confirmButtonText: 'อัปเดต tblbmi',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#be185d',
      cancelButtonColor: '#64748b',
      reverseButtons: true,
    });

    if (!confirm.isConfirmed) return;

    Swal.fire({
      title: 'กำลังจับคู่ HN ในตาราง tblbmi...',
      text: 'กำลังโหลดรายการ HN ที่มีอยู่ในตาราง tblbmi บน Supabase',
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

    try {
      const existingByKey = new Map<string, { hn: number | string; hight: number | null }>();
      const PAGE_SIZE = 1000;
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from('tblbmi')
          .select('hn, hight')
          .range(from, from + PAGE_SIZE - 1);

        if (error) {
          const parsedErr = parseSupabaseError(error);
          await showSaveErrorAlert('โหลดข้อมูล tblbmi ไม่สำเร็จ', parsedErr.message);
          return;
        }

        const rows = (data || []) as Array<{ hn: number | string | null; hight: number | null }>;
        for (const r of rows) {
          if (r.hn === null || r.hn === undefined || String(r.hn).trim() === '') continue;
          const exactKey = String(r.hn).trim();
          const entry = { hn: r.hn, hight: r.hight ?? null };
          existingByKey.set(exactKey, entry);
          if (/^\d+$/.test(exactKey)) {
            existingByKey.set(String(Number(exactKey)), entry);
          }
        }

        if (rows.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }

      const matchedTasks: Array<{
        targetHn: number | string;
        payload: Omit<TblBmiMixUpdateRow, 'hn'>;
      }> = [];
      let unmatchedCount = 0;

      for (const row of parsedBmiMixRows) {
        const rawKey = String(row.hn).trim();
        const match =
          existingByKey.get(rawKey) ??
          (/^\d+$/.test(rawKey) ? existingByKey.get(String(Number(rawKey))) : undefined);

        if (!match) {
          unmatchedCount += 1;
          continue;
        }

        const resolvedBeforeBmi =
          row.beforebmi !== null
            ? row.beforebmi
            : row.beforeweight !== null && match.hight && Number(match.hight) > 0
              ? computeBmi(row.beforeweight, match.hight)
              : null;

        matchedTasks.push({
          targetHn: match.hn,
          payload: {
            beforeweight: row.beforeweight,
            beforebmi: resolvedBeforeBmi,
            f01: row.f01,
            f02: row.f02,
            f03: row.f03,
            f04: row.f04,
            f05: row.f05,
            ex01: row.ex01,
            ex02: row.ex02,
            totalbev: row.totalbev,
            perbev: row.perbev,
          },
        });
      }

      if (matchedTasks.length === 0) {
        await showSaveErrorAlert(
          'ไม่พบ HN ที่ตรงกันในตาราง tblbmi',
          `ตรวจสอบข้อมูล ${parsedBmiMixRows.length.toLocaleString()} รายการจากชีต tblbmix แล้ว ไม่พบรหัส HN ที่ตรงกับ tblbmi.hn`
        );
        return;
      }

      const UPDATE_CHUNK_SIZE = 15;
      let updatedTotal = 0;

      Swal.update({
        title: 'กำลังอัปเดตข้อมูลลงตาราง tblbmi...',
        text: `พบ HN ที่ตรงกัน ${matchedTasks.length.toLocaleString()} รายการ — อัปเดตแล้ว 0 / ${matchedTasks.length.toLocaleString()}`,
      });

      for (let i = 0; i < matchedTasks.length; i += UPDATE_CHUNK_SIZE) {
        const chunk = matchedTasks.slice(i, i + UPDATE_CHUNK_SIZE);
        const results = await Promise.all(
          chunk.map((item) =>
            supabase.from('tblbmi').update(item.payload).eq('hn', item.targetHn)
          )
        );

        const failedResult = results.find((res) => res.error);
        if (failedResult?.error) {
          const parsedErr = parseSupabaseError(failedResult.error);
          await showSaveErrorAlert(
            'อัปเดต tblbmi ไม่สำเร็จ',
            `หยุดที่รายการ ${i + 1}-${Math.min(i + UPDATE_CHUNK_SIZE, matchedTasks.length)}: ${parsedErr.message}`
          );
          return;
        }

        updatedTotal += chunk.length;
        Swal.update({
          text: `กำลังอัปเดตตาราง tblbmi: ${updatedTotal.toLocaleString()} / ${matchedTasks.length.toLocaleString()} รายการ`,
        });
      }

      setLastImportedCount(updatedTotal);
      setLastUnmatchedCount(unmatchedCount);
      setLastImportedTarget('tblbmixUpdate');
      onImportBmiSuccess?.();

      const summaryDetail =
        unmatchedCount > 0
          ? `อัปเดตข้อมูลลงตาราง tblbmi จำนวน ${updatedTotal.toLocaleString()} รายการเรียบร้อยแล้ว (ข้าม ${unmatchedCount.toLocaleString()} รายการที่ HN ไม่ตรงกับ tblbmi)`
          : `อัปเดตข้อมูลลงตาราง tblbmi จำนวน ${updatedTotal.toLocaleString()} รายการเรียบร้อยแล้ว`;

      await showSaveSuccessAlert('อัปเดตข้อมูลจาก tblbmix สำเร็จ', summaryDetail);
    } catch (err) {
      const parsedErr = parseSupabaseError(err);
      await showSaveErrorAlert('อัปเดต tblbmi ไม่สำเร็จ', parsedErr.message);
    }
  };

  const previewMeetRows = parsedMeetRows.slice(0, 100);
  const previewPatRows = parsedPatRows.slice(0, 100);
  const previewPositionRows = parsedPositionRows.slice(0, 100);
  const previewDeptRows = parsedDeptRows.slice(0, 100);
  const previewBmiRows = parsedBmiRows.slice(0, 100);
  const previewBmiMixRows = parsedBmiMixRows.slice(0, 100);

  return (
    <section className="space-y-5">
      {/* Target Switcher & Action Bar */}
      <div className="bg-white border border-[#d4e7db] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#163024]">
              {target === 'tblMeet'
                ? 'นำเข้าข้อมูลการนัดหมาย (tblMeet)'
                : target === 'tblpat'
                  ? 'นำเข้าข้อมูลบุคลากร (tblpat)'
                  : target === 'tblposition'
                    ? 'นำเข้าข้อมูลตำแหน่ง (tblposition)'
                    : target === 'tbldept'
                      ? 'นำเข้าข้อมูลหน่วยงาน (tbldept)'
                      : target === 'tblbmi'
                        ? 'นำเข้าข้อมูลติดตามน้ำหนัก BMI (tblbmi)'
                        : 'อัปเดตข้อมูลรอบแรกจากชีต tblbmix เข้าสู่ tblbmi'}
            </h2>
            <p className="text-sm text-[#4e705f] mt-0.5">
              {target === 'tblMeet'
                ? 'นำเข้าข้อมูลจากไฟล์ tblMeet (.xlsx, .xls, .csv, .json) เข้าสู่ตาราง tblMeet บน Supabase'
                : target === 'tblpat'
                  ? 'นำเข้าข้อมูลจากไฟล์ tblpat (.xlsx, .xls, .csv, .json) เข้าสู่ตาราง tblpat หรือจัดการลบข้อมูลตาราง tblpat'
                  : target === 'tblposition'
                    ? 'นำเข้าข้อมูลจากไฟล์ position.xlsx (.xlsx, .xls, .csv, .json) เข้าสู่ตาราง tblposition บน Supabase'
                    : target === 'tbldept'
                      ? 'นำเข้าข้อมูลจากไฟล์ dept.xlsx (.xlsx, .xls, .csv, .json) เข้าสู่ตาราง tbldept บน Supabase'
                      : target === 'tblbmi'
                        ? 'นำเข้าข้อมูลจากไฟล์ tblbmi.xlsx (.xlsx, .xls, .csv, .json) เข้าสู่ตาราง tblbmi บน Supabase'
                        : 'อ่านชีต tblbmix จากไฟล์ ptlriskbmi_sorted_f01.xlsx เพื่อจับคู่ HN และอัปเดต beforeweight, beforebmi, f01-f05, ex01-ex02, totalbev, perbev ในตาราง tblbmi'}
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

            {target === 'tblMeet' && (
              <button
                type="button"
                onClick={handleImportAppoint}
                disabled={parsedMeetRows.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>นำเข้า appoint</span>
              </button>
            )}

            {target === 'tblpat' && (
              <>
                <button
                  type="button"
                  onClick={handleDeleteAllTblPat}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl border border-[#f5c2c2] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2] transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>ลบข้อมูล tblpat</span>
                </button>
                <button
                  type="button"
                  onClick={handleImportStaff}
                  disabled={parsedPatRows.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4" />
                  <span>นำเข้าบุคลากร</span>
                </button>
              </>
            )}

            {target === 'tblposition' && (
              <button
                type="button"
                onClick={handleImportPosition}
                disabled={parsedPositionRows.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>นำเข้าตำแหน่ง</span>
              </button>
            )}

            {target === 'tbldept' && (
              <button
                type="button"
                onClick={handleImportDept}
                disabled={parsedDeptRows.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>นำเข้าหน่วยงาน</span>
              </button>
            )}

            {target === 'tblbmi' && (
              <button
                type="button"
                onClick={handleImportBmi}
                disabled={parsedBmiRows.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>นำเข้าbmi</span>
              </button>
            )}

            {target === 'tblbmixUpdate' && (
              <button
                type="button"
                onClick={handleImportBmiMixUpdate}
                disabled={parsedBmiMixRows.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
                <span>อัปเดตข้อมูลจาก tblbmix</span>
              </button>
            )}
          </div>
        </div>

        {/* Target Table Segmented Control */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-2 border-t border-[#ebf4ee]">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#e5f3ea] rounded-xl border border-[#c5dfd0] self-start">
            <button
              type="button"
              onClick={() => handleTargetSwitch('tblMeet')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                target === 'tblMeet'
                  ? 'bg-[#1b6b4a] text-white shadow-xs'
                  : 'text-[#244a38] hover:text-[#145339]'
              }`}
            >
              <CalendarClock className="w-4 h-4" />
              <span>นำเข้า appoint (tblMeet)</span>
            </button>
            <button
              type="button"
              onClick={() => handleTargetSwitch('tblpat')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                target === 'tblpat'
                  ? 'bg-[#1b6b4a] text-white shadow-xs'
                  : 'text-[#244a38] hover:text-[#145339]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>นำเข้าบุคลากร (tblpat)</span>
            </button>
            <button
              type="button"
              onClick={() => handleTargetSwitch('tblposition')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                target === 'tblposition'
                  ? 'bg-[#1b6b4a] text-white shadow-xs'
                  : 'text-[#244a38] hover:text-[#145339]'
              }`}
            >
              <Briefcase className="w-4 h-4" />
              <span>นำเข้าตำแหน่ง</span>
            </button>
            <button
              type="button"
              onClick={() => handleTargetSwitch('tbldept')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                target === 'tbldept'
                  ? 'bg-[#1b6b4a] text-white shadow-xs'
                  : 'text-[#244a38] hover:text-[#145339]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>นำเข้าหน่วยงาน</span>
            </button>
            <button
              type="button"
              onClick={() => handleTargetSwitch('tblbmi')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                target === 'tblbmi'
                  ? 'bg-[#be185d] text-white shadow-xs'
                  : 'text-[#831843] hover:text-[#9d174d]'
              }`}
            >
              <Scale className="w-4 h-4" />
              <span>นำเข้าbmi</span>
            </button>
            <button
              type="button"
              onClick={() => handleTargetSwitch('tblbmixUpdate')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                target === 'tblbmixUpdate'
                  ? 'bg-[#be185d] text-white shadow-xs'
                  : 'text-[#831843] hover:text-[#9d174d]'
              }`}
            >
              <RefreshCw className="w-4 h-4" />
              <span>อัปเดต tblbmix</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1 p-1 bg-[#eef7f1] rounded-xl border border-[#d4e7db]">
              <button
                type="button"
                onClick={() => setSourceTab('file')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  sourceTab === 'file'
                    ? 'bg-white text-[#145339] shadow-xs'
                    : 'text-[#4e705f] hover:text-[#163024]'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>เลือกไฟล์</span>
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('paste')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  sourceTab === 'paste'
                    ? 'bg-white text-[#145339] shadow-xs'
                    : 'text-[#4e705f] hover:text-[#163024]'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>วางข้อมูล</span>
              </button>
            </div>

            {target === 'tblbmixUpdate' ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-[#fdf2f7] border border-[#f3c4da] text-[#9d174d]">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>อัปเดตเฉพาะ HN ที่ตรงกับ tblbmi</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1 p-1 bg-[#eef7f1] rounded-xl border border-[#d4e7db]">
                <button
                  type="button"
                  onClick={() => setImportMode('upsert')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    importMode === 'upsert'
                      ? 'bg-white text-[#145339] shadow-xs'
                      : 'text-[#4e705f] hover:text-[#163024]'
                  }`}
                >
                  Upsert (อัปเดตซ้ำ)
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
                  Insert (เพิ่มใหม่)
                </button>
              </div>
            )}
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

          <div className="max-w-lg mx-auto space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#eaf6ef] text-[#1b6b4a] flex items-center justify-center mx-auto">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <p className="text-base font-semibold text-[#163024]">
                ลากไฟล์{' '}
                {target === 'tblposition'
                  ? 'position.xlsx'
                  : target === 'tbldept'
                    ? 'dept.xlsx'
                    : target === 'tblbmi'
                      ? 'tblbmi.xlsx'
                      : target === 'tblbmixUpdate'
                        ? 'ptlriskbmi_sorted_f01.xlsx (ชีต tblbmix)'
                        : target}{' '}
                มาวางที่นี่ หรือเลือกไฟล์จากเครื่อง
              </p>
              <p className="text-sm text-[#4e705f] mt-1">
                {target === 'tblMeet'
                  ? 'รองรับ .xlsx, .xls, .csv, .json ที่มีคอลัมน์ idappoint, hn, fname, appointdate, appoint_time, appoint_dept, deptDesc, status, result'
                  : target === 'tblpat'
                    ? 'รองรับ .xlsx, .xls, .csv, .json ที่มีคอลัมน์ hn, fname, dept, position, mobile, sex, age, dis, hight, weight, bmi, diastolic, systolic, dm, ht, status'
                    : target === 'tblposition'
                      ? 'รองรับ .xlsx, .xls, .csv, .json ที่มีคอลัมน์ position (ตำแหน่ง)'
                      : target === 'tbldept'
                        ? 'รองรับ .xlsx, .xls, .csv, .json ที่มีคอลัมน์ dept (หน่วยงาน) และ status (สถานะ: ใช้งาน / จำหน่าย)'
                        : target === 'tblbmi'
                          ? 'รองรับ .xlsx, .xls, .csv, .json จาก tblbmi.xlsx ที่มีคอลัมน์ hn, title, fname, lname, position, dept, team, beforeweight, weight01-04, f01-ex02, sf01-sex02, status ฯลฯ'
                          : 'อ่านเฉพาะชีต tblbmix เพื่อจับคู่ hn กับตาราง tblbmi และอัปเดตฟิลด์ beforeweight, beforebmi, f01, f02, f03, f04, f05, ex01, ex02, totalbev, perbev'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`px-4 py-2 text-sm font-medium rounded-xl text-white transition-colors ${
                  target === 'tblbmi' || target === 'tblbmixUpdate'
                    ? 'bg-[#be185d] hover:bg-[#9d174d]'
                    : 'bg-[#1b6b4a] hover:bg-[#145339]'
                }`}
              >
                เลือกไฟล์{' '}
                {target === 'tblposition'
                  ? 'position.xlsx'
                  : target === 'tbldept'
                    ? 'dept.xlsx'
                    : target === 'tblbmi'
                      ? 'tblbmi.xlsx'
                      : target === 'tblbmixUpdate'
                        ? 'ptlriskbmi_sorted_f01.xlsx'
                        : target}
              </button>
              {activeRowsCount > 0 && (
                <button
                  type="button"
                  onClick={resetParsedState}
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
            วางข้อมูลจาก {target === 'tblbmixUpdate' ? 'ชีต tblbmix' : target} (CSV / Tab-delimited จาก Excel / JSON Array)
          </label>
          <textarea
            rows={7}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={
              target === 'tblMeet'
                ? 'idappoint,hn,fname,appointdate,appoint_time,appoint_dept,deptDesc,status,result\nAPT001,693187,นาย พัสกร ทองพูล,2026-12-15,09:00,D01,คลินิกทั่วไป,รอนัด,'
                : target === 'tblpat'
                  ? 'hn,fname,dept,position,mobile,sex,age,dis,hight,weight,bmi,diastolic,systolic,dm,ht,status\n693187,นาย พัสกร ทองพูล,อายุรกรรม,พยาบาล,0812345678,ชาย,35,,172,68,22.99,80,120,n,n,ไม่จำหน่าย'
                  : target === 'tblposition'
                    ? 'position\nพยาบาลวิชาชีพ\nนักวิชาการสาธารณสุข\nแพทย์'
                    : target === 'tbldept'
                      ? 'dept,status\nอายุรกรรม,ใช้งาน\nเวชศาสตร์ครอบครัว,ใช้งาน'
                      : target === 'tblbmi'
                        ? 'hn,title,fname,lname,position,dept,team,hight,weight,beforeweight,status\n693187,นาย,พัสกร,ทองพูล,พยาบาลวิชาชีพ,อายุรกรรม,ทีม A,172,70,70,ปกติ'
                        : 'hn,beforeweight,beforebmi,f01,f02,f03,f04,f05,ex01,ex02,totalbev,perbev\n693187,70,23.66,4-5วัน,3วัน,3วัน,3วัน,6-7วัน,4-5วัน,6-7วัน,27,77.14'
            }
            className="w-full p-3.5 text-xs font-mono rounded-xl border border-[#cde3d5] bg-[#f8fcfa] text-[#163024] focus:outline-none focus:ring-2 focus:ring-[#1b6b4a]/25 focus:border-[#1b6b4a]"
          />
          <div className="flex items-center justify-end gap-2.5">
            {activeRowsCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPasteText('');
                  resetParsedState();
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
              {lastImportedTarget === 'tblbmixUpdate'
                ? `อัปเดตข้อมูลจากชีต tblbmix เข้าสู่ตาราง tblbmi จำนวน ${lastImportedCount.toLocaleString()} รายการเรียบร้อยแล้ว${
                    lastUnmatchedCount > 0
                      ? ` (ไม่พบ HN ใน tblbmi ${lastUnmatchedCount.toLocaleString()} รายการ)`
                      : ''
                  }`
                : `นำเข้าข้อมูลจำนวน ${lastImportedCount.toLocaleString()} รายการ เข้าสู่ตาราง ${lastImportedTarget} เรียบร้อยแล้ว`}
            </span>
          </div>
          {lastImportedTarget === 'tblMeet' && onGoToMeetings && (
            <button
              type="button"
              onClick={onGoToMeetings}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] whitespace-nowrap shrink-0"
            >
              <span>ดูข้อมูลใน tblMeete</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {lastImportedTarget === 'tblpat' && onGoToStaff && (
            <button
              type="button"
              onClick={onGoToStaff}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] whitespace-nowrap shrink-0"
            >
              <span>ดูข้อมูลในทะเบียนบุคลากร</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {lastImportedTarget === 'tblposition' && onGoToPosition && (
            <button
              type="button"
              onClick={onGoToPosition}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] whitespace-nowrap shrink-0"
            >
              <span>ดูข้อมูลในเมนูตำแหน่ง</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {lastImportedTarget === 'tbldept' && onGoToDept && (
            <button
              type="button"
              onClick={onGoToDept}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] whitespace-nowrap shrink-0"
            >
              <span>ดูข้อมูลในเมนูหน่วยงาน</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {(lastImportedTarget === 'tblbmi' || lastImportedTarget === 'tblbmixUpdate') && onGoToBmi && (
            <button
              type="button"
              onClick={onGoToBmi}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] whitespace-nowrap shrink-0"
            >
              <span>ดูข้อมูลในเมนูติดตามน้ำหนัก</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Preview Table: tblMeet */}
      {target === 'tblMeet' && parsedMeetRows.length > 0 && (
        <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#f4faf6] border-b border-[#d4e7db] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-[#163024]">
              <span className="font-semibold">ตัวอย่างข้อมูล tblMeet พร้อมนำเข้า:</span>{' '}
              <span className="text-[#4e705f]">{fileName}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-[#1b6b4a] font-semibold tabular-nums">
                พร้อมนำเข้า {parsedMeetRows.length.toLocaleString()} รายการ
                {parsedMeetRows.length > 100 ? ' (แสดง 100 แถวแรก)' : ''}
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
                {previewMeetRows.map((row, idx) => (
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

      {/* Preview Table: tblpat */}
      {target === 'tblpat' && parsedPatRows.length > 0 && (
        <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#f4faf6] border-b border-[#d4e7db] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-[#163024]">
              <span className="font-semibold">ตัวอย่างข้อมูล tblpat พร้อมนำเข้า:</span>{' '}
              <span className="text-[#4e705f]">{fileName}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-[#1b6b4a] font-semibold tabular-nums">
                พร้อมนำเข้า {parsedPatRows.length.toLocaleString()} รายการ
                {parsedPatRows.length > 100 ? ' (แสดง 100 แถวแรก)' : ''}
              </span>
              <button
                type="button"
                onClick={handleImportStaff}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>นำเข้าบุคลากร</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#eef7f1] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d]">
                  <th className="py-3 px-4 whitespace-nowrap">#</th>
                  <th className="py-3 px-4 whitespace-nowrap">HN</th>
                  <th className="py-3 px-4 whitespace-nowrap">ชื่อ-นามสกุล</th>
                  <th className="py-3 px-4 whitespace-nowrap">แผนก</th>
                  <th className="py-3 px-4 whitespace-nowrap">ตำแหน่ง</th>
                  <th className="py-3 px-4 whitespace-nowrap">โทร</th>
                  <th className="py-3 px-4 whitespace-nowrap">เพศ/อายุ</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">BMI</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">BP</th>
                  <th className="py-3 px-4 whitespace-nowrap">DM</th>
                  <th className="py-3 px-4 whitespace-nowrap">HT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eaf3ed] text-sm">
                {previewPatRows.map((row, idx) => (
                  <tr key={`${row.hn}-${idx}`} className="hover:bg-[#f4faf6]">
                    <td className="py-2.5 px-4 font-mono text-xs text-[#618472] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                      {row.hn}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#163024] whitespace-nowrap">
                      {row.fname}
                    </td>
                    <td className="py-2.5 px-4 text-[#355948] whitespace-nowrap">
                      {row.dept || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-[#355948] whitespace-nowrap">
                      {row.position || '-'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#355948] tabular-nums whitespace-nowrap">
                      {row.mobile || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-[#355948] tabular-nums whitespace-nowrap">
                      {row.sex || row.age != null
                        ? `${row.sex || '-'} · ${row.age ?? '-'}`
                        : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#163024] tabular-nums whitespace-nowrap">
                      {row.bmi ?? '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#355948] tabular-nums whitespace-nowrap">
                      {row.systolic || row.diastolic
                        ? `${row.systolic ?? '-'}/${row.diastolic ?? '-'}`
                        : '-'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#1b6b4a] whitespace-nowrap">
                      {row.dm || '-'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#1b6b4a] whitespace-nowrap">
                      {row.ht || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Table: tblposition */}
      {target === 'tblposition' && parsedPositionRows.length > 0 && (
        <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#f4faf6] border-b border-[#d4e7db] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-[#163024]">
              <span className="font-semibold">ตัวอย่างข้อมูลตำแหน่ง (tblposition) พร้อมนำเข้า:</span>{' '}
              <span className="text-[#4e705f]">{fileName}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-[#1b6b4a] font-semibold tabular-nums">
                พร้อมนำเข้า {parsedPositionRows.length.toLocaleString()} รายการ
                {parsedPositionRows.length > 100 ? ' (แสดง 100 แถวแรก)' : ''}
              </span>
              <button
                type="button"
                onClick={handleImportPosition}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>นำเข้าตำแหน่ง</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#eef7f1] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d]">
                  <th className="py-3 px-4 w-16 whitespace-nowrap">#</th>
                  <th className="py-3 px-4 whitespace-nowrap">ตำแหน่ง</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eaf3ed] text-sm">
                {previewPositionRows.map((row, idx) => (
                  <tr key={`${row.position}-${idx}`} className="hover:bg-[#f4faf6]">
                    <td className="py-2.5 px-4 font-mono text-xs text-[#618472] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#163024]">
                      {row.position}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Table: tbldept */}
      {target === 'tbldept' && parsedDeptRows.length > 0 && (
        <div className="bg-white border border-[#d4e7db] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#f4faf6] border-b border-[#d4e7db] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-[#163024]">
              <span className="font-semibold">ตัวอย่างข้อมูลหน่วยงาน (tbldept) พร้อมนำเข้า:</span>{' '}
              <span className="text-[#4e705f]">{fileName}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-[#1b6b4a] font-semibold tabular-nums">
                พร้อมนำเข้า {parsedDeptRows.length.toLocaleString()} รายการ
                {parsedDeptRows.length > 100 ? ' (แสดง 100 แถวแรก)' : ''}
              </span>
              <button
                type="button"
                onClick={handleImportDept}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#1b6b4a] text-white hover:bg-[#145339] transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>นำเข้าหน่วยงาน</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#eef7f1] border-b border-[#d4e7db] text-xs font-semibold text-[#2a503d]">
                  <th className="py-3 px-4 w-16 whitespace-nowrap">#</th>
                  <th className="py-3 px-4 whitespace-nowrap">หน่วยงาน</th>
                  <th className="py-3 px-4 w-36 whitespace-nowrap">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eaf3ed] text-sm">
                {previewDeptRows.map((row, idx) => (
                  <tr key={`${row.dept}-${idx}`} className="hover:bg-[#f4faf6]">
                    <td className="py-2.5 px-4 font-mono text-xs text-[#618472] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#163024]">
                      {row.dept}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block text-xs font-medium px-2 py-0.5 rounded-md ${
                          row.status === 'จำหน่าย'
                            ? 'bg-[#fef2f2] text-[#991b1b]'
                            : 'bg-[#e8f6ee] text-[#145339]'
                        }`}
                      >
                        {row.status || 'ใช้งาน'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Table: tblbmi */}
      {target === 'tblbmi' && parsedBmiRows.length > 0 && (
        <div className="bg-white border border-[#f3c4da] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#fdf2f7] border-b border-[#f3c4da] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-[#831843]">
              <span className="font-semibold">ตัวอย่างข้อมูล tblbmi พร้อมนำเข้า:</span>{' '}
              <span className="text-[#9d174d]">{fileName}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-[#be185d] font-semibold tabular-nums">
                พร้อมนำเข้า {parsedBmiRows.length.toLocaleString()} รายการ
                {parsedBmiRows.length > 100 ? ' (แสดง 100 แถวแรก)' : ''}
              </span>
              <button
                type="button"
                onClick={handleImportBmi}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>นำเข้าbmi</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#fce7f3] border-b border-[#f3c4da] text-xs font-semibold text-[#831843]">
                  <th className="py-3 px-4 whitespace-nowrap">#</th>
                  <th className="py-3 px-4 whitespace-nowrap">HN</th>
                  <th className="py-3 px-4 whitespace-nowrap">ชื่อ-นามสกุล</th>
                  <th className="py-3 px-4 whitespace-nowrap">ตำแหน่ง</th>
                  <th className="py-3 px-4 whitespace-nowrap">หน่วยงาน</th>
                  <th className="py-3 px-4 whitespace-nowrap">ทีม</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">ธ.ค. (นน./BMI)</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">ครั้ง 1 / 2</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">ครั้ง 3 / 4</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">คะแนน (แรก/ท้าย)</th>
                  <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#fbe8f2] text-sm">
                {previewBmiRows.map((row, idx) => (
                  <tr key={`${row.hn}-${idx}`} className="hover:bg-[#fdf2f7]">
                    <td className="py-2.5 px-4 font-mono text-xs text-[#9d174d] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-[#831843] tabular-nums whitespace-nowrap">
                      {row.hn}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#1f2937] whitespace-nowrap">
                      {[row.title, row.fname, row.lname].filter(Boolean).join(' ') || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-[#4b5563] whitespace-nowrap">
                      {row.position || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-[#4b5563] whitespace-nowrap">
                      {row.dept || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-[#831843] whitespace-nowrap">
                      {row.team || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                      {row.beforeweight ?? '-'} ({row.beforebmi ?? '-'})
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                      {row.weight01 ?? '-'} / {row.weight02 ?? '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                      {row.weight03 ?? '-'} / {row.weight04 ?? '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-[#be185d] tabular-nums whitespace-nowrap">
                      {row.totalbev ?? '-'} / {row.totalfi ?? '-'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#9d174d] whitespace-nowrap">
                      {row.status || 'ปกติ'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Table: tblbmixUpdate */}
      {target === 'tblbmixUpdate' && parsedBmiMixRows.length > 0 && (
        <div className="bg-white border border-[#f3c4da] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#fdf2f7] border-b border-[#f3c4da] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-sm text-[#831843]">
              <span className="font-semibold">ตัวอย่างข้อมูลชีต tblbmix พร้อมอัปเดตเข้า tblbmi:</span>{' '}
              <span className="text-[#9d174d]">{fileName}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-[#be185d] font-semibold tabular-nums">
                พร้อมจับคู่อัปเดต {parsedBmiMixRows.length.toLocaleString()} รายการ
                {parsedBmiMixRows.length > 100 ? ' (แสดง 100 แถวแรก)' : ''}
              </span>
              <button
                type="button"
                onClick={handleImportBmiMixUpdate}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl bg-[#be185d] text-white hover:bg-[#9d174d] transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>อัปเดตข้อมูลจาก tblbmix</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#fce7f3] border-b border-[#f3c4da] text-xs font-semibold text-[#831843]">
                  <th className="py-3 px-3 whitespace-nowrap">#</th>
                  <th className="py-3 px-3 whitespace-nowrap">hn</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">beforeweight</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">beforebmi</th>
                  <th className="py-3 px-3 whitespace-nowrap">f01</th>
                  <th className="py-3 px-3 whitespace-nowrap">f02</th>
                  <th className="py-3 px-3 whitespace-nowrap">f03</th>
                  <th className="py-3 px-3 whitespace-nowrap">f04</th>
                  <th className="py-3 px-3 whitespace-nowrap">f05</th>
                  <th className="py-3 px-3 whitespace-nowrap">ex01</th>
                  <th className="py-3 px-3 whitespace-nowrap">ex02</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">totalbev</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">perbev</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#fbe8f2] text-sm">
                {previewBmiMixRows.map((row, idx) => (
                  <tr key={`${row.hn}-${idx}`} className="hover:bg-[#fdf2f7]">
                    <td className="py-2.5 px-3 font-mono text-xs text-[#9d174d] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-[#831843] tabular-nums whitespace-nowrap">
                      {row.hn}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                      {row.beforeweight ?? '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#374151] tabular-nums whitespace-nowrap">
                      {row.beforebmi ?? '-'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#374151] whitespace-nowrap">
                      {row.f01 || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#374151] whitespace-nowrap">
                      {row.f02 || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#374151] whitespace-nowrap">
                      {row.f03 || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#374151] whitespace-nowrap">
                      {row.f04 || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#374151] whitespace-nowrap">
                      {row.f05 || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#374151] whitespace-nowrap">
                      {row.ex01 || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#374151] whitespace-nowrap">
                      {row.ex02 || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#be185d] tabular-nums whitespace-nowrap">
                      {row.totalbev ?? '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-[#be185d] tabular-nums whitespace-nowrap">
                      {row.perbev ?? '-'}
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
