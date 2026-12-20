import React, { useEffect, useMemo, useState } from 'react';
import { AuditLogEntry, subscribeAuditLogs } from '../services/auditLogService';

interface AuditLogsViewProps {
  schoolId: string;
  onBack?: () => void;
}

export const AuditLogsView: React.FC<AuditLogsViewProps> = ({ schoolId, onBack }) => {
  const [subTab, setSubTab] = useState<'teachers' | 'parents'>('teachers');
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    return subscribeAuditLogs(schoolId, setLogs);
  }, [schoolId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      const matchesRole =
        subTab === 'teachers'
          ? entry.role === 'teacher' || entry.role === 'admin'
          : entry.role === 'parent';
      if (!matchesRole) return false;
      if (!q) return true;
      return (
        (entry.name || '').toLowerCase().includes(q) ||
        (entry.identifier || '').toLowerCase().includes(q) ||
        (entry.lastRoute || '').toLowerCase().includes(q)
      );
    });
  }, [logs, subTab, query]);

  const teacherCount = logs.filter((l) => l.role === 'teacher' || l.role === 'admin').length;
  const parentCount = logs.filter((l) => l.role === 'parent').length;

  return (
    <div className="space-y-4 p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">System Audit Logs</h2>
          <p className="text-xs text-slate-500">
            Track Last Access timestamps and Access Counts for teachers and parents.
          </p>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Back
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('teachers')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
              subTab === 'teachers'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            Teachers Logs ({teacherCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('parents')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
              subTab === 'parents'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            Parents Logs ({parentCount})
          </button>
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, contact, or screen..."
          className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-full sm:w-64"
        />
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600 uppercase text-[10px]">
            <tr>
              <th className="py-2.5 px-3">Name</th>
              <th className="py-2.5 px-3">Role</th>
              <th className="py-2.5 px-3">Contact / ID</th>
              <th className="py-2.5 px-3">Last Access</th>
              <th className="py-2.5 px-3 text-right">Access Count</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400">
                  No access logs recorded yet for this group.
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr key={row.userKey} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-semibold text-slate-800">{row.name}</td>
                  <td className="py-2.5 px-3 capitalize text-slate-600">{row.role}</td>
                  <td className="py-2.5 px-3 text-slate-600">{row.identifier}</td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {row.lastAccess ? new Date(row.lastAccess).toLocaleString() : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-indigo-700">
                    {row.accessCount ?? 0}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
