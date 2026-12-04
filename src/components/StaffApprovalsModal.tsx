import React, { useEffect, useMemo, useState } from 'react';
import { X, ShieldCheck, CheckCircle2, XCircle, Clock, UserCheck, Building2 } from 'lucide-react';
import { onValue, ref, update, remove } from 'firebase/database';
import { rtdb } from '../services/firebase';
import { useApp } from '../context/AppContext';

interface StaffApprovalsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface StaffUserEntry {
  uid: string;
  name?: string;
  email?: string;
  subject?: string;
  role?: 'teacher' | 'admin' | string;
  approved?: boolean;
  schoolId?: string;
  schoolName?: string;
  createdAt?: number;
}

export const StaffApprovalsModal: React.FC<StaffApprovalsModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, isOwner, schoolProfile, schools, teachers, addTeacher } = useApp();
  const [staffList, setStaffList] = useState<StaffUserEntry[]>([]);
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
          .map(([uid, data]) => ({
            uid,
            name: data?.name || 'Unnamed Staff',
            email: data?.email || '',
            subject: data?.subject || 'Teaching Staff',
            role: data?.role === 'admin' ? 'admin' : 'teacher',
            approved: data?.approved === true,
            schoolId: data?.schoolId || 'default',
            schoolName: data?.schoolName || '',
            createdAt: data?.createdAt || 0,
          }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setStaffList(entries);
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
    if (isOwner || currentUser?.isOwner) return staffList;
    return staffList.filter(
      (s) => s.schoolId === activeSchoolId || (!s.schoolId || s.schoolId === 'default')
    );
  }, [staffList, isOwner, currentUser?.isOwner, activeSchoolId]);

  const resolveSchoolLabel = (entry: StaffUserEntry) => {
    if (entry.schoolName) return entry.schoolName;
    const matched = schools.find((sch) => sch.id === entry.schoolId);
    if (matched) return matched.name;
    if (!entry.schoolId || entry.schoolId === 'default') return schoolProfile?.name || 'Primary School';
    return entry.schoolId;
  };

  const syncTeacherToRegistry = (staff: StaffUserEntry) => {
    const emailNorm = (staff.email || '').trim().toLowerCase();
    const alreadyExists = teachers.some(
      (t) =>
        (emailNorm && t.email?.trim().toLowerCase() === emailNorm) ||
        t.nationalOrStaffId === `STAFF-${staff.uid.slice(0, 6).toUpperCase()}`
    );
    if (alreadyExists) return;

    const subjectsList = (staff.subject || 'Teaching Staff')
      .split(/[,&/]/)
      .map((s) => s.trim())
      .filter(Boolean);

    addTeacher({
      name: staff.name || 'Approved Teacher',
      phone: '0700000000',
      nationalOrStaffId: `STAFF-${staff.uid.slice(0, 6).toUpperCase()}`,
      email: staff.email || '',
      teacherType: 'subject_teacher',
      registeredSubjects: subjectsList.length > 0 ? subjectsList : ['General'],
      department: staff.subject || 'Academic Faculty',
      schoolId: staff.schoolId && staff.schoolId !== 'default' ? staff.schoolId : activeSchoolId,
    });
  };

  if (!isOpen) return null;

  const handleApprove = async (staff: StaffUserEntry, roleOverride?: 'teacher' | 'admin') => {
    const targetRole = roleOverride || (staff.role === 'admin' ? 'admin' : 'teacher');
    setBusyUid(staff.uid);
    setActionError(null);
    try {
      await update(ref(rtdb, `users/${staff.uid}`), {
        approved: true,
        role: targetRole,
        schoolId: staff.schoolId && staff.schoolId !== 'default' ? staff.schoolId : activeSchoolId,
      });
      if (targetRole === 'teacher') {
        syncTeacherToRegistry(staff);
      }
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
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-indigo-950 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="text-sm font-bold">Staff Account Approvals</h3>
              <p className="text-[11px] text-indigo-200">
                {isOwner || currentUser?.isOwner
                  ? 'App Owner View · Managing staff requests across all registered schools'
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
            visibleStaffList.map((staff) => (
              <div
                key={staff.uid}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {staff.name || 'Unnamed Staff'}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                      {staff.role || 'teacher'}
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

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  {!staff.approved && (
                    <>
                      <button
                        type="button"
                        disabled={busyUid === staff.uid}
                        onClick={() => handleApprove(staff, 'teacher')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve Teacher</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyUid === staff.uid}
                        onClick={() => handleApprove(staff, 'admin')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Approve Admin</span>
                      </button>
                    </>
                  )}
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
            ))
          )}
        </div>
      </div>
    </div>
  );
};
