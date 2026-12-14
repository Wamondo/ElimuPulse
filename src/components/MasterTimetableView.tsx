import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { ref, onValue, set } from 'firebase/database';
import { db } from '../services/firebase';
import { DayOfWeek } from '../types';
import { getSubjectsForGrade } from '../services/gradingService';
import { Calendar, AlertTriangle, UserCheck, Plus, Trash2, CheckCircle2, Clock } from 'lucide-react';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export interface LessonPeriodDef {
  num: number;
  time: string;
  blockLabel?: string;
}

const PRIMARY_LESSONS_STANDARD: LessonPeriodDef[] = [
  { num: 1, time: '08:20 - 08:55' },
  { num: 2, time: '08:55 - 09:30' },
  { num: 3, time: '09:45 - 10:20' },
  { num: 4, time: '10:20 - 10:55' },
  { num: 5, time: '11:25 - 12:00' },
  { num: 6, time: '12:00 - 12:35' },
  { num: 7, time: '14:00 - 14:35' },
  { num: 8, time: '14:35 - 15:10' },
];

const PRIMARY_PREP_LESSON: LessonPeriodDef = {
  num: 9,
  time: '15:15 - 15:50 (Prep)',
};

// Junior School (Grades 7-9) Official Bell Schedule:
// L1-L2 (08:20-09:40) -> 10m Break (09:40-09:50) -> L3-L4 (09:50-11:10) -> 20m Tea Break (11:10-11:30)
// -> L5-L6 (11:30-12:50) -> Lunch (12:50-13:30) + Prep (13:30-14:00) -> L7-L8 (14:00-15:20)
// -> 15:20-16:00 Clubs/Counseling/School Slot (or Games at 15:20) -> 16:00+ Games
const JUNIOR_LESSONS_BASE: LessonPeriodDef[] = [
  { num: 1, time: '08:20 - 09:00', blockLabel: 'Block 1 (80m)' },
  { num: 2, time: '09:00 - 09:40', blockLabel: 'Block 1 (80m)' },
  { num: 3, time: '09:50 - 10:30', blockLabel: 'Block 2 (80m)' },
  { num: 4, time: '10:30 - 11:10', blockLabel: 'Block 2 (80m)' },
  { num: 5, time: '11:30 - 12:10', blockLabel: 'Block 3 (80m)' },
  { num: 6, time: '12:10 - 12:50', blockLabel: 'Block 3 (80m)' },
  { num: 7, time: '14:00 - 14:40', blockLabel: 'Block 4 (80m)' },
  { num: 8, time: '14:40 - 15:20', blockLabel: 'Block 4 (80m)' },
];

const JUNIOR_CLUBS_SLOT: LessonPeriodDef = {
  num: 9,
  time: '15:20 - 16:00',
  blockLabel: 'Period 9',
};

function getMorningPrepTime(dayName: DayOfWeek): string {
  return dayName === 'Monday' || dayName === 'Friday' ? '07:00 - 07:40' : '07:00 - 08:00';
}

function isJuniorGrade(gradeName: string): boolean {
  return /grade\s*(7|8|9)|jss|junior/i.test(gradeName || '');
}

export const MasterTimetableView: React.FC<{ initialMode?: 'master' | 'personal' }> = ({ initialMode = 'master' }) => {
  const [viewMode, setViewMode] = useState<'master' | 'personal'>(initialMode);
  useEffect(() => { setViewMode(initialMode); }, [initialMode]);
  const {
    currentUser,
    grades,
    subjects,
    teachers,
    timetableSlots,
    saveTimetableSlot,
    deleteTimetableSlot,
    substituteLogs,
    saveSubstituteLog,
  } = useApp();

  const isStrictClassTeacher = Boolean(
    currentUser?.role === 'teacher' &&
    currentUser?.teacherType === 'class_teacher' &&
    currentUser?.teacherGrade &&
    !currentUser?.isOwner &&
    !currentUser?.adminDesignation
  );

  const visibleGrades = useMemo(() => {
    if (isStrictClassTeacher && currentUser?.teacherGrade) {
      const matched = grades.filter(
        (g) => g.name.trim().toLowerCase() === currentUser.teacherGrade!.trim().toLowerCase()
      );
      return matched.length > 0
        ? matched
        : [{ id: 'represented-class', name: currentUser.teacherGrade, stream: '', classTeacherId: '', classTeacherName: '' }];
    }
    return grades;
  }, [grades, isStrictClassTeacher, currentUser]);

  const defaultGrade = useMemo(() => {
    if (currentUser?.role === 'teacher' && currentUser?.teacherGrade) {
      return currentUser.teacherGrade;
    }
    return visibleGrades[0]?.name || 'Grade 7A';
  }, [currentUser, visibleGrades]);

  const [selectedGrade, setSelectedGrade] = useState<string>(defaultGrade);
  const [masterBoardMode, setMasterBoardMode] = useState<'all_teachers' | 'all_classes' | 'single_grade'>('all_teachers');
  const [masterDay, setMasterDay] = useState<DayOfWeek>('Monday');
  const [includePrimaryPrep, setIncludePrimaryPrep] = useState<boolean>(false);
  const [slot9Type, setSlot9Type] = useState<'lesson' | 'activity' | 'disabled'>('lesson');
  const [slot9Title, setSlot9Title] = useState<string>('Period 9');
  const [slot9ByDay, setSlot9ByDay] = useState<Record<string, { type: 'lesson' | 'activity' | 'disabled'; title: string }>>({
    Monday: { type: 'lesson', title: 'Lesson 9' },
    Tuesday: { type: 'activity', title: 'Clubs & Societies' },
    Wednesday: { type: 'lesson', title: 'Lesson 9' },
    Thursday: { type: 'activity', title: 'Guidance & Counseling / PPI' },
    Friday: { type: 'activity', title: 'Games & Co-Curricular' },
  });
  const [slot9ScheduleMode, setSlot9ScheduleMode] = useState<'uniform' | 'per_day'>('uniform');
  const [slot9SavedNotice, setSlot9SavedNotice] = useState<boolean>(false);

  const canConfigureSlot9 = Boolean(
    !isStrictClassTeacher && (
      currentUser?.isOwner ||
      currentUser?.role === 'admin' ||
      ['deputy_hoi', 'senior_teacher'].includes(currentUser?.adminDesignation || '') ||
      /deputy|dhoi|head\s*of\s*institution|hoi|senior\s*teacher/i.test(
        `${currentUser?.department || ''} ${currentUser?.adminDesignation || ''} ${currentUser?.role || ''}`
      )
    )
  );

  const activeSchoolId = (currentUser as any)?.schoolId || 'mwivona-comprehensive';

  useEffect(() => {
    try {
      const cfgRef = ref(db, `schools/${activeSchoolId}/timetableConfig/slot9`);
      const unsub = onValue(cfgRef, (snap) => {
        const val = snap.val();
        if (val) {
          if (val.scheduleMode) setSlot9ScheduleMode(val.scheduleMode);
          if (val.type) setSlot9Type(val.type);
          if (val.title) setSlot9Title(val.title);
          if (val.byDay) setSlot9ByDay((prev) => ({ ...prev, ...val.byDay }));
        }
      });
      return () => unsub();
    } catch (_) {}
  }, [activeSchoolId]);

  const handleSaveSlot9Config = async () => {
    try {
      await set(ref(db, `schools/${activeSchoolId}/timetableConfig/slot9`), {
        scheduleMode: slot9ScheduleMode,
        type: slot9Type,
        title: slot9Title.trim() || (slot9Type === 'lesson' ? 'Lesson 9' : 'School Activity'),
        byDay: slot9ByDay,
        updatedBy: currentUser?.name || 'DHOI / HOI',
        updatedAt: Date.now(),
      });
      setSlot9SavedNotice(true);
      setTimeout(() => setSlot9SavedNotice(false), 3000);
    } catch (err) {
      console.error('Failed saving Slot 9 config:', err);
    }
  };

    const getSlot9MetaForDay = (targetDay: DayOfWeek) => {
    if (slot9ScheduleMode === 'per_day') {
      const entry = slot9ByDay[targetDay] || { type: 'lesson', title: 'Lesson 9' };
      return entry;
    }
    return { type: slot9Type, title: slot9Title || (slot9Type === 'lesson' ? 'Lesson 9' : 'School Activity') };
  };

  // Teacher Morning Prep & Evening Prep self-booking state
  const [myPrepSession, setMyPrepSession] = useState<'morning' | 'evening'>('evening');
  const [myP9Day, setMyP9Day] = useState<DayOfWeek>('Monday');
  const [myP9Grade, setMyP9Grade] = useState<string>(visibleGrades[0]?.name || 'Grade 7');
  const [myP9Subject, setMyP9Subject] = useState<string>('');
  const [myP9Error, setMyP9Error] = useState<string | null>(null);
  const [myP9Success, setMyP9Success] = useState<string | null>(null);

  const myP9Subjects = useMemo(() => {
    const defs = getSubjectsForGrade(myP9Grade);
    if (defs && defs.length > 0) return defs.map((d) => ({ id: d.code, name: d.name }));
    return subjects;
  }, [myP9Grade, subjects]);

  useEffect(() => {
    if (myP9Subjects.length > 0 && !myP9Subjects.some((s) => s.name === myP9Subject)) {
      setMyP9Subject(myP9Subjects[0].name);
    }
  }, [myP9Grade, myP9Subjects, myP9Subject]);

  // Determine all grades a given teacher teaches (from regular lessons L1-L8, teacher profile, or class teacher assignment)
  const getTeacherAssignedGrades = (tId: string, tName: string): Set<string> => {
    const result = new Set<string>();
    const normName = (tName || '').trim().toLowerCase();
    timetableSlots.forEach((s) => {
      if (
        s.lessonNumber >= 1 &&
        s.lessonNumber <= 8 &&
        ((tId && s.teacherId === tId) || (normName && (s.teacherName || '').trim().toLowerCase() === normName))
      ) {
        result.add(s.grade.trim().toLowerCase());
      }
    });
    const tObj = teachers.find(
      (t) => t.id === tId || (normName && (t.name || '').trim().toLowerCase() === normName)
    );
    if (tObj) {
      if ((tObj as any).assignedGrade) result.add(String((tObj as any).assignedGrade).trim().toLowerCase());
      if ((tObj as any).teacherGrade) result.add(String((tObj as any).teacherGrade).trim().toLowerCase());
      if (Array.isArray((tObj as any).assignedGrades)) {
        (tObj as any).assignedGrades.forEach((g: string) => result.add(String(g).trim().toLowerCase()));
      }
      if (Array.isArray((tObj as any).subjectsTaught)) {
        (tObj as any).subjectsTaught.forEach((st: any) => {
          if (st?.grade) result.add(String(st.grade).trim().toLowerCase());
        });
      }
    }
    grades.forEach((g) => {
      if (
        (tId && g.classTeacherId === tId) ||
        (normName && (g.classTeacherName || '').trim().toLowerCase() === normName)
      ) {
        result.add(g.name.trim().toLowerCase());
      }
    });
    return result;
  };

  // Check if another teacher who teaches any of this teacher's classes already booked Morning (0) or Evening (9) Prep
  const findActiveClassPrepForTeacher = (
    tId: string,
    tName: string,
    targetDay: DayOfWeek,
    targetLessonNum: 0 | 9
  ) => {
    const taughtGrades = getTeacherAssignedGrades(tId, tName);
    if (taughtGrades.size === 0) return null;
    const normName = (tName || '').trim().toLowerCase();
    return (
      timetableSlots.find(
        (s) =>
          s.day === targetDay &&
          s.lessonNumber === targetLessonNum &&
          taughtGrades.has(s.grade.trim().toLowerCase()) &&
          !(tId && s.teacherId === tId) &&
          !(normName && (s.teacherName || '').trim().toLowerCase() === normName)
      ) || null
    );
  };

  const handleBookMyPrep = (e: React.FormEvent) => {
    e.preventDefault();
    setMyP9Error(null);
    setMyP9Success(null);

    const targetLessonNum: 0 | 9 = myPrepSession === 'morning' ? 0 : 9;
    const sessionLabel =
      myPrepSession === 'morning'
        ? `Morning Prep (${getMorningPrepTime(myP9Day)})`
        : 'Evening Prep (15:20–16:00)';

    if (targetLessonNum === 9 && slot9ScheduleMode === 'uniform' && slot9Type === 'disabled') {
      setMyP9Error('Evening Prep (15:20 - 16:00) is currently closed by DHOI / HOI.');
      return;
    }

    const activeTeacherId = myTeacherProfile?.id || currentUser?.id || '';
    const activeTeacherName = myTeacherProfile?.name || currentUser?.name || 'Teacher';

    if (!activeTeacherId || !myP9Grade || !myP9Subject) {
      setMyP9Error('Please select a grade and learning area.');
      return;
    }

    const classClash = timetableSlots.find(
      (s) =>
        s.day === myP9Day &&
        s.lessonNumber === targetLessonNum &&
        s.grade.toLowerCase() === myP9Grade.toLowerCase()
    );
    if (classClash) {
      setMyP9Error(
        `${myP9Grade} already has an Active Session (${classClash.subjectName}) booked during ${sessionLabel} on ${myP9Day} by ${classClash.teacherName}.`
      );
      return;
    }

    const teacherClash = timetableSlots.find(
      (s) =>
        s.day === myP9Day &&
        s.lessonNumber === targetLessonNum &&
        (s.teacherId === activeTeacherId || (s.teacherName || '').trim().toLowerCase() === activeTeacherName.trim().toLowerCase())
    );
    if (teacherClash) {
      setMyP9Error(`You already booked ${teacherClash.grade} (${teacherClash.subjectName}) during ${sessionLabel} on ${myP9Day}.`);
      return;
    }

    saveTimetableSlot({
      grade: myP9Grade,
      day: myP9Day,
      lessonNumber: targetLessonNum,
      timeRange: myPrepSession === 'morning' ? getMorningPrepTime(myP9Day) : '15:20 - 16:00',
      subjectName: myP9Subject,
      teacherId: activeTeacherId,
      teacherName: activeTeacherName,
      room: myPrepSession === 'morning' ? 'Morning Prep' : 'Evening Prep',
    });

    setMyP9Success(
      `Booked ${myP9Subject} for ${myP9Grade} on ${myP9Day} (${sessionLabel}). Every other teacher of ${myP9Grade} now sees "Active Session".`
    );
    setTimeout(() => setMyP9Success(null), 4000);
  };
  const [isDoubleLesson, setIsDoubleLesson] = useState<boolean>(false);
  const [day, setDay] = useState<DayOfWeek>('Monday');
  const [lessonNumber, setLessonNumber] = useState<number>(1);
  const [subjectName, setSubjectName] = useState<string>('');
  const [teacherId, setTeacherId] = useState<string>(teachers[0]?.id || '');
  const [room, setRoom] = useState<string>('');
  const [clashWarning, setClashWarning] = useState<string | null>(null);

  // Substitute assignment state
  const [subDate, setSubDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [subSlotId, setSubSlotId] = useState<string>('');
  const [subTeacherId, setSubTeacherId] = useState<string>(teachers[1]?.id || teachers[0]?.id || '');
  const [subReason, setSubReason] = useState<string>('Official TSC / MoE Duty');

  const isJunior = useMemo(() => isJuniorGrade(selectedGrade), [selectedGrade]);
  const myTeacherProfile = useMemo(() => {
    return teachers.find(
      (t) =>
        t.id === currentUser?.id ||
        currentUser?.id === `session-teacher-${t.id}` ||
        (t.email && currentUser?.email && t.email.trim().toLowerCase() === currentUser.email.trim().toLowerCase()) ||
        (t.phone && currentUser?.phone && t.phone.replace(/\D/g, '').slice(-9) === currentUser.phone.replace(/\D/g, '').slice(-9)) ||
        (t.name || '').trim().toLowerCase() === (currentUser?.name || '').trim().toLowerCase()
    );
  }, [teachers, currentUser]);

  const myTaughtSlots = useMemo(() => {
    const targetName = (myTeacherProfile?.name || currentUser?.name || '').trim().toLowerCase();
    return timetableSlots.filter(
      (s) =>
        (myTeacherProfile && s.teacherId === myTeacherProfile.id) ||
        (currentUser?.id && s.teacherId === currentUser.id) ||
        (targetName && (s.teacherName || '').trim().toLowerCase() === targetName)
    );
  }, [timetableSlots, myTeacherProfile, currentUser]);

  // Wing-specific lesson periods & bell schedule (Slot 9 configurable by DHOI / HOI)
  const activeLessons = useMemo<LessonPeriodDef[]>(() => {
    if (isJunior) {
      if (slot9ScheduleMode === 'uniform' && slot9Type === 'disabled') {
        return JUNIOR_LESSONS_BASE;
      }
      const label =
        slot9ScheduleMode === 'per_day'
          ? 'Configurable (L9 / Activity)'
          : slot9Type === 'lesson'
          ? slot9Title || 'Lesson 9'
          : slot9Title || 'School Activity';
      return [
        ...JUNIOR_LESSONS_BASE,
        { num: 9, time: '15:20 - 16:00', blockLabel: label },
      ];
    }
    return includePrimaryPrep ? [...PRIMARY_LESSONS_STANDARD, PRIMARY_PREP_LESSON] : PRIMARY_LESSONS_STANDARD;
  }, [isJunior, slot9ScheduleMode, slot9Type, slot9Title, includePrimaryPrep]);

  // Wing- & Grade-filtered learning areas (e.g., Grade 1 shows ONLY Lower Primary learning areas)
  const wingSubjects = useMemo(() => {
    const gradeDefs = getSubjectsForGrade(selectedGrade);
    if (gradeDefs && gradeDefs.length > 0) {
      return gradeDefs.map((d) => ({ id: d.code, name: d.name }));
    }
    const filteredStore = subjects.filter((s) =>
      isJunior ? /grade\s*(7|8|9)|jss|junior/i.test(s.gradeLevel || '') : !/grade\s*(7|8|9)|jss|junior/i.test(s.gradeLevel || '')
    );
    return filteredStore.length > 0 ? filteredStore : subjects;
  }, [selectedGrade, subjects, isJunior]);

  // Keep selected learning area & valid lesson period synced whenever grade or schedule mode changes
  useEffect(() => {
    if (wingSubjects.length > 0 && !wingSubjects.some((s) => s.name === subjectName)) {
      setSubjectName(wingSubjects[0].name);
    }
    if (!activeLessons.some((l) => l.num === lessonNumber)) {
      setLessonNumber(1);
    }
    if (!isJunior || lessonNumber > 8) {
      setIsDoubleLesson(false);
    }
  }, [selectedGrade, wingSubjects, activeLessons, isJunior, subjectName, lessonNumber]);

  const teacherLoads = useMemo(() => {
    const map: Record<string, { teacherId: string; name: string; count: number }> = {};
    teachers.forEach((t) => {
      map[t.id] = { teacherId: t.id, name: t.name, count: 0 };
    });
    timetableSlots.forEach((slot) => {
      if (!map[slot.teacherId]) {
        map[slot.teacherId] = { teacherId: slot.teacherId, name: slot.teacherName, count: 0 };
      }
      map[slot.teacherId].count += 1;
    });
    return Object.values(map).sort((a, b) => b.count - a.count);
  }, [teachers, timetableSlots]);

  const avgTeacherLoad = useMemo(() => {
    if (teacherLoads.length === 0) return 0;
    const total = teacherLoads.reduce((s, t) => s + t.count, 0);
    return Number((total / teacherLoads.length).toFixed(1));
  }, [teacherLoads]);

  const coveragePct = useMemo(() => {
    const totalPossible = Math.max(1, grades.length * DAYS.length * activeLessons.length);
    return Math.min(100, Math.round((timetableSlots.length / totalPossible) * 100));
  }, [grades.length, timetableSlots.length, activeLessons.length]);

  const handleAssignSlot = (e: React.FormEvent) => {
    e.preventDefault();
    setClashWarning(null);
    const teacherObj = teachers.find((t) => t.id === teacherId);
    const tName = teacherObj?.name || 'Assigned Teacher';

    const targetLessonNums: number[] = [lessonNumber];
    if (isJunior && isDoubleLesson && lessonNumber <= 8) {
      const pairedNum = lessonNumber % 2 === 1 ? lessonNumber + 1 : lessonNumber - 1;
      if (activeLessons.some((l) => l.num === pairedNum)) {
        targetLessonNums.push(pairedNum);
      }
    }

    for (const lNum of targetLessonNums) {
      const teacherClash = timetableSlots.find(
        (s) =>
          s.day === day &&
          s.lessonNumber === lNum &&
          s.teacherId === teacherId &&
          s.grade.toLowerCase() !== selectedGrade.toLowerCase()
      );
      if (teacherClash) {
        setClashWarning(
          `Clash Blocked: ${tName} is already teaching ${teacherClash.subjectName} in ${teacherClash.grade} on ${day} Lesson ${lNum}.`
        );
        return;
      }
    }

    targetLessonNums.forEach((lNum) => {
      const lessonMeta = activeLessons.find((l) => l.num === lNum);
      saveTimetableSlot({
        grade: selectedGrade,
        day,
        lessonNumber: lNum,
        timeRange: lessonMeta?.time || `Lesson ${lNum}`,
        subjectName: subjectName || wingSubjects[0]?.name || 'Learning Area',
        teacherId: teacherObj?.id || teacherId,
        teacherName: tName,
        room: room.trim() || selectedGrade,
      });
    });
  };

  const handleAssignSubstitute = (e: React.FormEvent) => {
    e.preventDefault();
    const slot = timetableSlots.find((s) => s.id === subSlotId);
    const subTeacher = teachers.find((t) => t.id === subTeacherId);
    if (!slot || !subTeacher) return;

    saveSubstituteLog({
      date: subDate,
      grade: slot.grade,
      lessonNumber: slot.lessonNumber,
      subjectName: slot.subjectName,
      absentTeacherName: slot.teacherName,
      substituteTeacherId: subTeacher.id,
      substituteTeacherName: subTeacher.name,
      reason: subReason.trim() || 'Teacher Away',
      assignedBy: currentUser?.name || 'Deputy HOI',
    });
    setSubSlotId('');
  };

  const gradeSlots = useMemo(
    () => timetableSlots.filter((s) => s.grade.toLowerCase() === selectedGrade.toLowerCase()),
    [timetableSlots, selectedGrade]
  );

  const canSwitchMasterAndPersonal = Boolean(
    currentUser?.isOwner ||
    currentUser?.role === 'admin' ||
    ['hoi', 'deputy_hoi', 'senior_teacher', 'owner'].includes(
      String(currentUser?.ownerDesignation || currentUser?.adminDesignation || currentUser?.teacherType || '').toLowerCase()
    )
  );
  const modeToggleBar = canSwitchMasterAndPersonal ? (
    <div className="bg-white rounded-xl border border-slate-200 p-2 flex items-center gap-2 w-fit shadow-2xs">
      <button
        type="button"
        onClick={() => setViewMode('master')}
        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${viewMode === 'master' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
      >
        Master Timetable &amp; Relief
      </button>
      <button
        type="button"
        onClick={() => setViewMode('personal')}
        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${viewMode === 'personal' ? 'bg-violet-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
      >
        My Teaching Timetable
      </button>
    </div>
  ) : null;

  if (viewMode === 'personal') {
    const taughtGrades = Array.from(new Set(myTaughtSlots.filter((s) => s.lessonNumber >= 1 && s.lessonNumber <= 8).map((s) => s.grade)));
    return (
      <div className="space-y-5">
        {modeToggleBar}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-violet-600" />
                <span>My Teaching Timetable ({currentUser?.name || 'Teacher'})</span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Morning Prep: <strong>07:00–07:40 (Mon &amp; Fri)</strong> · <strong>07:00–08:00 (Tue–Thu)</strong> · Assigned classes{taughtGrades.length > 0 ? ` (${taughtGrades.join(', ')})` : ''}.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-xs font-extrabold text-violet-900">
                Weekly Load: {myTaughtSlots.filter((s) => s.lessonNumber >= 1 && s.lessonNumber <= 8).length} Lessons
              </span>
            </div>
          </div>

          {/* Teacher Morning Prep & Evening Prep Booking Form */}
          <form onSubmit={handleBookMyPrep} className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <h3 className="text-xs font-extrabold text-slate-900">
                  Book Morning Prep or Evening Prep Session
                </h3>
                <p className="text-[11px] text-slate-600">
                  Book <strong>Morning Prep</strong> (07:00–07:40 Mon/Fri; 07:00–08:00 Tue–Thu) or <strong>Evening Prep</strong> (15:20–16:00). Every other teacher of that class automatically sees <strong>Active Session</strong>; unbooked teachers show <strong>Free</strong>.
                </p>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 self-start sm:self-auto">
                Prep Session Booking
              </span>
            </div>

            {myP9Error && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 font-medium">
                {myP9Error}
              </div>
            )}
            {myP9Success && (
              <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 font-semibold">
                {myP9Success}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Prep Session</label>
                <select
                  value={myPrepSession}
                  onChange={(e) => setMyPrepSession(e.target.value as 'morning' | 'evening')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="morning">Morning Prep (07:00)</option>
                  <option value="evening">Evening Prep (15:20)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Day</label>
                <select
                  value={myP9Day}
                  onChange={(e) => setMyP9Day(e.target.value as DayOfWeek)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                >
                  {DAYS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Grade / Class</label>
                <select
                  value={myP9Grade}
                  onChange={(e) => setMyP9Grade(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                >
                  {grades.map((g) => (
                    <option key={g.id} value={g.name}>{g.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Learning Area</label>
                <select
                  value={myP9Subject}
                  onChange={(e) => setMyP9Subject(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                >
                  {myP9Subjects.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                + Book Prep Session
              </button>
            </div>
          </form>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="p-2.5 text-left font-bold">Period / Time</th>
                  {DAYS.map((d) => (
                    <th key={d} className="p-2.5 text-left font-bold min-w-[145px]">
                      <div>{d}</div>
                      <div className="text-[10px] font-normal text-teal-300">Prep: {getMorningPrepTime(d)}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-200 bg-teal-50/40">
                  <td className="p-2.5 font-mono font-bold text-teal-900 whitespace-nowrap">
                    <div>Morning Prep</div>
                    <div className="text-[10px] font-normal text-teal-700">Mon/Fri 07:00–07:40 · Tue–Thu 07:00–08:00</div>
                  </td>
                  {DAYS.map((d) => {
                    const myMorn = myTaughtSlots.find((s) => s.day === d && s.lessonNumber === 0);
                    const coTeacherMorn = !myMorn
                      ? findActiveClassPrepForTeacher(myTeacherProfile?.id || currentUser?.id || '', myTeacherProfile?.name || currentUser?.name || '', d, 0)
                      : null;
                    return (
                      <td key={d} className="p-2 align-top">
                        {myMorn ? (
                          <div className="rounded-lg bg-teal-100 border border-teal-300 p-2 text-teal-950">
                            <div className="font-extrabold text-[11px]">Morning Prep · {myMorn.subjectName}</div>
                            <div className="text-[10px] font-bold text-indigo-700">{myMorn.grade} ({getMorningPrepTime(d)})</div>
                            <button
                              type="button"
                              onClick={() => deleteTimetableSlot(myMorn.id)}
                              className="mt-1 text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" /> Cancel Booking
                            </button>
                          </div>
                        ) : coTeacherMorn ? (
                          <div className="rounded-lg bg-amber-50 border border-amber-300 p-2 text-amber-950">
                            <div className="font-extrabold text-[11px]">Active Session</div>
                            <div className="text-[10px] text-amber-800">{coTeacherMorn.grade} · {coTeacherMorn.subjectName} ({coTeacherMorn.teacherName})</div>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-700">Free</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
                {[...JUNIOR_LESSONS_BASE, { num: 9, time: '15:20 - 16:00', blockLabel: 'Evening Prep / Activity' }]
                  .filter((p) => !(p.num === 9 && slot9ScheduleMode === 'uniform' && slot9Type === 'disabled'))
                  .map((period) => (
                    <tr key={period.num} className="border-b border-slate-100 hover:bg-slate-50/70">
                      <td className="p-2.5 font-mono font-bold text-slate-700 whitespace-nowrap">
                        <div>{period.num === 9 ? 'Evening Prep (15:20)' : `Lesson ${period.num}`}</div>
                        <div className="text-[10px] font-normal text-slate-500">{period.time}</div>
                      </td>
                      {DAYS.map((d) => {
                        const cellSlots = myTaughtSlots.filter((s) => s.day === d && s.lessonNumber === period.num);
                        const coTeacherEve =
                          period.num === 9 && cellSlots.length === 0
                            ? findActiveClassPrepForTeacher(myTeacherProfile?.id || currentUser?.id || '', myTeacherProfile?.name || currentUser?.name || '', d, 9)
                            : null;
                        const fallback9 = period.num === 9 ? getSlot9MetaForDay(d) : null;
                        return (
                          <td key={d} className="p-2 align-top">
                            {cellSlots.length > 0 ? (
                              cellSlots.map((slot) => (
                                <div key={slot.id} className={`rounded-lg border p-2 mb-1 ${slot.lessonNumber === 9 ? 'bg-amber-50 border-amber-300' : 'bg-violet-50 border-violet-200'}`}>
                                  <div className="font-extrabold text-slate-950">
                                    {slot.lessonNumber === 9 ? `Prep · ${slot.subjectName}` : slot.subjectName}
                                  </div>
                                  <div className="text-[11px] font-bold text-indigo-700">{slot.grade}</div>
                                  {slot.lessonNumber === 9 && (
                                    <button
                                      type="button"
                                      onClick={() => deleteTimetableSlot(slot.id)}
                                      className="mt-1 text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <Trash2 className="w-2.5 h-2.5" /> Cancel Booking
                                    </button>
                                  )}
                                </div>
                              ))
                            ) : coTeacherEve ? (
                              <div className="rounded-lg bg-amber-50 border border-amber-300 p-2">
                                <div className="text-[11px] font-extrabold text-amber-950">Active Session</div>
                                <div className="text-[10px] text-amber-800">{coTeacherEve.grade} · {coTeacherEve.subjectName} ({coTeacherEve.teacherName})</div>
                              </div>
                            ) : period.num === 9 && fallback9 && fallback9.type === 'activity' ? (
                              <div className="rounded-lg bg-purple-50 border border-purple-200 p-2">
                                <div className="text-[10px] font-bold uppercase text-purple-700">DHOI Activity</div>
                                <div className="text-[11px] font-extrabold text-purple-950">{fallback9.title}</div>
                              </div>
                            ) : (
                              <span className="text-[11px] font-semibold text-emerald-700">Free</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-600" />
              <span>Conflict-Free Master Timetable &amp; TSC Workload Tracker</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Morning Prep: 07:00–07:40 (Mon &amp; Fri) · 07:00–08:00 (Tue–Thu) · Lessons start 08:20 · 15:20–16:00 Teacher Prep / DHOI Activity.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isJunior ? (
              <span className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800">
                15:20–16:00: {slot9ScheduleMode === 'per_day' ? 'Custom Daily Schedule' : slot9Type === 'disabled' ? 'Released (No L9)' : slot9Title}
              </span>
            ) : (
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePrimaryPrep}
                  onChange={(e) => setIncludePrimaryPrep(e.target.checked)}
                  className="rounded text-indigo-600"
                />
                <span>Include Prep (3:15–3:50 PM)</span>
              </label>
            )}
            {isStrictClassTeacher ? (
              <span className="rounded-xl border border-emerald-300 px-3.5 py-2 text-xs font-extrabold bg-emerald-50 text-emerald-900">
                Represented Class: {selectedGrade}
              </span>
            ) : (
              <select
                value={selectedGrade}
                onChange={(e) => setSelectedGrade(e.target.value)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold bg-indigo-50 text-indigo-900"
              >
                {visibleGrades.map((g) => (
                  <option key={g.id} value={g.name}>{g.name}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Official Bell & Breaks Strip for Junior School */}
        {isJunior && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] bg-indigo-50/70 border border-indigo-200 rounded-xl px-3.5 py-2 text-indigo-950">
            <span className="font-extrabold">JSS Bell &amp; Breaks:</span>
            <span className="px-2 py-0.5 rounded bg-white border border-indigo-200">L1–L2: 08:20–09:40</span>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">Break: 09:40–09:50 (10m)</span>
            <span className="px-2 py-0.5 rounded bg-white border border-indigo-200">L3–L4: 09:50–11:10</span>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">Tea: 11:10–11:30 (20m)</span>
            <span className="px-2 py-0.5 rounded bg-white border border-indigo-200">L5–L6: 11:30–12:50</span>
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold">Lunch: 12:50–13:30</span>
            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-semibold">Prep: 13:30–14:00</span>
            <span className="px-2 py-0.5 rounded bg-white border border-indigo-200">L7–L8: 14:00–15:20</span>
            <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-900 font-semibold">
              {slot9ScheduleMode === 'per_day'
                ? '15:20–16:00 Daily Configured Slot · 16:00 Games'
                : slot9Type === 'disabled'
                ? '15:20 Release / Games'
                : `15:20–16:00 ${slot9Title} · 16:00 Games`}
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="text-[11px] font-medium text-slate-500">Active Wing Bell Schedule</div>
            <div className="text-sm font-black text-indigo-700 mt-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {isJunior
                  ? slot9ScheduleMode === 'uniform' && slot9Type === 'disabled'
                    ? '08:20 – 15:20 + Games'
                    : '08:20 – 16:00 + Games'
                  : includePrimaryPrep
                  ? '08:20 – 15:50 (35m + Prep)'
                  : '08:20 – 15:10 (35m)'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{timetableSlots.length} periods scheduled school-wide</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
            <div className="text-[11px] font-medium text-emerald-700">Avg Teacher Weekly Load</div>
            <div className="text-xl font-black text-emerald-800 mt-0.5">{avgTeacherLoad} lessons/wk</div>
            <div className="text-[11px] text-emerald-700">TSC Junior/Primary benchmark</div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <div className="text-[11px] font-medium text-amber-800">High-Load Staff (&gt;27 lessons)</div>
            <div className="text-xl font-black text-amber-900 mt-0.5">
              {teacherLoads.filter((t) => t.count > 27).length}
            </div>
            <div className="text-[11px] text-amber-800">Automatic overload detection</div>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
            <div className="text-[11px] font-medium text-sky-800">Substitute / Relief Logs</div>
            <div className="text-xl font-black text-sky-900 mt-0.5">{substituteLogs.length}</div>
            <div className="text-[11px] text-sky-800">Coverage: {coveragePct}%</div>
          </div>
        </div>
      </div>

      {/* DHOI / HOI Configurable 15:20 - 16:00 (Slot 9) Panel */}
      {canConfigureSlot9 && !isStrictClassTeacher && (
        <div className="bg-white rounded-2xl border border-indigo-200 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                15:20 – 16:00 (Period 9) Schedule Configuration (DHOI / HOI Control)
              </h2>
              <p className="text-[11px] text-slate-500">
                Set whether 15:20 – 16:00 runs as a regular academic lesson, a school activity (Clubs, Guidance, Remedial, PPI, Games), or differs per day.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSlot9ScheduleMode('uniform')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer border ${slot9ScheduleMode === 'uniform' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
              >
                Same Mon–Fri
              </button>
              <button
                type="button"
                onClick={() => setSlot9ScheduleMode('per_day')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer border ${slot9ScheduleMode === 'per_day' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
              >
                Custom Per Day
              </button>
            </div>
          </div>

          {slot9ScheduleMode === 'uniform' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">15:20 – 16:00 Mode</label>
                <select
                  value={slot9Type}
                  onChange={(e) => {
                    const next = e.target.value as 'lesson' | 'activity' | 'disabled';
                    setSlot9Type(next);
                    if (next === 'lesson') setSlot9Title('Lesson 9');
                    if (next === 'activity' && (!slot9Title || slot9Title === 'Lesson 9')) setSlot9Title('Clubs & Societies');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  <option value="lesson">Academic Lesson (Lesson 9)</option>
                  <option value="activity">School Activity (Clubs / Remedial / PPI / Games)</option>
                  <option value="disabled">No Period 9 (Release at 15:20)</option>
                </select>
              </div>
              {slot9Type !== 'disabled' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    {slot9Type === 'lesson' ? 'Lesson Slot Label' : 'Activity Name (or choose preset)'}
                  </label>
                  <input
                    type="text"
                    list="slot9-presets"
                    value={slot9Title}
                    onChange={(e) => setSlot9Title(e.target.value)}
                    placeholder="e.g., Lesson 9, Clubs, Remedial, Guidance, Games"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                  />
                  <datalist id="slot9-presets">
                    <option value="Lesson 9" />
                    <option value="Clubs & Societies" />
                    <option value="Guidance & Counseling / PPI" />
                    <option value="Remedial / Supervised Prep" />
                    <option value="Games & Co-Curricular" />
                    <option value="Class Assembly / Clean-Up" />
                  </datalist>
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveSlot9Config}
                  className="w-full py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  {slot9SavedNotice ? 'Saved to School Timetable!' : 'Apply to School Timetable'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {DAYS.map((d) => {
                  const cfg = slot9ByDay[d] || { type: 'lesson', title: 'Lesson 9' };
                  return (
                    <div key={d} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                      <div className="text-xs font-extrabold text-slate-800">{d}</div>
                      <select
                        value={cfg.type}
                        onChange={(e) => {
                          const nextType = e.target.value as 'lesson' | 'activity' | 'disabled';
                          setSlot9ByDay((prev) => ({
                            ...prev,
                            [d]: {
                              type: nextType,
                              title: nextType === 'lesson' ? 'Lesson 9' : nextType === 'activity' ? 'Clubs & Societies' : 'Released',
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold"
                      >
                        <option value="lesson">Lesson</option>
                        <option value="activity">Activity</option>
                        <option value="disabled">Release 15:20</option>
                      </select>
                      {cfg.type !== 'disabled' && (
                        <input
                          type="text"
                          value={cfg.title}
                          onChange={(e) =>
                            setSlot9ByDay((prev) => ({
                              ...prev,
                              [d]: { ...cfg, title: e.target.value },
                            }))
                          }
                          placeholder="Activity or Lesson 9"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveSlot9Config}
                  className="py-2 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  {slot9SavedNotice ? 'Daily Schedule Saved!' : 'Save Daily 15:20–16:00 Schedule'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* DHOI / HOI 15:20 - 16:00 Default Activity & Period 9 Control */}
      {canConfigureSlot9 && !isStrictClassTeacher && (
        <div className="bg-white rounded-2xl border border-indigo-200 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                15:20 – 16:00 (Period 9) DHOI / HOI Activity &amp; Prep Policy
              </h2>
              <p className="text-[11px] text-slate-500">
                Teachers can book 15:20–16:00 for a learning area (shown under their account as <strong>Prep · Learning Area</strong>). Set what happens for all unbooked classes/teachers (e.g., Clubs &amp; Societies, G&amp;C, Debates &amp; Mjadala, Games).
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSlot9ScheduleMode('per_day')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer border ${slot9ScheduleMode === 'per_day' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
              >
                Per-Day Activity Schedule
              </button>
              <button
                type="button"
                onClick={() => setSlot9ScheduleMode('uniform')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer border ${slot9ScheduleMode === 'uniform' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
              >
                Same Mon–Fri
              </button>
            </div>
          </div>

          {slot9ScheduleMode === 'uniform' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">15:20 – 16:00 Policy</label>
                <select
                  value={slot9Type}
                  onChange={(e) => {
                    const next = e.target.value as 'lesson' | 'activity' | 'disabled';
                    setSlot9Type(next);
                    if (next === 'activity' && !slot9Title) setSlot9Title('Clubs & Societies');
                    if (next === 'lesson') setSlot9Title('Open Academic Prep');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                >
                  <option value="activity">Default School Activity if Unbooked (Clubs, G&amp;C, Debates, etc.)</option>
                  <option value="lesson">Open Academic Lesson / Prep Slot</option>
                  <option value="disabled">Close 15:20–16:00 (Release at 15:20)</option>
                </select>
              </div>
              {slot9Type !== 'disabled' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Activity Name When No Lesson Is Booked
                  </label>
                  <input
                    type="text"
                    list="slot9-activity-presets"
                    value={slot9Title}
                    onChange={(e) => setSlot9Title(e.target.value)}
                    placeholder="e.g., Clubs & Societies, G&C, Debates & Mjadala"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                  />
                  <datalist id="slot9-activity-presets">
                    <option value="Clubs & Societies" />
                    <option value="Guidance & Counseling (G&C)" />
                    <option value="Debates & Mjadala" />
                    <option value="Games & Co-Curricular" />
                    <option value="PPI / Pastoral Instruction" />
                    <option value="General Supervised Prep" />
                  </datalist>
                </div>
              )}
              <div>
                <button
                  type="button"
                  onClick={handleSaveSlot9Config}
                  className="w-full py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  {slot9SavedNotice ? 'Saved Default Activity!' : 'Set Default Activity for Unbooked Slots'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {DAYS.map((d) => {
                  const cfg = slot9ByDay[d] || { type: 'activity', title: 'Clubs & Societies' };
                  return (
                    <div key={d} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                      <div className="text-xs font-extrabold text-slate-800">{d}</div>
                      <select
                        value={cfg.type}
                        onChange={(e) => {
                          const nextType = e.target.value as 'lesson' | 'activity' | 'disabled';
                          setSlot9ByDay((prev) => ({
                            ...prev,
                            [d]: {
                              type: nextType,
                              title: nextType === 'activity' ? 'Clubs & Societies' : nextType === 'lesson' ? 'Open Prep' : 'Released',
                            },
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold"
                      >
                        <option value="activity">Fallback Activity</option>
                        <option value="lesson">Open Lesson / Prep</option>
                        <option value="disabled">Release 15:20</option>
                      </select>
                      {cfg.type !== 'disabled' && (
                        <input
                          type="text"
                          list="slot9-activity-presets"
                          value={cfg.title}
                          onChange={(e) =>
                            setSlot9ByDay((prev) => ({
                              ...prev,
                              [d]: { ...cfg, title: e.target.value },
                            }))
                          }
                          placeholder="Clubs, G&C, Debates & Mjadala..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveSlot9Config}
                  className="py-2 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  {slot9SavedNotice ? 'Daily Activities Saved!' : 'Set Default Activity for Unbooked Slots'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Slot Builder + Substitute Relief Assignment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleAssignSlot} className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">
              Assign Timetable Lesson ({selectedGrade})
            </h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              {isJunior ? 'Junior School Wing (80-min Blocks)' : 'Primary Wing (35-min Lessons)'}
            </span>
          </div>
          {clashWarning && (
            <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{clashWarning}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Day of Week</label>
              <select value={day} onChange={(e) => setDay(e.target.value as DayOfWeek)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Lesson Period</label>
              <select value={lessonNumber} onChange={(e) => setLessonNumber(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                {activeLessons.map((l) => (
                  <option key={l.num} value={l.num}>
                    Lesson {l.num} ({l.time}){l.blockLabel ? ` · ${l.blockLabel}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                {selectedGrade} Learning Area ({wingSubjects.length})
              </label>
              <select value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold">
                {wingSubjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Subject Teacher</label>
              <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          </div>
          {isJunior && lessonNumber <= 8 && (
            <label className="flex items-center gap-2 text-xs font-semibold text-indigo-800 bg-indigo-50/70 border border-indigo-200 rounded-xl px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDoubleLesson}
                onChange={(e) => setIsDoubleLesson(e.target.checked)}
                className="rounded text-indigo-600"
              />
              <span>Book Full 80-Minute Double Block (Automatically assigns both consecutive 40-min lessons in this block)</span>
            </label>
          )}
          <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>{isJunior && isDoubleLesson ? 'Save 80-Min Double Block (Clash-Checked)' : 'Save Lesson Slot (Clash-Checked)'}</span>
          </button>
        </form>

        <form onSubmit={handleAssignSubstitute} className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            <span>Assign Substitute / Relief Teacher</span>
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Relief Date</label>
              <input type="date" value={subDate} onChange={(e) => setSubDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Scheduled Lesson to Cover</label>
              <select value={subSlotId} onChange={(e) => setSubSlotId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="">-- Select Lesson --</option>
                {timetableSlots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.grade} · {s.day} L{s.lessonNumber} ({s.subjectName} - {s.teacherName})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Relief Teacher</label>
              <select value={subTeacherId} onChange={(e) => setSubTeacherId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Reason</label>
              <input type="text" value={subReason} onChange={(e) => setSubReason(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </div>
          </div>
          <button type="submit" disabled={!subSlotId} className="w-full py-2.5 rounded-xl bg-slate-900 disabled:opacity-50 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer">
            Confirm Substitute Cover
          </button>
        </form>
      </div>

      {/* Consolidated School Master Timetable Board (All Teachers & All Classes) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {masterBoardMode === 'all_teachers'
                ? `Consolidated Master Timetable — All Teachers (${masterDay})`
                : masterBoardMode === 'all_classes'
                ? `Consolidated Master Timetable — All Classes (${masterDay})`
                : `Weekly Class Timetable Matrix — ${selectedGrade}`}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Morning Prep: <strong>{getMorningPrepTime(masterDay)}</strong> · Booked prep marks co-teachers of that class as <strong>Active Session</strong> and unbooked teachers as <strong>Free</strong>.
            </p>
          </div>
          {!isStrictClassTeacher && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMasterBoardMode('all_teachers')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border ${masterBoardMode === 'all_teachers' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`}
              >
                All Teachers Master
              </button>
              <button
                type="button"
                onClick={() => setMasterBoardMode('all_classes')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border ${masterBoardMode === 'all_classes' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`}
              >
                All Classes Master
              </button>
              <button
                type="button"
                onClick={() => setMasterBoardMode('single_grade')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border ${masterBoardMode === 'single_grade' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`}
              >
                Single Grade ({selectedGrade})
              </button>
            </div>
          )}
        </div>

        {(masterBoardMode === 'all_teachers' || masterBoardMode === 'all_classes') && !isStrictClassTeacher && (
          <div className="flex flex-wrap items-center gap-1.5">
            {DAYS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setMasterDay(d)}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${masterDay === d ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
              >
                {d}
              </button>
            ))}
          </div>
        )}

        {masterBoardMode === 'all_teachers' && !isStrictClassTeacher ? (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-2.5 px-3 sticky left-0 bg-slate-900 z-10 min-w-[155px]">Teacher</th>
                  <th className="py-2 px-2.5 text-center min-w-[125px] bg-teal-950">
                    <div>Morning Prep</div>
                    <div className="text-[10px] font-normal text-teal-300">{getMorningPrepTime(masterDay)}</div>
                  </th>
                  {[...JUNIOR_LESSONS_BASE, { num: 9, time: '15:20 - 16:00' }]
                    .filter((l) => !(l.num === 9 && getSlot9MetaForDay(masterDay).type === 'disabled'))
                    .map((l) => (
                      <th key={l.num} className="py-2 px-2.5 text-center min-w-[130px]">
                        <div>{l.num === 9 ? 'Evening Prep / L9' : `L${l.num}`}</div>
                        <div className="text-[10px] font-normal text-slate-300">{l.time}</div>
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {teachers.map((t) => {
                  const fallback9 = getSlot9MetaForDay(masterDay);
                  const mornSlot = timetableSlots.find(
                    (s) =>
                      s.day === masterDay &&
                      s.lessonNumber === 0 &&
                      (s.teacherId === t.id || (s.teacherName || '').trim().toLowerCase() === (t.name || '').trim().toLowerCase())
                  );
                  const activeCoMorn = !mornSlot ? findActiveClassPrepForTeacher(t.id, t.name, masterDay, 0) : null;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-extrabold text-slate-900 bg-slate-50 sticky left-0 z-10 border-r border-slate-200">
                        <div>{t.name}</div>
                        <div className="text-[10px] font-normal text-slate-500">
                          {timetableSlots.filter((s) => s.lessonNumber >= 1 && s.lessonNumber <= 8 && (s.teacherId === t.id || (s.teacherName || '').trim().toLowerCase() === (t.name || '').trim().toLowerCase())).length} lessons/wk
                        </div>
                      </td>
                      <td className="py-2 px-2 border-l border-slate-100 align-top bg-teal-50/20">
                        {mornSlot ? (
                          <div className="rounded-lg bg-teal-100 border border-teal-300 p-2">
                            <div className="font-extrabold text-slate-950 text-[11px]">{mornSlot.grade}</div>
                            <div className="text-[10px] font-semibold text-teal-900 leading-tight mt-0.5">
                              Morning Prep · {mornSlot.subjectName}
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteTimetableSlot(mornSlot.id)}
                              className="mt-1 text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" /> Remove
                            </button>
                          </div>
                        ) : activeCoMorn ? (
                          <div className="rounded-lg bg-amber-50 border border-amber-300 p-2">
                            <div className="font-extrabold text-amber-950 text-[11px]">Active Session</div>
                            <div className="text-[10px] text-amber-800 leading-tight">
                              {activeCoMorn.grade} · {activeCoMorn.teacherName}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[10px] font-semibold text-emerald-600">Free</span>
                        )}
                      </td>
                      {[...JUNIOR_LESSONS_BASE, { num: 9, time: '15:20 - 16:00' }]
                        .filter((l) => !(l.num === 9 && fallback9.type === 'disabled'))
                        .map((l) => {
                          const slot = timetableSlots.find(
                            (s) =>
                              s.day === masterDay &&
                              s.lessonNumber === l.num &&
                              (s.teacherId === t.id || (s.teacherName || '').trim().toLowerCase() === (t.name || '').trim().toLowerCase())
                          );
                          const activeCoEve =
                            l.num === 9 && !slot ? findActiveClassPrepForTeacher(t.id, t.name, masterDay, 9) : null;
                          return (
                            <td key={l.num} className="py-2 px-2 border-l border-slate-100 align-top">
                              {slot ? (
                                <div className={`rounded-lg border p-2 ${slot.lessonNumber === 9 ? 'bg-amber-50 border-amber-300' : 'bg-indigo-50 border-indigo-200'}`}>
                                  <div className="font-extrabold text-slate-950 text-[11px]">{slot.grade}</div>
                                  <div className={`text-[10px] font-semibold leading-tight mt-0.5 ${slot.lessonNumber === 9 ? 'text-amber-900' : 'text-indigo-700'}`}>
                                    {slot.lessonNumber === 9 ? `Prep · ${slot.subjectName}` : slot.subjectName}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => deleteTimetableSlot(slot.id)}
                                    className="mt-1 text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" /> Remove
                                  </button>
                                </div>
                              ) : activeCoEve ? (
                                <div className="rounded-lg bg-amber-50 border border-amber-300 p-2">
                                  <div className="font-extrabold text-amber-950 text-[11px]">Active Session</div>
                                  <div className="text-[10px] text-amber-800 leading-tight">
                                    {activeCoEve.grade} · {activeCoEve.teacherName}
                                  </div>
                                </div>
                              ) : l.num === 9 && fallback9.type === 'activity' ? (
                                <div className="rounded-lg bg-purple-50 border border-purple-200 p-2">
                                  <div className="text-[9px] font-bold uppercase text-purple-700">DHOI Activity</div>
                                  <div className="text-[10px] font-extrabold text-purple-950 leading-tight">{fallback9.title}</div>
                                </div>
                              ) : (
                                <span className="text-[10px] font-semibold text-emerald-600">Free</span>
                              )}
                            </td>
                          );
                        })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : masterBoardMode === 'all_classes' && !isStrictClassTeacher ? (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-2.5 px-3 sticky left-0 bg-slate-900 z-10 min-w-[130px]">Class / Grade</th>
                  <th className="py-2 px-2.5 text-center min-w-[125px] bg-teal-950">
                    <div>Morning Prep</div>
                    <div className="text-[10px] font-normal text-teal-300">{getMorningPrepTime(masterDay)}</div>
                  </th>
                  {[...JUNIOR_LESSONS_BASE, { num: 9, time: '15:20 - 16:00' }]
                    .filter((l) => !(l.num === 9 && getSlot9MetaForDay(masterDay).type === 'disabled'))
                    .map((l) => (
                      <th key={l.num} className="py-2 px-2.5 text-center min-w-[130px]">
                        <div>{l.num === 9 ? 'Evening Prep / L9' : `L${l.num}`}</div>
                        <div className="text-[10px] font-normal text-slate-300">{l.time}</div>
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleGrades.map((g) => {
                  const fallback9 = getSlot9MetaForDay(masterDay);
                  const classMorn = timetableSlots.find(
                    (s) => s.day === masterDay && s.lessonNumber === 0 && s.grade.toLowerCase() === g.name.toLowerCase()
                  );
                  return (
                    <tr key={g.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-extrabold text-slate-900 bg-slate-50 sticky left-0 z-10 border-r border-slate-200">
                        {g.name}
                      </td>
                      <td className="py-2 px-2 border-l border-slate-100 align-top bg-teal-50/20">
                        {classMorn ? (
                          <div className="rounded-lg bg-teal-100 border border-teal-300 p-2">
                            <div className="font-bold text-teal-950 text-[11px] leading-tight">
                              Morning Prep · {classMorn.subjectName}
                            </div>
                            <div className="text-[10px] text-slate-700 mt-0.5">{classMorn.teacherName}</div>
                            <button
                              type="button"
                              onClick={() => deleteTimetableSlot(classMorn.id)}
                              className="mt-1 text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" /> Remove
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] font-semibold text-emerald-600">Free</span>
                        )}
                      </td>
                      {[...JUNIOR_LESSONS_BASE, { num: 9, time: '15:20 - 16:00' }]
                        .filter((l) => !(l.num === 9 && fallback9.type === 'disabled'))
                        .map((l) => {
                          const slot = timetableSlots.find(
                            (s) => s.day === masterDay && s.lessonNumber === l.num && s.grade.toLowerCase() === g.name.toLowerCase()
                          );
                          return (
                            <td key={l.num} className="py-2 px-2 border-l border-slate-100 align-top">
                              {slot ? (
                                <div className={`rounded-lg border p-2 ${slot.lessonNumber === 9 ? 'bg-amber-50 border-amber-300' : 'bg-indigo-50 border-indigo-200'}`}>
                                  <div className={`font-bold text-[11px] leading-tight ${slot.lessonNumber === 9 ? 'text-amber-950' : 'text-indigo-950'}`}>
                                    {slot.lessonNumber === 9 ? `Prep · ${slot.subjectName}` : slot.subjectName}
                                  </div>
                                  <div className="text-[10px] text-slate-700 mt-0.5">{slot.teacherName}</div>
                                  <button
                                    type="button"
                                    onClick={() => deleteTimetableSlot(slot.id)}
                                    className="mt-1 text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" /> Remove
                                  </button>
                                </div>
                              ) : l.num === 9 && fallback9.type === 'activity' ? (
                                <div className="rounded-lg bg-purple-50 border border-purple-200 p-2">
                                  <div className="text-[9px] font-bold uppercase text-purple-700">DHOI Activity</div>
                                  <div className="text-[10px] font-extrabold text-purple-950 leading-tight">{fallback9.title}</div>
                                </div>
                              ) : (
                                <span className="text-[10px] text-slate-300">Free</span>
                              )}
                            </td>
                          );
                        })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-2 px-3">Day</th>
                  <th className="py-2 px-2.5 text-center bg-teal-950">
                    <div>Morning Prep</div>
                    <div className="text-[10px] font-normal text-teal-300">Mon/Fri 07:00–07:40 · Tue–Thu 07:00–08:00</div>
                  </th>
                  {activeLessons.map((l) => (
                    <th key={l.num} className="py-2 px-2.5 text-center">
                      <div>{l.num === 9 && isJunior ? 'Evening Prep / L9' : `L${l.num}`}</div>
                      <div className="text-[10px] font-normal text-slate-300">{l.time}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {DAYS.map((d) => {
                  const fallback9 = getSlot9MetaForDay(d);
                  const classMorn = gradeSlots.find((s) => s.day === d && s.lessonNumber === 0);
                  return (
                    <tr key={d}>
                      <td className="py-2.5 px-3 font-extrabold text-slate-900 bg-slate-50">{d}</td>
                      <td className="py-2 px-2 border-l border-slate-100 align-top min-w-[115px] bg-teal-50/20">
                        {classMorn ? (
                          <div className="rounded-lg bg-teal-100 border border-teal-300 p-2">
                            <div className="font-bold text-teal-950 text-[11px]">Morning Prep · {classMorn.subjectName}</div>
                            <div className="text-[10px] text-slate-700">{classMorn.teacherName}</div>
                            <button
                              type="button"
                              onClick={() => deleteTimetableSlot(classMorn.id)}
                              className="mt-1 text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" /> Remove
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] font-semibold text-emerald-600">Free</span>
                        )}
                      </td>
                      {activeLessons.map((l) => {
                        const slot = gradeSlots.find((s) => s.day === d && s.lessonNumber === l.num);
                        return (
                          <td key={l.num} className="py-2 px-2 border-l border-slate-100 align-top min-w-[125px]">
                            {slot ? (
                              <div className={`rounded-lg border p-2 ${slot.lessonNumber === 9 ? 'bg-amber-50 border-amber-300' : 'bg-indigo-50 border-indigo-200'}`}>
                                <div className={`font-bold text-[11px] leading-tight ${slot.lessonNumber === 9 ? 'text-amber-950' : 'text-indigo-950'}`}>
                                  {slot.lessonNumber === 9 ? `Prep · ${slot.subjectName}` : slot.subjectName}
                                </div>
                                <div className="text-[10px] text-slate-700 mt-0.5">{slot.teacherName}</div>
                                <button
                                  type="button"
                                  onClick={() => deleteTimetableSlot(slot.id)}
                                  className="mt-1 text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                >
                                  <Trash2 className="w-2.5 h-2.5" /> Remove
                                </button>
                              </div>
                            ) : l.num === 9 && isJunior && fallback9.type === 'activity' ? (
                              <div className="rounded-lg bg-purple-50 border border-purple-200 p-2">
                                <div className="text-[9px] font-bold uppercase text-purple-700">DHOI Activity</div>
                                <div className="text-[10px] font-extrabold text-purple-950 leading-tight">{fallback9.title}</div>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-300">Free</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Teacher Workload Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">TSC Weekly Teacher Lesson Load Distribution</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {teacherLoads.map((tl) => {
            const isOver = tl.count > 27;
            return (
              <div key={tl.teacherId} className={`rounded-xl border p-3 ${isOver ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200 bg-slate-50/50'}`}>
                <div className="font-bold text-xs text-slate-900">{tl.name}</div>
                <div className="flex items-center justify-between mt-1.5">
                  <span className={`text-sm font-black ${isOver ? 'text-rose-700' : 'text-indigo-700'}`}>
                    {tl.count} lessons / wk
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    {isOver ? 'Above 27 Benchmark' : 'Balanced Load'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {myTeacherProfile && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                My Taught Subjects &amp; Personal Teaching Schedule ({myTeacherProfile.name})
              </h2>
              <p className="text-[11px] text-slate-500">
                Registered Learning Areas:{' '}
                <strong className="text-slate-800">
                  {(myTeacherProfile.registeredSubjects || []).join(', ') || 'None assigned yet'}
                </strong>
                {myTeacherProfile.subjectGrades && Object.keys(myTeacherProfile.subjectGrades).length > 0 && (
                  <span>
                    {' · '}
                    {Object.entries(myTeacherProfile.subjectGrades)
                      .filter(([, gs]) => Array.isArray(gs) && gs.length > 0)
                      .map(([sub, gs]) => `${sub} (${gs.join(', ')})`)
                      .join(' · ')}
                  </span>
                )}
              </p>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 self-start">
              {myTaughtSlots.length} Weekly Lessons Assigned
            </span>
          </div>

          {myTaughtSlots.length === 0 ? (
            <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
              No subject lessons have been scheduled on your personal timetable yet.
            </p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2 px-3">Day</th>
                    <th className="py-2 px-3">Lesson / Time</th>
                    <th className="py-2 px-3">Class / Grade</th>
                    <th className="py-2 px-3">Learning Area Taught</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myTaughtSlots.map((slot) => (
                    <tr key={slot.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-bold text-slate-800">{slot.day}</td>
                      <td className="py-2 px-3 text-slate-600">Lesson {slot.lessonNumber} · {slot.timeRange}</td>
                      <td className="py-2 px-3 font-semibold text-indigo-700">{slot.grade}</td>
                      <td className="py-2 px-3 font-bold text-slate-900">{slot.subjectName}</td>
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
