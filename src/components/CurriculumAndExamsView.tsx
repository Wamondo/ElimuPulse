import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { getSubjectsForGrade } from '../services/gradingService';
import { CompetencyGrade } from '../types';
import { BookOpen, FileCheck2, CalendarClock, History, Plus, Trash2, CheckCircle2, AlertTriangle, Upload, FileText, Printer, ShieldCheck } from 'lucide-react';
import { parseSchemeOfWorkFile, ParsedSchemeSummary } from '../services/schemeParserService';

const RUBRIC_OPTIONS: CompetencyGrade[] = ['EE1', 'EE2', 'ME1', 'ME2', 'AE1', 'AE2', 'BE1', 'BE2'];

export const CurriculumAndExamsView: React.FC = () => {
  const {
    currentUser,
    learners,
    grades,
    subjects,
    teachers,
    schoolProfile,
    strandAssessments,
    saveStrandAssessment,
    schemesOfWork,
    saveSchemeOfWork,
    reviewSchemeOfWork,
    examSchedules,
    saveExamSchedule,
    approveExamSchedule,
    deleteExamSchedule,
    markEditLogs,
  } = useApp();

  const activeDesigInitial = currentUser?.isOwner
    ? (currentUser?.ownerDesignation || 'hoi')
    : (currentUser?.adminDesignation || currentUser?.teacherType || currentUser?.role || '');
  const isExamCouncilInitial = ['exam_council', 'exam_officer', 'exams_officer'].includes(String(activeDesigInitial));
  const [subTab, setSubTab] = useState<'strands' | 'schemes' | 'exams' | 'audit'>(
    isExamCouncilInitial ? 'exams' : 'strands'
  );
  const activeDesig = currentUser?.isOwner
    ? (currentUser?.ownerDesignation || 'hoi')
    : (currentUser?.adminDesignation || currentUser?.teacherType || currentUser?.role || '');
  const canEndorseSchemes = Boolean(
    currentUser?.isOwner ||
    currentUser?.role === 'admin' ||
    ['hoi', 'deputy_hoi', 'senior_teacher'].includes(String(activeDesig))
  );
  const canApproveSchemes = Boolean(
    currentUser?.isOwner ||
    currentUser?.role === 'admin' ||
    String(activeDesig) === 'hoi'
  );
  const isExamOfficer = Boolean(
    ['exam_council', 'exam_officer', 'exams_officer'].includes(String(activeDesig))
  );
  const canApproveExamTimetable = Boolean(
    currentUser?.isOwner ||
    currentUser?.role === 'admin' ||
    ['hoi', 'deputy_hoi'].includes(String(activeDesig))
  );
  const termLabel = schoolProfile?.termCalendar?.termLabel || schoolProfile?.currentTerm || 'Term 2 - 2026';

  const defaultGrade = (currentUser?.role === 'teacher' && currentUser?.teacherGrade) ? currentUser.teacherGrade : (grades[0]?.name || 'Grade 7A');
  const defaultSubject = getSubjectsForGrade(defaultGrade)[0]?.name || subjects[0]?.name || 'Mathematics';

  // Tab 1: Strand-by-Strand Formative Assessment state
  const [selectedGrade, setSelectedGrade] = useState<string>(defaultGrade);
  const [selectedSubject, setSelectedSubject] = useState<string>(defaultSubject);
  const [strandTitle, setStrandTitle] = useState<string>('1.0 Core Competency Strand');
  const [subStrandTitle, setSubStrandTitle] = useState<string>('1.1 Practical Application & Inquiry');
  const [strandRemarks, setStrandRemarks] = useState<string>('');

  // Tab 2: Schemes of Work & Record of Work state
  const inferWingFromGrade = (g: string): 'Primary School' | 'Junior School' =>
    /grade\s*(7|8|9)|junior|jss/i.test(g) ? 'Junior School' : 'Primary School';
  const [sowYear, setSowYear] = useState<string>(String(new Date().getFullYear() || 2026));
  const [sowTerm, setSowTerm] = useState<string>(
    (termLabel.match(/Term\s*[123]/i)?.[0] || 'Term 2').replace(/\s+/, ' ')
  );
  const [sowWing, setSowWing] = useState<'Primary School' | 'Junior School'>(inferWingFromGrade(defaultGrade));
  const [sowGrade, setSowGrade] = useState<string>(defaultGrade);
  const [sowSubject, setSowSubject] = useState<string>(defaultSubject);
  const [sowDocType, setSowDocType] = useState<'Scheme of Work' | 'Lesson Plan'>('Scheme of Work');
  const [sowLessonTopic, setSowLessonTopic] = useState<string>('');
  const [sowFilterType, setSowFilterType] = useState<'all' | 'Scheme of Work' | 'Lesson Plan' | 'pending'>('all');
  const [reviewRemarksMap, setReviewRemarksMap] = useState<Record<string, string>>({});
  const [totalStrands, setTotalStrands] = useState<number>(4);
  const [coveredStrands, setCoveredStrands] = useState<number>(3);
  const [totalSubStrands, setTotalSubStrands] = useState<number>(14);
  const [coveredSubStrands, setCoveredSubStrands] = useState<number>(10);
  const [totalOutcomes, setTotalOutcomes] = useState<number>(42);
  const [coveredOutcomes, setCoveredOutcomes] = useState<number>(30);
  const [totalLessons, setTotalLessons] = useState<number>(60);
  const [taughtLessons, setTaughtLessons] = useState<number>(44);
  const [recordOfWorkNotes, setRecordOfWorkNotes] = useState<string>('Covered strands systematically with learner practical tasks and formative rubrics.');
  const [importedScheme, setImportedScheme] = useState<ParsedSchemeSummary | null>(null);
  const [isParsingScheme, setIsParsingScheme] = useState<boolean>(false);
  const [schemeImportError, setSchemeImportError] = useState<string | null>(null);

  const handleSchemeFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingScheme(true);
    setSchemeImportError(null);
    try {
      const parsed = await parseSchemeOfWorkFile(file);
      setImportedScheme(parsed);
      setTotalStrands(parsed.totalStrands);
      setCoveredStrands(0);
      setTotalSubStrands(parsed.totalSubStrands);
      setCoveredSubStrands(0);
      setTotalOutcomes(parsed.totalOutcomes);
      setCoveredOutcomes(0);
      setTotalLessons(parsed.totalLessons);
      setTaughtLessons(0);
      setRecordOfWorkNotes(parsed.previewNotes);
    } catch (err: any) {
      setSchemeImportError(err?.message || 'Could not parse scheme document. Try .docx, .pdf, or .csv.');
    } finally {
      setIsParsingScheme(false);
      e.target.value = '';
    }
  };

  // Tab 3: Exam Timetable & Invigilator Roster state
  const [examTitle, setExamTitle] = useState<string>('End of Term Summative Assessment');
  const [examGrade, setExamGrade] = useState<string>(defaultGrade);
  const [examSubject, setExamSubject] = useState<string>(defaultSubject);
  const [examDate, setExamDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState<string>('08:30');
  const [endTime, setEndTime] = useState<string>('10:30');
  const [venue, setVenue] = useState<string>('Main Hall / Classroom');
  const [invigilatorId, setInvigilatorId] = useState<string>(teachers[0]?.id || '');
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const gradeLearners = useMemo(
    () => learners.filter((l) => l.status === 'active' && l.grade.toLowerCase() === selectedGrade.toLowerCase()),
    [learners, selectedGrade]
  );

  const strandStats = useMemo(() => {
    const matching = strandAssessments.filter(
      (s) => s.grade.toLowerCase() === selectedGrade.toLowerCase() && s.subjectName === selectedSubject && s.term === termLabel
    );
    const atOrAboveME = matching.filter((s) => ['EE1', 'EE2', 'ME1', 'ME2'].includes(s.rating)).length;
    const needingSupport = matching.filter((s) => ['AE1', 'AE2', 'BE1', 'BE2'].includes(s.rating));
    const pctME = matching.length > 0 ? Math.round((atOrAboveME / matching.length) * 100) : 0;
    return { matching, atOrAboveME, needingSupport, pctME };
  }, [strandAssessments, selectedGrade, selectedSubject, termLabel]);

  const handleRateLearnerStrand = (learnerId: string, rating: CompetencyGrade) => {
    saveStrandAssessment({
      learnerId,
      grade: selectedGrade,
      term: termLabel,
      subjectName: selectedSubject,
      strand: strandTitle.trim() || 'Core Strand',
      subStrand: subStrandTitle.trim() || 'Sub-strand',
      rating,
      remarks: strandRemarks.trim(),
      assessedBy: currentUser?.name || 'Subject Teacher',
      assessedAt: new Date().toISOString(),
    });
  };



  const handleSaveScheme = (e: React.FormEvent) => {
    e.preventDefault();
    const formattedTerm = `${sowTerm} - ${sowYear}`;
    saveSchemeOfWork({
      academicYear: sowYear.trim() || '2026',
      wing: sowWing,
      documentType: sowDocType,
      lessonTopic: sowLessonTopic.trim(),
      fileName: importedScheme?.fileName,
      grade: sowGrade,
      term: formattedTerm,
      subjectName: sowSubject,
      teacherId: currentUser?.id,
      teacherName: currentUser?.name || 'Subject Teacher',
      totalStrands: Math.max(1, Number(totalStrands)),
      coveredStrands: Math.min(Number(totalStrands), Math.max(0, Number(coveredStrands))),
      totalSubStrands: Math.max(1, Number(totalSubStrands)),
      coveredSubStrands: Math.min(Number(totalSubStrands), Math.max(0, Number(coveredSubStrands))),
      totalOutcomes: Math.max(1, Number(totalOutcomes)),
      coveredOutcomes: Math.min(Number(totalOutcomes), Math.max(0, Number(coveredOutcomes))),
      totalLessons: Math.max(1, Number(totalLessons)),
      taughtLessons: Math.min(Number(totalLessons), Math.max(0, Number(taughtLessons))),
      recordOfWorkNotes: recordOfWorkNotes.trim(),
      status: 'submitted',
      lastUpdated: new Date().toISOString(),
    });
  };

  const [examFilterGrade, setExamFilterGrade] = useState<string>('ALL');

  const formatExamDayHeading = (isoDate: string) => {
    try {
      const d = new Date(`${isoDate}T00:00:00`);
      if (isNaN(d.getTime())) return isoDate;
      return d.toLocaleDateString('en-KE', {
        weekday: 'long',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).toUpperCase();
    } catch {
      return isoDate;
    }
  };

  const computeDurationLabel = (start: string, end: string) => {
    const [sh, sm] = (start || '08:00').split(':').map(Number);
    const [eh, em] = (end || '10:00').split(':').map(Number);
    const mins = Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
    if (mins === 0) return '2 Hrs';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h} Hr${h > 1 ? 's' : ''} ${m} Mins`;
    if (h > 0) return `${h} Hr${h > 1 ? 's' : ''}`;
    return `${m} Mins`;
  };

  const classifyExamSession = (start: string) => {
    const hour = Number((start || '08:00').split(':')[0]);
    if (hour < 10) return 'SESSION 1 (MORNING)';
    if (hour < 13) return 'SESSION 2 (MID-MORNING)';
    return 'SESSION 3 (AFTERNOON)';
  };

  const handleAddExamSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleError(null);
    const invig = teachers.find((t) => t.id === invigilatorId);
    const invigName = invig?.name || currentUser?.name || 'Assigned Invigilator';

    // Clash detection: prevent double-booking same invigilator on overlapping date/time
    const clash = examSchedules.find(
      (ex) =>
        ex.examDate === examDate &&
        ex.invigilatorName === invigName &&
        ((startTime >= ex.startTime && startTime < ex.endTime) || (endTime > ex.startTime && endTime <= ex.endTime))
    );
    if (clash) {
      setScheduleError(`Invigilator clash: ${invigName} is already assigned to ${clash.grade} ${clash.subjectName} (${clash.startTime}–${clash.endTime}).`);
      return;
    }

    saveExamSchedule({
      term: termLabel,
      examTitle: examTitle.trim() || 'Term Assessment',
      grade: examGrade,
      subjectName: examSubject,
      examDate,
      startTime,
      endTime,
      venue: venue.trim() || 'Classroom',
      invigilatorId: invig?.id,
      invigilatorName: invigName,
      status: 'scheduled',
      approvalStatus: 'pending_approval',
      createdBy: currentUser?.name || 'Exam Department Officer',
    });
  };

  return (
    <div className="space-y-5">
      {/* Header & Sub-Navigation */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              {isExamOfficer
                ? 'Exam Timetable, Invigilator Roster & Mark-Edit Audit'
                : 'Curriculum Strands, KICD Schemes & Assessment Centre'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isExamOfficer
                ? 'Schedule exam papers, manage invigilator rosters, and inspect official mark-edit audit logs.'
                : 'Strand-by-strand CBE formative tracking, Schemes & Records of Work coverage, Exam Invigilation Roster, and Mark-Edit Audit Trail.'}
            </p>
          </div>
          <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 self-start">
            {termLabel}
          </span>
        </div>

        <div className="flex flex-wrap gap-2 pt-4">
          {(isExamOfficer
            ? [
                { id: 'exams', label: '1. Exam Timetable & Invigilator Roster', icon: CalendarClock },
                { id: 'audit', label: `2. Mark-Edit Audit Trail (${markEditLogs.length})`, icon: History },
              ]
            : [
                { id: 'strands', label: '1. Strand Formative Tracker', icon: BookOpen },
                { id: 'schemes', label: '2. KICD Schemes & Record of Work', icon: FileCheck2 },
                { id: 'exams', label: '3. Exam Timetable & Invigilators', icon: CalendarClock },
              ]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as any)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: STRAND-BY-STRAND FORMATIVE TRACKER */}
      {subTab === 'strands' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 font-medium">Strands Mastery (At or Above ME)</div>
              <div className="text-2xl font-black text-emerald-700 mt-1">{strandStats.pctME}%</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{strandStats.atOrAboveME} of {strandStats.matching.length} strand ratings</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 font-medium">Learners Needing Strand Support (AE/BE)</div>
              <div className="text-2xl font-black text-rose-700 mt-1">{strandStats.needingSupport.length}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Flagged for targeted remediation</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 font-medium">Active Cohort Size</div>
              <div className="text-2xl font-black text-indigo-700 mt-1">{gradeLearners.length}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{selectedGrade} · {selectedSubject}</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Grade / Stream</label>
                <select
                  value={selectedGrade}
                  onChange={(e) => {
                    const g = e.target.value;
                    setSelectedGrade(g);
                    const list = getSubjectsForGrade(g);
                    if (list.length > 0) setSelectedSubject(list[0].name);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  {grades.map((g) => (
                    <option key={g.id} value={g.name}>{g.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">CBC Learning Area</label>
                <select
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  {(getSubjectsForGrade(selectedGrade).length > 0 ? getSubjectsForGrade(selectedGrade).map((d) => ({ id: d.code, name: d.name })) : subjects).map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">KICD Strand</label>
                <input
                  type="text"
                  value={strandTitle}
                  onChange={(e) => setStrandTitle(e.target.value)}
                  placeholder="e.g. 1.0 Crop Production"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">KICD Sub-Strand</label>
                <input
                  type="text"
                  value={subStrandTitle}
                  onChange={(e) => setSubStrandTitle(e.target.value)}
                  placeholder="e.g. 1.3 Land Preparation"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Formative Observation Note (Applied on Rating Click)</label>
              <input
                type="text"
                value={strandRemarks}
                onChange={(e) => setStrandRemarks(e.target.value)}
                placeholder="Optional teacher observation note for this sub-strand..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2.5 px-3 font-bold">Adm / UPI</th>
                    <th className="py-2.5 px-3 font-bold">Learner Name</th>
                    <th className="py-2.5 px-3 font-bold">Current Sub-Strand Rating</th>
                    <th className="py-2.5 px-3 font-bold">Assign CBE Formative Rubric</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {gradeLearners.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">
                        No active learners found in {selectedGrade}.
                      </td>
                    </tr>
                  ) : (
                    gradeLearners.map((l) => {
                      const existing = strandAssessments.find(
                        (x) =>
                          x.learnerId === l.id &&
                          x.term === termLabel &&
                          x.subjectName === selectedSubject &&
                          x.subStrand === subStrandTitle.trim()
                      );
                      return (
                        <tr key={l.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-mono font-semibold text-slate-700">{l.studentId}</td>
                          <td className="py-2 px-3 font-bold text-slate-900">{l.firstName} {l.lastName}</td>
                          <td className="py-2 px-3">
                            {existing ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <CheckCircle2 className="w-3 h-3" /> {existing.rating}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Not assessed yet</span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex flex-wrap gap-1">
                              {RUBRIC_OPTIONS.map((rub) => {
                                const isSelected = existing?.rating === rub;
                                return (
                                  <button
                                    key={rub}
                                    type="button"
                                    onClick={() => handleRateLearnerStrand(l.id, rub)}
                                    className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer transition-colors ${
                                      isSelected
                                        ? 'bg-indigo-600 text-white border-indigo-600'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                                    }`}
                                  >
                                    {rub}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KICD SCHEMES OF WORK & RECORD OF WORK */}
      {subTab === 'schemes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleSaveScheme} className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">Submit Scheme of Work or Lesson Plan</h2>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer shadow-2xs">
                <Upload className="w-3.5 h-3.5" />
                <span>{isParsingScheme ? 'Parsing File...' : 'Upload Word / PDF / CSV'}</span>
                <input
                  type="file"
                  accept=".docx,.pdf,.csv,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,text/csv"
                  onChange={handleSchemeFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <p className="text-[11px] text-slate-500">
              Upload your existing KICD Scheme of Work in <strong>Word (.docx)</strong>, <strong>PDF (.pdf)</strong>, or <strong>CSV</strong> format to auto-extract strands, sub-strands, learning outcomes &amp; lesson counts.
            </p>
            {schemeImportError && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                {schemeImportError}
              </div>
            )}
            {importedScheme && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-bold text-emerald-900">
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-700" />
                    {importedScheme.fileName} ({importedScheme.fileType.toUpperCase()})
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-200/70 text-emerald-900">
                    {importedScheme.totalLessons} Lessons Detected
                  </span>
                </div>
                {importedScheme.detectedStrands.length > 0 && (
                  <div className="text-[11px] text-emerald-800">
                    <strong>Strands:</strong> {importedScheme.detectedStrands.join(' • ')}
                  </div>
                )}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Document Type</label>
                <select value={sowDocType} onChange={(e) => setSowDocType(e.target.value as 'Scheme of Work' | 'Lesson Plan')} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold">
                  <option value="Scheme of Work">KICD Scheme of Work</option>
                  <option value="Lesson Plan">Lesson Plan</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">{sowDocType === 'Lesson Plan' ? 'Week & Lesson Topic' : 'Term / Strand Focus'}</label>
                <input
                  type="text"
                  placeholder={sowDocType === 'Lesson Plan' ? 'e.g. Week 4 · Soil Conservation' : 'e.g. Term 2 Full Scheme'}
                  value={sowLessonTopic}
                  onChange={(e) => setSowLessonTopic(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Academic Year</label>
                <input
                  type="text"
                  value={sowYear}
                  onChange={(e) => setSowYear(e.target.value)}
                  placeholder="2026"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Term</label>
                <select
                  value={sowTerm}
                  onChange={(e) => setSowTerm(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs font-semibold"
                >
                  <option value="Term 1">Term 1</option>
                  <option value="Term 2">Term 2</option>
                  <option value="Term 3">Term 3</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">School Wing</label>
                <select
                  value={sowWing}
                  onChange={(e) => {
                    const nextWing = e.target.value as 'Primary School' | 'Junior School';
                    setSowWing(nextWing);
                    const matchingGrades = grades.filter((g) => inferWingFromGrade(g.name) === nextWing);
                    if (matchingGrades.length > 0) {
                      setSowGrade(matchingGrades[0].name);
                      const list = getSubjectsForGrade(matchingGrades[0].name);
                      if (list.length > 0) setSowSubject(list[0].name);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs font-semibold"
                >
                  <option value="Primary School">Primary School</option>
                  <option value="Junior School">Junior School</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Grade</label>
                <select value={sowGrade} onChange={(e) => {
                  const g = e.target.value;
                  setSowGrade(g);
                  setSowWing(inferWingFromGrade(g));
                  const list = getSubjectsForGrade(g);
                  if (list.length > 0) setSowSubject(list[0].name);
                }} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
                  {(grades.filter((g) => inferWingFromGrade(g.name) === sowWing).length > 0
                    ? grades.filter((g) => inferWingFromGrade(g.name) === sowWing)
                    : grades
                  ).map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Learning Area</label>
                <select value={sowSubject} onChange={(e) => setSowSubject(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
                  {(getSubjectsForGrade(sowGrade).length > 0 ? getSubjectsForGrade(sowGrade).map((d) => ({ id: d.code, name: d.name })) : subjects).map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 font-semibold">Submitting Teacher:</span>
              <span className="font-extrabold text-slate-900">{currentUser?.name || 'Subject Teacher'}</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Strands Covered / Total</label>
                <div className="flex items-center gap-1.5">
                  <input type="number" min={0} value={coveredStrands} onChange={(e) => setCoveredStrands(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  <span className="text-slate-400">/</span>
                  <input type="number" min={1} value={totalStrands} onChange={(e) => setTotalStrands(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Sub-Strands Covered / Total</label>
                <div className="flex items-center gap-1.5">
                  <input type="number" min={0} value={coveredSubStrands} onChange={(e) => setCoveredSubStrands(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  <span className="text-slate-400">/</span>
                  <input type="number" min={1} value={totalSubStrands} onChange={(e) => setTotalSubStrands(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Outcomes Met / Total</label>
                <div className="flex items-center gap-1.5">
                  <input type="number" min={0} value={coveredOutcomes} onChange={(e) => setCoveredOutcomes(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  <span className="text-slate-400">/</span>
                  <input type="number" min={1} value={totalOutcomes} onChange={(e) => setTotalOutcomes(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Lessons Taught / Total</label>
                <div className="flex items-center gap-1.5">
                  <input type="number" min={0} value={taughtLessons} onChange={(e) => setTaughtLessons(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                  <span className="text-slate-400">/</span>
                  <input type="number" min={1} value={totalLessons} onChange={(e) => setTotalLessons(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Record of Work Remarks</label>
              <textarea
                rows={3}
                value={recordOfWorkNotes}
                onChange={(e) => setRecordOfWorkNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              Save KICD Scheme &amp; Record of Work
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Faculty Schemes of Work &amp; Lesson Plans ({schemesOfWork.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Real-time cross-account register · Deputy HOI Endorsement &amp; HOI Executive Approval
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'Scheme of Work', label: 'Schemes' },
                  { id: 'Lesson Plan', label: 'Lesson Plans' },
                  { id: 'pending', label: 'Pending Review' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSowFilterType(f.id as any)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      sowFilterType === f.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            {(() => {
              const visibleSchemes = schemesOfWork.filter((s) => {
                const docType = s.documentType || 'Scheme of Work';
                if (sowFilterType === 'Scheme of Work') return docType === 'Scheme of Work';
                if (sowFilterType === 'Lesson Plan') return docType === 'Lesson Plan';
                if (sowFilterType === 'pending') return !s.status || s.status === 'submitted' || s.status === 'endorsed';
                return true;
              });
              if (visibleSchemes.length === 0) {
                return (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-4">
                    No Schemes of Work or Lesson Plans match this filter yet. Submissions from teachers appear here automatically for Deputy HOI Endorsement and HOI Approval.
                  </p>
                );
              }
              return (
                <div className="space-y-3">
                  {visibleSchemes.map((s) => {
                    const pct = Math.round((s.taughtLessons / Math.max(1, s.totalLessons)) * 100);
                    const docType = s.documentType || 'Scheme of Work';
                    const status = s.status || 'submitted';
                    const badgeClass =
                      status === 'approved'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : status === 'endorsed'
                          ? 'bg-sky-50 text-sky-800 border-sky-200'
                          : status === 'revision_requested'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200';
                    const badgeText =
                      status === 'approved'
                        ? `Approved by HOI${s.approvedBy ? ' · ' + s.approvedBy : ''}`
                        : status === 'endorsed'
                          ? `Endorsed by Deputy HOI${s.endorsedBy ? ' · ' + s.endorsedBy : ''}`
                          : status === 'revision_requested'
                            ? 'Revision Requested'
                            : 'Submitted · Pending Vetting';
                    return (
                      <div key={s.id} className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-slate-900 text-white">
                                {docType}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {s.wing || inferWingFromGrade(s.grade)}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200/80 text-slate-800">
                                {s.term}{s.academicYear && !String(s.term || '').includes(s.academicYear) ? ` · ${s.academicYear}` : ''}
                              </span>
                            </div>
                            <div className="mt-1">
                              <span className="font-extrabold text-slate-900 text-xs">{s.grade} · {s.subjectName}</span>
                              {s.lessonTopic && (
                                <span className="text-[11px] font-semibold text-indigo-700 ml-1.5">({s.lessonTopic})</span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-600 block mt-0.5">
                              Teacher: <strong className="text-slate-900">{s.teacherName}</strong>{s.fileName ? ` · File: ${s.fileName}` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`text-[11px] font-bold border px-2 py-0.5 rounded-md ${badgeClass}`}>
                              {badgeText}
                            </span>
                            <span className="text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                              {pct}% Covered
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-4 gap-2 text-[11px]">
                          <div className="bg-white rounded-lg p-2 border border-slate-200">
                            <span className="text-slate-500 block">Strands</span>
                            <strong className="text-slate-900">{s.coveredStrands}/{s.totalStrands}</strong>
                          </div>
                          <div className="bg-white rounded-lg p-2 border border-slate-200">
                            <span className="text-slate-500 block">Sub-Strands</span>
                            <strong className="text-slate-900">{s.coveredSubStrands}/{s.totalSubStrands}</strong>
                          </div>
                          <div className="bg-white rounded-lg p-2 border border-slate-200">
                            <span className="text-slate-500 block">Outcomes</span>
                            <strong className="text-slate-900">{s.coveredOutcomes}/{s.totalOutcomes}</strong>
                          </div>
                          <div className="bg-white rounded-lg p-2 border border-slate-200">
                            <span className="text-slate-500 block">Lessons</span>
                            <strong className="text-slate-900">{s.taughtLessons}/{s.totalLessons}</strong>
                          </div>
                        </div>
                        {s.recordOfWorkNotes && (
                          <p className="text-[11px] text-slate-600 italic">"{s.recordOfWorkNotes}"</p>
                        )}
                        {s.supervisoryRemarks && (
                          <div className="text-[11px] bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700">
                            <strong>Supervisory Remarks:</strong> {s.supervisoryRemarks}
                          </div>
                        )}
                        {(canEndorseSchemes || canApproveSchemes) && (
                          <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="text"
                              placeholder="Optional Deputy HOI / HOI inspection remarks..."
                              value={reviewRemarksMap[s.id] ?? s.supervisoryRemarks ?? ''}
                              onChange={(e) => setReviewRemarksMap((prev) => ({ ...prev, [s.id]: e.target.value }))}
                              className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px]"
                            />
                            <div className="flex items-center gap-1.5 shrink-0">
                              {canEndorseSchemes && status !== 'approved' && (
                                <button
                                  type="button"
                                  onClick={() => reviewSchemeOfWork(s.id, 'endorsed', reviewRemarksMap[s.id] ?? s.supervisoryRemarks)}
                                  className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Endorse (Deputy HOI)
                                </button>
                              )}
                              {canApproveSchemes && (
                                <button
                                  type="button"
                                  onClick={() => reviewSchemeOfWork(s.id, 'approved', reviewRemarksMap[s.id] ?? s.supervisoryRemarks)}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Approve (HOI)
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => reviewSchemeOfWork(s.id, 'revision_requested', reviewRemarksMap[s.id] || 'Please align strand/lesson breakdown with KICD curriculum design.')}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                              >
                                Request Revision
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* TAB 3: OFFICIAL KNEC-STYLE EXAM TIMETABLE & INVIGILATOR ROSTER */}
      {subTab === 'exams' && (() => {
        const canSeeUnapprovedExams = isExamOfficer || canApproveExamTimetable;
        const baseExams = canSeeUnapprovedExams
          ? examSchedules
          : examSchedules.filter((ex) => ex.approvalStatus === 'approved');
        const visibleExams = (examFilterGrade === 'ALL'
          ? baseExams
          : baseExams.filter((ex) => ex.grade === examFilterGrade)
        ).slice().sort((a, b) => `${a.examDate} ${a.startTime}`.localeCompare(`${b.examDate} ${b.startTime}`));

        const pendingApprovalCount = examSchedules.filter((ex) => ex.approvalStatus !== 'approved').length;
        const primarySeriesTitle = visibleExams[0]?.examTitle || examTitle || 'End of Term Summative Assessment';

        // Group papers chronologically by exam date (Day 1, Day 2, ...)
        const uniqueDates = Array.from(new Set(visibleExams.map((e) => e.examDate))).sort();
        const groupedByDay = uniqueDates.map((dateStr, idx) => ({
          dayNumber: idx + 1,
          dateStr,
          dayHeading: formatExamDayHeading(dateStr),
          papers: visibleExams.filter((e) => e.examDate === dateStr),
        }));

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {isExamOfficer && (
              <form onSubmit={handleAddExamSchedule} className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 no-print self-start">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-slate-900">Schedule Exam Paper</h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Exam Council
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Add papers by date &amp; session. Drafts are routed to <strong>HOI / Deputy HOI</strong> for official sign-off before teacher release.
                </p>
                {scheduleError && (
                  <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{scheduleError}</span>
                  </div>
                )}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Examination Series Title</label>
                  <input type="text" value={examTitle} onChange={(e) => setExamTitle(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Candidate Grade</label>
                    <select value={examGrade} onChange={(e) => {
                      const g = e.target.value;
                      setExamGrade(g);
                      const list = getSubjectsForGrade(g);
                      if (list.length > 0) setExamSubject(list[0].name);
                    }} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
                      {grades.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Learning Area / Paper</label>
                    <select value={examSubject} onChange={(e) => setExamSubject(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
                      {(getSubjectsForGrade(examGrade).length > 0 ? getSubjectsForGrade(examGrade).map((d) => ({ id: d.code, name: d.name })) : subjects).map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Exam Date</label>
                    <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Start Time</label>
                    <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">End Time</label>
                    <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Exam Hall / Room</label>
                    <input type="text" value={venue} onChange={(e) => setVenue(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Lead Invigilator</label>
                    <select value={invigilatorId} onChange={(e) => setInvigilatorId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
                      {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                </div>
                <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Paper to Official Timetable</span>
                </button>
              </form>
            )}

            {/* OFFICIAL KNEC-FORMAT EXAMINATION TIMETABLE SHEET */}
            <div className={`${isExamOfficer ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white rounded-2xl border-2 border-slate-300 p-5 sm:p-6 space-y-5 shadow-2xs`}>
              {/* Action & Cohort Filter Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 no-print">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-600">Cohort Filter:</span>
                  <select
                    value={examFilterGrade}
                    onChange={(e) => setExamFilterGrade(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800"
                  >
                    <option value="ALL">All Candidate Grades ({baseExams.length} Papers)</option>
                    {grades.map((g) => (
                      <option key={g.id} value={g.name}>{g.name}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {canApproveExamTimetable && pendingApprovalCount > 0 && (
                    <button
                      type="button"
                      onClick={() => approveExamSchedule()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve &amp; Publish ({pendingApprovalCount})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Official Timetable</span>
                  </button>
                </div>
              </div>

              {/* Official School & KNEC Examination Masthead */}
              <div className="text-center border-b-2 border-slate-900 pb-4 space-y-1">
                <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-500">
                  REPUBLIC OF KENYA · MINISTRY OF EDUCATION · SCHOOL EXAMINATIONS COUNCIL
                </p>
                <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-slate-900">
                  {schoolProfile?.name || 'MWIVONA COMPREHENSIVE SCHOOL'}
                </h2>
                <p className="text-xs font-bold uppercase text-indigo-800">
                  OFFICIAL EXAMINATION TIMETABLE &amp; INVIGILATION ROSTER
                </p>
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-700 pt-1">
                  <span><strong>SERIES:</strong> {primarySeriesTitle.toUpperCase()}</span>
                  <span>|</span>
                  <span><strong>TERM:</strong> {termLabel.toUpperCase()}</span>
                  <span>|</span>
                  <span><strong>KNEC CODE:</strong> {schoolProfile?.knecCode || schoolProfile?.registrationCode || '37614209'}</span>
                  <span>|</span>
                  <span><strong>COHORT:</strong> {examFilterGrade === 'ALL' ? 'ALL GRADES' : examFilterGrade.toUpperCase()}</span>
                </div>
              </div>

              {groupedByDay.length === 0 ? (
                <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-5 text-center">
                  {isExamOfficer
                    ? 'No exam papers scheduled for this selection yet. Use the Schedule Exam Paper panel to add papers by date and session.'
                    : canApproveExamTimetable
                      ? 'No exam timetable drafts have been submitted by the Examinations Council yet.'
                      : 'No official exam timetable has been approved and published by the Head of Institution yet.'}
                </div>
              ) : (
                <div className="space-y-5">
                  {groupedByDay.map((dayGroup) => (
                    <div key={dayGroup.dateStr} className="border-2 border-slate-800 rounded-xl overflow-hidden">
                      {/* Day Banner */}
                      <div className="bg-slate-900 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-black tracking-wide">
                          DAY {dayGroup.dayNumber} — {dayGroup.dayHeading}
                        </span>
                        <span className="font-mono text-[11px] text-slate-300">
                          {dayGroup.papers.length} Scheduled Paper{dayGroup.papers.length > 1 ? 's' : ''}
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-100 text-slate-800 border-b-2 border-slate-800 font-extrabold uppercase text-[10px] tracking-wider">
                              <th className="py-2.5 px-3 border-r border-slate-300">Session &amp; Time</th>
                              <th className="py-2.5 px-3 border-r border-slate-300">Code &amp; Learning Area</th>
                              <th className="py-2.5 px-3 border-r border-slate-300">Duration</th>
                              <th className="py-2.5 px-3 border-r border-slate-300">Grade / Cohort</th>
                              <th className="py-2.5 px-3 border-r border-slate-300">Exam Room</th>
                              <th className="py-2.5 px-3 border-r border-slate-300">Invigilator</th>
                              <th className="py-2.5 px-3">Status</th>
                              {(isExamOfficer || canApproveExamTimetable) && (
                                <th className="py-2.5 px-3 text-right no-print">Action</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-300">
                            {dayGroup.papers.map((ex, pIdx) => {
                              const isApproved = ex.approvalStatus === 'approved';
                              const matchedSubj = getSubjectsForGrade(ex.grade).find(
                                (s) => s.name.toLowerCase() === ex.subjectName.toLowerCase()
                              );
                              const paperCode = matchedSubj?.code || `CBC-${String(pIdx + 1).padStart(2, '0')}`;
                              const durationStr = computeDurationLabel(ex.startTime, ex.endTime);
                              const sessionLabel = classifyExamSession(ex.startTime);
                              return (
                                <tr key={ex.id} className="hover:bg-slate-50/80">
                                  <td className="py-2.5 px-3 border-r border-slate-200 align-top">
                                    <span className="block text-[9px] font-extrabold text-indigo-700 uppercase">
                                      {sessionLabel}
                                    </span>
                                    <span className="font-mono font-bold text-slate-900">
                                      {ex.startTime} – {ex.endTime}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 border-r border-slate-200 align-top">
                                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300 mr-1.5">
                                      {paperCode}
                                    </span>
                                    <span className="font-extrabold text-slate-900">{ex.subjectName}</span>
                                  </td>
                                  <td className="py-2.5 px-3 border-r border-slate-200 font-mono font-semibold text-slate-700 align-top">
                                    {durationStr}
                                  </td>
                                  <td className="py-2.5 px-3 border-r border-slate-200 font-bold text-slate-800 align-top">
                                    {ex.grade}
                                  </td>
                                  <td className="py-2.5 px-3 border-r border-slate-200 text-slate-700 align-top">
                                    {ex.venue}
                                  </td>
                                  <td className="py-2.5 px-3 border-r border-slate-200 font-bold text-emerald-800 align-top">
                                    {ex.invigilatorName}
                                  </td>
                                  <td className="py-2.5 px-3 align-top">
                                    {isApproved ? (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-300">
                                        Approved{ex.approvedBy ? ` · ${ex.approvedBy}` : ''}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300">
                                        Draft · Awaiting HOI Sign-Off
                                      </span>
                                    )}
                                  </td>
                                  {(isExamOfficer || canApproveExamTimetable) && (
                                    <td className="py-2.5 px-3 text-right align-top no-print">
                                      <div className="inline-flex items-center gap-1">
                                        {canApproveExamTimetable && !isApproved && (
                                          <button
                                            type="button"
                                            onClick={() => approveExamSchedule(ex.id)}
                                            className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                                          >
                                            Approve
                                          </button>
                                        )}
                                        {isExamOfficer && (
                                          <button
                                            type="button"
                                            onClick={() => deleteExamSchedule(ex.id)}
                                            className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                            title="Remove paper"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Official Break / Tea & Lunch Notice Bar */}
                      <div className="bg-slate-50 px-4 py-1.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-600">
                        <span>MORNING BREAK: 10:00 – 10:30 HRS</span>
                        <span>LUNCH BREAK: 12:30 – 14:00 HRS</span>
                        <span>CANDIDATES SEATED 15 MINS BEFORE START</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Official Instructions to Candidates & Invigilators */}
              <div className="bg-slate-50 rounded-xl border border-slate-300 p-3.5 text-[11px] text-slate-700 space-y-1">
                <p className="font-extrabold uppercase text-slate-900 text-[10px] tracking-wider">
                  INSTRUCTIONS TO CANDIDATES &amp; INVIGILATORS:
                </p>
                <ol className="list-decimal list-inside space-y-0.5 text-[11px]">
                  <li>All candidates must be seated in the designated examination room <strong>15 minutes</strong> before the scheduled start time.</li>
                  <li>Invigilators must collect sealed question papers from the Examinations Council office <strong>20 minutes</strong> prior to each session and return scripts immediately after the paper.</li>
                  <li>No unauthorized notes, mobile phones, or programmable calculators are permitted inside the examination venue.</li>
                </ol>
              </div>

              {/* Official Institutional Sign-Off Footer */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t-2 border-slate-900 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Compiled &amp; Verified By (Examinations Council):
                  </span>
                  <span className="font-extrabold text-slate-900 block mt-1">
                    {visibleExams[0]?.createdBy || (isExamOfficer ? currentUser?.name : 'Examinations Council Officer')}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    Sign &amp; Date: _______________________
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Approved &amp; Ratified By (Head of Institution):
                  </span>
                  <span className="font-extrabold text-slate-900 block mt-1 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{visibleExams.find((e) => e.approvedBy)?.approvedBy || schoolProfile?.principalName || 'Head of Institution'}</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    Official School Stamp &amp; Date: _____________
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 4: MARK-EDIT AUDIT TRAIL (EXAM DEPARTMENT ONLY) */}
      {subTab === 'audit' && isExamOfficer && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Immutable Mark-Edit Audit Trail</h2>
            <p className="text-xs text-slate-500">Every post-entry score adjustment is logged with previous mark, new mark, editor name, role, and timestamp.</p>
          </div>
          {markEditLogs.length === 0 ? (
            <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-4">
              No mark modifications have been recorded yet. Whenever a teacher or Exam Council officer edits an existing score, the change appears here automatically.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2 px-3">Timestamp</th>
                    <th className="py-2 px-3">Learner &amp; Grade</th>
                    <th className="py-2 px-3">Subject &amp; Component</th>
                    <th className="py-2 px-3">Change</th>
                    <th className="py-2 px-3">Edited By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {markEditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{new Date(log.editedAt).toLocaleString()}</td>
                      <td className="py-2 px-3 font-bold text-slate-900">{log.learnerName} <span className="font-normal text-slate-500">({log.grade})</span></td>
                      <td className="py-2 px-3">{log.subjectName} · <span className="font-semibold">{log.fieldEdited}</span></td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold line-through mr-1.5">{log.previousValue}</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">{log.newValue}</span>
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-700">{log.editedBy} ({log.editedByRole})</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
