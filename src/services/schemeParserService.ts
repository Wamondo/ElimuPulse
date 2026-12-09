export interface ParsedSchemeRow {
  week: string;
  lesson: string;
  strand: string;
  subStrand: string;
  learningOutcomes: string;
  learningExperiences: string;
  keyInquiryQuestions: string;
  resources: string;
  assessment: string;
}

export interface ParsedSchemeSummary {
  fileName: string;
  fileType: 'docx' | 'pdf' | 'csv' | 'text';
  totalStrands: number;
  totalSubStrands: number;
  totalOutcomes: number;
  totalLessons: number;
  detectedStrands: string[];
  detectedSubStrands: string[];
  rows: ParsedSchemeRow[];
  previewNotes: string;
}

// Pure browser ZIP central-directory extractor for .docx (word/document.xml)
async function extractDocxXml(arrayBuffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid .docx archive structure.');
  }

  const cdEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');

  for (let idx = 0; idx < cdEntries; idx++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const fileNameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const fileName = decoder.decode(bytes.slice(cdOffset + 46, cdOffset + 46 + fileNameLen));
    cdOffset += 46 + fileNameLen + extraLen + commentLen;

    if (fileName === 'word/document.xml') {
      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressedData = bytes.slice(dataStart, dataStart + compressedSize);

      if (compressionMethod === 0) {
        return decoder.decode(compressedData);
      }
      if (compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(compressedData);
        writer.close();
        const decompressedBuf = await new Response(ds.readable).arrayBuffer();
        return decoder.decode(decompressedBuf);
      }
      throw new Error('Browser does not support deflate decompression for .docx.');
    }
  }
  throw new Error('word/document.xml not found inside .docx file.');
}

function parseDocxTableRows(xmlText: string): string[][] {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const trNodes = Array.from(xmlDoc.getElementsByTagName('w:tr'));
  const matrix: string[][] = [];

  for (const tr of trNodes) {
    const tcNodes = Array.from(tr.getElementsByTagName('w:tc'));
    if (tcNodes.length === 0) continue;
    const rowCells = tcNodes.map((tc) => {
      const tNodes = Array.from(tc.getElementsByTagName('w:t'));
      return tNodes.map((t) => t.textContent || '').join(' ').replace(/\s+/g, ' ').trim();
    });
    if (rowCells.some((c) => c.length > 0)) {
      matrix.push(rowCells);
    }
  }

  // Fallback to paragraphs if no tables exist
  if (matrix.length === 0) {
    const pNodes = Array.from(xmlDoc.getElementsByTagName('w:p'));
    for (const p of pNodes) {
      const txt = Array.from(p.getElementsByTagName('w:t'))
        .map((t) => t.textContent || '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (txt) matrix.push([txt]);
    }
  }
  return matrix;
}

// Lightweight PDF text extractor (handles uncompressed & FlateDecode text streams)
async function extractPdfTextLines(arrayBuffer: ArrayBuffer): Promise<string[]> {
  const bytes = new Uint8Array(arrayBuffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const chunks: string[] = [];

  // Extract literal PDF text strings (...) Tj and [...] TJ
  const directMatches = latin1.match(/\(([^()\\]{2,200})\)\s*Tj/g) || [];
  for (const m of directMatches) {
    const inner = m.replace(/^\(/, '').replace(/\)\s*Tj$/, '').trim();
    if (inner) chunks.push(inner);
  }

  // Decompress FlateDecode streams if browser supports deflate
  if (typeof DecompressionStream !== 'undefined') {
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match: RegExpExecArray | null;
    while ((match = streamRegex.exec(latin1)) !== null) {
      const startIdx = match.index + match[0].indexOf('\n') + 1;
      const endIdx = match.index + match[0].lastIndexOf('endstream') - 1;
      if (endIdx <= startIdx) continue;
      const slice = bytes.slice(startIdx, endIdx);
      try {
        const ds = new DecompressionStream('deflate');
        const writer = ds.writable.getWriter();
        writer.write(slice);
        writer.close();
        const outBuf = await new Response(ds.readable).arrayBuffer();
        const decoded = new TextDecoder('latin1').decode(outBuf);
        const tjParts = decoded.match(/\(([^()\\]{1,220})\)/g) || [];
        const lineText = tjParts
          .map((s) => s.slice(1, -1))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (lineText.length > 3) {
          chunks.push(lineText);
        }
      } catch {
        // Non-deflate stream (e.g. image stream), skip safely
      }
    }
  }

  return chunks
    .join('\n')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 2);
}

function parseCsvLines(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)|\t/).map((c) => c.replace(/^"|"$/g, '').trim()));
}

function analyzeKicdStructure(
  fileName: string,
  fileType: 'docx' | 'pdf' | 'csv' | 'text',
  matrix: string[][]
): ParsedSchemeSummary {
  const strandSet = new Set<string>();
  const subStrandSet = new Set<string>();
  const parsedRows: ParsedSchemeRow[] = [];
  let lessonCount = 0;
  let outcomeCount = 0;

  // Detect column header indices if a standard KICD table header exists
  let colMap = {
    week: 0,
    lesson: 1,
    strand: 2,
    subStrand: 3,
    outcomes: 4,
    experiences: 5,
    inquiry: 6,
    resources: 7,
    assessment: 8,
  };

  let startRow = 0;
  if (matrix.length > 0) {
    const headerJoined = matrix[0].join(' ').toLowerCase();
    if (headerJoined.includes('strand') || headerJoined.includes('week') || headerJoined.includes('lesson') || headerJoined.includes('outcome')) {
      startRow = 1;
      matrix[0].forEach((cell, idx) => {
        const c = cell.toLowerCase();
        if (c.includes('wk') || c.includes('week')) colMap.week = idx;
        else if (c.includes('lsn') || c.includes('lesson')) colMap.lesson = idx;
        else if (c.includes('sub')) colMap.subStrand = idx;
        else if (c.includes('strand')) colMap.strand = idx;
        else if (c.includes('outcome') || c.includes('slo')) colMap.outcomes = idx;
        else if (c.includes('experience') || c.includes('activit')) colMap.experiences = idx;
        else if (c.includes('inquiry') || c.includes('kiq')) colMap.inquiry = idx;
        else if (c.includes('resource') || c.includes('material')) colMap.resources = idx;
        else if (c.includes('assess')) colMap.assessment = idx;
      });
    }
  }

  let currentStrand = '';
  let currentSubStrand = '';

  for (let r = startRow; r < matrix.length; r++) {
    const row = matrix[r];
    const fullLine = row.join(' ');
    if (/^(week|wk)\b/i.test(fullLine) && /strand/i.test(fullLine)) continue;

    // Extract KICD numbering patterns like "1.0 Crop Production" and "1.2 Soil Properties"
    const strandMatch = fullLine.match(/\b(\d+\.0\s+[A-Za-z][A-Za-z0-9\s,&-]{2,55})/);
    if (strandMatch) {
      currentStrand = strandMatch[1].trim();
      strandSet.add(currentStrand);
    }

    const subStrandMatch = fullLine.match(/\b(\d+\.[1-9]\d*\s+[A-Za-z][A-Za-z0-9\s,&-]{2,60})/);
    if (subStrandMatch) {
      currentSubStrand = subStrandMatch[1].trim();
      subStrandSet.add(currentSubStrand);
    }

    if (row.length >= 4) {
      const cellStrand = (row[colMap.strand] || '').trim();
      const cellSub = (row[colMap.subStrand] || '').trim();
      const cellOutcomes = (row[colMap.outcomes] || '').trim();
      const cellLesson = (row[colMap.lesson] || '').trim();

      if (cellStrand && cellStrand.length > 2 && !/^\d+$/.test(cellStrand)) {
        currentStrand = cellStrand;
        strandSet.add(cellStrand);
      }
      if (cellSub && cellSub.length > 2 && !/^\d+$/.test(cellSub)) {
        currentSubStrand = cellSub;
        subStrandSet.add(cellSub);
      }

      const isLessonRow =
        /\d+/.test(cellLesson) ||
        cellOutcomes.length > 10 ||
        /by the end of the lesson|learner should be able/i.test(fullLine);

      if (isLessonRow) {
        lessonCount += 1;
        // Count bulleted / lettered outcomes (a), b), c) or sentences)
        const bulletMatches = cellOutcomes.match(/(?:\b[a-e]\)|•|-|\n)/gi);
        outcomeCount += Math.max(1, bulletMatches ? bulletMatches.length : 1);

        parsedRows.push({
          week: row[colMap.week] || String(Math.ceil(lessonCount / 4)),
          lesson: cellLesson || String(lessonCount),
          strand: currentStrand || 'General Strand',
          subStrand: currentSubStrand || 'Sub-Strand',
          learningOutcomes: cellOutcomes || fullLine.slice(0, 140),
          learningExperiences: row[colMap.experiences] || '',
          keyInquiryQuestions: row[colMap.inquiry] || '',
          resources: row[colMap.resources] || '',
          assessment: row[colMap.assessment] || '',
        });
      }
    } else if (/by the end of the lesson|learner should be able|\b[a-d]\)\s+[a-z]/i.test(fullLine)) {
      lessonCount += 1;
      outcomeCount += 1;
      parsedRows.push({
        week: String(Math.ceil(lessonCount / 4)),
        lesson: String(lessonCount),
        strand: currentStrand || 'General Strand',
        subStrand: currentSubStrand || 'Sub-Strand',
        learningOutcomes: fullLine.slice(0, 160),
        learningExperiences: '',
        keyInquiryQuestions: '',
        resources: '',
        assessment: '',
      });
    }
  }

  const finalStrands = Math.max(1, strandSet.size);
  const finalSubStrands = Math.max(finalStrands, subStrandSet.size);
  const finalLessons = Math.max(1, lessonCount || Math.max(1, matrix.length - startRow));
  const finalOutcomes = Math.max(finalLessons, outcomeCount);

  const strandList = Array.from(strandSet);
  const previewNotes =
    strandList.length > 0
      ? `Imported from ${fileName}: ${strandList.slice(0, 4).join('; ')} (${finalLessons} lessons, ${finalOutcomes} specific learning outcomes).`
      : `Imported ${finalLessons} scheme lesson rows and ${finalOutcomes} learning outcomes from ${fileName}.`;

  return {
    fileName,
    fileType,
    totalStrands: finalStrands,
    totalSubStrands: finalSubStrands,
    totalOutcomes: finalOutcomes,
    totalLessons: finalLessons,
    detectedStrands: strandList,
    detectedSubStrands: Array.from(subStrandSet),
    rows: parsedRows,
    previewNotes,
  };
}

export async function parseSchemeOfWorkFile(file: File): Promise<ParsedSchemeSummary> {
  const lower = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  if (lower.endsWith('.docx')) {
    const xml = await extractDocxXml(buffer);
    const matrix = parseDocxTableRows(xml);
    return analyzeKicdStructure(file.name, 'docx', matrix);
  }

  if (lower.endsWith('.pdf')) {
    const lines = await extractPdfTextLines(buffer);
    const matrix = lines.map((l) => [l]);
    return analyzeKicdStructure(file.name, 'pdf', matrix);
  }

  const text = new TextDecoder('utf-8').decode(buffer);
  const matrix = parseCsvLines(text);
  return analyzeKicdStructure(file.name, lower.endsWith('.csv') ? 'csv' : 'text', matrix);
}
