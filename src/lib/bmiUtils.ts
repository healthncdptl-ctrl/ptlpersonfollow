import type { TblBmi } from '../types/database';

export const FREQUENCY_OPTIONS = [
  '6-7วัน',
  '4-5วัน',
  '3วัน',
  '1-2วัน',
  'ไม่ปฏิบัติ',
] as const;

export const BMI_STATUS_OPTIONS = [
  'ปกติ',
  'ท้อง',
  'ลาออก',
  'ไม่ให้ความร่วมมือ',
  'น้ำหนักปกติแล้ว',
  'อื่นๆ',
] as const;

export type BehaviorScoreDirection = 'forward' | 'reverse';

export interface BehaviorQuestionConfig {
  key: keyof Pick<
    TblBmi,
    | 'f01'
    | 'f02'
    | 'f03'
    | 'f04'
    | 'f05'
    | 'ex01'
    | 'ex02'
    | 'sf01'
    | 'sf02'
    | 'sf03'
    | 'sf04'
    | 'sf05'
    | 'sex01'
    | 'sex02'
  >;
  label: string;
  direction: BehaviorScoreDirection;
  scoresLabel: string;
}

export const ROUND1_BEHAVIOR_QUESTIONS: BehaviorQuestionConfig[] = [
  {
    key: 'f01',
    label: '1.ท่านกินผักและผลไม้สด ที่หลากหลาย อย่างน้อยวันละครึ่งกิโลกรัม',
    direction: 'forward',
    scoresLabel: '(5, 4, 3, 2, 1)',
  },
  {
    key: 'f02',
    label:
      '2.ท่านกินอาหารที่มีไขมันสูง เช่น อาหารทอด กะทิ เนื้อติดมัน มีไขมันผสม เป็นต้น',
    direction: 'reverse',
    scoresLabel: '(1, 2, 3, 4, 5)',
  },
  {
    key: 'f03',
    label: '3.ท่านกินอาหารหวาน หรือผลไม้ที่มีน้ำตาลสูง',
    direction: 'reverse',
    scoresLabel: '(1, 2, 3, 4, 5)',
  },
  {
    key: 'f04',
    label: '4.ท่านกินอาหารเค็ม หรือเติมน้ำปลาเพิ่มในอาหาร',
    direction: 'reverse',
    scoresLabel: '(1, 2, 3, 4, 5)',
  },
  {
    key: 'f05',
    label: '5.ท่านกินอาหารปรุงสุก สะอาด',
    direction: 'forward',
    scoresLabel: '(5, 4, 3, 2, 1)',
  },
  {
    key: 'ex01',
    label:
      '6.ท่านออกกำลังกายอย่างต่อเนื่องประมาณ 30 นาที จนรู้สึกเหนื่อยหรือมีเหงื่อออก',
    direction: 'forward',
    scoresLabel: '(5, 4, 3, 2, 1)',
  },
  {
    key: 'ex02',
    label:
      '7.ท่านได้เคลื่อนไหวร่างกายต่อเนื่องจากการทำกิจวัตรประจำวันประมาณ 30 นาที เช่น เดินไปทำงาน ทำงานบ้าน ทำงานโดยใช้แรง เป็นต้น',
    direction: 'forward',
    scoresLabel: '(5, 4, 3, 2, 1)',
  },
];

export const FINAL_BEHAVIOR_QUESTIONS: BehaviorQuestionConfig[] = [
  {
    key: 'sf01',
    label: '1.ท่านกินผักและผลไม้สด ที่หลากหลาย อย่างน้อยวันละครึ่งกิโลกรัม',
    direction: 'forward',
    scoresLabel: '(5, 4, 3, 2, 1)',
  },
  {
    key: 'sf02',
    label:
      '2.ท่านกินอาหารที่มีไขมันสูง เช่น อาหารทอด กะทิ เนื้อติดมัน มีไขมันผสม เป็นต้น',
    direction: 'reverse',
    scoresLabel: '(1, 2, 3, 4, 5)',
  },
  {
    key: 'sf03',
    label: '3.ท่านกินอาหารหวาน หรือผลไม้ที่มีน้ำตาลสูง',
    direction: 'reverse',
    scoresLabel: '(1, 2, 3, 4, 5)',
  },
  {
    key: 'sf04',
    label: '4.ท่านกินอาหารเค็ม หรือเติมน้ำปลาเพิ่มในอาหาร',
    direction: 'reverse',
    scoresLabel: '(1, 2, 3, 4, 5)',
  },
  {
    key: 'sf05',
    label: '5.ท่านกินอาหารปรุงสุก สะอาด',
    direction: 'forward',
    scoresLabel: '(5, 4, 3, 2, 1)',
  },
  {
    key: 'sex01',
    label:
      '6.ท่านออกกำลังกายอย่างต่อเนื่องประมาณ 30 นาที จนรู้สึกเหนื่อยหรือมีเหงื่อออก',
    direction: 'forward',
    scoresLabel: '(5, 4, 3, 2, 1)',
  },
  {
    key: 'sex02',
    label:
      '7.ท่านได้เคลื่อนไหวร่างกายต่อเนื่องจากการทำกิจวัตรประจำวันประมาณ 30 นาที เช่น เดินไปทำงาน ทำงานบ้าน ทำงานโดยใช้แรง เป็นต้น',
    direction: 'forward',
    scoresLabel: '(5, 4, 3, 2, 1)',
  },
];

export function normalizeFrequencyOption(raw: string | null | undefined): string {
  const cleaned = String(raw ?? '').trim().replace(/\s+/g, '');
  if (!cleaned) return '';
  if (cleaned === '6-7วัน') return '6-7วัน';
  if (cleaned === '4-5วัน') return '4-5วัน';
  if (cleaned === '3วัน') return '3วัน';
  if (cleaned === '1-2วัน') return '1-2วัน';
  if (cleaned === 'ไม่ปฏิบัติ') return 'ไม่ปฏิบัติ';
  return String(raw ?? '').trim();
}

export function scoreBehaviorValue(
  raw: string | null | undefined,
  direction: BehaviorScoreDirection
): number | null {
  const opt = normalizeFrequencyOption(raw);
  if (!opt) return null;

  const index = FREQUENCY_OPTIONS.indexOf(opt as (typeof FREQUENCY_OPTIONS)[number]);
  if (index >= 0) {
    return direction === 'forward' ? 5 - index : index + 1;
  }

  const numeric = Number(opt);
  if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 5) {
    return numeric;
  }

  return null;
}

export function computeBehaviorTotals(
  values: Record<string, string>,
  questions: BehaviorQuestionConfig[]
): { total: number | null; percent: number | null; allAnswered: boolean } {
  let sum = 0;
  let count = 0;
  for (const q of questions) {
    const score = scoreBehaviorValue(values[q.key], q.direction);
    if (score !== null) {
      sum += score;
      count += 1;
    }
  }
  if (count === 0) {
    return { total: null, percent: null, allAnswered: false };
  }
  const allAnswered = count === questions.length;
  const percent = Number(((sum * 100) / 35).toFixed(2));
  return { total: sum, percent, allAnswered };
}

export function computeBmi(
  weightVal: string | number | null | undefined,
  heightCmVal: string | number | null | undefined
): number | null {
  const w = Number(weightVal);
  const h = Number(heightCmVal);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  const m = h / 100;
  return Number((w / (m * m)).toFixed(2));
}

export function interpretAsianBmi(bmiVal: number | null | undefined): string {
  if (bmiVal === null || bmiVal === undefined || !Number.isFinite(bmiVal) || bmiVal <= 0) {
    return '';
  }
  if (bmiVal < 18.5) return 'น้ำหนักน้อย / ผอม';
  if (bmiVal < 23.0) return 'ปกติ';
  if (bmiVal < 25.0) return 'น้ำหนักเกิน';
  if (bmiVal < 30.0) return 'อ้วนระดับ 1';
  return 'อ้วนระดับ 2';
}

export function interpretBloodPressure(
  sysVal: string | number | null | undefined,
  diaVal: string | number | null | undefined
): string {
  const s = Number(sysVal);
  const d = Number(diaVal);
  if (!Number.isFinite(s) || !Number.isFinite(d) || s <= 0 || d <= 0) return '';
  if (s >= 140 || d >= 90) return 'ความดันโลหิตสูง';
  if ((s >= 130 && s <= 139) || (d >= 85 && d <= 89)) return 'เสี่ยงความดันโลหิตสูง';
  if ((s >= 120 && s <= 129) || (d >= 80 && d <= 84)) return 'ปกติค่อนข้างสูง';
  return 'ปกติ';
}

export function hasValue(v: unknown): boolean {
  if (v === null || v === undefined) return false;
  return String(v).trim() !== '';
}

export function formatFullName(row: Pick<TblBmi, 'title' | 'fname' | 'lname'>): string {
  const parts = [row.title, row.fname, row.lname]
    .map((p) => (p ?? '').trim())
    .filter(Boolean);
  return parts.join(' ') || '-';
}

export type FollowSubStageKey =
  | 'baseline'
  | 'round1'
  | 'round2'
  | 'round3'
  | 'round4';

export interface FollowSubStageDef {
  key: FollowSubStageKey;
  label: string;
  description: string;
}

export const FOLLOW_SUB_STAGES: FollowSubStageDef[] = [
  {
    key: 'baseline',
    label: 'ข้อมูลติดตาม',
    description: 'น้ำหนัก ธค., bmi ธค. และพฤติกรรมรอบแรก (f01-ex02)',
  },
  {
    key: 'round1',
    label: 'ติดตามครั้งที่ 1',
    description: 'น้ำหนัก(1) และ BMI(1)',
  },
  {
    key: 'round2',
    label: 'ติดตามครั้งที่ 2',
    description: 'น้ำหนัก(2) และ BMI(2)',
  },
  {
    key: 'round3',
    label: 'ติดตามครั้งที่ 3',
    description: 'น้ำหนัก(3) และ BMI(3)',
  },
  {
    key: 'round4',
    label: 'ติดตามครั้งที่ 4',
    description: 'น้ำหนัก(4), BMI(4) และพฤติกรรมรอบสุดท้าย (sf01-sex02)',
  },
];

export function isStageCompleted(row: TblBmi, stage: FollowSubStageKey): boolean {
  switch (stage) {
    case 'baseline':
      return (
        hasValue(row.beforeweight) &&
        hasValue(row.beforebmi) &&
        hasValue(row.f01) &&
        hasValue(row.f02) &&
        hasValue(row.f03) &&
        hasValue(row.f04) &&
        hasValue(row.f05) &&
        hasValue(row.ex01) &&
        hasValue(row.ex02)
      );
    case 'round1':
      return hasValue(row.weight01) && hasValue(row.bmi01);
    case 'round2':
      return hasValue(row.weight02) && hasValue(row.bmi02);
    case 'round3':
      return hasValue(row.weight03) && hasValue(row.bmi03);
    case 'round4':
      return (
        hasValue(row.weight04) &&
        hasValue(row.bmi04) &&
        hasValue(row.sf01) &&
        hasValue(row.sf02) &&
        hasValue(row.sf03) &&
        hasValue(row.sf04) &&
        hasValue(row.sf05) &&
        hasValue(row.sex01) &&
        hasValue(row.sex02)
      );
  }
}

export function getBmiCategoryBucket(row: TblBmi): string {
  const rawRebmi = (row.rebmi || '').trim();
  const numericBmi =
    row.bmi04 ??
    row.bmi03 ??
    row.bmi02 ??
    row.bmi01 ??
    row.beforebmi ??
    row.bmi;

  if (rawRebmi) return rawRebmi;
  if (numericBmi !== null && numericBmi !== undefined && Number.isFinite(Number(numericBmi))) {
    return interpretAsianBmi(Number(numericBmi)) || 'ไม่ระบุ';
  }
  return 'ไม่ระบุ';
}
