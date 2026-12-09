import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { DayOfWeek } from '../types';
import { Calendar, AlertTriangle, UserCheck, Plus, Trash2, CheckCircle2 } from 'lucide-react';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const LESSONS = [
  { num: 1, time: '08:20 - 09:00' },
  { num: 2, time: '09:00 - 09:40' },
  { num: 3, time: '09:55 - 10:35' },
  { num: 4, time: '10:35 - 11:15' },
  { num: 5, time: '11:45 - 12:25' },
  { num: 6, time: '12:25 - 13:05' },
  { num: 7, time: '14:00 - 14:40' },
  { num: 8, time: '14:40 - 15:20' },
];

export const MasterTimetableView: React.FC = () => {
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

  const [selectedGrade, setSelectedGrade] = useState<string>(grades[0]?.name || 'Grade 7A');
  const [day, setDay] = useState<DayOfWeek>('Monday');
  const [lessonNumber, setLessonNumber] = useState<number>(1);
  const [subjectName, setSubjectName] = useState<string>(subjects[0]?.name || 'Mathematics');
  const [teacherId, setTeacherId] = useState<string>(teachers[0]?.id || '');
  const [room, setRoom] = useState<string>('');
  const [clashWarning, setClashWarning] = useState<string | null>(null);

  // Substitute assignment state
  const [subDate, setSubDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [subSlotId, setSubSlotId] = useState<string>('');
  const [subTeacherId, setSubTeacherId] = useState<string>(teachers[1]?.id || teachers[0]?.id || '');
  const [subReason, setSubReason] = useState<string>('Official TSC / MoE Duty');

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
    const totalPossible = Math.max(1, grades.length * DAYS.length * LESSONS.length);
    return Math.min(100, Math.round((timetableSlots.length / totalPossible) * 100));
  }, [grades.length, timetableSlots.length]);

  const handleAssignSlot = (e: React.FormEvent) => {
    e.preventDefault();
    setClashWarning(null);
    const teacherObj = teachers.find((t) => t.id === teacherId);
    const tName = teacherObj?.name || 'Assigned Teacher';

    // Clash check: same teacher booked in another class at the exact same Day & Lesson
    const teacherClash = timetableSlots.find(
      (s) =>
        s.day === day &&
        s.lessonNumber === lessonNumber &&
        s.teacherId === teacherId &&
        s.grade.toLowerCase() !== selectedGrade.toLowerCase()
    );
    if (teacherClash) {
      setClashWarning(
        `Clash Blocked: ${tName} is already teaching ${teacherClash.subjectName} in ${teacherClash.grade} on ${day} Lesson ${lessonNumber}.`
      );
      return;
    }

    const lessonMeta = LESSONS.find((l) => l.num === lessonNumber);
    saveTimetableSlot({
      grade: selectedGrade,
      day,
      lessonNumber,
      timeRange: lessonMeta?.time || `Lesson ${lessonNumber}`,
      subjectName,
      teacherId: teacherObj?.id || teacherId,
      teacherName: tName,
      room: room.trim() || selectedGrade,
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

  return (
    <div className="space-y-5">
      {/* KPI Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-600" />
              <span>Conflict-Free Master Timetable &amp; TSC Workload Tracker</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Zero-clash lesson scheduling, weekly TSC teaching load monitoring (23–27 lessons/week benchmark), and relief/substitute teacher assignments.
            </p>
          </div>
          <select
            value={selectedGrade}
            onChange={(e) => setSelectedGrade(e.target.value)}
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold bg-slate-50"
          >
            {grades.map((g) => (
              <option key={g.id} value={g.name}>{g.name}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="text-[11px] font-medium text-slate-500">Timetable Coverage</div>
            <div className="text-xl font-black text-indigo-700 mt-0.5">{coveragePct}%</div>
            <div className="text-[11px] text-slate-500">{timetableSlots.length} total periods scheduled</div>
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
            <div className="text-[11px] text-sky-800">Active cover assignments</div>
          </div>
        </div>
      </div>

      {/* Slot Builder + Substitute Relief Assignment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleAssignSlot} className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900">Assign Timetable Lesson ({selectedGrade})</h2>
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
                {LESSONS.map((l) => <option key={l.num} value={l.num}>Lesson {l.num} ({l.time})</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Learning Area</label>
              <select value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                {subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Subject Teacher</label>
              <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          </div>
          <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Save Lesson Slot (Clash-Checked)</span>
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

      {/* Weekly Timetable Matrix */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">Weekly Class Timetable Matrix — {selectedGrade}</h2>
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="py-2 px-3">Day</th>
                {LESSONS.map((l) => (
                  <th key={l.num} className="py-2 px-2.5 text-center">
                    <div>L{l.num}</div>
                    <div className="text-[10px] font-normal text-slate-300">{l.time}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {DAYS.map((d) => (
                <tr key={d}>
                  <td className="py-2.5 px-3 font-extrabold text-slate-900 bg-slate-50">{d}</td>
                  {LESSONS.map((l) => {
                    const slot = gradeSlots.find((s) => s.day === d && s.lessonNumber === l.num);
                    return (
                      <td key={l.num} className="py-2 px-2 border-l border-slate-100 align-top min-w-[115px]">
                        {slot ? (
                          <div className="rounded-lg bg-indigo-50 border border-indigo-200 p-2 relative group">
                            <div className="font-bold text-indigo-950 text-[11px] leading-tight">{slot.subjectName}</div>
                            <div className="text-[10px] text-indigo-700 mt-0.5">{slot.teacherName}</div>
                            <button
                              type="button"
                              onClick={() => deleteTimetableSlot(slot.id)}
                              className="mt-1 text-[10px] text-rose-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" /> Remove
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-300">Free</span>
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
    </div>
  );
};
