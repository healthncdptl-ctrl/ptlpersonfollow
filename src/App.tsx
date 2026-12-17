import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Users,
  Activity,
  Flame,
  Database,
  Menu,
  X,
  Upload,
  HeartPulse,
  Droplets,
  ClipboardCheck,
  ListChecks,
  BarChart3,
  LogOut,
  UserCheck,
  Briefcase,
  Building2,
  Scale,
  ClipboardList,
  PieChart,
  CalendarDays,
  CalendarRange,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { MeetingsSection } from './components/MeetingsSection';
import { StaffSection } from './components/StaffSection';
import { ExerciseLogSection } from './components/ExerciseLogSection';
import { CaloriesSection } from './components/CaloriesSection';
import { PositionSection } from './components/PositionSection';
import { DeptSection } from './components/DeptSection';
import { WeightTrackingSection } from './components/WeightTrackingSection';
import { WeeklyWeightSection } from './components/WeeklyWeightSection';
import { WeeklyWeightReport } from './components/WeeklyWeightReport';
import { WeightFollowUpReport } from './components/WeightFollowUpReport';
import { BmiSummaryReport } from './components/BmiSummaryReport';
import { ImportSection } from './components/ImportSection';
import { ChronicFollowUpReport } from './components/ChronicFollowUpReport';
import { FollowUpFormSection } from './components/FollowUpFormSection';
import { FollowResultSection } from './components/FollowResultSection';
import { FollowUpSummaryReport } from './components/FollowUpSummaryReport';
import { ExerciseSummaryReport } from './components/ExerciseSummaryReport';
import { SqlSetupModal, type SqlScriptTab } from './components/SqlSetupModal';
import { HnLoginGate, type AuthStaffUser } from './components/HnLoginGate';
import type { ActiveSection } from './types/database';

const AUTH_SESSION_KEY = 'staff_tracker_auth_user';

function readSavedAuthUser(): AuthStaffUser | null {
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthStaffUser>;
    if (typeof parsed.hn === 'number' && typeof parsed.fname === 'string') {
      return { hn: parsed.hn, fname: parsed.fname };
    }
    return null;
  } catch {
    return null;
  }
}

interface TableCounts {
  tblMeete: number | null;
  tblpat: number | null;
  tblnoteex: number | null;
  tblCal: number | null;
  tblposition?: number | null;
  tbldept?: number | null;
  tblbmi?: number | null;
  tblweight?: number | null;
  followDm?: number | null;
  followHt?: number | null;
  followResult?: number | null;
  reportDm?: number | null;
  reportHt?: number | null;
  reportFollowSummary?: number | null;
  reportWeightFollow?: number | null;
  reportBmiSummary?: number | null;
  reportWeeklyWeight?: number | null;
  reportExerciseSummary?: number | null;
  import?: number | null;
}

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{
    id: ActiveSection;
    label: string;
    tableHint: string;
    icon: typeof CalendarClock;
  }>;
}> = [
  {
    title: 'หมวดบันทึกผล',
    items: [
      {
        id: 'followDm',
        label: 'ติดตามเบาหวาน',
        tableHint: 'tblfollow (dm="y")',
        icon: ClipboardCheck,
      },
      {
        id: 'followHt',
        label: 'ติดตามความดัน',
        tableHint: 'tblfollow (ht="y")',
        icon: ClipboardCheck,
      },
      {
        id: 'tblbmi',
        label: 'ติดตามน้ำหนัก',
        tableHint: 'tblbmi',
        icon: Scale,
      },
      {
        id: 'tblweight',
        label: 'ติดตามน้ำหนักรายสัปดาห์',
        tableHint: 'tblweight',
        icon: CalendarDays,
      },
      {
        id: 'tblnoteex',
        label: 'บันทึกออกกำลังกาย',
        tableHint: 'tblnoteex',
        icon: Activity,
      },
      {
        id: 'tblMeete',
        label: 'ติดตามการนัด (tblMeete)',
        tableHint: 'tblMeet',
        icon: CalendarClock,
      },
    ],
  },
  {
    title: 'หมวดรายงาน',
    items: [
      {
        id: 'reportFollowSummary',
        label: 'รายงานติดตามเบาหวานความดัน',
        tableHint: 'tblfollow',
        icon: BarChart3,
      },
      {
        id: 'reportDm',
        label: 'รายงานติดตามนัดเบาหวาน',
        tableHint: 'dm = "y"',
        icon: Droplets,
      },
      {
        id: 'reportHt',
        label: 'รายงานติดตามนัดความดัน',
        tableHint: 'ht = "y"',
        icon: HeartPulse,
      },
      {
        id: 'reportWeightFollow',
        label: 'รายงานผลติดตาม',
        tableHint: 'tblbmi (รายทีม)',
        icon: ClipboardList,
      },
      {
        id: 'reportBmiSummary',
        label: 'รายงานผลติดตามBMI',
        tableHint: 'tblbmi (สรุปผล)',
        icon: PieChart,
      },
      {
        id: 'reportWeeklyWeight',
        label: 'รายงานติดตามน้ำหนักรายสัปดาห์',
        tableHint: 'tblbmi + tblweight',
        icon: CalendarRange,
      },
      {
        id: 'reportExerciseSummary',
        label: 'สรุปผลออกกำลังกาย',
        tableHint: 'tblnoteex',
        icon: Flame,
      },
    ],
  },
  {
    title: 'หมวดทั่วไป',
    items: [
      {
        id: 'tblpat',
        label: 'ทะเบียนบุคลากร',
        tableHint: 'tblpat',
        icon: Users,
      },
      {
        id: 'tblposition',
        label: 'ตำแหน่ง',
        tableHint: 'tblposition',
        icon: Briefcase,
      },
      {
        id: 'tbldept',
        label: 'หน่วยงาน',
        tableHint: 'tbldept',
        icon: Building2,
      },
      {
        id: 'tblCal',
        label: 'เกณฑ์พลังงาน',
        tableHint: 'tblCal',
        icon: Flame,
      },
      {
        id: 'followResult',
        label: 'สาเหตุติดตาม',
        tableHint: 'tblfollowresult',
        icon: ListChecks,
      },
      {
        id: 'import',
        label: 'นำเข้าข้อมูล',
        tableHint: 'tblMeet / tblpat',
        icon: Upload,
      },
    ],
  },
];

const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export default function App() {
  const [authUser, setAuthUser] = useState<AuthStaffUser | null>(() => readSavedAuthUser());
  const [activeSection, setActiveSection] = useState<ActiveSection>('followDm');
  const [sqlModalOpen, setSqlModalOpen] = useState(false);
  const [sqlModalTab, setSqlModalTab] = useState<SqlScriptTab>('tblbmi');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [counts, setCounts] = useState<TableCounts>({
    tblMeete: null,
    tblpat: null,
    tblnoteex: null,
    tblCal: null,
  });

  const openSqlSetup = useCallback((tab: SqlScriptTab = 'tblbmi') => {
    setSqlModalTab(tab);
    setSqlModalOpen(true);
  }, []);

  const handleLoginSuccess = useCallback((user: AuthStaffUser) => {
    try {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(user));
    } catch {
      // ignore storage errors
    }
    setAuthUser(user);
  }, []);

  const handleLogout = useCallback(() => {
    try {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      // ignore storage errors
    }
    setMobileMenuOpen(false);
    setAuthUser(null);
  }, []);

  useEffect(() => {
    if (!authUser) return;
    let active = true;
    async function loadSummaryCounts() {
      const [meetRes, patRes, noteRes, calRes, posResPrimary, deptRes, bmiRes, weightRes] = await Promise.all([
        supabase.from('tblMeet').select('idappoint', { count: 'exact', head: true }),
        supabase.from('tblpat').select('hn', { count: 'exact', head: true }),
        supabase.from('tblnoteex').select('idexp', { count: 'exact', head: true }),
        supabase.from('tblCal').select('exercise', { count: 'exact', head: true }),
        supabase.from('tblposition').select('position', { count: 'exact', head: true }),
        supabase.from('tbldept').select('dept', { count: 'exact', head: true }),
        supabase.from('tblbmi').select('hn', { count: 'exact', head: true }),
        supabase.from('tblweight').select('idweight', { count: 'exact', head: true }),
      ]);
      let posRes = posResPrimary;
      if (posRes.error) {
        const altPos = await supabase
          .from('tblpositon')
          .select('position', { count: 'exact', head: true });
        if (!altPos.error) posRes = altPos;
      }
      if (!active) return;
      setCounts({
        tblMeete: meetRes.error ? null : (meetRes.count ?? 0),
        tblpat: patRes.error ? null : (patRes.count ?? 0),
        tblnoteex: noteRes.error ? null : (noteRes.count ?? 0),
        tblCal: calRes.error ? null : (calRes.count ?? 0),
        tblposition: posRes.error ? null : (posRes.count ?? 0),
        tbldept: deptRes.error ? null : (deptRes.count ?? 0),
        tblbmi: bmiRes.error ? null : (bmiRes.count ?? 0),
        tblweight: weightRes.error ? null : (weightRes.count ?? 0),
      });
    }
    loadSummaryCounts();
    return () => {
      active = false;
    };
  }, [authUser]);

  const handleCountChange = useCallback(
    (key: keyof TableCounts, count: number) => {
      setCounts((prev) => (prev[key] === count ? prev : { ...prev, [key]: count }));
    },
    []
  );

  const handleMeetCount = useCallback((c: number) => handleCountChange('tblMeete', c), [handleCountChange]);
  const handlePatCount = useCallback((c: number) => handleCountChange('tblpat', c), [handleCountChange]);
  const handleNoteExCount = useCallback((c: number) => handleCountChange('tblnoteex', c), [handleCountChange]);
  const handleCalCount = useCallback((c: number) => handleCountChange('tblCal', c), [handleCountChange]);
  const handlePositionCount = useCallback((c: number) => handleCountChange('tblposition', c), [handleCountChange]);
  const handleDeptCount = useCallback((c: number) => handleCountChange('tbldept', c), [handleCountChange]);
  const handleBmiCount = useCallback((c: number) => handleCountChange('tblbmi', c), [handleCountChange]);
  const handleWeeklyWeightCount = useCallback((c: number) => handleCountChange('tblweight', c), [handleCountChange]);

  const refreshMeetCount = useCallback(async () => {
    const meetRes = await supabase
      .from('tblMeet')
      .select('idappoint', { count: 'exact', head: true });
    if (!meetRes.error) {
      handleMeetCount(meetRes.count ?? 0);
    }
  }, [handleMeetCount]);

  const refreshPatCount = useCallback(async () => {
    const patRes = await supabase
      .from('tblpat')
      .select('hn', { count: 'exact', head: true });
    if (!patRes.error) {
      handlePatCount(patRes.count ?? 0);
    }
  }, [handlePatCount]);

  const refreshPositionCount = useCallback(async () => {
    let res = await supabase
      .from('tblposition')
      .select('position', { count: 'exact', head: true });
    if (res.error) {
      const retry = await supabase
        .from('tblpositon')
        .select('position', { count: 'exact', head: true });
      if (!retry.error) res = retry;
    }
    if (!res.error) {
      handlePositionCount(res.count ?? 0);
    }
  }, [handlePositionCount]);

  const refreshDeptCount = useCallback(async () => {
    const res = await supabase
      .from('tbldept')
      .select('dept', { count: 'exact', head: true });
    if (!res.error) {
      handleDeptCount(res.count ?? 0);
    }
  }, [handleDeptCount]);

  const refreshBmiCount = useCallback(async () => {
    const res = await supabase
      .from('tblbmi')
      .select('hn', { count: 'exact', head: true });
    if (!res.error) {
      handleBmiCount(res.count ?? 0);
    }
  }, [handleBmiCount]);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeSection)!;
  const currentGroup = NAV_GROUPS.find((group) =>
    group.items.some((item) => item.id === activeSection)
  )!;

  if (!authUser) {
    return (
      <>
        <HnLoginGate
          onLoginSuccess={handleLoginSuccess}
          onOpenSqlSetup={() => setSqlModalOpen(true)}
        />
        <SqlSetupModal open={sqlModalOpen} onClose={() => setSqlModalOpen(false)} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5faf7] text-[#163024] flex flex-col lg:flex-row print:block print:bg-white print:min-h-0">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:shrink-0 bg-[#edf6f0] border-r border-[#d4e7db] print:hidden">
        <div className="px-6 py-5 border-b border-[#d4e7db]">
          <h1 className="text-xl font-bold tracking-tight text-[#145339] whitespace-nowrap">
            ติดตามบุคลากร
          </h1>
          <p className="text-xs text-[#4e705f] mt-1">
            ระบบจัดการนัดหมายและสุขภาพบุคลากร
          </p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-3.5 pb-1 text-[11px] font-semibold tracking-wide text-[#5b7f6d]">
                {group.title}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                const isPinkItem =
                  item.id === 'tblbmi' ||
                  item.id === 'tblweight' ||
                  item.id === 'reportWeightFollow' ||
                  item.id === 'reportBmiSummary' ||
                  item.id === 'reportWeeklyWeight';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                      isActive
                        ? isPinkItem
                          ? 'bg-[#be185d] text-white'
                          : 'bg-[#1b6b4a] text-white'
                        : 'text-[#244a38] hover:bg-[#dfeee4]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {counts[item.id] !== undefined && counts[item.id] !== null && (
                      <span
                        className={`text-xs font-mono tabular-nums shrink-0 ${
                          isActive
                            ? isPinkItem
                              ? 'text-[#fce7f3]'
                              : 'text-[#d6efe0]'
                            : 'text-[#5b7f6d]'
                        }`}
                      >
                        {counts[item.id]!.toLocaleString()}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-[#d4e7db] space-y-2.5">
          <div className="px-3 py-2.5 rounded-xl bg-white border border-[#d4e7db] space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#145339] truncate">
              <UserCheck className="w-3.5 h-3.5 shrink-0 text-[#1b6b4a]" />
              <span className="truncate">{authUser.fname}</span>
            </div>
            <div className="text-[11px] font-mono text-[#5b7f6d] tabular-nums pl-5">
              HN: {authUser.hn}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSqlModalOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-medium rounded-xl border border-[#c3dfd0] bg-white text-[#145339] hover:bg-[#e5f3ea] transition-colors whitespace-nowrap"
          >
            <Database className="w-4 h-4 shrink-0" />
            <span>ตั้งค่าสิทธิ์ SQL & RLS</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border border-[#f5c2c2] bg-[#fff5f5] text-[#991b1b] hover:bg-[#fee2e2] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 print:block">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#d4e7db] px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="เปิดเมนูนำทาง"
              className="lg:hidden p-2 rounded-lg text-[#1e4332] hover:bg-[#eaf4ee]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#5b7f6d] hidden sm:inline whitespace-nowrap">
                {currentGroup.title}
              </span>
              <span className="text-[#9cb9a8] hidden sm:inline">/</span>
              <span className="font-semibold text-[#163024] truncate">
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 text-xs text-[#244a38] px-3 py-1.5 rounded-xl bg-[#f2f9f5] border border-[#d4e7db]">
              <UserCheck className="w-3.5 h-3.5 text-[#1b6b4a] shrink-0" />
              <span className="font-medium max-w-[180px] truncate">{authUser.fname}</span>
              <span className="font-mono text-[#5b7f6d] tabular-nums">({authUser.hn})</span>
            </div>
            <button
              type="button"
              onClick={() => setSqlModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-[#cde3d5] bg-[#f2f9f5] text-[#145339] hover:bg-[#e1f1e7] transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-4 h-4 shrink-0" />
              <span>SQL & RLS Policy</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="ออกจากระบบ"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-xl border border-[#f5c2c2] bg-[#fff5f5] text-[#991b1b] hover:bg-[#fee2e2] transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">ออกจากระบบ</span>
            </button>
          </div>
        </header>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#edf6f0] border-b border-[#d4e7db] px-4 py-3 space-y-4 print:hidden">
            {NAV_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-3.5 pb-1 text-[11px] font-semibold tracking-wide text-[#5b7f6d]">
                  {group.title}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  const isPinkItem =
                    item.id === 'tblbmi' ||
                    item.id === 'tblweight' ||
                    item.id === 'reportWeightFollow' ||
                    item.id === 'reportBmiSummary' ||
                    item.id === 'reportWeeklyWeight';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                        isActive
                          ? isPinkItem
                            ? 'bg-[#be185d] text-white'
                            : 'bg-[#1b6b4a] text-white'
                          : 'text-[#244a38] hover:bg-[#dfeee4]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {counts[item.id] !== undefined && counts[item.id] !== null && (
                        <span className="text-xs font-mono tabular-nums">
                          {counts[item.id]!.toLocaleString()}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {/* Workspace Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6 print:p-0 print:max-w-none print:space-y-0">

          {activeSection === 'tblMeete' && (
            <MeetingsSection
              onOpenSqlSetup={() => openSqlSetup('all')}
              onCountChange={handleMeetCount}
            />
          )}
          {activeSection === 'tblpat' && (
            <StaffSection
              onOpenSqlSetup={() => openSqlSetup('all')}
              onCountChange={handlePatCount}
            />
          )}
          {activeSection === 'tblposition' && (
            <PositionSection
              onOpenSqlSetup={() => openSqlSetup('tblposition')}
              onCountChange={handlePositionCount}
            />
          )}
          {activeSection === 'tbldept' && (
            <DeptSection
              onOpenSqlSetup={() => openSqlSetup('org')}
              onCountChange={handleDeptCount}
            />
          )}
          {activeSection === 'tblnoteex' && (
            <ExerciseLogSection
              onOpenSqlSetup={() => openSqlSetup('all')}
              onCountChange={handleNoteExCount}
            />
          )}
          {activeSection === 'tblCal' && (
            <CaloriesSection
              onOpenSqlSetup={() => openSqlSetup('all')}
              onCountChange={handleCalCount}
            />
          )}
          {activeSection === 'followDm' && (
            <FollowUpFormSection
              conditionType="dm"
              onOpenSqlSetup={() => openSqlSetup('follow')}
            />
          )}
          {activeSection === 'followHt' && (
            <FollowUpFormSection
              conditionType="ht"
              onOpenSqlSetup={() => openSqlSetup('follow')}
            />
          )}
          {activeSection === 'tblbmi' && (
            <WeightTrackingSection
              onOpenSqlSetup={() => openSqlSetup('tblbmi')}
              onCountChange={handleBmiCount}
            />
          )}
          {activeSection === 'tblweight' && (
            <WeeklyWeightSection
              onOpenSqlSetup={() => openSqlSetup('tblweight')}
              onCountChange={handleWeeklyWeightCount}
            />
          )}
          {activeSection === 'followResult' && (
            <FollowResultSection
              onOpenSqlSetup={() => openSqlSetup('follow')}
            />
          )}
          {activeSection === 'reportDm' && (
            <ChronicFollowUpReport conditionType="dm" />
          )}
          {activeSection === 'reportHt' && (
            <ChronicFollowUpReport conditionType="ht" />
          )}
          {activeSection === 'reportFollowSummary' && (
            <FollowUpSummaryReport />
          )}
          {activeSection === 'reportWeightFollow' && (
            <WeightFollowUpReport onOpenSqlSetup={() => openSqlSetup('tblbmi')} />
          )}
          {activeSection === 'reportBmiSummary' && (
            <BmiSummaryReport onOpenSqlSetup={() => openSqlSetup('tblbmi')} />
          )}
          {activeSection === 'reportWeeklyWeight' && (
            <WeeklyWeightReport onOpenSqlSetup={() => openSqlSetup('tblweight')} />
          )}
          {activeSection === 'reportExerciseSummary' && (
            <ExerciseSummaryReport onOpenSqlSetup={() => openSqlSetup('all')} />
          )}
          {activeSection === 'import' && (
            <ImportSection
              onImportMeetSuccess={refreshMeetCount}
              onImportPatSuccess={refreshPatCount}
              onImportPositionSuccess={refreshPositionCount}
              onImportDeptSuccess={refreshDeptCount}
              onImportBmiSuccess={refreshBmiCount}
              onGoToMeetings={() => setActiveSection('tblMeete')}
              onGoToStaff={() => setActiveSection('tblpat')}
              onGoToPosition={() => setActiveSection('tblposition')}
              onGoToDept={() => setActiveSection('tbldept')}
              onGoToBmi={() => setActiveSection('tblbmi')}
              patCount={counts.tblpat}
            />
          )}
        </main>
      </div>

      <SqlSetupModal
        open={sqlModalOpen}
        onClose={() => setSqlModalOpen(false)}
        defaultTab={sqlModalTab}
      />
    </div>
  );
}
