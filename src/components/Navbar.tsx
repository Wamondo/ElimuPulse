import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ShieldCheck,
  FileText,
  LogOut,
  Crown,
  ChevronDown,
  Check,
  User,
  Award,
  BookOpen,
  GraduationCap,
  Users,
  Smartphone,
  Building,
  Lock,
  Unlock,
  Plus,
  Trash2
,
  Shield,
} from 'lucide-react';
import crestImage from '../assets/images/school_crest_emblem_1792317813141.jpg';
import { resolveComprehensiveSeal } from '../utils/schoolResolvers';
import { UserSession, OwnerDesignation, SchoolProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { NewSchoolRegistrationModal } from './NewSchoolRegistrationModal';
import { SchoolLockModal } from './SchoolLockModal';
import { DeleteSchoolModal } from './DeleteSchoolModal';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenAuditLog: () => void;
  onOpenSecurityModal: () => void;
  onOpenProductionCenter?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenAuditLog,
  onOpenSecurityModal,
  onOpenProductionCenter,
}) => {
  const {
    currentUser,
    logout,
    schoolProfile,
    isOwner,
    switchOwnerResponsibility,
    registeredSchools,
    currentSchoolId,
    registerNewSchool,
    toggleSchoolLock,
    switchActiveSchool,
    teachers,
    grades,
  } = useApp();
  const [showOwnerSwitcher, setShowOwnerSwitcher] = useState(false);
  const isOwnerAccountActive = Boolean(
    isOwner && (!currentUser?.ownerDesignation || currentUser?.ownerDesignation === 'owner')
  );

  const ownerRegisteredTeacher = teachers.find((t) => {
    const cleanPhone = (t.phone || '').replace(/[^0-9]/g, '');
    const tEmail = (t.email || '').trim().toLowerCase();
    return cleanPhone.endsWith('716235185') || tEmail === 'dwnwmnd@gmail.com';
  });
  const ownerRegisteredGrade =
    (ownerRegisteredTeacher?.assignedGrade || '').trim() ||
    grades.find((g) => g.classTeacherId === ownerRegisteredTeacher?.id)?.name ||
    currentUser?.teacherGrade ||
    grades[0]?.name ||
    'Grade 7A';
  const [showSchoolSwitcher, setShowSchoolSwitcher] = useState(false);
  const [isRegisterSchoolOpen, setIsRegisterSchoolOpen] = useState(false);
  const [isSchoolLockModalOpen, setIsSchoolLockModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [schoolToDelete, setSchoolToDelete] = useState<SchoolProfile | null>(null);

  const resolvedTeacherWing = React.useMemo((): 'Primary' | 'Junior' | 'Both' => {
    if (!currentUser || currentUser.role !== 'teacher') return 'Both';
    const matchedTeacher = teachers.find((t) => {
      const cleanTPhone = (t.phone || '').replace(/[^0-9]/g, '');
      const cleanUPhone = (currentUser.phone || '').replace(/[^0-9]/g, '');
      const tEmail = (t.email || '').trim().toLowerCase();
      const uEmail = (currentUser.email || '').trim().toLowerCase();
      return (
        t.id === currentUser.id ||
        ('teacher-' + t.id) === currentUser.id ||
        (cleanTPhone && cleanUPhone && cleanTPhone.slice(-9) === cleanUPhone.slice(-9)) ||
        (tEmail && uEmail && tEmail === uEmail) ||
        (t.name && currentUser.name && t.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase())
      );
    });

    if ((matchedTeacher as Record<string, any> | undefined)?.wing === 'Primary' || (matchedTeacher as Record<string, any> | undefined)?.wing === 'Junior' || (matchedTeacher as Record<string, any> | undefined)?.wing === 'Both') {
      return (matchedTeacher as Record<string, any> | undefined).wing;
    }

    const gradeTokens: string[] = [];
    if ((matchedTeacher as Record<string, any> | undefined)?.assignedGrade) gradeTokens.push((matchedTeacher as Record<string, any> | undefined).assignedGrade);
    if (currentUser.teacherGrade) gradeTokens.push(currentUser.teacherGrade);
    if ((matchedTeacher as Record<string, any> | undefined)?.subjectGrades) {
      Object.values((matchedTeacher as Record<string, any> | undefined).subjectGrades).forEach((arr) => {
        if (Array.isArray(arr)) gradeTokens.push(...arr);
      });
    }
    grades.forEach((g) => {
      if ((matchedTeacher as Record<string, any> | undefined) && g.classTeacherId === (matchedTeacher as Record<string, any> | undefined).id) gradeTokens.push(g.name);
    });

    let hasPrimary = false;
    let hasJunior = false;
    for (const token of gradeTokens) {
      const m = String(token).match(/grade\s*(\d+)/i);
      if (m) {
        const lvl = parseInt(m[1], 10);
        if (lvl >= 1 && lvl <= 6) hasPrimary = true;
        if (lvl >= 7 && lvl <= 9) hasJunior = true;
      } else if (/junior|jss|kjsea/i.test(token)) {
        hasJunior = true;
      } else if (/primary|kpsea|pp1|pp2/i.test(token)) {
        hasPrimary = true;
      }
    }

    const deptText = `${(matchedTeacher as Record<string, any> | undefined)?.department || ''} ${currentUser.department || ''}`;
    if (!hasPrimary && !hasJunior) {
      if (/junior|jss/i.test(deptText)) hasJunior = true;
      else if (/primary/i.test(deptText)) hasPrimary = true;
    }

    if (hasPrimary && hasJunior) return 'Both';
    if (hasJunior) return 'Junior';
    if (hasPrimary) return 'Primary';
    return 'Junior';
  }, [currentUser, teachers, grades]);

  const resolvedDeptAndDesignation = React.useMemo(() => {
    if (!currentUser) return null;
    if (currentUser.role === 'teacher') {
      const matchedTeacher = (teachers || []).find(
        (t) =>
          (currentUser.teacherId && t.id === currentUser.teacherId) ||
          (currentUser.id && (t.id === currentUser.id || ('teacher-' + t.id) === currentUser.id)) ||
          (currentUser.email && t.email && t.email.toLowerCase() === currentUser.email.toLowerCase()) ||
          (currentUser.phone && t.phone && t.phone.replace(/[^0-9]/g, '').slice(-9) === currentUser.phone.replace(/[^0-9]/g, '').slice(-9)) ||
          (currentUser.name && t.name && t.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase())
      );
      const dept =
        (matchedTeacher as Record<string, any> | undefined)?.department ||
        currentUser.department ||
        ((matchedTeacher as Record<string, any> | undefined)?.registeredSubjects && (matchedTeacher as Record<string, any> | undefined).registeredSubjects[0]) ||
        (currentUser.registeredSubjects && currentUser.registeredSubjects[0]) ||
        'Teaching Staff';
      const isSeniorTeacher =
        currentUser.adminDesignation === 'senior_teacher' ||
        (matchedTeacher as Record<string, any> | undefined)?.teacherType === 'senior_teacher' ||
        currentUser.teacherType === 'senior_teacher' ||
        /senior teacher/i.test(dept);
      const isClassTeacher =
        (matchedTeacher as Record<string, any> | undefined)?.teacherType === 'class_teacher' ||
        currentUser.teacherType === 'class_teacher' ||
        Boolean((matchedTeacher as Record<string, any> | undefined)?.assignedGrade || currentUser.teacherGrade);
      const assignedGrade = (matchedTeacher as Record<string, any> | undefined)?.assignedGrade || currentUser.teacherGrade || '';
      const isBursarDept = /bursar|accounts|finance/i.test(dept) || currentUser.adminDesignation === 'bursar';
      const isRegistryDept = !isBursarDept && (/registry|secretary|clerk/i.test(dept) || currentUser.adminDesignation === 'registry_clerk');
      const designation = isBursarDept
        ? 'Bursar / Accounts Clerk'
        : isRegistryDept
        ? 'School Secretary / Clerk'
        : isSeniorTeacher
        ? `Senior Teacher (C4/C5)${assignedGrade ? ` · ${assignedGrade}` : ''}`
        : isClassTeacher
        ? `Class Teacher${assignedGrade ? ` · ${assignedGrade}` : ''}`
        : 'Subject Teacher';
      return { department: dept, designation };
    }
    if (currentUser.isOwner) {
      return {
        department: currentUser.department || 'Executive & Institutional Governance',
        designation: getOwnerDesignationLabel(currentUser),
      };
    }
    if (currentUser.role === 'admin') {
      const des = currentUser.adminDesignation;
      if (des === 'deputy_hoi') {
        const extraRole = currentUser.teacherGrade
          ? `Class Teacher (${currentUser.teacherGrade})`
          : 'Subject Teacher';
        return { department: 'Deputy Head of Institution', designation: `Deputy HOI · ${extraRole}` };
      }
      if (des === 'senior_teacher') return { department: `Curriculum & Mentorship (${currentUser.wing || 'Both'} Wing)`, designation: 'Senior Teacher' };
      if (des === 'exam_council') return { department: 'Examinations & KNEC Assessment Council', designation: 'Exam Officer / Council' };
      if (des === 'guidance_counseling') return { department: 'Learner Welfare & Career Guidance', designation: 'Guidance & Career · Subject Teacher' };
      if (des === 'registry_clerk') return { department: 'Front Office & KEMIS Registry', designation: 'School Secretary / Clerk' };
      return { department: currentUser.department || 'Institutional Leadership & Governance', designation: 'HOI (Head of Institution)' };
    }
    if (currentUser.role === 'bursar') {
      return { department: 'Finance, Bursary & Accounts', designation: 'Bursar / Accounts Clerk' };
    }
    return null;
  }, [currentUser, teachers, ownerRegisteredGrade]);

  // Dynamic Navigation Links based on logged-in role
  const getNavLinks = () => {
    if (currentUser?.role === 'parent') {
      return [
        { id: 'dashboard', label: 'Learner Dashboard' },
        { id: 'scorecards', label: 'Learner Score Card' },
        { id: 'attendance', label: 'Attendance' },
        { id: 'fees', label: 'Tuition & Receipts' },
      ];
    }
    if (currentUser?.role === 'teacher') {
      if (currentUser?.adminDesignation === 'registry_clerk' || currentUser?.ownerDesignation === 'registry_clerk' || (currentUser?.department || '').toLowerCase().includes('registry') || (currentUser?.department || '').toLowerCase().includes('secretary')) {
        return [
          { id: 'dashboard', label: 'Dashboard' },
          { id: 'learners', label: 'Learners & Parents' },
          { id: 'attendance', label: 'Attendance' },
          { id: 'counseling', label: 'Absentee Case Log' },
          { id: 'school', label: 'School Setup' },
        ];
      }
      if (currentUser?.teacherType === 'guidance_counseling' || currentUser?.adminDesignation === 'guidance_counseling') {
        return [
          { id: 'dashboard', label: 'Welfare & Career Dashboard' },
          { id: 'counseling', label: 'Confidential Case Log' },
          { id: 'learners', label: 'Learners & Welfare' },
          { id: 'attendance', label: 'Attendance & Welfare' },
          { id: 'reports', label: 'Pathway Reports' },
          { id: 'scorecards', label: 'Subject Scoresheet' },
          { id: 'curriculum', label: 'Strands & Schemes' },
          { id: 'timetable', label: 'My Timetable' },
        ];
      }
      if (currentUser?.teacherType === 'class_teacher') {
        const gradeLabel = currentUser?.teacherGrade || 'Class';
        return [
          { id: 'dashboard', label: `Dashboard (${gradeLabel})` },
          { id: 'learners', label: `Class Learners (${gradeLabel})` },
          { id: 'attendance', label: `Roll Call (${gradeLabel})` },
          { id: 'scorecards', label: `Class Broadsheet & Scores` },
          { id: 'curriculum', label: 'Strands & Schemes' },
          { id: 'timetable', label: 'Class Timetable' },
          { id: 'fees', label: 'Class Fees Standing' },
        ];
      }
      return [
        { id: 'dashboard', label: 'Teacher Dashboard' },
        { id: 'scorecards', label: 'Subject Scoresheet' },
        { id: 'curriculum', label: 'Strands & Schemes' },
        { id: 'timetable', label: 'My Timetable' },
        { id: 'learners', label: 'Enrolled Learners' },
        { id: 'attendance', label: 'Attendance' },
      ];
    }
    return [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'school', label: 'School & Academic Setup' },
      { id: 'learners', label: 'Learners & Parents' },
      { id: 'fees', label: 'Tuition & Fees' },
      { id: 'reminders', label: 'Automated Reminders' },
      { id: 'scorecards', label: 'Broadsheets & Scores' },
      { id: 'curriculum', label: 'Strands & Exams' },
      { id: 'timetable', label: 'Timetable' },
      { id: 'attendance', label: 'Attendance' },
      { id: 'reports', label: 'Monthly Reports' },
    ];
  };

  const OWNER_RESPONSIBILITIES: {
    id: OwnerDesignation;
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    badge: string;
  }[] = [
    { id: 'owner', label: 'App Owner & Director', description: 'Master executive control, institutional locks, backups & security audit', icon: Crown, badge: 'Master Executive' },
    { id: 'hoi', label: 'Head of Institution (HOI)', description: 'TSC Chief Principal: staff approvals, TPAD oversight, finance & MoE reports', icon: Shield, badge: 'TSC HOI' },
    { id: 'deputy_hoi', label: 'Deputy HOI', description: 'Academics, master timetable, discipline & daily attendance operations', icon: Shield, badge: 'TSC Deputy HOI' },
    { id: 'senior_teacher', label: 'Senior Teacher (Wing Lead)', description: 'Curriculum monitoring, schemes of work & faculty mentorship (Grade C4/C5)', icon: GraduationCap, badge: 'Senior Teacher' },
    { id: 'exam_council', label: 'Exam Officer / Exam Council', description: 'KPSEA/KJSEA coordination, test weightings, broadsheets & report cards', icon: Award, badge: 'Exam Council' },
    { id: 'class_teacher', label: 'Class Teacher', description: 'Daily roll call, class learners, broadsheet & holistic report remarks', icon: Users, badge: 'Class Teacher' },
    { id: 'subject_teacher', label: 'Subject Teacher', description: 'Enter formative/summative marks & CBC rubrics (EE1–BE2) for assigned areas', icon: BookOpen, badge: 'Subject Teacher' },
    { id: 'guidance_counseling', label: 'Guidance & Counseling / Career', description: 'Learner psychosocial welfare, attendance trends & Senior School pathways', icon: Users, badge: 'Guidance & Career' },
    { id: 'bursar', label: 'Bursar / Accounts Clerk', description: 'Tuition structures, M-Pesa/bank receipts, fee arrears & SMS reminders', icon: Shield, badge: 'Finance / Bursar' },
    { id: 'registry_clerk', label: 'School Secretary / Registry', description: 'Front-office admissions, KEMIS learner registers & parent directory', icon: Building, badge: 'KEMIS Registry' },
    { id: 'parent', label: 'Parent / Guardian Portal', description: 'Family view: child CBC scorecard, daily attendance & M-Pesa fee receipts', icon: User, badge: 'Parent Portal' },
  ];

  function getOwnerDesignationLabel(user: UserSession): string {
    switch (user.ownerDesignation) {
      case 'hoi': return 'HOI (Head of Institution)';
      case 'deputy_hoi': return 'Deputy HOI';
      case 'senior_teacher': return `Senior Teacher (${user.wing || 'Wing'})`;
      case 'exam_council': return 'Exam Officer / Council';
      case 'class_teacher': return `Class Teacher (${user.teacherGrade || ownerRegisteredGrade})`;
      case 'subject_teacher': return 'Subject Teacher';
      case 'guidance_counseling': return 'Guidance & Counseling';
      case 'bursar': return 'Bursar / Accounts';
      case 'registry_clerk': return 'Secretary / Registry';
      case 'parent': return 'Parent Portal';
      case 'owner':
      default: return 'App Owner & Director';
    }
  };

  const navLinks = getNavLinks();

  const getRoleBadge = (user: UserSession) => {
    if (user?.isOwner) {
      return getOwnerDesignationLabel(user);
    }
    if (user.role === 'admin') return 'Head of School';
    if (user.role === 'bursar') return 'Bursar / Finance';
    if (user.role === 'parent') return 'Parent Portal';
    if (user.role === 'teacher') {
      if (user.teacherType === 'class_teacher') {
        return `Class Teacher (${user.teacherGrade})`;
      }
      return `Subject Teacher (${user.registeredSubjects?.[0] ? user.registeredSubjects[0].slice(0, 16) + '...' : 'Faculty'})`;
    }
    return user.role;
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      {/* Institutional Lock Alert Banner */}
      {schoolProfile?.isLocked && (
        <div className="bg-linear-to-r from-rose-700 via-amber-700 to-rose-700 text-white px-4 py-1.5 text-xs font-semibold flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-200 shrink-0 animate-bounce" />
            <span>
              <strong>School Portal Locked:</strong> {schoolProfile.name} is currently locked by the Institution Director. Teachers and school administrators cannot log in. Director management features remain fully active.
            </span>
          </div>
          {isOwner && (
            <button
              onClick={() => setIsSchoolLockModalOpen(true)}
              className="px-2.5 py-0.5 bg-white text-rose-800 hover:bg-rose-50 rounded text-[11px] font-bold cursor-pointer transition-colors shrink-0 ml-2 shadow-xs"
            >
              Unlock School Now
            </button>
          )}
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Tier 1: Centered School Name, Wings, Department & App Owner Pill */}
        <div className="relative flex flex-col items-center justify-center py-3 gap-2">
          {/* Top-Right Compact Install & Sign Out */}
          <div className="w-full sm:w-auto sm:absolute sm:right-0 sm:top-3 flex items-center justify-end gap-2">
            <PWAInstallButton variant="navbar" />
            {isOwnerAccountActive && onOpenAuditLog && (
              <button
                onClick={onOpenAuditLog}
                title="Security & System Audit Log"
                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => logout()}
              title="Sign out and return to the Phone/ID login portal"
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-500" />
              <span>Sign Out</span>
            </button>
          </div>

          {/* Centered School Crest, School Name & Wings */}
          <div className="flex flex-col items-center text-center relative">
            <div className="flex items-center justify-center gap-2.5">
              <img
                src={resolveComprehensiveSeal(schoolProfile, crestImage)}
                alt={`${schoolProfile?.name || 'School'} Official Seal`}
                className="w-12 h-12 object-contain rounded-full border border-amber-200/70 bg-white shadow-2xs shrink-0"
                referrerPolicy="no-referrer"
              />
              {isOwner ? (
                <button
                  onClick={() => setShowSchoolSwitcher(!showSchoolSwitcher)}
                  className="text-center cursor-pointer hover:opacity-90 transition-opacity flex flex-col items-center group"
                  title="App Owner: Click to view registered schools, switch institution, or manage locks"
                >
                  <div className="flex items-center justify-center gap-1.5 flex-wrap">
                    <span className="font-black text-base tracking-tight text-indigo-700 leading-tight">
                      ElimuPulse
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-black text-lg sm:text-xl tracking-tight text-slate-900 leading-tight">
                      {schoolProfile?.name || 'Comprehensive School'}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform ${showSchoolSwitcher ? 'rotate-180' : ''}`} />
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-xs sm:text-sm text-slate-600 font-bold flex-wrap mt-0.5">
                    <span className="text-emerald-700 font-semibold">
                      {schoolProfile?.primaryWingName || `${schoolProfile?.name || ''} Primary Wing`}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-indigo-700 font-semibold">
                      {schoolProfile?.juniorWingName || `${schoolProfile?.name || ''} Junior Wing`}
                    </span>
                    {schoolProfile?.isLocked && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1 font-bold text-rose-800 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-300 font-mono text-[9px]">
                          <Lock className="w-2.5 h-2.5 text-rose-600" />
                          LOCKED
                        </span>
                      </>
                    )}
                  </div>
                </button>
              ) : (
                <div className="text-center flex flex-col items-center">
                  <div className="flex items-center justify-center gap-1.5 flex-wrap">
                    {currentUser?.role !== 'teacher' && (
                      <>
                        <span className="font-black text-base tracking-tight text-indigo-700 leading-tight">
                          ElimuPulse
                        </span>
                        <span className="text-slate-300">·</span>
                      </>
                    )}
                    <span className="font-black text-lg sm:text-xl tracking-tight text-slate-900 leading-tight">
                      {schoolProfile?.name || 'Comprehensive School'}
                    </span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-xs sm:text-sm text-slate-600 font-bold flex-wrap mt-0.5">
                    {currentUser?.role === 'teacher' ? (
                      resolvedTeacherWing === 'Primary' ? (
                        <span className="text-emerald-700 font-semibold">
                          {schoolProfile?.primaryWingName || `${schoolProfile?.name || ''} Primary School`}
                        </span>
                      ) : resolvedTeacherWing === 'Junior' ? (
                        <span className="text-indigo-700 font-semibold">
                          {schoolProfile?.juniorWingName || `${schoolProfile?.name || ''} Junior School`}
                        </span>
                      ) : (
                        <>
                          <span className="text-emerald-700 font-semibold">
                            {schoolProfile?.primaryWingName || `${schoolProfile?.name || ''} Primary School`}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-indigo-700 font-semibold">
                            {schoolProfile?.juniorWingName || `${schoolProfile?.name || ''} Junior School`}
                          </span>
                        </>
                      )
                    ) : (
                      <>
                        <span className="text-emerald-700 font-semibold">
                          {schoolProfile?.primaryWingName || `${schoolProfile?.name || ''} Primary Wing`}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-indigo-700 font-semibold">
                          {schoolProfile?.juniorWingName || `${schoolProfile?.name || ''} Junior Wing`}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Centered Department directly below School Name & Wings */}
            {resolvedDeptAndDesignation && (
              <div className="flex items-center justify-center gap-2 flex-wrap mt-1.5 text-xs">
                <span className="font-semibold text-indigo-700 bg-indigo-50 px-3 py-0.5 rounded-full border border-indigo-200/80">
                  Department: {resolvedDeptAndDesignation.department}
                </span>
                {!isOwner && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="font-bold text-emerald-800 bg-emerald-50 px-3 py-0.5 rounded-full border border-emerald-200/80">
                      {resolvedDeptAndDesignation.designation}
                    </span>
                  </>
                )}
              </div>
            )}

            {/* School Switcher & Management Dropdown - Owner Access Only */}
            {isOwner && showSchoolSwitcher && (
              <div className="mt-2 w-76 bg-white rounded-xl shadow-2xl border border-slate-200 z-50 p-2 text-xs text-left">
                <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
                  <span className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">Registered Schools</span>
                  <span className="text-[10px] font-mono bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-bold">{registeredSchools.length} Active</span>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {registeredSchools.map((s) => {
                    const isCurrent = s.id === currentSchoolId;
                    return (
                      <div
                        key={s.id}
                        onClick={() => {
                          switchActiveSchool(s.id);
                          setShowSchoolSwitcher(false);
                        }}
                        className={`p-2 rounded-lg cursor-pointer flex items-center justify-between transition-colors ${
                          isCurrent ? 'bg-indigo-50 border border-indigo-200' : 'hover:bg-slate-50 border border-transparent'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-bold text-slate-900 truncate flex items-center gap-1.5">
                            <span>{s.name}</span>
                            {s.isLocked && <Lock className="w-3 h-3 text-rose-600 shrink-0" />}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono truncate">
                            {s.county || 'School'} · {s.registrationNumber || 'Registered'}
                          </div>
                        </div>
                        {isCurrent && (
                          <span className="text-[10px] font-bold text-indigo-700 bg-white px-1.5 py-0.5 rounded border border-indigo-200 shrink-0">
                            Active
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {isOwnerAccountActive && (
                  <div className="pt-2 border-t border-slate-100 mt-1 space-y-1">
                    <button
                      onClick={() => {
                        setShowSchoolSwitcher(false);
                        setIsRegisterSchoolOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg font-semibold transition-colors cursor-pointer text-[11px]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Register New School (Owner Approval)</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowSchoolSwitcher(false);
                        setIsSchoolLockModalOpen(true);
                      }}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-[11px] ${
                        schoolProfile.isLocked
                          ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                          : 'text-rose-700 bg-rose-50 hover:bg-rose-100'
                      }`}
                    >
                      {schoolProfile.isLocked ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unlock School Portal</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Lock School Portal</span>
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => {
                        setShowSchoolSwitcher(false);
                        setSchoolToDelete(schoolProfile);
                        setIsDeleteModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-[11px] text-rose-700 bg-rose-50 hover:bg-rose-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Current School (Owner Only)</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Centered App Owner Switcher Pill directly below School Name, Wings & Department */}
          {isOwner && (
            <div className="relative flex flex-col items-center mt-0.5">
              <button
                type="button"
                onClick={() => setShowOwnerSwitcher(!showOwnerSwitcher)}
                className="flex items-center gap-2 px-4 py-1.5 text-xs font-medium bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 rounded-full transition-all cursor-pointer shadow-xs"
                title="App Owner: Click to switch active responsibility"
              >
                <Crown className="w-3.5 h-3.5 text-amber-600 fill-amber-500 shrink-0" />
                <span className="font-bold text-amber-900">App Owner</span>
                <span className="text-amber-400">·</span>
                <span className="font-semibold text-indigo-900">
                  {getOwnerDesignationLabel(currentUser)}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-amber-700 shrink-0 transition-transform ${showOwnerSwitcher ? 'rotate-180' : ''}`} />
              </button>

              {showOwnerSwitcher && (
                <div
                  className="mt-2 w-84 bg-white rounded-xl shadow-2xl border border-slate-200 py-2.5 z-50 text-xs text-left animate-in fade-in"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-3.5 py-2 border-b border-slate-100 bg-amber-50/50 rounded-t-xl">
                    <div className="flex items-center gap-1.5">
                      <Crown className="w-4 h-4 text-amber-600 fill-amber-500" />
                      <span className="font-bold text-slate-900">Owner Responsibility Center</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Switch your active responsibility across {schoolProfile?.name || 'the institution'}:
                    </p>
                  </div>

                  <div className="max-h-80 overflow-y-auto py-1 divide-y divide-slate-50">
                    {OWNER_RESPONSIBILITIES.map((resp) => {
                      const Icon = resp.icon;
                      const isCurrent =
                        currentUser?.ownerDesignation === resp.id ||
                        (!currentUser?.ownerDesignation && resp.id === 'owner');
                      return (
                        <button
                          key={resp.id}
                          type="button"
                          onClick={() => {
                            switchOwnerResponsibility(resp.id);
                            setActiveTab('menu');
                            setShowOwnerSwitcher(false);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer ${
                            isCurrent ? 'bg-indigo-50/80 border-l-3 border-indigo-600' : ''
                          }`}
                        >
                          <div
                            className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                              isCurrent ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900 truncate">{resp.label}</span>
                              {isCurrent && (
                                <span className="text-[10px] font-bold text-indigo-700 bg-white px-1.5 py-0.5 rounded border border-indigo-200 shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                              {resp.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* New School Registration Modal (Owner Only) */}
      {isOwner && (
        <NewSchoolRegistrationModal
          isOpen={isRegisterSchoolOpen}
          onClose={() => setIsRegisterSchoolOpen(false)}
          onRegister={registerNewSchool}
        />
      )}

      {/* School Lock / Unlock Modal (Owner Only) */}
      {isOwner && (
        <SchoolLockModal
          isOpen={isSchoolLockModalOpen}
          onClose={() => setIsSchoolLockModalOpen(false)}
          school={schoolProfile}
          onToggleLock={toggleSchoolLock}
        />
      )}

      {/* Delete School Modal (Owner Only) */}
      {isOwner && (
        <DeleteSchoolModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          targetSchool={schoolToDelete}
        />
      )}
    </header>
  );
};
