export interface TblPat {
  hn: number;
  fname: string;
  dept: string | null;
  position: string | null;
  mobile: string | null;
  sex: string | null;
  age: number | null;
  dis: string | null;
  hight: number | null;
  weight: number | null;
  bmi: number | null;
  diastolic: number | null;
  systolic: number | null;
  dm: string | null;
  ht: string | null;
  status?: string | null;
}

export interface TblMeet {
  idappoint: string;
  hn: number | string;
  fname: string | null;
  appointdate: string | null;
  appoint_time: string | null;
  appoint_dept: string | null;
  deptDesc: string | null;
  status: string | null;
  result: string | null;
}

export interface TblCal {
  exercise: string;
  typecal: number;
}

export interface TblNoteEx {
  idexp: string;
  hn: number;
  exercise: string;
  typecal: number;
  timeexp: number;
  cal: number;
  registdate: string;
  fname: string | null;
}

export interface TblFollow {
  idfollow: string;
  hn: number | string;
  fname: string | null;
  followplace: string | null;
  followresult: string | null;
  ect: string | null;
  followdate: string | null;
  ncd: string | null;
}

export interface TblFollowResult {
  followresult: string;
}

export interface TblPosition {
  position: string;
}

export interface TblDept {
  dept: string;
  status: string | null;
}

export interface TblBmi {
  hn: number | string;
  title: string | null;
  fname: string | null;
  lname: string | null;
  position: string | null;
  dept: string | null;
  mobile: string | null;
  team: string | null;
  sex: string | null;
  age: number | null;
  hight: number | null;
  weight: number | null;
  bmi: number | null;
  rebmi: string | null;
  systolic: number | null;
  diastolic: number | null;
  fbs: number | null;
  dm: string | null;
  rebp: string | null;
  ht: string | null;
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
  weight01: number | null;
  bmi01: number | null;
  weight02: number | null;
  bmi02: number | null;
  weight03: number | null;
  bmi03: number | null;
  weight04: number | null;
  bmi04: number | null;
  sf01: string | null;
  sf02: string | null;
  sf03: string | null;
  sf04: string | null;
  sf05: string | null;
  sex01: string | null;
  sex02: string | null;
  totalfi: number | null;
  perfi: number | null;
  resultst: number | null;
  resultfinish: number | null;
  status: string | null;
}

export interface TblWeight {
  idweight: string;
  hn: number | string;
  fname: string | null;
  lname: string | null;
  weight: number | null;
  bmi: number | null;
  notedate: string;
}

export type ActiveSection =
  | 'tblMeete'
  | 'tblpat'
  | 'tblnoteex'
  | 'tblCal'
  | 'tblposition'
  | 'tbldept'
  | 'tblbmi'
  | 'tblweight'
  | 'followDm'
  | 'followHt'
  | 'followResult'
  | 'reportDm'
  | 'reportHt'
  | 'reportFollowSummary'
  | 'reportWeightFollow'
  | 'reportBmiSummary'
  | 'reportWeeklyWeight'
  | 'reportExerciseSummary'
  | 'import';
