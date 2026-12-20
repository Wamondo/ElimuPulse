import { onValue, ref, set } from 'firebase/database';
import { rtdb } from './firebase';

export interface FeeLedgerRecord {
  learnerId: string;
  billedAmount: number;
  paidAmount: number;
  balance: number;
  updatedAt: string;
}

export async function saveFeeLedgerRecord(
  schoolId: string,
  record: FeeLedgerRecord
): Promise<void> {
  if (!schoolId || !record.learnerId) return;
  const balance = Math.max(0, record.billedAmount - record.paidAmount);
  await set(ref(rtdb, `feeLedger/${schoolId}/${record.learnerId}`), {
    ...record,
    balance,
    updatedAt: new Date().toISOString(),
  });
}

export function subscribeFeeLedger(
  schoolId: string,
  callback: (map: Record<string, FeeLedgerRecord>) => void
): () => void {
  if (!schoolId) {
    callback({});
    return () => {};
  }
  return onValue(
    ref(rtdb, `feeLedger/${schoolId}`),
    (snap) => {
      callback((snap.val() as Record<string, FeeLedgerRecord>) || {});
    },
    () => callback({})
  );
}
