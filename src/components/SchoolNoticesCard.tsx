import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Pin,
  Plus,
  Trash2,
  Edit3,
  X,
  Paperclip,
  Download,
  Megaphone,
  Calendar,
} from 'lucide-react';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, where, serverTimestamp, limit } from 'firebase/firestore';
import { db } from '../services/firebase';
import { UserSession } from '../types';

export type NoticeCategory = 'Urgent' | 'Academic' | 'Event' | 'General';
export type NoticeAudience = 'everyone' | 'staff' | 'parents' | 'pre_primary' | 'primary' | 'junior';

export interface SchoolNotice {
  id: string;
  schoolId: string;
  title: string;
  message: string;
  category: NoticeCategory;
  audience: NoticeAudience;
  pinned?: boolean;
  attachmentUrl?: string;
  attachmentName?: string;
  postedBy: string;
  postedByRole: string;
  createdAt?: any;
  createdAtMs?: number;
}

interface SchoolNoticesCardProps {
  currentUser: UserSession;
  schoolId: string;
  canManageOverride?: boolean;
}

const CATEGORY_STYLES: Record<NoticeCategory, string> = {
  Urgent: 'bg-rose-100 text-rose-700 border-rose-200',
  Academic: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  Event: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  General: 'bg-slate-100 text-slate-700 border-slate-200',
};

const AUDIENCE_LABELS: Record<NoticeAudience, string> = {
  everyone: 'Everyone',
  staff: 'All Staff',
  parents: 'Parents',
  pre_primary: 'PP1–PP2',
  primary: 'Grades 1–6',
  junior: 'Junior School (7–9)',
};

export const SchoolNoticesCard: React.FC<SchoolNoticesCardProps> = ({ currentUser, schoolId, canManageOverride }) => {
  const [notices, setNotices] = useState<SchoolNotice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAllModal, setShowAllModal] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [selectedNotice, setSelectedNotice] = useState<SchoolNotice | null>(null);
  const [editingNotice, setEditingNotice] = useState<SchoolNotice | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    message: '',
    category: 'General' as NoticeCategory,
    audience: 'everyone' as NoticeAudience,
    pinned: false,
    attachmentUrl: '',
    attachmentName: '',
  });

  // Only HOI, Owner, Admin, or Deputy can post / edit / pin / delete
  const roleStr = String(currentUser?.role || '').toLowerCase();
  const desig = String(currentUser?.ownerDesignation || currentUser?.adminDesignation || '').toLowerCase();
  const isParentOrPlainTeacher = roleStr === 'parent' || (roleStr === 'teacher' && !currentUser?.isOwner && !desig);
  const canManage = typeof canManageOverride === "boolean"
    ? canManageOverride
    : Boolean(
        currentUser?.isOwner ||
        ["admin", "hoi", "headteacher", "deputy"].includes(roleStr) ||
        desig.includes("hoi") ||
        desig.includes("head") ||
        desig.includes("deputy") ||
        desig.includes("admin") ||
        desig.includes("owner")
      );

  useEffect(() => {
    if (!schoolId) {
      setIsLoading(false);
      return;
    }
    const q = query(collection(db, 'schoolNotices'), where('schoolId', '==', schoolId), limit(25));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SchoolNotice[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SchoolNotice, 'id'>),
        }));
        list.sort((a, b) => {
          if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
          const tA = a.createdAtMs || a.createdAt?.toMillis?.() || 0;
          const tB = b.createdAtMs || b.createdAt?.toMillis?.() || 0;
          return tB - tA;
        });
        setNotices(list);
        setIsLoading(false);
      },
      (err) => {
        console.error('Failed to load school notices:', err);
        setIsLoading(false);
      }
    );
    return () => unsub();
  }, [schoolId]);

  const visibleNotices = useMemo(() => {
    if (canManage) return notices;
    if (currentUser?.role === 'parent') {
      return notices.filter((n) => n.audience === 'everyone' || n.audience === 'parents');
    }
    // Teachers see everything except parent-only notices
    return notices.filter((n) => n.audience !== 'parents');
  }, [notices, canManage, currentUser?.role]);

  const openCreate = () => {
    setEditingNotice(null);
    setForm({
      title: '',
      message: '',
      category: 'General',
      audience: 'everyone',
      pinned: false,
      attachmentUrl: '',
      attachmentName: '',
    });
    setShowFormModal(true);
  };

  const openEdit = (n: SchoolNotice) => {
    setEditingNotice(n);
    setForm({
      title: n.title,
      message: n.message,
      category: n.category,
      audience: n.audience,
      pinned: Boolean(n.pinned),
      attachmentUrl: n.attachmentUrl || '',
      attachmentName: n.attachmentName || '',
    });
    setShowFormModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !schoolId || !form.title.trim() || !form.message.trim()) return;
    setIsSaving(true);
    try {
      const payload = {
        schoolId,
        title: form.title.trim(),
        message: form.message.trim(),
        category: form.category,
        audience: form.audience,
        pinned: form.pinned,
        attachmentUrl: form.attachmentUrl.trim() || '',
        attachmentName: form.attachmentName.trim() || (form.attachmentUrl.trim() ? 'Circular / Attachment' : ''),
      };
      if (editingNotice) {
        await updateDoc(doc(db, 'schoolNotices', editingNotice.id), payload);
      } else {
        await addDoc(collection(db, 'schoolNotices'), {
          ...payload,
          postedBy: currentUser?.name || 'Administration',
          postedByRole: desig ? desig.toUpperCase() : (currentUser?.role || 'ADMIN').toUpperCase(),
          createdAt: serverTimestamp(),
          createdAtMs: Date.now(),
        });
      }
      setShowFormModal(false);
    } catch (err) {
      console.error('Error saving notice:', err);
      alert(`Could not save notice: ${(err as any)?.code || "error"} — ${(err as any)?.message || err}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePin = async (n: SchoolNotice) => {
    if (!canManage) return;
    await updateDoc(doc(db, 'schoolNotices', n.id), { pinned: !n.pinned });
  };

  const handleDelete = async (n: SchoolNotice) => {
    if (!canManage) return;
    if (!window.confirm(`Delete notice "${n.title}"?`)) return;
    await deleteDoc(doc(db, 'schoolNotices', n.id));
    if (selectedNotice?.id === n.id) setSelectedNotice(null);
  };

  const formatDate = (n: SchoolNotice) => {
    const ms = n.createdAtMs || n.createdAt?.toMillis?.();
    if (!ms) return 'Just now';
    return new Date(ms).toLocaleDateString('en-KE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const topNotices = visibleNotices.slice(0, 3);

  return (
    <>
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">School Notices</h3>
              <p className="text-[11px] text-slate-500">
                {canManage ? 'Official noticeboard (Admin control)' : 'Official announcements & circulars'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {visibleNotices.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllModal(true)}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
              >
                View All ({visibleNotices.length})
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Post Notice</span>
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <p className="text-xs text-slate-400 py-3">Loading notices...</p>
        ) : topNotices.length === 0 ? (
          <div className="text-center py-5 rounded-lg bg-slate-50 border border-dashed border-slate-200">
            <Bell className="w-5 h-5 text-slate-300 mx-auto mb-1" />
            <p className="text-xs text-slate-500 font-medium">No announcements posted yet.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {topNotices.map((n) => (
              <div
                key={n.id}
                onClick={() => setSelectedNotice(n)}
                className="p-3 rounded-lg border border-slate-200 hover:border-indigo-200 hover:bg-slate-50/70 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-1.5 mb-1">
                      {n.pinned && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                          <Pin className="w-2.5 h-2.5" /> Pinned
                        </span>
                      )}
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${CATEGORY_STYLES[n.category]}`}>
                        {n.category}
                      </span>
                      <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                        {AUDIENCE_LABELS[n.audience]}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 truncate">{n.title}</h4>
                    <p className="text-[11px] text-slate-600 line-clamp-1 mt-0.5">{n.message}</p>
                    <div className="flex items-center gap-3 mt-1.5 text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> {formatDate(n)}
                      </span>
                      <span>By {n.postedBy}</span>
                      {n.attachmentUrl && (
                        <span className="inline-flex items-center gap-0.5 text-indigo-600 font-semibold">
                          <Paperclip className="w-3 h-3" /> Attachment
                        </span>
                      )}
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleTogglePin(n)}
                        title={n.pinned ? 'Unpin' : 'Pin'}
                        className={`p-1 rounded hover:bg-slate-200 cursor-pointer ${n.pinned ? 'text-amber-600' : 'text-slate-400'}`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(n)}
                        title="Edit"
                        className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(n)}
                        title="Delete"
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Read-only Notice Detail Modal */}
      {selectedNotice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setSelectedNotice(null)}>
          <div className="bg-white rounded-xl max-w-lg w-full shadow-xl border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${CATEGORY_STYLES[selectedNotice.category]}`}>
                  {selectedNotice.category}
                </span>
                <span className="text-[11px] text-slate-500">{AUDIENCE_LABELS[selectedNotice.audience]}</span>
              </div>
              <button type="button" onClick={() => setSelectedNotice(null)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">{selectedNotice.title}</h3>
              <p className="text-[11px] text-slate-500">
                Posted by <strong className="text-slate-700">{selectedNotice.postedBy}</strong> on {formatDate(selectedNotice)}
              </p>
              <div className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-lg p-3.5 border border-slate-200">
                {selectedNotice.message}
              </div>
              {selectedNotice.attachmentUrl && (
                <a
                  href={selectedNotice.attachmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg border border-indigo-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download {selectedNotice.attachmentName || 'Circular'}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* View All Notices Modal */}
      {showAllModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setShowAllModal(false)}>
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[80vh] flex flex-col shadow-xl border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">All School Notices ({visibleNotices.length})</h3>
              <button type="button" onClick={() => setShowAllModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2.5">
              {visibleNotices.map((n) => (
                <div
                  key={n.id}
                  onClick={() => {
                    setShowAllModal(false);
                    setSelectedNotice(n);
                  }}
                  className="p-3 rounded-lg border border-slate-200 hover:border-indigo-200 hover:bg-slate-50 cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    {n.pinned && <Pin className="w-3 h-3 text-amber-600" />}
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${CATEGORY_STYLES[n.category]}`}>
                      {n.category}
                    </span>
                    <span className="text-[10px] text-slate-500">{AUDIENCE_LABELS[n.audience]}</span>
                    <span className="text-[10px] text-slate-400 ml-auto">{formatDate(n)}</span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900">{n.title}</h4>
                  <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">{n.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Post / Edit Modal */}
      {canManage && showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setShowFormModal(false)}>
          <div className="bg-white rounded-xl max-w-lg w-full shadow-xl border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">
                {editingNotice ? 'Edit School Notice' : 'Post New School Notice'}
              </h3>
              <button type="button" onClick={() => setShowFormModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Term 1 Closing Dates & Fee Notice"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as NoticeCategory })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                  >
                    <option value="General">General</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Academic">Academic</option>
                    <option value="Event">Event</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Audience</label>
                  <select
                    value={form.audience}
                    onChange={(e) => setForm({ ...form, audience: e.target.value as NoticeAudience })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="staff">All Staff</option>
                    <option value="parents">Parents Only</option>
                    <option value="pre_primary">PP1–PP2</option>
                    <option value="primary">Grades 1–6</option>
                    <option value="junior">Junior School (7–9)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Message *</label>
                <textarea
                  required
                  rows={4}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Write the full announcement here..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Attachment Link (Optional)</label>
                  <input
                    type="url"
                    value={form.attachmentUrl}
                    onChange={(e) => setForm({ ...form, attachmentUrl: e.target.value })}
                    placeholder="https://... (PDF link)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Attachment Label</label>
                  <input
                    type="text"
                    value={form.attachmentName}
                    onChange={(e) => setForm({ ...form, attachmentName: e.target.value })}
                    placeholder="e.g. Term 1 Circular.pdf"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.pinned}
                  onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span>Pin this notice to the top</span>
              </label>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? 'Saving...' : editingNotice ? 'Save Changes' : 'Publish Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
