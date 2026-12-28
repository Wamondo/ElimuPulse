import React, { useEffect, useMemo, useState } from 'react';
import { X, ShieldCheck, CheckCircle2, XCircle, Clock, UserCheck, Building2, Save } from 'lucide-react';
import { onValue, ref, update, set, remove } from 'firebase/database';
import { rtdb } from '../services/firebase';
import { useApp } from '../context/AppContext';
import { getSubjectsForGrade } from '../services/gradingService';
import { StaffDesignation, SchoolWing } from '../types';

interface StaffApprovalsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface StaffUserEntry {
  uid: string;
  name?: string;
  email?: string;
  subject?: string;
  role?: 'teacher' | 'admin' | 'bursar' | string;
  designation?: StaffDesignation;
  adminDesignation?: StaffDesignation;
  teacherType?: StaffDesignation;
  wing?: SchoolWing;
  assignedGrade?: string;
  approved?: boolean;
  schoolId?: string;
  schoolName?: string;
  createdAt?: number;
  isRosterOnly?: boolean;
  teacherRecordId?: string;
  registeredSubjects?: string[];
  subjectGrades?: Record<string, string[]>;
}

const DESIGNATION_OPTIONS: { value: StaffDesignation; label: string; group: string }[] = [
  { value: 'hoi', label: 'Head of Institution (HOI)', group: 'Executive' },
  { value: 'deputy_hoi', label: 'Deputy Head of Institution', group: 'Executive' },
  { value: 'senior_teacher', label: 'Senior Teacher (C4/C5)', group: 'Academic Leadership' },
  { value: 'exam_council', label: 'Examinations Officer / Council', group: 'Academic Leadership' },
  { value: 'class_teacher', label: 'Class Teacher', group: 'Teaching Faculty' },
  { value: 'subject_teacher', label: 'Subject Teacher', group: 'Teaching Faculty' },
  { value: 'guidance_counseling', label: 'Guidance & Counseling / Career', group: 'Student Welfare' },
  { value: 'bursar', label: 'Bursar / Accounts Clerk', group: 'Finance & Administration' },
  { value: 'registry_clerk', label: 'School Secretary / Registry Clerk', group: 'Finance & Administration' },
];

const WING_OPTIONS: { value: SchoolWing; label: string }[] = [
  { value: 'all', label: 'All Wings (Comprehensive)' },
  { value: 'primary', label: 'Primary Wing (Grades 1–6)' },
  { value: 'junior', label: 'Junior Wing (Grades 7–9)' },
];

const resolveEntryDesignation = (data: any): StaffDesignation => {
  const raw = data?.designation || data?.adminDesignation || data?.teacherType;
  if (raw && DESIGNATION_OPTIONS.some((o) => o.value === raw)) return raw as StaffDesignation;
  if (data?.role === 'bursar') return 'bursar';
  if (data?.role === 'admin') return 'hoi';
  return 'subject_teacher';
};

export const StaffApprovalsModal: React.FC<StaffApprovalsModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, isOwner, schoolProfile, registeredSchools: schools = [], teachers = [], grades = [], addTeacher, updateTeacher, updateGrade } = useApp();
  const [staffList, setStaffList] = useState<StaffUserEntry[]>([]);
  const [selectedDesignations, setSelectedDesignations] = useState<Record<string, StaffDesignation>>({});
  const [selectedWings, setSelectedWings] = useState<Record<string, SchoolWing>>({});
  const [selectedGrades, setSelectedGrades] = useState<Record<string, string>>({});
  const [selectedSubjectsMap, setSelectedSubjectsMap] = useState<Record<string, string[]>>({});
  const [selectedSubjectGradesMap, setSelectedSubjectGradesMap] = useState<Record<string, Record<string, string[]>>>({});
  const [savedNoticeUid, setSavedNoticeUid] = useState<string | null>(null);

  const deriveWingFromGrade = (gradeLabel: string): SchoolWing => {
    if (/grade\s*(7|8|9)|jss|junior/i.test(gradeLabel || '')) return 'junior';
    if (/pp1|pp2|grade\s*[1-6]|primary/i.test(gradeLabel || '')) return 'primary';
    return 'all';
  };

  const gradeOptionsList = useMemo(() => {
    const base = ['PP1', 'PP2', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9'];
    const schoolGrades = (grades || []).map((g) => g.name).filter(Boolean);
    return Array.from(new Set([...schoolGrades, ...base]));
  }, [grades]);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setActionError(null);
    const unsub = onValue(
      ref(rtdb, 'users'),
      (snap) => {
        const val = snap.val() as Record<string, any> | null;
        if (!val) {
          setStaffList([]);
          setLoading(false);
          return;
        }
        const entries: StaffUserEntry[] = Object.entries(val)
          .filter(([, data]) => data?.role !== 'parent')
          .map(([uid, data]) => {
            const resolvedDesig = resolveEntryDesignation(data);
            return {
              uid,
              name: data?.name || 'Unnamed Staff',
              email: data?.email || '',
              subject: data?.subject || 'Teaching Staff',
              role: data?.role || 'teacher',
              designation: resolvedDesig,
              adminDesignation: data?.adminDesignation,
              teacherType: data?.teacherType,
              wing: (data?.wing as SchoolWing) || 'all',
              approved: data?.approved === true,
              schoolId: data?.schoolId || 'default',
              schoolName: data?.schoolName || '',
              createdAt: data?.createdAt || 0,
            };
          })
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        setStaffList(entries);
        setSelectedDesignations((prev) => {
          const next = { ...prev };
          for (const e of entries) {
            if (!next[e.uid]) next[e.uid] = e.designation || 'subject_teacher';
          }
          return next;
        });
        setSelectedWings((prev) => {
          const next = { ...prev };
          for (const e of entries) {
            if (!next[e.uid]) next[e.uid] = e.wing || 'all';
          }
          return next;
        });
        setLoading(false);
      },
      (err) => {
        setActionError(err?.message || 'Unable to load staff requests from Firebase RTDB.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [isOpen]);

  const activeSchoolId = schoolProfile?.id || 'default';

  const visibleStaffList = useMemo(() => {
    const baseUsers = (isOwner || currentUser?.isOwner)
      ? staffList
      : staffList.filter((s) => s.schoolId === activeSchoolId || !s.schoolId || s.schoolId === 'default');

    const knownEmails = new Set(
      baseUsers.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean)
    );
    const knownNames = new Set(
      baseUsers.map((u) => (u.name || '').trim().toLowerCase()).filter(Boolean)
    );

    const scopedRosterTeachers = (teachers || []).filter((t) => {
      if (!(isOwner || currentUser?.isOwner)) {
        if (t.schoolId && t.schoolId !== activeSchoolId && t.schoolId !== 'default') return false;
      }
      const em = (t.email || '').trim().toLowerCase();
      const nm = (t.name || '').trim().toLowerCase();
      if (em && knownEmails.has(em)) return false;
      if (!em && nm && knownNames.has(nm)) return false;
      return true;
    });

    const rosterEntries: StaffUserEntry[] = scopedRosterTeachers.map((t) => {
      const mappedDesig: StaffDesignation =
        DESIGNATION_OPTIONS.some((o) => o.value === (t.teacherType as any))
          ? (t.teacherType as StaffDesignation)
          : t.assignedGrade
            ? 'class_teacher'
            : 'subject_teacher';
      const mappedWing: SchoolWing =
        t.wing === 'Primary' ? 'primary' : t.wing === 'Junior' ? 'junior' : 'all';
      return {
        uid: `roster-${t.id}`,
        teacherRecordId: t.id,
        isRosterOnly: true,
        name: t.name,
        email: t.email || '',
        subject: (t.registeredSubjects || []).join(', ') || 'Teaching Staff',
        role: 'teacher',
        designation: mappedDesig,
        adminDesignation: mappedDesig,
        teacherType: mappedDesig,
        wing: mappedWing,
        assignedGrade: t.assignedGrade || '',
        registeredSubjects: Array.isArray(t.registeredSubjects) ? t.registeredSubjects : [],
        subjectGrades: t.subjectGrades || {},
        approved: true,
        schoolId: t.schoolId || activeSchoolId,
      };
    });

    const enrichedUsers = baseUsers.map((u) => {
      const em = (u.email || '').trim().toLowerCase();
      const nm = (u.name || '').trim().toLowerCase();
      const matchedT = (teachers || []).find(
        (t) =>
          (em && (t.email || '').trim().toLowerCase() === em) ||
          (nm && (t.name || '').trim().toLowerCase() === nm)
      );
      if (!matchedT) return u;
      return {
        ...u,
        teacherRecordId: matchedT.id,
        assignedGrade: u.assignedGrade || matchedT.assignedGrade || '',
        registeredSubjects: Array.isArray(matchedT.registeredSubjects) ? matchedT.registeredSubjects : [],
        subjectGrades: matchedT.subjectGrades || {},
      };
    });

    return [...enrichedUsers, ...rosterEntries];
  }, [staffList, teachers, isOwner, currentUser?.isOwner, activeSchoolId]);

  const resolveSchoolLabel = (entry: StaffUserEntry) => {
    if (entry.schoolName) return entry.schoolName;
    const matched = (schools || []).find((sch) => sch.id === entry.schoolId);
    if (matched) return matched.name;
    if (!entry.schoolId || entry.schoolId === 'default') return schoolProfile?.name || 'Mwivona Comprehensive School';
    return entry.schoolId;
  };

  const allLearningAreas = useMemo(() => {
    const names = new Set<string>();
    ['Grade 1', 'Grade 4', 'Grade 7', 'Grade 8', 'Grade 9'].forEach((g) => {
      getSubjectsForGrade(g).forEach((s) => names.add(s.name));
    });
    return Array.from(names);
  }, []);

  const syncTeacherToRegistry = (
    staff: StaffUserEntry,
    designation: StaffDesignation,
    wing: SchoolWing,
    assignedGrade?: string,
    subjectsTaught?: string[],
    subjectGradesTaught?: Record<string, string[]>
  ) => {
    const emailNorm = (staff.email || '').trim().toLowerCase();
    const nameNorm = (staff.name || '').trim().toLowerCase();
    const rawRosterId = staff.teacherRecordId || (staff.uid.startsWith('roster-') ? staff.uid.replace('roster-', '') : '');
    const existingTeacher =
      (rawRosterId ? (teachers || []).find((t) => t.id === rawRosterId) : undefined) ||
      (emailNorm ? (teachers || []).find((t) => t.email?.trim().toLowerCase() === emailNorm) : undefined) ||
      (teachers || []).find((t) => t.nationalOrStaffId === `STAFF-${staff.uid.slice(0, 6).toUpperCase()}`) ||
      (nameNorm ? (teachers || []).find((t) => (t.name || '').trim().toLowerCase() === nameNorm) : undefined);

    const registryWing: 'Primary' | 'Junior' | 'Both' =
      wing === 'primary' ? 'Primary' : wing === 'junior' ? 'Junior' : 'Both';

    const deptLabel =
      DESIGNATION_OPTIONS.find((d) => d.value === designation)?.label || staff.subject || 'Academic Faculty';

    const finalSubjects =
      subjectsTaught && subjectsTaught.length > 0
        ? subjectsTaught
        : existingTeacher?.registeredSubjects && existingTeacher.registeredSubjects.length > 0
          ? existingTeacher.registeredSubjects
          : (staff.subject || 'General')
              .split(/[,&/]/)
              .map((s) => s.trim())
              .filter(Boolean);

    const finalSubjectGrades = subjectGradesTaught || existingTeacher?.subjectGrades || {};

    if (existingTeacher) {
      if (typeof updateTeacher === 'function') {
        updateTeacher(existingTeacher.id, {
          teacherType: designation as any,
          wing: registryWing,
          assignedGrade: designation === 'class_teacher' ? (assignedGrade || '') : '',
          registeredSubjects: finalSubjects,
          subjectGrades: finalSubjectGrades,
          department: deptLabel,
        });
      }
      if (designation === 'class_teacher' && assignedGrade && typeof updateGrade === 'function') {
        const gradeObj = (grades || []).find((g) => g.name.toLowerCase() === assignedGrade.toLowerCase());
        if (gradeObj) {
          updateGrade(gradeObj.id, { classTeacherId: existingTeacher.id, classTeacherName: existingTeacher.name });
        }
      }
      return;
    }

    addTeacher({
      name: staff.name || 'Approved Staff',
      phone: '0700000000',
      nationalOrStaffId: `STAFF-${staff.uid.slice(0, 6).toUpperCase()}`,
      email: staff.email || '',
      teacherType: designation as any,
      wing: registryWing,
      assignedGrade: designation === 'class_teacher' ? (assignedGrade || '') : '',
      registeredSubjects: finalSubjects.length > 0 ? finalSubjects : ['General'],
      subjectGrades: finalSubjectGrades,
      department: deptLabel,
      schoolId: staff.schoolId && staff.schoolId !== 'default' ? staff.schoolId : activeSchoolId,
    });
  };

  if (!isOpen) return null;

  const handleSaveAndApprove = async (staff: StaffUserEntry) => {
    const chosenDesignation = selectedDesignations[staff.uid] || staff.designation || 'subject_teacher';
    const chosenGrade =
      chosenDesignation === 'class_teacher'
        ? (selectedGrades[staff.uid] || staff.assignedGrade || gradeOptionsList[0] || 'Grade 7')
        : '';
    const chosenWing: SchoolWing =
      chosenDesignation === 'class_teacher'
        ? deriveWingFromGrade(chosenGrade)
        : (selectedWings[staff.uid] || staff.wing || 'all');
    const chosenSubjects = selectedSubjectsMap[staff.uid] || staff.registeredSubjects || [];
    const chosenSubjectGrades = selectedSubjectGradesMap[staff.uid] || staff.subjectGrades || {};

    const baseRole: 'admin' | 'teacher' | 'bursar' =
      chosenDesignation === 'bursar'
        ? 'bursar'
        : ['hoi', 'deputy_hoi', 'senior_teacher', 'exam_council', 'guidance_counseling', 'registry_clerk'].includes(chosenDesignation)
          ? 'admin'
          : 'teacher';

    setBusyUid(staff.uid);
    setActionError(null);
    const targetSchoolId = staff.schoolId && staff.schoolId !== 'default' ? staff.schoolId : activeSchoolId;
    const emailKey = (staff.email || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    try {
      syncTeacherToRegistry(staff, chosenDesignation, chosenWing, chosenGrade, chosenSubjects, chosenSubjectGrades);

      try {
        if (!staff.isRosterOnly) {
          await update(ref(rtdb, `users/${staff.uid}`), {
            approved: true,
            role: baseRole,
            designation: chosenDesignation,
            adminDesignation: chosenDesignation,
            teacherType: chosenDesignation,
            assignedGrade: chosenGrade,
            wing: chosenWing,
            schoolId: targetSchoolId,
          });
        }
        if (emailKey) {
          await set(ref(rtdb, `pendingStaffRoles/${emailKey}`), {
            approved: true,
            name: staff.name || '',
            email: (staff.email || '').trim().toLowerCase(),
            role: baseRole,
            designation: chosenDesignation,
            adminDesignation: chosenDesignation,
            teacherType: chosenDesignation,
            assignedGrade: chosenGrade,
            wing: chosenWing,
            schoolId: targetSchoolId,
            updatedAt: Date.now(),
          });
        }
      } catch (rtdbUserErr) {
        console.warn("Non-blocking user/pendingStaffRoles sync warning:", rtdbUserErr);
      }

      setSavedNoticeUid(staff.uid);
      setTimeout(() => setSavedNoticeUid((prev) => (prev === staff.uid ? null : prev)), 2500);
    } catch (err: any) {
      setActionError(err?.message || 'Approval failed. Check Realtime Database permissions.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRevokeOrReject = async (uid: string, currentlyApproved?: boolean) => {
    setBusyUid(uid);
    setActionError(null);
    try {
      if (uid.startsWith("roster-")) {
        const rawId = uid.replace("roster-", "");
        if (typeof updateTeacher === "function") {
          updateTeacher(rawId, { teacherType: "subject_teacher" as any, department: "Suspended / Revoked" });
        }
        setSavedNoticeUid(uid);
        setTimeout(() => setSavedNoticeUid((prev) => (prev === uid ? null : prev)), 2500);
        return;
      }
      if (currentlyApproved) {
        await update(ref(rtdb, `users/${uid}`), { approved: false });
      } else {
        await remove(ref(rtdb, `users/${uid}`));
      }
    } catch (err: any) {
      setActionError(err?.message || 'Action failed. Check Realtime Database permissions.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-indigo-950 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="text-sm font-bold">Staff Account Approvals & TSC/MoE Role Assignment</h3>
              <p className="text-[11px] text-indigo-200">
                {isOwner || currentUser?.isOwner
                  ? 'App Owner View · Assign official TSC/MoE designations & school wings across all institutions'
                  : `School-Scoped Access · ${schoolProfile?.name || 'Current Institution'}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-indigo-200 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          {actionError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
              {actionError}
            </div>
          )}

          {loading ? (
            <p className="text-xs text-slate-500 text-center py-8">Loading staff registrations...</p>
          ) : visibleStaffList.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              No staff access requests found for this school yet.
            </p>
          ) : (
            visibleStaffList.map((staff) => {
              const currentDesig = selectedDesignations[staff.uid] || staff.designation || 'subject_teacher';
              const currentWing = selectedWings[staff.uid] || staff.wing || 'all';
              const desigLabel =
                DESIGNATION_OPTIONS.find((o) => o.value === (staff.designation || currentDesig))?.label ||
                staff.role ||
                'Staff';

              return (
                <div
                  key={staff.uid}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/80 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {staff.name || 'Unnamed Staff'}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                          {desigLabel}
                        </span>
                        {staff.approved ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            <UserCheck className="w-3 h-3" /> Approved
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                            <Clock className="w-3 h-3" /> Pending Approval
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 truncate">
                        {staff.email || staff.uid} {staff.subject ? `· ${staff.subject}` : ''}
                      </p>
                      {(isOwner || currentUser?.isOwner) && (
                        <p className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
                          <Building2 className="w-3 h-3 text-indigo-500" />
                          <span>{resolveSchoolLabel(staff)}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-slate-200/80 items-center">
                    <div className="sm:col-span-5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Official TSC / MoE Role
                      </label>
                      <select
                        value={currentDesig}
                        onChange={(e) =>
                          setSelectedDesignations((prev) => ({
                            ...prev,
                            [staff.uid]: e.target.value as StaffDesignation,
                          }))
                        }
                        className="w-full text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {DESIGNATION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-4">
                      {currentDesig === 'class_teacher' ? (
                        <>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Assigned Grade / Class (Auto-Attaches Wing)
                          </label>
                          <select
                            value={selectedGrades[staff.uid] || staff.assignedGrade || gradeOptionsList[0] || 'Grade 7'}
                            onChange={(e) => {
                              const g = e.target.value;
                              setSelectedGrades((prev) => ({ ...prev, [staff.uid]: g }));
                              setSelectedWings((prev) => ({ ...prev, [staff.uid]: deriveWingFromGrade(g) }));
                            }}
                            className="w-full text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            {gradeOptionsList.map((gName) => {
                              const autoWing = deriveWingFromGrade(gName);
                              const wingTag = autoWing === 'junior' ? 'Junior Wing' : 'Primary Wing';
                              return (
                                <option key={gName} value={gName}>
                                  {gName} ({wingTag})
                                </option>
                              );
                            })}
                          </select>
                        </>
                      ) : (
                        <>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Assigned Wing Scope
                          </label>
                          <select
                            value={currentWing}
                            onChange={(e) =>
                              setSelectedWings((prev) => ({
                                ...prev,
                                [staff.uid]: e.target.value as SchoolWing,
                              }))
                            }
                            className="w-full text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            {WING_OPTIONS.map((w) => (
                              <option key={w.value} value={w.value}>
                                {w.label}
                              </option>
                            ))}
                          </select>
                        </>
                      )}
                    </div>

                    <div className="sm:col-span-3 flex items-end justify-end gap-1.5 sm:pt-4">
                      <button
                        type="button"
                        disabled={busyUid === staff.uid}
                        onClick={() => handleSaveAndApprove(staff)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {staff.approved ? <Save className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>{staff.approved ? 'Update Role' : 'Approve'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyUid === staff.uid}
                        onClick={() => handleRevokeOrReject(staff.uid, staff.approved)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{staff.approved ? 'Revoke' : 'Reject'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                        {currentDesig === 'class_teacher'
                          ? 'Subjects & Grades Taught by This Class Teacher'
                          : 'Subjects & Grades Taught (Universal Subject Allocation)'}
                      </span>
                      <span className="text-[10px] font-bold text-indigo-600">
                        {(selectedSubjectsMap[staff.uid] || staff.registeredSubjects || []).length} selected
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {allLearningAreas.map((subj) => {
                        const currentSubs = selectedSubjectsMap[staff.uid] || staff.registeredSubjects || [];
                        const active = currentSubs.includes(subj);
                        return (
                          <button
                            key={subj}
                            type="button"
                            onClick={() => {
                              const nextSubs = active
                                ? currentSubs.filter((x) => x !== subj)
                                : [...currentSubs, subj];
                              setSelectedSubjectsMap((prev) => ({ ...prev, [staff.uid]: nextSubs }));
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                              active
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {subj}
                          </button>
                        );
                      })}
                    </div>
                    {(selectedSubjectsMap[staff.uid] || staff.registeredSubjects || []).length > 0 && (
                      <div className="pt-1.5 border-t border-slate-100 space-y-1.5">
                        {(selectedSubjectsMap[staff.uid] || staff.registeredSubjects || []).map((subj) => {
                          const mapForUser = selectedSubjectGradesMap[staff.uid] || staff.subjectGrades || {};
                          const taughtGrades = mapForUser[subj] || [];
                          return (
                            <div key={subj} className="flex flex-wrap items-center gap-1 text-[10px]">
                              <span className="font-bold text-slate-700 mr-1">{subj}:</span>
                              {gradeOptionsList.map((gName) => {
                                const gActive = taughtGrades.includes(gName);
                                return (
                                  <button
                                    key={gName}
                                    type="button"
                                    onClick={() => {
                                      const nextG = gActive
                                        ? taughtGrades.filter((x) => x !== gName)
                                        : [...taughtGrades, gName];
                                      setSelectedSubjectGradesMap((prev) => ({
                                        ...prev,
                                        [staff.uid]: {
                                          ...mapForUser,
                                          [subj]: nextG,
                                        },
                                      }));
                                    }}
                                    className={`px-1.5 py-0.5 rounded border font-semibold cursor-pointer ${
                                      gActive
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-slate-50 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    {gName}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {savedNoticeUid === staff.uid && (
                    <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                      Role, represented class/wing, and subject allocations saved!
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
