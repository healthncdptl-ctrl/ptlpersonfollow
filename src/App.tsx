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
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { MeetingsSection } from './components/MeetingsSection';
import { StaffSection } from './components/StaffSection';
import { ExerciseLogSection } from './components/ExerciseLogSection';
import { CaloriesSection } from './components/CaloriesSection';
import { ImportSection } from './components/ImportSection';
import { ChronicFollowUpReport } from './components/ChronicFollowUpReport';
import { FollowUpFormSection } from './components/FollowUpFormSection';
import { FollowResultSection } from './components/FollowResultSection';
import { FollowUpSummaryReport } from './components/FollowUpSummaryReport';
import { SqlSetupModal } from './components/SqlSetupModal';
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
  followDm?: number | null;
  followHt?: number | null;
  followResult?: number | null;
  reportDm?: number | null;
  reportHt?: number | null;
  reportFollowSummary?: number | null;
  import?: number | null;
}

type SummaryTableId = 'tblMeete' | 'tblpat' | 'tblnoteex' | 'tblCal';

const TABLE_SUMMARY_ITEMS: Array<{
  id: SummaryTableId;
  label: string;
  tableHint: string;
  icon: typeof CalendarClock;
}> = [
  {
    id: 'tblMeete',
    label: 'ติดตามการนัด (tblMeete)',
    tableHint: 'tblMeet',
    icon: CalendarClock,
  },
  {
    id: 'tblpat',
    label: 'ทะเบียนบุคลากร',
    tableHint: 'tblpat',
    icon: Users,
  },
  {
    id: 'tblnoteex',
    label: 'บันทึกออกกำลังกาย',
    tableHint: 'tblnoteex',
    icon: Activity,
  },
  {
    id: 'tblCal',
    label: 'เกณฑ์พลังงาน',
    tableHint: 'tblCal',
    icon: Flame,
  },
];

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [counts, setCounts] = useState<TableCounts>({
    tblMeete: null,
    tblpat: null,
    tblnoteex: null,
    tblCal: null,
  });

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
      const [meetRes, patRes, noteRes, calRes] = await Promise.all([
        supabase.from('tblMeet').select('idappoint', { count: 'exact', head: true }),
        supabase.from('tblpat').select('hn', { count: 'exact', head: true }),
        supabase.from('tblnoteex').select('idexp', { count: 'exact', head: true }),
        supabase.from('tblCal').select('exercise', { count: 'exact', head: true }),
      ]);
      if (!active) return;
      setCounts({
        tblMeete: meetRes.error ? null : (meetRes.count ?? 0),
        tblpat: patRes.error ? null : (patRes.count ?? 0),
        tblnoteex: noteRes.error ? null : (noteRes.count ?? 0),
        tblCal: calRes.error ? null : (calRes.count ?? 0),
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
    <div className="min-h-screen bg-[#f5faf7] text-[#163024] flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:shrink-0 bg-[#edf6f0] border-r border-[#d4e7db]">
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
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                      isActive
                        ? 'bg-[#1b6b4a] text-white'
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
                          isActive ? 'text-[#d6efe0]' : 'text-[#5b7f6d]'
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
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#d4e7db] px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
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
          <div className="lg:hidden bg-[#edf6f0] border-b border-[#d4e7db] px-4 py-3 space-y-4">
            {NAV_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-3.5 pb-1 text-[11px] font-semibold tracking-wide text-[#5b7f6d]">
                  {group.title}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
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
                          ? 'bg-[#1b6b4a] text-white'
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
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Quick Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {TABLE_SUMMARY_ITEMS.map((item) => {
              const Icon = item.icon;
              const isSelected = activeSection === item.id;
              const countVal = counts[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`text-left p-4 rounded-2xl border transition-colors ${
                    isSelected
                      ? 'bg-[#e6f4ec] border-[#8cc5a5]'
                      : 'bg-white border-[#d4e7db] hover:bg-[#f4faf6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#4e705f]">
                    <span className="font-medium truncate">{item.label}</span>
                    <Icon className="w-4 h-4 text-[#1b6b4a] shrink-0" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-[#163024] font-mono tabular-nums">
                    {countVal == null ? '—' : countVal.toLocaleString()}
                  </div>
                  <div className="mt-0.5 text-xs text-[#618472] font-mono">
                    {item.tableHint}
                  </div>
                </button>
              );
            })}
          </div>

          {activeSection === 'tblMeete' && (
            <MeetingsSection
              onOpenSqlSetup={() => setSqlModalOpen(true)}
              onCountChange={handleMeetCount}
            />
          )}
          {activeSection === 'tblpat' && (
            <StaffSection
              onOpenSqlSetup={() => setSqlModalOpen(true)}
              onCountChange={handlePatCount}
            />
          )}
          {activeSection === 'tblnoteex' && (
            <ExerciseLogSection
              onOpenSqlSetup={() => setSqlModalOpen(true)}
              onCountChange={handleNoteExCount}
            />
          )}
          {activeSection === 'tblCal' && (
            <CaloriesSection
              onOpenSqlSetup={() => setSqlModalOpen(true)}
              onCountChange={handleCalCount}
            />
          )}
          {activeSection === 'followDm' && (
            <FollowUpFormSection
              conditionType="dm"
              onOpenSqlSetup={() => setSqlModalOpen(true)}
            />
          )}
          {activeSection === 'followHt' && (
            <FollowUpFormSection
              conditionType="ht"
              onOpenSqlSetup={() => setSqlModalOpen(true)}
            />
          )}
          {activeSection === 'followResult' && (
            <FollowResultSection
              onOpenSqlSetup={() => setSqlModalOpen(true)}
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
          {activeSection === 'import' && (
            <ImportSection
              onImportMeetSuccess={refreshMeetCount}
              onImportPatSuccess={refreshPatCount}
              onGoToMeetings={() => setActiveSection('tblMeete')}
              onGoToStaff={() => setActiveSection('tblpat')}
              patCount={counts.tblpat}
            />
          )}
        </main>
      </div>

      <SqlSetupModal open={sqlModalOpen} onClose={() => setSqlModalOpen(false)} />
    </div>
  );
}
