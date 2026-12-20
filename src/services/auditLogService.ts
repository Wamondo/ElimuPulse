import { get, increment, onValue, ref, update } from 'firebase/database';
import { rtdb } from './firebase';

export type AuditRole = 'teacher' | 'parent' | 'admin';

export interface AuditLogEntry {
  userKey: string;
  schoolId: string;
  role: AuditRole;
  name: string;
  identifier: string;
  lastAccess: string;
  lastRoute?: string;
  accessCount: number;
}

const sanitizeKey = (value: string) =>
  value.trim().toLowerCase().replace(/[.#$[\]/@]/g, '_') || 'anonymous';

export async function recordAuditAccess(params: {
  schoolId: string;
  role: AuditRole;
  name: string;
  identifier: string;
  route?: string;
}): Promise<void> {
  const { schoolId, role, name, identifier, route } = params;
  if (!schoolId) return;

  const userKey = sanitizeKey(`${role}_${identifier || name}`);
  const entryRef = ref(rtdb, `auditLogs/${schoolId}/${userKey}`);
  const nowIso = new Date().toISOString();

  await update(entryRef, {
    userKey,
    schoolId,
    role,
    name: name.trim() || 'User',
    identifier: identifier.trim() || '-',
    lastAccess: nowIso,
    ...(route ? { lastRoute: route } : {}),
    accessCount: increment(1),
  });
}

export function subscribeAuditLogs(
  schoolId: string,
  callback: (logs: AuditLogEntry[]) => void
): () => void {
  if (!schoolId) {
    callback([]);
    return () => {};
  }

  const logsRef = ref(rtdb, `auditLogs/${schoolId}`);
  return onValue(
    logsRef,
    (snapshot) => {
      const val = snapshot.val() as Record<string, AuditLogEntry> | null;
      if (!val) {
        callback([]);
        return;
      }
      const list = Object.values(val).sort((a, b) =>
        (b.lastAccess || '').localeCompare(a.lastAccess || '')
      );
      callback(list);
    },
    () => callback([])
  );
}

export async function fetchAuditLogsOnce(schoolId: string): Promise<AuditLogEntry[]> {
  if (!schoolId) return [];
  const snap = await get(ref(rtdb, `auditLogs/${schoolId}`));
  const val = snap.val() as Record<string, AuditLogEntry> | null;
  if (!val) return [];
  return Object.values(val).sort((a, b) =>
    (b.lastAccess || '').localeCompare(a.lastAccess || '')
  );
}
