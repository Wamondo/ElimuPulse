export type RankingScope = 'stream' | 'general';

export interface RankableLearnerScore {
  id: string;
  name: string;
  grade: string;
  stream?: string;
  totalMarks: number;
  meanScore?: number;
  streamRank?: number;
  generalRank?: number;
}

export function computeRankings<T extends RankableLearnerScore>(
  rows: T[],
  scope: RankingScope,
  selectedStream?: string
): T[] {
  const generalSorted = [...rows].sort((a, b) => b.totalMarks - a.totalMarks);
  const generalRankMap = new Map<string, number>();
  generalSorted.forEach((row, idx) => {
    const prev = idx > 0 ? generalSorted[idx - 1] : null;
    const rank = prev && prev.totalMarks === row.totalMarks ? generalRankMap.get(prev.id) ?? idx + 1 : idx + 1;
    generalRankMap.set(row.id, rank);
  });

  const byStream = new Map<string, T[]>();
  rows.forEach((row) => {
    const key = (row.stream || 'Main').trim();
    const list = byStream.get(key) || [];
    list.push(row);
    byStream.set(key, list);
  });

  const streamRankMap = new Map<string, number>();
  byStream.forEach((list) => {
    const sorted = [...list].sort((a, b) => b.totalMarks - a.totalMarks);
    sorted.forEach((row, idx) => {
      const prev = idx > 0 ? sorted[idx - 1] : null;
      const rank = prev && prev.totalMarks === row.totalMarks ? streamRankMap.get(prev.id) ?? idx + 1 : idx + 1;
      streamRankMap.set(row.id, rank);
    });
  });

  const filtered =
    scope === 'stream' && selectedStream && selectedStream !== 'ALL'
      ? rows.filter((r) => (r.stream || 'Main').trim() === selectedStream.trim())
      : rows;

  return filtered
    .map((row) => ({
      ...row,
      streamRank: streamRankMap.get(row.id) ?? 1,
      generalRank: generalRankMap.get(row.id) ?? 1,
    }))
    .sort((a, b) =>
      scope === 'stream'
        ? (a.streamRank ?? 9999) - (b.streamRank ?? 9999)
        : (a.generalRank ?? 9999) - (b.generalRank ?? 9999)
    );
}
