import { rtdb } from "./services/firebase";
import { get, ref } from "firebase/database";
import {
  StaffApprovalsModal } from './components/StaffApprovalsModal';
import React, { useState, useEffect, lazy, Suspense } from "react";
import { AppProvider,
  useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { LearnersAndParentsView } from './components/LearnersAndParentsView';
import { TuitionFeesView } from './components/TuitionFeesView';
import { AutomatedRemindersView } from './components/AutomatedRemindersView';
import { ScoreCardsView } from './components/ScoreCardsView';
import { AttendanceRegisterView } from './components/AttendanceRegisterView';
const MonthlyReportsView = lazy(() =>
  import('./components/MonthlyReportsView').then((m) => ({ default: m.MonthlyReportsView }))
);
import { CounselingLogView } from './components/CounselingLogView';
import { CurriculumAndExamsView } from './components/CurriculumAndExamsView';
import { MasterTimetableView } from './components/MasterTimetableView';
const SchoolAcademicSetupView = lazy(() =>
  import('./components/SchoolAcademicSetupView').then((m) => ({ default: m.SchoolAcademicSetupView }))
);
import { RecordPaymentModal } from './components/RecordPaymentModal';
import { EnrollLearnerModal } from './components/EnrollLearnerModal';
import { SecurityModal,
  AuditLogModal } from './components/SecurityModals';
import { OfficialProductionCenterModal } from './components/OfficialProductionCenterModal';
import { AuditLogsView } from './components/AuditLogsView';
import { DigitalStampModal } from './components/DigitalStampModal';
import { ExamCardsView, ExamCardLearner } from './components/ExamCardsView';
import { recordAuditAccess } from './services/auditLogService';
import { subscribeFeeLedger, FeeLedgerRecord } from './services/feeClearanceService';
import { LoginScreen } from './components/LoginScreen';
import { LearnerLearningAreasView } from './components/LearnerLearningAreasView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ShieldCheck, Lock, User, RefreshCw, KeyRound, LogOut, Database, Sparkles, ArrowLeft, HeartHandshake, LayoutGrid, Building2, Users, Wallet, Bell, FileSpreadsheet, CalendarCheck, ClipboardList, BarChart3, QrCode } from 'lucide-react';

const MainLayout: React.FC = () => {
  const {
    currentUser,
    resetToDefault,
    isAuthenticated,
    isOwner,
    logout,
    schoolProfile,
    isCloudConnected,
    isCloudLoaded,
    isSyncingToCloud,
    syncAllDataToFirestore,
    firestoreDbId,
    currentSchoolId,
    teachers,
    learners,
    parents,
    grades,
    restoreRegistrySnapshot,
  } = useApp();

  const isOwnerAccountActive = Boolean(
    isOwner && (!currentUser?.ownerDesignation || currentUser?.ownerDesignation === 'owner')
  );

  const [activeTab, setActiveTab] = useState<string>('menu');
  const [showStampModal, setShowStampModal] = useState(false);
  const [feeLedgerMap, setFeeLedgerMap] = useState<Record<string, FeeLedgerRecord>>({});

  useEffect(() => {
    const sid = currentSchoolId || 'sch-001';
    return subscribeFeeLedger(sid, setFeeLedgerMap);
  }, [currentSchoolId]);

  useEffect(() => {
    if (!currentUser) return;
    const sid = currentSchoolId || 'sch-001';
    const mappedRole =
      currentUser.role === 'parent'
        ? 'parent'
        : currentUser.role === 'teacher'
        ? 'teacher'
        : 'admin';
    recordAuditAccess({
      schoolId: sid,
      role: mappedRole,
      name: currentUser.name || 'User',
      identifier: currentUser.email || currentUser.phone || currentUser.id || '-',
      route: activeTab,
    }).catch(() => {});
  }, [currentUser?.id, currentSchoolId]);
  const [timetableMode, setTimetableMode] = useState<'master' | 'personal'>('master');
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [isAuditLogOpen, setIsAuditLogOpen] = useState(false);
  const [isRecordPaymentOpen, setIsRecordPaymentOpen] = useState(false);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [isProductionCenterOpen, setIsProductionCenterOpen] = useState(false);
  const [isStaffApprovalsOpen, setIsStaffApprovalsOpen] = useState(false);
  const [targetLearnerId, setTargetLearnerId] = useState<string | undefined>(undefined);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [isRestoringSnapshot, setIsRestoringSnapshot] = useState<boolean>(false);

  const handleDownloadBackupJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      schoolId: currentSchoolId || 'sch-001',
      teachers,
      learners,
      parents,
      grades,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elimupulse-registry-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice(
      `Downloaded backup (${teachers.length} teachers, ${learners.length} learners, ${parents.length} parents).`
    );
  };

  const handleRestoreFromRtdbOrLocal = async () => {
    setIsRestoringSnapshot(true);
    try {
      const schoolKey = currentSchoolId || 'sch-001';
      let snap = await get(ref(rtdb, `schools/${schoolKey}/backups/latestSnapshot`));
      if (!snap.exists() && schoolKey !== 'sch-001') {
        snap = await get(ref(rtdb, 'schools/sch-001/backups/latestSnapshot'));
      }
      let data = snap.exists() ? snap.val() : null;
      if (!data) {
        const localRaw = localStorage.getItem('academias_safe_registry_backup_v1');
        if (localRaw) data = JSON.parse(localRaw);
      }
      if (!data) {
        setBackupNotice('No saved snapshot found yet in RTDB or local backup.');
        return;
      }
      const res = restoreRegistrySnapshot(data);
      setBackupNotice(
        `Restored snapshot (${res.teachersCount} teachers, ${res.learnersCount} learners, ${res.parentsCount} parents).`
      );
    } catch {
      setBackupNotice('Could not restore snapshot right now. Please try again.');
    } finally {
      setIsRestoringSnapshot(false);
    }
  };

  const handleRestoreFromFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = restoreRegistrySnapshot(parsed);
      setBackupNotice(
        `Restored from file (${res.teachersCount} teachers, ${res.learnersCount} learners, ${res.parentsCount} parents).`
      );
    } catch {
      setBackupNotice('Invalid backup JSON file selected.');
    } finally {
      e.target.value = '';
    }
  };

  // If user is not authenticated, display the Login Screen
  if (!isAuthenticated) {
    return <LoginScreen onLoginSuccess={() => setActiveTab('dashboard')} />;
  }

  if (currentUser?.role === 'learner') {
    return <LearnerLearningAreasView />;
  }

  const handleOpenRecordPayment = (learnerId?: string) => {
    setTargetLearnerId(learnerId);
    setIsRecordPaymentOpen(true);
  };

  const handleNavigateToFees = (learnerId: string) => {
    setTargetLearnerId(learnerId);
    setActiveTab('fees');
  };

  const handleNavigateToScorecard = (learnerId: string) => {
    setTargetLearnerId(learnerId);
    setActiveTab('scorecards');
  };

  const handleNavigateToAttendance = (learnerId: string) => {
    setTargetLearnerId(learnerId);
    setActiveTab('attendance');
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Top Bar Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAuditLog={() => setIsAuditLogOpen(true)}
        onOpenSecurityModal={() => setIsSecurityModalOpen(true)}
        onOpenProductionCenter={() => setIsProductionCenterOpen(true)}
      />

      {/* Registry Backup & Restore Bar */}
      {(currentUser?.isOwner || currentUser?.role === 'owner' || currentUser?.role === 'admin') && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 font-medium">
              <Database className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>
                <strong>{teachers.length}</strong> Teachers · <strong>{learners.length}</strong> Learners · <strong>{parents.length}</strong> Parents
              </span>
              {backupNotice && (
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                  {backupNotice}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleDownloadBackupJson}
                className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer"
              >
                Download Backup JSON
              </button>
              <button
                type="button"
                disabled={isRestoringSnapshot}
                onClick={handleRestoreFromRtdbOrLocal}
                className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer disabled:opacity-60"
              >
                {isRestoringSnapshot ? 'Restoring...' : 'Restore RTDB Snapshot'}
              </button>
              <label className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer">
                <span>Restore Backup File</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleRestoreFromFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto overflow-x-hidden px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'menu' ? (
          <div className="space-y-6 animate-in fade-in">
            {/* Centered Welcoming Message directly below School & App Owner Pill */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs px-6 py-6 text-center max-w-3xl mx-auto">
              <p className="text-[11px] font-bold uppercase tracking-widest text-indigo-600 mb-1">
                {schoolProfile?.termCalendar?.termLabel || schoolProfile?.currentTerm || 'Academic Term'} · {schoolProfile?.name || 'Comprehensive School'}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Welcome, {currentUser?.name || 'Administrator'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5">
                Select a module button below to open and manage its details.
              </p>
            </div>

            {/* Clean Module Buttons Grid */}
            {(() => {
              const matchedRosterTeacher =
                currentUser?.role === 'teacher' && Array.isArray(teachers)
                  ? teachers.find(
                      (t: any) =>
                        t.id === currentUser.id ||
                        (t.email && currentUser.email && t.email.toLowerCase() === currentUser.email.toLowerCase()) ||
                        (t.phone && currentUser.phone && t.phone.replace(/\D/g, '').slice(-9) === currentUser.phone.replace(/\D/g, '').slice(-9)) ||
                        (t.name && currentUser.name && t.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase())
                    )
                  : undefined;
              const resolvedTeacherType = matchedRosterTeacher?.teacherType || currentUser?.teacherType;
              const resolvedDepartment = `${matchedRosterTeacher?.department || ''} ${currentUser?.department || ''} ${currentUser?.adminDesignation || ''} ${currentUser?.teacherType || ''}`.toLowerCase();
              const inferredDeptDesignation =
                resolvedDepartment.includes('deputy')
                  ? 'deputy_hoi'
                  : resolvedDepartment.includes('head of institution') || /\bhoi\b/.test(resolvedDepartment)
                  ? 'hoi'
                  : resolvedDepartment.includes('guidance') || resolvedDepartment.includes('counseling')
                  ? 'guidance_counseling'
                  : resolvedDepartment.includes('exam')
                  ? 'exam_council'
                  : resolvedDepartment.includes('senior teacher')
                  ? 'senior_teacher'
                  : resolvedDepartment.includes('bursar') || resolvedDepartment.includes('accounts') || resolvedDepartment.includes('finance')
                  ? 'bursar'
                  : resolvedDepartment.includes('registry') || resolvedDepartment.includes('secretary') || resolvedDepartment.includes('clerk')
                  ? 'registry_clerk'
                  : undefined;
              const activeDesignation =
                currentUser?.ownerDesignation ||
                currentUser?.adminDesignation ||
                (['hoi', 'deputy_hoi', 'senior_teacher', 'exam_council', 'guidance_counseling', 'bursar', 'registry_clerk'].includes(resolvedTeacherType || '')
                  ? resolvedTeacherType
                  : inferredDeptDesignation);
              const modules =
                currentUser?.role === 'parent'
                  ? [
                      { id: 'dashboard', label: 'Learner Dashboard', desc: 'Overview of child progress, announcements & school status', icon: LayoutGrid, color: 'indigo' },
                      { id: 'scorecards', label: 'Learner Score Card', desc: 'View CBC formative/summative results & term report cards', icon: FileSpreadsheet, color: 'emerald' },
                      { id: 'attendance', label: 'Attendance', desc: 'Daily school roll call & term attendance summary', icon: CalendarCheck, color: 'sky' },
                      { id: 'fees', label: 'Tuition & Receipts', desc: 'Fee balances, payment statements & M-Pesa receipts', icon: Wallet, color: 'amber' },
                    ]
                  : currentUser?.role === 'bursar' || activeDesignation === 'bursar'
                  ? [
                      { id: 'dashboard', label: 'Finance Dashboard', desc: 'Daily fee collections, M-Pesa reconciliation & cashflow summary', icon: LayoutGrid, color: 'indigo' },
                      { id: 'fees', label: 'Tuition & Fees', desc: 'Set fee structures, record M-Pesa/bank payments & issue official receipts', icon: Wallet, color: 'emerald' },
                      { id: 'automated_reminders_nav', tab: 'reminders', label: 'Automated Fee Reminders', desc: 'Dispatch SMS fee balance alerts to parents', icon: Bell, color: 'amber' },
                      { id: 'learners', label: 'Learners & Fee Balances', desc: 'Verify learner fee standing & parent contact directory', icon: Users, color: 'sky' },
                      { id: 'reports', label: 'Financial Reports', desc: 'Term revenue statements, arrears summaries & audit exports', icon: BarChart3, color: 'slate' },
                      { id: 'audit-logs', label: 'Audit Logs', desc: 'Teacher & parent login timestamps and access counts', icon: ShieldCheck, color: 'slate' },
                      { id: 'exam-cards', label: 'QR Exam Cards', desc: 'Printable exam cards with fee clearance & QR codes', icon: QrCode, color: 'indigo' },
                    ]
                  : activeDesignation === 'registry_clerk'
                  ? [
                      { id: 'dashboard', label: 'Registry Dashboard', desc: 'Enrollment counts, front-office admissions & KEMIS readiness', icon: LayoutGrid, color: 'indigo' },
                      { id: 'learners', label: 'Learners & Parents (KEMIS)', desc: 'Register new admissions, UPI numbers & parent contact records', icon: Users, color: 'sky' },
                      { id: 'attendance', label: 'Attendance Registers', desc: 'View and print official class roll-call & term registers', icon: CalendarCheck, color: 'teal' },
                      { id: 'counseling', label: 'Chronic Absenteeism Case Log', desc: 'Forward chronic absentees to Deputy HOI & track escalation status', icon: HeartHandshake, color: 'rose' },
                      { id: 'school', label: 'Grade Levels & Streams', desc: 'Manage Grades 1–9 streams, classrooms & learner capacities', icon: Building2, color: 'violet' },
                    ]
                  : activeDesignation === 'guidance_counseling' || currentUser?.teacherType === 'guidance_counseling'
                  ? [
                      { id: 'dashboard', label: 'Welfare & Career Dashboard', desc: 'Learner psychosocial support, absenteeism alerts & career pathways', icon: LayoutGrid, color: 'indigo' },
                      { id: 'counseling', label: 'Confidential Case Log & Career Vault', desc: 'Restricted safeguarding, psychosocial notes & CBC Senior School pathway vault', icon: HeartHandshake, color: 'emerald' },
                      { id: 'learners', label: 'Learners & Welfare Profiles', desc: 'Monitor student welfare notes, medical alerts & guardian contacts', icon: Users, color: 'sky' },
                      { id: 'attendance', label: 'Attendance & Welfare Trends', desc: 'Identify chronic absenteeism & pastoral follow-up cases', icon: CalendarCheck, color: 'teal' },
                      { id: 'reports', label: 'Academic & Pathway Reports', desc: 'Analyze learner strengths for Senior School STEM, Social Sciences & Arts pathways', icon: BarChart3, color: 'rose' },
                      { id: 'scorecards', label: 'Subject Scoresheet', desc: 'Enter formative/summative marks & CBC rubrics (EE1–BE2) for taught subjects', icon: FileSpreadsheet, color: 'emerald' },
                      { id: 'curriculum', label: 'Strands, Schemes & Exams', desc: 'Formative strand tracking, KICD schemes of work & exam invigilation', icon: FileSpreadsheet, color: 'indigo' },
                      { id: 'timetable', label: 'My Teaching Timetable', desc: 'Weekly subject timetable & TSC lesson load', icon: CalendarCheck, color: 'violet' },
                      { id: 'assignments', label: 'Assignments & Homework', desc: 'Send online assignments, mark learner submissions & track assignment broadsheets', icon: ClipboardList, color: 'violet' },
                    ]
                  : activeDesignation === 'deputy_hoi'
                  ? [
                      { id: 'dashboard', label: 'Deputy HOI Dashboard', desc: 'Daily school operations, staff coverage, discipline & attendance overview', icon: LayoutGrid, color: 'indigo' },
                      { id: 'school', label: 'Faculty & Academic Setup', desc: 'Manage teacher allocations, grade streams & CBC learning areas', icon: Building2, color: 'violet' },
                      { id: 'learners', label: 'Learners & Parents', desc: 'Student admissions, discipline records, streams & parent contacts', icon: Users, color: 'sky' },
                      { id: 'attendance', label: 'Attendance & Discipline', desc: 'School-wide daily roll call monitoring & term attendance registers', icon: CalendarCheck, color: 'teal' },
                      { id: 'counseling', label: 'Welfare & Discipline Referrals', desc: 'Resolve G&C routed cases or escalate high-risk welfare matters to HOI', icon: HeartHandshake, color: 'emerald' },
                      { id: 'scorecards', label: 'Broadsheets & Scores', desc: 'Review class broadsheets, subject scores & learner progress', icon: FileSpreadsheet, color: 'rose' },
                      { id: 'curriculum', label: 'Strands, Schemes & Exams', desc: 'Audit KICD schemes of work, strand mastery & exam invigilation', icon: FileSpreadsheet, color: 'indigo' },
                      { id: 'timetable', label: 'Master Timetable & Relief', desc: 'Clash-free master timetable, substitute cover & my personal teaching lessons', icon: CalendarCheck, color: 'emerald' },
                      { id: 'assignments', label: 'Assignments & Homework', desc: 'Send online assignments, mark learner submissions & track assignment broadsheets', icon: ClipboardList, color: 'violet' },
                      { id: 'reports', label: 'Operational Reports', desc: 'Attendance summaries, enrollment & academic performance reports', icon: BarChart3, color: 'slate' },
                      { id: 'scorecards_teach_nav', tab: 'scorecards', label: 'My Subject Scoresheet', desc: 'Enter formative/summative marks for your taught subjects', icon: FileSpreadsheet, color: 'emerald' },
                      ...(currentUser?.teacherGrade
                        ? [{ id: 'learners_class_nav', tab: 'learners', label: `My Class (${currentUser.teacherGrade})`, desc: 'Class learners, roll call & class teacher duties', icon: Users, color: 'sky' }]
                        : []),
                    ]
                  : activeDesignation === 'senior_teacher'
                  ? [
                      { id: 'dashboard', label: `Senior Teacher Dashboard (${currentUser?.wing || 'Wing'})`, desc: 'Curriculum delivery monitoring, faculty mentorship & wing updates', icon: LayoutGrid, color: 'indigo' },
                      { id: 'school', label: 'Curriculum & Faculty', desc: 'Monitor schemes, teacher subject allocations & CBC learning areas', icon: Building2, color: 'violet' },
                      { id: 'scorecards', label: 'Broadsheets & Scores', desc: 'Audit subject assessment entries & CBC competency rubrics', icon: FileSpreadsheet, color: 'rose' },
                      { id: 'curriculum', label: 'Strands & KICD Schemes', desc: 'Monitor wing schemes of work, records of work & formative strands', icon: FileSpreadsheet, color: 'indigo' },
                      { id: 'timetable', label: 'Wing Timetable & Load', desc: 'Monitor weekly lesson distribution & TSC teacher workload', icon: CalendarCheck, color: 'emerald' },
                      { id: 'assignments', label: 'Assignments & Homework', desc: 'Send online assignments, mark learner submissions & track assignment broadsheets', icon: ClipboardList, color: 'violet' },
                      { id: 'learners', label: 'Learners & Streams', desc: 'View learner enrollment across assigned wing streams', icon: Users, color: 'sky' },
                      { id: 'attendance', label: 'Attendance Overview', desc: 'Track daily class attendance & term participation', icon: CalendarCheck, color: 'teal' },
                      { id: 'reports', label: 'Wing Academic Analysis', desc: 'Review wing mean scores, CBC rubric distributions & subject performance trends', icon: BarChart3, color: 'slate' },
                    ]
                  : activeDesignation === 'exam_council'
                  ? [
                      { id: 'dashboard', label: 'Exam Council Dashboard', desc: 'KPSEA/KJSEA readiness, mark submission progress & grade analytics', icon: LayoutGrid, color: 'indigo' },
                      { id: 'scorecards', label: 'Broadsheets & Scores', desc: 'Configure test weightings (Test 1–3), audit scoresheets & publish report cards', icon: FileSpreadsheet, color: 'rose' },
                      { id: 'curriculum', label: 'Exam Timetable & Mark Audit', desc: 'Schedule exam papers, invigilator roster & inspect mark-edit audit logs', icon: FileSpreadsheet, color: 'indigo' },
                      { id: 'school', label: 'CBC Subjects & Examiners', desc: 'Configure CBC curriculum learning areas & subject examiners', icon: Building2, color: 'violet' },
                      { id: 'learners', label: 'Candidate & Learner Roll', desc: 'Verify candidate lists, UPI/admission numbers & grade cohorts', icon: Users, color: 'sky' },
                      { id: 'reports', label: 'Academic Analysis Reports', desc: 'Mean scores, grade distributions & CBC rubric analytics', icon: BarChart3, color: 'slate' },
                    ]
                  : (currentUser?.role === 'teacher' && activeDesignation !== 'hoi') || activeDesignation === 'class_teacher'
                  ? currentUser?.teacherType === 'class_teacher' || activeDesignation === 'class_teacher'
                    ? [
                        { id: 'dashboard', label: `Class Dashboard (${currentUser?.teacherGrade || 'Class'})`, desc: 'Class overview, daily tasks & teaching schedule', icon: LayoutGrid, color: 'indigo' },
                        { id: 'learners', label: `Class Learners (${currentUser?.teacherGrade || 'Class'})`, desc: 'Manage learner profiles, admission numbers & parent contacts', icon: Users, color: 'sky' },
                        { id: 'attendance', label: `Daily Roll Call (${currentUser?.teacherGrade || 'Class'})`, desc: 'Mark morning/afternoon attendance & view term register', icon: CalendarCheck, color: 'emerald' },
                        { id: 'scorecards', label: 'Class Broadsheet & Scores', desc: 'Compile class broadsheets, subject scores & holistic remarks', icon: FileSpreadsheet, color: 'violet' },
                      { id: 'curriculum', label: 'Strands, Schemes & Exams', desc: 'Formative strand rubrics, KICD schemes of work & exam schedules', icon: FileSpreadsheet, color: 'indigo' },
                      { id: 'timetable', label: 'Class Timetable', desc: 'View weekly class timetable & lesson bell schedule', icon: CalendarCheck, color: 'teal' },
                      { id: 'assignments', label: 'Assignments & Homework', desc: 'Send online assignments, mark learner submissions & track assignment broadsheets', icon: ClipboardList, color: 'violet' },
                        { id: 'counseling', label: 'Guidance, Counseling & Discipline', desc: 'Record learner behavior, welfare, career guidance & parent counseling logs', icon: ShieldCheck, color: 'rose' },
                        { id: 'reminders', label: 'Class Parent Notices & Alerts', desc: 'Send SMS & WhatsApp notices for class meetings, remedial sessions & exams', icon: Bell, color: 'sky' },
                        { id: 'reports', label: 'Class Academic Analysis', desc: 'Review class mean scores, CBC rubric distribution & attendance summary', icon: BarChart3, color: 'slate' },
                        { id: 'fees', label: 'Class Fees Standing', desc: 'View learner fee balances & payment clearance (read-only)', icon: Wallet, color: 'amber' },
                      ]
                    : [
                        { id: 'dashboard', label: 'Teacher Dashboard', desc: 'Overview of assigned CBC learning areas & school updates', icon: LayoutGrid, color: 'indigo' },
                        { id: 'scorecards', label: 'Subject Scoresheet', desc: 'Enter formative/summative marks & CBC rubrics (EE1–BE2)', icon: FileSpreadsheet, color: 'emerald' },
                      { id: 'curriculum', label: 'Strands, Schemes & Exams', desc: 'Formative strand tracking, KICD schemes of work & exam invigilation', icon: FileSpreadsheet, color: 'indigo' },
                      { id: 'timetable', label: 'My Teaching Timetable', desc: 'Weekly subject timetable & TSC lesson load', icon: CalendarCheck, color: 'violet' },
                      { id: 'assignments', label: 'Assignments & Homework', desc: 'Send online assignments, mark learner submissions & track assignment broadsheets', icon: ClipboardList, color: 'violet' },
                        { id: 'learners', label: 'Enrolled Learners', desc: 'View learners across your assigned grades', icon: Users, color: 'sky' },
                        { id: 'attendance', label: 'Attendance', desc: 'View daily class attendance records', icon: CalendarCheck, color: 'amber' },
                      ]
                  : [
                      { id: 'dashboard', label: 'Dashboard', desc: 'Institutional overview, enrollment stats, fee collection & quick actions', icon: LayoutGrid, color: 'indigo' },
                      { id: 'school', label: 'School & Academic Setup', desc: 'Academic calendar lock, school profile, TSC staff accounts, grades & CBC subjects', icon: Building2, color: 'violet' },
                      { id: 'learners', label: 'Learners & Parents', desc: 'Student admissions, parent directory, streams & learner records', icon: Users, color: 'sky' },
                      { id: 'fees', label: 'Tuition & Fees', desc: 'Fee structures, M-Pesa & bank payments, balances & official receipts', icon: Wallet, color: 'emerald' },
                      { id: 'automated_reminders_nav', tab: 'reminders', label: 'Automated Reminders', desc: 'SMS fee reminders, exam alerts & parent broadcast messages', icon: Bell, color: 'amber' },
                      { id: 'scorecards', label: 'Broadsheets & Scores', desc: 'Subject scoresheets, grade broadsheets & printable CBC scorecards', icon: FileSpreadsheet, color: 'rose' },
                      { id: 'curriculum', label: 'Strands, Schemes & Exams', desc: 'Formative strand tracking, KICD schemes of work, exam invigilation & mark-edit audit', icon: FileSpreadsheet, color: 'indigo' },
                      { id: 'timetable', label: 'Master Timetable & Load', desc: 'Conflict-free weekly timetable, TSC teacher lesson load & substitute assignments', icon: CalendarCheck, color: 'emerald' },
                      { id: 'assignments', label: 'Assignments & Homework', desc: 'Send online assignments, mark learner submissions & track assignment broadsheets', icon: ClipboardList, color: 'violet' },
                      { id: 'attendance', label: 'Attendance', desc: 'Daily roll call, term attendance registers & interruption snapshots', icon: CalendarCheck, color: 'teal' },
                      { id: 'counseling', label: 'Guidance & Safeguarding Vault', desc: 'Review confidential G&C logs, Deputy referrals & HOI safeguarding escalations', icon: HeartHandshake, color: 'emerald' },
                      { id: 'reports', label: 'Monthly Reports', desc: 'Financial summaries, attendance analytics & Ministry/KEMIS compliance reports', icon: BarChart3, color: 'slate' },
                      { id: 'scorecards_teach_nav', tab: 'scorecards', label: 'My Subject Scoresheet', desc: 'Enter formative/summative marks for your taught subjects', icon: FileSpreadsheet, color: 'emerald' },
                    ];

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-w-6xl mx-auto">
                  {modules.map((mod) => {
                    const Icon = mod.icon;
                    const targetTab = (mod as any).tab || mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => setActiveTab(targetTab)}
                        className="group bg-white hover:bg-indigo-50/40 rounded-2xl border border-slate-200 hover:border-indigo-400 p-5 text-left shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="p-3 rounded-xl bg-indigo-50 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                            <Icon className="w-6 h-6" />
                          </div>
                          <span className="text-[11px] font-bold text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                            Open →
                          </span>
                        </div>
                        <div>
                          <h2 className="text-base font-extrabold text-slate-900 group-hover:text-indigo-800 transition-colors">
                            {mod.label}
                          </h2>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            {mod.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        ) : (
          <div className="space-y-4 animate-in fade-in">
            {/* Clean Back-to-Buttons Navigation Strip */}
            <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-2xs">
              <button
                type="button"
                onClick={() => setActiveTab('menu')}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to All Modules</span>
              </button>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {activeTab === 'dashboard'
                  ? 'Dashboard Overview'
                  : activeTab === 'school'
                  ? 'School & Academic Setup'
                  : activeTab === 'learners'
                  ? 'Learners & Parents'
                  : activeTab === 'fees'
                  ? 'Tuition & Fees'
                  : activeTab === 'reminders'
                  ? 'Automated Reminders'
                  : activeTab === 'scorecards'
                  ? 'Broadsheets & Scores'
                  : activeTab === 'audit-logs'
                  ? 'System Audit Logs'
                  : activeTab === 'exam-cards'
                  ? 'QR Exam Cards'
                  : activeTab === 'attendance'
                  ? 'Attendance Register'
                  : activeTab === 'counseling'
                  ? 'Guidance & Career Counseling Vault'
                  : activeTab === 'curriculum'
                  ? 'Strands, KICD Schemes & Exam Invigilation'
                  : activeTab === 'assignments'
                  ? 'Assignments & Homework'
                  : activeTab === 'timetable'
                  ? (timetableMode === 'personal' ? 'My Teaching Timetable' : 'Master Timetable & TSC Workload')
                  : 'Monthly Reports'}
              </span>
            </div>

            {(activeTab === 'dashboard' || activeTab === 'assignments') && (
              <DashboardView
                initialWorkspaceMode={activeTab === 'assignments' ? 'assignments' : 'assessments'}
                onNavigateTab={setActiveTab}
                onOpenRecordPayment={() => handleOpenRecordPayment()}
                onOpenAddLearner={() => setIsEnrollModalOpen(true)}
              />
            )}

            {activeTab === 'school' && (
              <Suspense fallback={<div className="p-6 text-sm text-slate-600">Loading School Setup...</div>}>
                <SchoolAcademicSetupView />
              </Suspense>
            )}

            {activeTab === 'learners' && (
              <LearnersAndParentsView
                onOpenAddModal={() => setIsEnrollModalOpen(true)}
                onNavigateToFees={handleNavigateToFees}
                onNavigateToScorecard={handleNavigateToScorecard}
                onNavigateToAttendance={handleNavigateToAttendance}
              />
            )}

            {activeTab === 'fees' && (
              <TuitionFeesView
                onOpenRecordPaymentModal={handleOpenRecordPayment}
                selectedLearnerFilter={targetLearnerId}
              />
            )}

            {activeTab === 'reminders' && <AutomatedRemindersView />}

            {activeTab === 'scorecards' && (
              <ScoreCardsView initialLearnerId={targetLearnerId} />
            )}

            {activeTab === 'attendance' && (
              <AttendanceRegisterView initialLearnerId={targetLearnerId} />
            )}
            {activeTab === 'audit-logs' && (
              <AuditLogsView schoolId={currentSchoolId || 'sch-001'} />
            )}
            {activeTab === 'exam-cards' && (
              <ExamCardsView
                schoolName={currentUser?.schoolName || 'Mwivona Comprehensive School'}
                learners={(Array.isArray(learners) ? learners : []).map((l: any): ExamCardLearner => ({
                  id: String(l.id ?? l.studentId ?? l.admissionNumber ?? ''),
                  name: [l.firstName, l.lastName].filter(Boolean).join(' ').trim() || String(l.fullName || l.name || l.studentName || 'Learner'),
                  admissionNumber: l.studentId ? String(l.studentId) : (l.admissionNumber ? String(l.admissionNumber) : (l.id ? String(l.id) : undefined)),
                  grade: String(l.grade ?? ''),
                  stream: l.stream ? String(l.stream) : undefined,
                  photoUrl: l.photoUrl || l.avatarUrl,
                  feeBalance: feeLedgerMap[String(l.id ?? l.admissionNumber ?? '')]?.balance ?? l.feeBalance ?? 0,
                }))}
              />
            )}

            {activeTab === 'reports' && (
              <Suspense fallback={<div className="p-6 text-sm text-slate-600">Loading Reports...</div>}>
                <MonthlyReportsView />
              </Suspense>
            )}

            {activeTab === 'counseling' && <CounselingLogView />}
            {activeTab === 'curriculum' && <CurriculumAndExamsView />}
            {activeTab === 'timetable' && <MasterTimetableView initialMode={timetableMode} />}
          </div>
        )}
      </main>

      {/* Modals */}
      <RecordPaymentModal
        isOpen={isRecordPaymentOpen}
        onClose={() => setIsRecordPaymentOpen(false)}
        initialLearnerId={targetLearnerId}
        onPaymentSuccess={(payment) => {
          setActiveTab('fees');
        }}
      />

      <EnrollLearnerModal
        isOpen={isEnrollModalOpen}
        onClose={() => setIsEnrollModalOpen(false)}
      />

      <SecurityModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
      />

      <AuditLogModal
        isOpen={isAuditLogOpen}
        onClose={() => setIsAuditLogOpen(false)}
      />

      <DigitalStampModal
        isOpen={showStampModal}
        onClose={() => setShowStampModal(false)}
        defaultSchoolName={currentUser?.schoolName || 'Mwivona Comprehensive School'}
      />
      <OfficialProductionCenterModal
        isOpen={isProductionCenterOpen}
        onClose={() => setIsProductionCenterOpen(false)}
        onOpenSmsConfig={() => {}}
        onOpenMpesaConfig={() => {}}
      />
      {(currentUser?.isOwner || currentUser?.adminDesignation === 'hoi' || currentUser?.teacherType === 'hoi' || (!/deputy/i.test(`${currentUser?.department || ''} ${currentUser?.title || ''}`) && /head of institution|\bhoi\b/i.test(`${currentUser?.department || ''} ${currentUser?.title || ''}`))) && (
        <>
          <button
            type="button"
            onClick={() => setIsStaffApprovalsOpen(true)}
            className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold shadow-xl border border-indigo-400/30 transition-all cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-amber-300" />
            <span>Staff Approvals</span>
          </button>

          <StaffApprovalsModal
            isOpen={isStaffApprovalsOpen}
            onClose={() => setIsStaffApprovalsOpen(false)}
          />
        </>
      )}
      {/* Production Grade System Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-4 px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-black text-indigo-950 tracking-tight">ElimuPulse</span>
            <span>·</span>
            <span className="font-bold text-slate-900">{schoolProfile?.name || 'Comprehensive School'}</span>
            <span>·</span>
            <span className="text-slate-600">
              {schoolProfile?.primaryWingName || `${schoolProfile?.name || ''} Primary`} &amp; {schoolProfile?.juniorWingName || `${schoolProfile?.name || ''} Junior`} Management Portal
            </span>
            {isOwnerAccountActive && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-300 font-mono text-[10px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  STATUS: LIVE PRODUCTION · ACTIVE SYSTEM
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3 text-slate-400 text-[11px] flex-wrap">
            <span>Compliant with Kenya Data Protection Act 2019</span>
            {isOwnerAccountActive && (
              <>
                <span>·</span>
                <span className="font-mono">Security: AES-GCM-256</span>
              </>
            )}
          </div>
        </div>
      </footer>
      {/* Offline Connectivity Status Toast */}
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}
