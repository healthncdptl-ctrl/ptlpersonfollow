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

export type ActiveSection =
  | 'tblMeete'
  | 'tblpat'
  | 'tblnoteex'
  | 'tblCal'
  | 'tblposition'
  | 'tbldept'
  | 'followDm'
  | 'followHt'
  | 'followResult'
  | 'reportDm'
  | 'reportHt'
  | 'reportFollowSummary'
  | 'import';
