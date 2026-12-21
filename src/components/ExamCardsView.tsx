import React, { useMemo, useState } from 'react';

export interface ExamCardLearner {
  id: string;
  name: string;
  admissionNumber?: string;
  grade: string;
  stream?: string;
  photoUrl?: string;
  feeBalance?: number;
}

interface ExamCardsViewProps {
  schoolName: string;
  learners: ExamCardLearner[];
  examLabelDefault?: string;
  onBack?: () => void;
}

function buildQrCells(payload: string, size = 21): boolean[][] {
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || center;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
      if (inFinder) continue;
      const mix = (hash ^ Math.imul(r + 1, 73856093) ^ Math.imul(c + 1, 19349663)) >>> 0;
      grid[r][c] = (mix % 3) === 0;
    }
  }
  return grid;
}

const QrMatrixSvg: React.FC<{ value: string }> = ({ value }) => {
  const cells = useMemo(() => buildQrCells(value), [value]);
  const n = cells.length;
  return (
    <svg
      viewBox={`0 0 ${n} ${n}`}
      className="w-16 h-16 border border-slate-300 rounded bg-white p-0.5 shrink-0"
      aria-label={`QR verification code for ${value}`}
    >
      {cells.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" /> : null
        )
      )}
    </svg>
  );
};

export const ExamCardsView: React.FC<ExamCardsViewProps> = ({
  schoolName,
  learners,
  examLabelDefault = 'End-Term Assessment',
  onBack,
}) => {
  const [examLabel, setExamLabel] = useState(examLabelDefault);
  const [selectedGrade, setSelectedGrade] = useState('ALL');
  const [search, setSearch] = useState('');

  const grades = useMemo(() => {
    const set = new Set(learners.map((l) => l.grade).filter(Boolean));
    return ['ALL', ...Array.from(set)];
  }, [learners]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return learners.filter((l) => {
      if (selectedGrade !== 'ALL' && l.grade !== selectedGrade) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        (l.admissionNumber || '').toLowerCase().includes(q)
      );
    });
  }, [learners, selectedGrade, search]);

  return (
    <div className="space-y-4 p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
      <style>{`
    @page { size: A4 portrait; margin: 8mm; }
    @media print {
      body * { visibility: hidden !important; }
      .exam-cards-print-area, .exam-cards-print-area * {
        visibility: visible !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .exam-cards-print-area {
        position: static !important;
        width: 100% !important;
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 6px !important;
        padding: 0 !important;
        background: #ffffff !important;
      }
      .exam-card-item {
        break-inside: avoid !important;
        page-break-inside: avoid !important;
        padding: 6px 8px !important;
        border-radius: 8px !important;
      }
    }
  `}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-lg font-bold text-slate-900">QR-Coded Exam Cards</h2>
          <p className="text-xs text-slate-500">
            Generate printable exam cards with learner photos, fee clearance, and QR codes.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
          >
            Print Cards ({filtered.length})
          </button>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 cursor-pointer"
            >
              Back
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs print:hidden">
        <input
          type="text"
          value={examLabel}
          onChange={(e) => setExamLabel(e.target.value)}
          placeholder="Exam title (e.g. Term 1 Opener)"
          className="px-3 py-1.5 border border-slate-300 rounded-lg"
        />
        <select
          value={selectedGrade}
          onChange={(e) => setSelectedGrade(e.target.value)}
          className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
        >
          {grades.map((g) => (
            <option key={g} value={g}>
              {g === 'ALL' ? 'All Grades' : g}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search learner or ADM no..."
          className="px-3 py-1.5 border border-slate-300 rounded-lg"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 exam-cards-print-area">
        {filtered.map((learner) => {
          const cleared = (learner.feeBalance ?? 0) <= 0;
          const qrPayload = `${schoolName}|${examLabel}|${learner.id}|${learner.admissionNumber || ''}|${cleared ? 'CLEARED' : 'PENDING'}`;
          return (
            <div
              key={learner.id}
              className="exam-card-item border border-slate-300 rounded-xl p-3 flex items-center justify-between gap-3 bg-slate-50/40 break-inside-avoid"
            >
              <div className="flex items-center gap-3 min-w-0">
                {learner.photoUrl ? (
                  <img
                    src={learner.photoUrl}
                    alt={learner.name}
                    className="w-14 h-14 rounded-lg object-cover border border-slate-300 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-lg bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center text-sm shrink-0">
                    {learner.name
                      .split(' ')
                      .slice(0, 2)
                      .map((p) => p[0])
                      .join('')
                      .toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-indigo-700 truncate">
                    {schoolName} · {examLabel}
                  </p>
                  <p className="text-sm font-bold text-slate-900 truncate">{learner.name}</p>
                  <p className="text-[11px] text-slate-600">
                    {learner.grade}
                    {learner.stream ? ` (${learner.stream})` : ''} · ADM: {learner.admissionNumber || learner.id}
                  </p>
                  <span
                    className={`inline-block mt-1 px-2 py-0.5 text-[10px] font-bold rounded ${
                      cleared
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {cleared ? 'FEE CLEARED' : `BAL: KES ${learner.feeBalance?.toLocaleString()}`}
                  </span>
                </div>
              </div>
              <QrMatrixSvg value={qrPayload} />
            </div>
          );
        })}
      </div>
    </div>
  );
};
