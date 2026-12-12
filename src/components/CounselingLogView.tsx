import React, { useState, useEffect, useMemo } from 'react';
import { ref, onValue, push, set, update, remove } from 'firebase/database';
import { rtdb } from '../services/firebase';
import { useApp } from '../context/AppContext';
import {
  HeartHandshake,
  ShieldAlert,
  Lock,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  Edit2,
  UserCheck,
  Sparkles,
  FileText,
  X
} from 'lucide-react';

export interface CounselingCaseRecord {
  id: string;
  schoolId: string;
  learnerId: string;
  learnerName: string;
  learnerGrade: string;
  wing: 'Primary' | 'Junior';
  sessionDate: string;
  category: 'Psychosocial Welfare' | 'Career & Senior School Pathway' | 'Attendance & Home Follow-up' | 'Academic & Peer Support' | 'Child Protection / Safeguarding';
  sensitivityLevel: 'Standard Confidential' | 'Routed to Deputy HOI' | 'High Sensitivity (HOI Escalated)';
  deputyActionNote?: string;
  hoiDirective?: string;
  hoiDirectiveBy?: string;
  resolvedBy?: string;
  escalatedByDeputy?: boolean;
  cbePathwayRecommendation?: 'STEM' | 'Social Sciences' | 'Arts & Sports Science' | 'Undecided / Lower Grade';
  presentingIssue: string;
  interventionPlan: string;
  followUpDate?: string;
  status: 'Open / Ongoing' | 'Follow-up Scheduled' | 'Resolved / Closed';
  recordedBy: string;
  recordedByRole: string;
  updatedAt: string;
}

export const CounselingLogView: React.FC = () => {
  const { currentUser, teachers, learners, schoolProfile, addAuditLog } = useApp();

  const matchedRosterTeacher = teachers.find(
    (t) =>
      (currentUser?.teacherId && t.id === currentUser.teacherId) ||
      (currentUser?.email && t.email && t.email.toLowerCase() === currentUser.email.toLowerCase())
  );
  const deptAndRoleText = `${currentUser?.department || ""} ${matchedRosterTeacher?.department || ""} ${currentUser?.adminDesignation || ""} ${currentUser?.teacherType || ""}`.toLowerCase();
  const isHoiByDept =
    !deptAndRoleText.includes("deputy") &&
    (deptAndRoleText.includes("head of institution") || /\bhoi\b/.test(deptAndRoleText));
  const activeDesignation = currentUser?.isOwner
    ? (currentUser.ownerDesignation || 'owner')
    : isHoiByDept
    ? 'hoi'
    : (currentUser?.adminDesignation || '');

  const isDeputyHoi =
    activeDesignation === 'deputy_hoi' ||
    currentUser?.teacherType === 'deputy_hoi';

  const isRegistryClerk =
    activeDesignation === 'registry_clerk' ||
    /registry|secretary/.test(deptAndRoleText);

  const isHoi =
    activeDesignation === 'hoi' ||
    Boolean(currentUser?.isOwner);

  const isClassTeacher =
    currentUser?.teacherType === 'class_teacher' ||
    activeDesignation === 'class_teacher';

  const classTeacherGrade = (currentUser?.teacherGrade || '').trim();

  const isAuthorized =
    Boolean(currentUser?.isOwner) ||
    activeDesignation === 'hoi' ||
    isDeputyHoi ||
    isRegistryClerk ||
    activeDesignation === 'guidance_counseling' ||
    currentUser?.teacherType === 'guidance_counseling' ||
    isClassTeacher;

  const assignedWing =
    currentUser?.wing === 'Primary'
      ? 'Primary'
      : currentUser?.wing === 'Junior'
      ? 'Junior'
      : 'All';

  const isLearnerJunior = (grade: string) => {
    const g = grade.toLowerCase();
    return g.includes('grade 7') || g.includes('grade 8') || g.includes('grade 9') || g.includes('junior') || g.includes('jss');
  };

  const scopedLearners = useMemo(() => {
    if (isClassTeacher && classTeacherGrade) {
      return learners.filter((l) => (l.grade || '').toLowerCase() === classTeacherGrade.toLowerCase());
    }
    if (assignedWing === 'Primary') return learners.filter((l) => !isLearnerJunior(l.grade));
    if (assignedWing === 'Junior') return learners.filter((l) => isLearnerJunior(l.grade));
    return learners;
  }, [learners, assignedWing, isClassTeacher, classTeacherGrade]);

  const [cases, setCases] = useState<CounselingCaseRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCaseId, setEditingCaseId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [formState, setFormState] = useState<{
    learnerId: string;
    sessionDate: string;
    category: CounselingCaseRecord['category'];
    sensitivityLevel: CounselingCaseRecord['sensitivityLevel'];
    cbePathwayRecommendation: NonNullable<CounselingCaseRecord['cbePathwayRecommendation']>;
    presentingIssue: string;
    interventionPlan: string;
    followUpDate: string;
    status: CounselingCaseRecord['status'];
  }>({
    learnerId: '',
    sessionDate: new Date().toISOString().slice(0, 10),
    category: 'Psychosocial Welfare',
    sensitivityLevel: 'Standard Confidential',
    cbePathwayRecommendation: 'Undecided / Lower Grade',
    presentingIssue: '',
    interventionPlan: '',
    followUpDate: '',
    status: 'Open / Ongoing',
  });

  const schoolId = schoolProfile?.id || 'sch-001';

  useEffect(() => {
    if (!isAuthorized) return;
    const casesRef = ref(rtdb, `schools/${schoolId}/counselingCases`);
    const unsub = onValue(casesRef, (snap) => {
      const val = snap.val();
      if (!val) {
        setCases([]);
        return;
      }
      const list = Object.values(val) as CounselingCaseRecord[];
      list.sort((a, b) => (b.sessionDate || '').localeCompare(a.sessionDate || ''));
      setCases(list);
    });
    return () => unsub();
  }, [schoolId, isAuthorized]);

  if (!isAuthorized) {
    return (
      <div className="bg-white rounded-2xl border-2 border-rose-200 p-8 max-w-xl mx-auto text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Restricted Safeguarding & Counseling Vault</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Under Ministry of Education learner safeguarding and confidentiality protocols, Guidance &amp; Counseling case notes are accessible strictly to the <strong>Guidance &amp; Counseling / Career Teacher</strong> and the <strong>Head of Institution (HOI)</strong>.
        </p>
      </div>
    );
  }

  const visibleCases = useMemo(() => {
    return cases.filter((c) => {
      if (isClassTeacher && classTeacherGrade) {
        if ((c.learnerGrade || '').toLowerCase() !== classTeacherGrade.toLowerCase()) return false;
        if (c.sensitivityLevel === 'High Sensitivity (HOI Escalated)' && c.recordedBy !== currentUser?.name) return false;
      }
      if (isRegistryClerk && !currentUser?.isOwner && activeDesignation !== 'hoi') {
        if (c.category !== 'Attendance & Home Follow-up') return false;
      }
      if (isDeputyHoi && !currentUser?.isOwner && activeDesignation !== 'hoi') {
        const allowedForDeputy =
          c.sensitivityLevel === 'Routed to Deputy HOI' || Boolean(c.escalatedByDeputy);
        if (!allowedForDeputy) return false;
      }
      if (assignedWing !== 'All' && c.wing !== assignedWing) return false;
      if (categoryFilter !== 'ALL' && c.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          c.learnerName.toLowerCase().includes(q) ||
          c.learnerGrade.toLowerCase().includes(q) ||
          c.presentingIssue.toLowerCase().includes(q) ||
          c.interventionPlan.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [cases, assignedWing, categoryFilter, statusFilter, searchQuery, isDeputyHoi, currentUser?.isOwner, activeDesignation]);

  const handleOpenNew = () => {
    setEditingCaseId(null);
    setFormError(null);
    setFormState({
      learnerId: scopedLearners[0]?.id || '',
      sessionDate: new Date().toISOString().slice(0, 10),
      category: isRegistryClerk ? 'Attendance & Home Follow-up' : 'Psychosocial Welfare',
      sensitivityLevel: isRegistryClerk ? 'Routed to Deputy HOI' : 'Standard Confidential',
      cbePathwayRecommendation: 'Undecided / Lower Grade',
      presentingIssue: '',
      interventionPlan: '',
      followUpDate: '',
      status: 'Open / Ongoing',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rec: CounselingCaseRecord) => {
    setEditingCaseId(rec.id);
    setFormError(null);
    setFormState({
      learnerId: rec.learnerId,
      sessionDate: rec.sessionDate,
      category: rec.category,
      sensitivityLevel: rec.sensitivityLevel,
      cbePathwayRecommendation: rec.cbePathwayRecommendation || 'Undecided / Lower Grade',
      presentingIssue: rec.presentingIssue,
      interventionPlan: rec.interventionPlan,
      followUpDate: rec.followUpDate || '',
      status: rec.status,
    });
    setIsModalOpen(true);
  };

  const handleSaveCase = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const learner = scopedLearners.find((l) => l.id === formState.learnerId);
    if (!learner) {
      setFormError('Please select a valid learner.');
      return;
    }
    if (!formState.presentingIssue.trim() || !formState.interventionPlan.trim()) {
      setFormError('Both Presenting Issue / Career Goal and Action / Intervention Plan are required.');
      return;
    }

    const wing: 'Primary' | 'Junior' = isLearnerJunior(learner.grade) ? 'Junior' : 'Primary';
    const nowIso = new Date().toISOString();

    if (editingCaseId) {
      const updates: Partial<CounselingCaseRecord> = {
        learnerId: learner.id,
        learnerName: `${learner.firstName} ${learner.lastName}`,
        learnerGrade: learner.grade,
        wing,
        sessionDate: formState.sessionDate,
        category: formState.category,
        sensitivityLevel: formState.sensitivityLevel,
        cbePathwayRecommendation: formState.cbePathwayRecommendation,
        presentingIssue: formState.presentingIssue.trim(),
        interventionPlan: formState.interventionPlan.trim(),
        followUpDate: formState.followUpDate || '',
        status: formState.status,
        updatedAt: nowIso,
      };
      await update(ref(rtdb, `schools/${schoolId}/counselingCases/${editingCaseId}`), updates);
      addAuditLog(
        'Updated Confidential Counseling Case',
        `Updated ${formState.category} log for ${learner.firstName} ${learner.lastName} (${learner.grade})`,
        true
      );
    } else {
      const newRef = push(ref(rtdb, `schools/${schoolId}/counselingCases`));
      const id = newRef.key || `cns-${Date.now()}`;
      const record: CounselingCaseRecord = {
        id,
        schoolId,
        learnerId: learner.id,
        learnerName: `${learner.firstName} ${learner.lastName}`,
        learnerGrade: learner.grade,
        wing,
        sessionDate: formState.sessionDate,
        category: formState.category,
        sensitivityLevel: formState.sensitivityLevel,
        cbePathwayRecommendation: formState.cbePathwayRecommendation,
        presentingIssue: formState.presentingIssue.trim(),
        interventionPlan: formState.interventionPlan.trim(),
        followUpDate: formState.followUpDate || '',
        status: formState.status,
        recordedBy: currentUser?.name || 'Guidance Officer',
        recordedByRole: activeDesignation === 'hoi' ? 'Head of Institution (HOI)' : 'Guidance & Counseling Teacher',
        updatedAt: nowIso,
      };
      await set(newRef, record);
      addAuditLog(
        'Logged Confidential Counseling Case',
        `Recorded ${formState.category} session for ${learner.firstName} ${learner.lastName} (${learner.grade})`,
        true
      );
    }

    setIsModalOpen(false);
  };

  const handleDeleteCase = async (rec: CounselingCaseRecord) => {
    if (!window.confirm(`Permanently delete confidential case note for ${rec.learnerName}?`)) return;
    await remove(ref(rtdb, `schools/${schoolId}/counselingCases/${rec.id}`));
    addAuditLog(
      'Deleted Confidential Counseling Case',
      `Removed counseling record ${rec.id} for ${rec.learnerName}`,
      true
    );
  };

  const handleMarkSolved = async (rec: CounselingCaseRecord) => {
    const resolver = `${currentUser?.name || 'Officer'} (${isDeputyHoi ? 'Deputy HOI' : activeDesignation === 'hoi' || currentUser?.isOwner ? 'HOI' : 'G&C Officer'})`;
    await update(ref(rtdb, `schools/${schoolId}/counselingCases/${rec.id}`), {
      status: 'Resolved / Closed',
      resolvedBy: resolver,
      updatedAt: new Date().toISOString(),
    });
    addAuditLog(
      'Marked Counseling / Welfare Case Solved',
      `${resolver} marked case for ${rec.learnerName} (${rec.learnerGrade}) as Resolved / Closed`,
      true
    );
  };

  const handleRecordDeputyAction = async (rec: CounselingCaseRecord) => {
    const note = window.prompt(
      `Enter Deputy HOI handling / parent summons / disciplinary action note for ${rec.learnerName} (${rec.learnerGrade}):`,
      rec.deputyActionNote || ""
    );
    if (note === null || !note.trim()) return;
    const deputyName = `${currentUser?.name || "Deputy HOI"} (Deputy HOI)`;
    await update(ref(rtdb, `schools/${schoolId}/counselingCases/${rec.id}`), {
      deputyActionNote: `[${deputyName}] ${note.trim()}`,
      status: rec.status === "Resolved / Closed" ? "Resolved / Closed" : "Follow-up Scheduled",
      updatedAt: new Date().toISOString(),
    });
    addAuditLog(
      "Recorded Deputy HOI Case Handling Note",
      `${deputyName} logged action on case for ${rec.learnerName} (${rec.learnerGrade})`,
      true
    );
  };

  const handleEscalateToHoi = async (rec: CounselingCaseRecord) => {
    const reason = window.prompt(
      `State why this case for ${rec.learnerName} (${rec.learnerGrade}) is beyond Deputy HOI scope and requires HOI intervention:`,
      rec.deputyActionNote || ""
    );
    if (reason === null) return;
    const escalator = `${currentUser?.name || 'Officer'} (${isDeputyHoi ? 'Deputy HOI' : 'G&C Officer'})`;
    const noteText = reason.trim()
      ? `Escalated to HOI by ${escalator}: ${reason.trim()}`
      : `Escalated to HOI by ${escalator} (requires Head of Institution intervention)`;
    await update(ref(rtdb, `schools/${schoolId}/counselingCases/${rec.id}`), {
      sensitivityLevel: 'High Sensitivity (HOI Escalated)',
      escalatedByDeputy: isDeputyHoi ? true : Boolean(rec.escalatedByDeputy),
      deputyActionNote: noteText,
      updatedAt: new Date().toISOString(),
    });
    addAuditLog(
      'Escalated Welfare / Absenteeism Case to HOI',
      `${escalator} escalated case for ${rec.learnerName} (${rec.learnerGrade}) to HOI`,
      true
    );
  };

  const handleIssueHoiDirective = async (rec: CounselingCaseRecord) => {
    const existing = rec.hoiDirective || "";
    const directive = window.prompt(
      `Enter official HOI Administrative Directive / Endorsement for ${rec.learnerName} (${rec.learnerGrade}):`,
      existing
    );
    if (directive === null) return;
    const trimmed = directive.trim();
    if (!trimmed) return;
    const hoiName = `${currentUser?.name || "Head of Institution"} (HOI)`;
    await update(ref(rtdb, `schools/${schoolId}/counselingCases/${rec.id}`), {
      hoiDirective: trimmed,
      hoiDirectiveBy: hoiName,
      updatedAt: new Date().toISOString(),
    });
    addAuditLog(
      "Issued HOI Safeguarding Directive",
      `${hoiName} issued administrative directive on case for ${rec.learnerName} (${rec.learnerGrade})`,
      true
    );
  };

  const openCount = visibleCases.filter((c) => c.status !== 'Resolved / Closed').length;
  const escalatedCount = visibleCases.filter((c) => c.sensitivityLevel === 'High Sensitivity (HOI Escalated)').length;
  const pathwayCount = visibleCases.filter((c) => c.category === 'Career & Senior School Pathway').length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-linear-to-r from-teal-900 via-slate-900 to-indigo-950 rounded-2xl p-6 text-white border border-teal-700/50 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-teal-200 mb-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-500/20 border border-teal-400/30 font-bold uppercase tracking-wider">
                <Lock className="w-3 h-3" /> Confidential Safeguarding Vault
              </span>
              <span>·</span>
              <span>{isDeputyHoi ? 'Deputy HOI Action Desk (Routed &amp; Escalated Cases Only)' : 'HOI &amp; Guidance/Career Officer Vault'}</span>
              {assignedWing !== 'All' && (
                <>
                  <span>·</span>
                  <span className="font-bold text-amber-300">{assignedWing} Wing Scope</span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Learner Guidance, Welfare &amp; Career Pathway Log
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Confidential psychosocial counseling records, child protection escalations, and Grade 7–9 CBE Senior School pathway guidance (STEM, Social Sciences, Arts &amp; Sports).
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenNew}
            className="flex items-center gap-2 px-4 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded-xl text-xs transition-colors cursor-pointer shrink-0 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>New Confidential Entry</span>
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 pt-4 border-t border-white/10 text-xs">
          <div className="bg-white/10 rounded-xl p-3">
            <span className="text-[10px] uppercase font-semibold text-teal-200 block">Active Support Cases</span>
            <span className="text-xl font-bold font-mono">{openCount}</span>
            <span className="text-[11px] text-slate-300 block">Ongoing or scheduled follow-ups</span>
          </div>
          <div className="bg-white/10 rounded-xl p-3">
            <span className="text-[10px] uppercase font-semibold text-amber-200 block">HOI Escalated Safeguarding</span>
            <span className="text-xl font-bold font-mono text-amber-300">{escalatedCount}</span>
            <span className="text-[11px] text-slate-300 block">High-sensitivity welfare alerts</span>
          </div>
          <div className="bg-white/10 rounded-xl p-3">
            <span className="text-[10px] uppercase font-semibold text-indigo-200 block">Senior School Career Advisories</span>
            <span className="text-xl font-bold font-mono text-indigo-200">{pathwayCount}</span>
            <span className="text-[11px] text-slate-300 block">CBE Grade 10 pathway sessions</span>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search learner name, grade, issue, or intervention..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:ring-2 focus:ring-teal-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="ALL">All Categories</option>
            <option value="Psychosocial Welfare">Psychosocial Welfare</option>
            <option value="Career & Senior School Pathway">Career &amp; Senior School Pathway</option>
            <option value="Attendance & Home Follow-up">Attendance &amp; Home Follow-up</option>
            <option value="Academic & Peer Support">Academic &amp; Peer Support</option>
            <option value="Child Protection / Safeguarding">Child Protection / Safeguarding</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="Open / Ongoing">Open / Ongoing</option>
            <option value="Follow-up Scheduled">Follow-up Scheduled</option>
            <option value="Resolved / Closed">Resolved / Closed</option>
          </select>
        </div>
      </div>

      {/* Case Cards List */}
      {visibleCases.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
          <HeartHandshake className="w-8 h-8 text-teal-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">No Confidential Case Logs Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Click <strong>New Confidential Entry</strong> to record a learner counseling session, safeguarding follow-up, or Senior School career pathway recommendation.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleCases.map((rec) => (
            <div
              key={rec.id}
              className={`bg-white rounded-xl border p-5 space-y-3 shadow-2xs ${
                rec.sensitivityLevel === 'High Sensitivity (HOI Escalated)'
                  ? 'border-amber-300 ring-1 ring-amber-200/60'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-sm text-slate-900">{rec.learnerName}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700">
                      {rec.learnerGrade} · {rec.wing}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                      {rec.category}
                    </span>
                    {rec.sensitivityLevel === 'High Sensitivity (HOI Escalated)' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                        <ShieldAlert className="w-3 h-3" /> HOI Escalated
                      </span>
                    )}
                    {rec.cbePathwayRecommendation && rec.cbePathwayRecommendation !== 'Undecided / Lower Grade' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                        <Sparkles className="w-3 h-3" /> Pathway: {rec.cbePathwayRecommendation}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(rec)}
                    title="Edit Case Note"
                    className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCase(rec)}
                    title="Delete Case Note"
                    className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-2 text-xs bg-slate-50 rounded-lg p-3 border border-slate-100">
                <div>
                  <span className="font-bold text-slate-700 block text-[11px]">Presenting Issue / Career Assessment:</span>
                  <p className="text-slate-600 mt-0.5 whitespace-pre-line">{rec.presentingIssue}</p>
                </div>
                <div className="pt-2 border-t border-slate-200/70">
                  <span className="font-bold text-teal-800 block text-[11px]">Intervention &amp; Guidance Action Plan:</span>
                  <p className="text-slate-700 mt-0.5 whitespace-pre-line">{rec.interventionPlan}</p>
                </div>
                {rec.deputyActionNote && (
                  <div className="pt-2 border-t border-slate-200/70">
                    <span className="font-bold text-amber-800 block text-[11px]">Deputy HOI Routing Note:</span>
                    <p className="text-slate-700 mt-0.5 whitespace-pre-line">{rec.deputyActionNote}</p>
                  </div>
                )}
                {rec.hoiDirective && (
                  <div className="pt-2 border-t border-indigo-200 bg-indigo-50/70 -mx-1 px-2.5 py-2 rounded-md">
                    <span className="font-bold text-indigo-900 block text-[11px]">
                      HOI Administrative Directive {rec.hoiDirectiveBy ? `(${rec.hoiDirectiveBy})` : ""}:
                    </span>
                    <p className="text-indigo-950 mt-0.5 whitespace-pre-line">{rec.hoiDirective}</p>
                  </div>
                )}
              </div>
              {isDeputyHoi && !isHoi && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleRecordDeputyAction(rec)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    {rec.deputyActionNote ? "Update Deputy Action Note" : "Record Deputy Action"}
                  </button>
                  {rec.status !== "Resolved / Closed" && (
                    <button
                      type="button"
                      onClick={() => handleMarkSolved(rec)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      Mark Resolved (Deputy HOI)
                    </button>
                  )}
                  {rec.status !== "Resolved / Closed" && rec.sensitivityLevel !== "High Sensitivity (HOI Escalated)" && (
                    <button
                      type="button"
                      onClick={() => handleEscalateToHoi(rec)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      Beyond Scope → Forward to HOI
                    </button>
                  )}
                </div>
              )}

              {isHoi && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleIssueHoiDirective(rec)}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    {rec.hoiDirective ? "Update HOI Directive" : "Issue HOI Directive"}
                  </button>
                  {rec.status !== "Resolved / Closed" && (
                    <button
                      type="button"
                      onClick={() => handleMarkSolved(rec)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      HOI Sign-Off &amp; Close
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono">Session: {rec.sessionDate}</span>
                  {rec.followUpDate && (
                    <span className="text-indigo-700 font-semibold">· Next: {rec.followUpDate}</span>
                  )}
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                    rec.status === 'Resolved / Closed'
                      ? 'bg-emerald-50 text-emerald-700'
                      : rec.status === 'Follow-up Scheduled'
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {rec.status === 'Resolved / Closed' ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                  {rec.status}
                </span>
              </div>

              <div className="text-[10px] text-slate-400 border-t border-slate-100 pt-2 flex items-center justify-between">
                <span>Logged by {rec.recordedBy} ({rec.recordedByRole})</span>
                <span className="inline-flex items-center gap-1 text-teal-700 font-semibold">
                  <UserCheck className="w-3 h-3" /> Encrypted Vault
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-700" />
                <h2 className="text-base font-bold text-slate-900">
                  {editingCaseId ? 'Edit Confidential Case Log' : isHoi ? 'New HOI Executive Safeguarding Entry' : 'New Confidential Counseling Entry'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveCase} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Learner *</label>
                  <select
                    value={formState.learnerId}
                    onChange={(e) => setFormState({ ...formState, learnerId: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    required
                  >
                    <option value="">Select Learner...</option>
                    {scopedLearners.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.firstName} {l.lastName} ({l.grade})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Session Date *</label>
                  <input
                    type="date"
                    value={formState.sessionDate}
                    onChange={(e) => setFormState({ ...formState, sessionDate: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Case Category *</label>
                  <select
                    value={formState.category}
                    onChange={(e) =>
                      setFormState({ ...formState, category: e.target.value as CounselingCaseRecord['category'] })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="Psychosocial Welfare">Psychosocial Welfare</option>
                    <option value="Career & Senior School Pathway">Career &amp; Senior School Pathway</option>
                    <option value="Attendance & Home Follow-up">Attendance &amp; Home Follow-up</option>
                    <option value="Academic & Peer Support">Academic &amp; Peer Support</option>
                    <option value="Child Protection / Safeguarding">Child Protection / Safeguarding</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sensitivity &amp; Escalation *</label>
                  <select
                    value={formState.sensitivityLevel}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        sensitivityLevel: e.target.value as CounselingCaseRecord['sensitivityLevel'],
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    {isHoi ? (
                      <>
                        <option value="Standard Confidential">HOI Executive Record (Assign to G&amp;C Teacher Follow-up)</option>
                        <option value="Routed to Deputy HOI">Assign to Deputy HOI (Discipline / Welfare Action)</option>
                        <option value="High Sensitivity (HOI Escalated)">HOI High-Priority Safeguarding Directive</option>
                      </>
                    ) : (
                      <>
                        <option value="Standard Confidential">Standard Confidential (G&amp;C &amp; HOI Only)</option>
                        <option value="Routed to Deputy HOI">Route to Deputy HOI (Discipline / Attendance / Welfare)</option>
                        <option value="High Sensitivity (HOI Escalated)">Escalate Directly to HOI (High Sensitivity)</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  CBE Senior School Pathway Recommendation (Grade 7–9 Career Guidance)
                </label>
                <select
                  value={formState.cbePathwayRecommendation}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      cbePathwayRecommendation: e.target.value as NonNullable<
                        CounselingCaseRecord['cbePathwayRecommendation']
                      >,
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="Undecided / Lower Grade">Undecided / Lower Grade (Primary)</option>
                  <option value="STEM">STEM (Pure Sciences, Applied Sciences, Technical)</option>
                  <option value="Social Sciences">Social Sciences (Humanities, Business, Languages)</option>
                  <option value="Arts & Sports Science">Arts &amp; Sports Science (Performing/Visual Arts, Sports)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Confidential Observation / Presenting Issue *
                </label>
                <textarea
                  rows={3}
                  value={formState.presentingIssue}
                  onChange={(e) => setFormState({ ...formState, presentingIssue: e.target.value })}
                  placeholder="Document learner discussion, welfare factors, or career interest strengths..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Guidance Intervention &amp; Follow-up Plan *
                </label>
                <textarea
                  rows={3}
                  value={formState.interventionPlan}
                  onChange={(e) => setFormState({ ...formState, interventionPlan: e.target.value })}
                  placeholder="Recommended counseling steps, guardian engagement, or subject pathway advisory..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Next Follow-up Date (Optional)</label>
                  <input
                    type="date"
                    value={formState.followUpDate}
                    onChange={(e) => setFormState({ ...formState, followUpDate: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Case Status *</label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState({ ...formState, status: e.target.value as CounselingCaseRecord['status'] })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="Open / Ongoing">Open / Ongoing</option>
                    <option value="Follow-up Scheduled">Follow-up Scheduled</option>
                    <option value="Resolved / Closed">Resolved / Closed</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-bold cursor-pointer"
                >
                  {editingCaseId ? 'Save Changes' : 'Save Confidential Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
