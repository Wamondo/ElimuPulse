import { ref, set } from 'firebase/database';
import { rtdb } from './firebase';

const GRADE_PROGRESSION: Record<string, string> = {
  'Play Group': 'PP1',
  'PP1': 'PP2',
  'PP2': 'Grade 1',
  'Grade 1': 'Grade 2',
  'Grade 2': 'Grade 3',
  'Grade 3': 'Grade 4',
  'Grade 4': 'Grade 5',
  'Grade 5': 'Grade 6',
  'Grade 6': 'Grade 7',
  'Grade 7': 'Grade 8',
  'Grade 8': 'Grade 9',
  'Grade 9': 'Graduated',
};

export function getNextGrade(currentGrade: string): string | null {
  return GRADE_PROGRESSION[currentGrade.trim()] ?? null;
}

export async function setStaffAccessStatus(
  schoolId: string,
  staffId: string,
  status: 'Allowed' | 'Denied'
): Promise<void> {
  if (!schoolId || !staffId) return;
  await set(ref(rtdb, `staffAccess/${schoolId}/${staffId}`), {
    status,
    updatedAt: new Date().toISOString(),
  });
}
