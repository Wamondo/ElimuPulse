import React from 'react';

export interface TermComparisonItem {
  learningArea: string;
  midTerm: number;
  endTerm: number;
}

interface TermComparisonChartProps {
  items: TermComparisonItem[];
  title?: string;
}

export const TermComparisonChart: React.FC<TermComparisonChartProps> = ({
  items,
  title = 'Mid-Term vs. End-Term Comparison',
}) => {
  if (!items.length) return null;

  return (
    <div className="border border-slate-200 rounded-xl p-3 bg-white space-y-3 break-inside-avoid">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">{title}</h4>
        <div className="flex items-center gap-3 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1 text-sky-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" />
            Mid-Term
          </span>
          <span className="inline-flex items-center gap-1 text-indigo-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 inline-block" />
            End-Term
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {items.map((item) => {
          const midPct = Math.max(0, Math.min(100, item.midTerm));
          const endPct = Math.max(0, Math.min(100, item.endTerm));
          return (
            <div key={item.learningArea} className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-800 truncate">{item.learningArea}</span>
                <span className="text-[11px] text-slate-500 shrink-0">
                  Mid: {midPct}% · End: {endPct}%
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-2 rounded bg-slate-100 overflow-hidden">
                  <div className="h-full bg-sky-500 rounded" style={{ width: `${midPct}%` }} />
                </div>
                <div className="h-2 rounded bg-slate-100 overflow-hidden">
                  <div className="h-full bg-indigo-600 rounded" style={{ width: `${endPct}%` }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
