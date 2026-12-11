const fs = require('fs');
let tt = fs.readFileSync('src/components/MasterTimetableView.tsx', 'utf8');

// 1. Add myPrepSession ('morning' | 'evening') state
if (!tt.includes('const [myPrepSession')) {
  tt = tt.replace(
    "const [myP9Day, setMyP9Day] = useState<DayOfWeek>('Monday');",
    `const [myPrepSession, setMyPrepSession] = useState<'morning' | 'evening'>('evening');
  const [myP9Day, setMyP9Day] = useState<DayOfWeek>('Monday');`
  );
}

// 2. Replace handleBookMyPeriod9 using regex so exact spacing never blocks match
const bookFnRegex = /const handleBookMyPeriod9 = \(e: React\.FormEvent\) => \{[\s\S]*?setTimeout\(\(\) => setMyP9Success\(null\), 4000\);\s*\};/;
if (!bookFnRegex.test(tt)) {
  console.error('HANDLE_BOOK_MY_PERIOD9_REGEX_NOT_FOUND');
  process.exit(1);
}

const upgradedBookFn = `// Determine all grades a given teacher teaches (from regular timetable slots, teacher profile, or class teacher assignment)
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

  // Find if any class taught by this teacher already has an active Morning (0) or Evening (9) prep session booked by another teacher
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

  const handleBookMyPeriod9 = (e: React.FormEvent) => {
    e.preventDefault();
    setMyP9Error(null);
    setMyP9Success(null);

    const targetLessonNum: 0 | 9 = myPrepSession === 'morning' ? 0 : 9;
    const sessionLabel =
      myPrepSession === 'morning'
        ? \`Morning Prep (\${getMorningPrepTime(myP9Day)})\`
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
        \`\${myP9Grade} already has an Active Session (\${classClash.subjectName}) booked during \${sessionLabel} on \${myP9Day} by \${classClash.teacherName}.\`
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
      setMyP9Error(\`You already booked \${teacherClash.grade} (\${teacherClash.subjectName}) during \${sessionLabel} on \${myP9Day}.\`);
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
      \`Booked \${myP9Subject} for \${myP9Grade} on \${myP9Day} (\${sessionLabel}). Other teachers of \${myP9Grade} now see "Active Session".\`
    );
    setTimeout(() => setMyP9Success(null), 4000);
  };`;

tt = tt.replace(bookFnRegex, upgradedBookFn);

// 3. Update Teacher Booking Form UI in both Personal & Class Teacher sections
tt = tt.replace(
  /<h3 className="text-xs font-extrabold text-slate-900">\s*Book 15:20 – 16:00 \(Period 9\) Lesson \/ Prep Session\s*<\/h3>\s*<p className="text-\[11px\] text-slate-600">[\s\S]*?<\/p>/g,
  `<h3 className="text-xs font-extrabold text-slate-900">
                    Book Morning Prep or Evening Prep Session
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Book <strong>Morning Prep</strong> (07:00–07:40 Mon/Fri; 07:00–08:00 Tue–Thu) or <strong>Evening Prep</strong> (15:20–16:00). Every other teacher of that class automatically sees <strong>Active Session</strong>; unbooked teachers show <strong>Free</strong>.
                  </p>`
);

tt = tt.replace(
  /<div className="grid grid-cols-1 sm:grid-cols-4 gap-2\.5 items-end">\s*<div>\s*<label className="block text-\[11px\] font-bold text-slate-700 mb-1">Day<\/label>/g,
  `<div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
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
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Day</label>`
);

tt = tt.replace(/\+ Book 15:20 Session/g, '+ Book Prep Session');

// 4. Update Personal Teaching Timetable Morning Prep row & Period 9 row
tt = tt.replace(
  /<tr className="border-b border-slate-200 bg-teal-50\/50">[\s\S]*?<\/tr>/,
  `<tr className="border-b border-slate-200 bg-teal-50/40">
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
                </tr>`
);

tt = tt.replace(
  `                        const cellSlots = myTaughtSlots.filter((s) => s.day === d && s.lessonNumber === period.num);
                        const fallback9 = period.num === 9 ? getSlot9FallbackForDay(d) : null;`,
  `                        const cellSlots = myTaughtSlots.filter((s) => s.day === d && s.lessonNumber === period.num);
                        const coTeacherEve =
                          period.num === 9 && cellSlots.length === 0
                            ? findActiveClassPrepForTeacher(myTeacherProfile?.id || currentUser?.id || '', myTeacherProfile?.name || currentUser?.name || '', d, 9)
                            : null;
                        const fallback9 = period.num === 9 ? getSlot9FallbackForDay(d) : null;`
);

tt = tt.replace(
  `                            ) : period.num === 9 && fallback9 && fallback9.type !== 'disabled' ? (
                              <div className="rounded-lg bg-purple-50 border border-purple-200 p-2">
                                <div className="text-[10px] font-bold uppercase text-purple-700">School Activity</div>
                                <div className="text-[11px] font-extrabold text-purple-950">{fallback9.title}</div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-300">—</span>
                            )}`,
  `                            ) : coTeacherEve ? (
                              <div className="rounded-lg bg-amber-50 border border-amber-300 p-2">
                                <div className="text-[11px] font-extrabold text-amber-950">Active Session</div>
                                <div className="text-[10px] text-amber-800">{coTeacherEve.grade} · {coTeacherEve.subjectName} ({coTeacherEve.teacherName})</div>
                              </div>
                            ) : period.num === 9 && fallback9 && fallback9.type === 'activity' ? (
                              <div className="rounded-lg bg-purple-50 border border-purple-200 p-2">
                                <div className="text-[10px] font-bold uppercase text-purple-700">School Activity</div>
                                <div className="text-[11px] font-extrabold text-purple-950">{fallback9.title}</div>
                              </div>
                            ) : (
                              <span className="text-[11px] font-semibold text-emerald-700">Free</span>
                            )}`
);

// 5. Update All Teachers Master Morning Prep & Evening Prep cells
tt = tt.replace(
  `                      <td className="py-2 px-2 border-l border-slate-100 align-top bg-teal-50/30">
                        <div className="rounded-lg bg-teal-50 border border-teal-200 p-1.5 text-center">
                          <div className="font-bold text-teal-900 text-[10px]">Morning Prep</div>
                          <div className="text-[9px] text-teal-700">{getMorningPrepTime(masterDay)}</div>
                        </div>
                      </td>`,
  `                      <td className="py-2 px-2 border-l border-slate-100 align-top bg-teal-50/20">
                        {(() => {
                          const mornSlot = timetableSlots.find(
                            (s) =>
                              s.day === masterDay &&
                              s.lessonNumber === 0 &&
                              (s.teacherId === t.id || (s.teacherName || '').trim().toLowerCase() === (t.name || '').trim().toLowerCase())
                          );
                          if (mornSlot) {
                            return (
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
                            );
                          }
                          const activeCoMorn = findActiveClassPrepForTeacher(t.id, t.name, masterDay, 0);
                          if (activeCoMorn) {
                            return (
                              <div className="rounded-lg bg-amber-50 border border-amber-300 p-2">
                                <div className="font-extrabold text-amber-950 text-[11px]">Active Session</div>
                                <div className="text-[10px] text-amber-800 leading-tight">
                                  {activeCoMorn.grade} · {activeCoMorn.teacherName}
                                </div>
                              </div>
                            );
                          }
                          return <span className="text-[10px] font-semibold text-emerald-600">Free</span>;
                        })()}
                      </td>`
);

tt = tt.replace(
  `                              ) : l.num === 9 ? (
                                <div className="rounded-lg bg-purple-50 border border-purple-200 p-2">
                                  <div className="text-[9px] font-bold uppercase text-purple-700">DHOI Activity</div>
                                  <div className="text-[10px] font-extrabold text-purple-950 leading-tight">{fallback9.title}</div>
                                </div>
                              ) : (
                                <span className="text-[10px] font-medium text-emerald-600/70">Free</span>
                              )}`,
  `                              ) : l.num === 9 ? (
                                (() => {
                                  const activeCoEve = findActiveClassPrepForTeacher(t.id, t.name, masterDay, 9);
                                  if (activeCoEve) {
                                    return (
                                      <div className="rounded-lg bg-amber-50 border border-amber-300 p-2">
                                        <div className="font-extrabold text-amber-950 text-[11px]">Active Session</div>
                                        <div className="text-[10px] text-amber-800 leading-tight">
                                          {activeCoEve.grade} · {activeCoEve.teacherName}
                                        </div>
                                      </div>
                                    );
                                  }
                                  if (fallback9.type === 'activity') {
                                    return (
                                      <div className="rounded-lg bg-purple-50 border border-purple-200 p-2">
                                        <div className="text-[9px] font-bold uppercase text-purple-700">DHOI Activity</div>
                                        <div className="text-[10px] font-extrabold text-purple-950 leading-tight">{fallback9.title}</div>
                                      </div>
                                    );
                                  }
                                  return <span className="text-[10px] font-semibold text-emerald-600">Free</span>;
                                })()
                              ) : (
                                <span className="text-[10px] font-medium text-emerald-600/70">Free</span>
                              )}`
);

// 6. Update All Classes Master Morning Prep cell
tt = tt.replace(
  `                      <td className="py-2 px-2 border-l border-slate-100 align-top bg-teal-50/30">
                        <div className="rounded-lg bg-teal-50 border border-teal-200 p-1.5 text-center">
                          <div className="font-bold text-teal-900 text-[10px]">Morning Prep</div>
                          <div className="text-[9px] text-teal-700">{getMorningPrepTime(masterDay)}</div>
                        </div>
                      </td>`,
  `                      <td className="py-2 px-2 border-l border-slate-100 align-top bg-teal-50/20">
                        {(() => {
                          const classMorn = timetableSlots.find(
                            (s) => s.day === masterDay && s.lessonNumber === 0 && s.grade.toLowerCase() === g.name.toLowerCase()
                          );
                          if (classMorn) {
                            return (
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
                            );
                          }
                          return <span className="text-[10px] text-emerald-600 font-semibold">Free</span>;
                        })()}
                      </td>`
);

fs.writeFileSync('src/components/MasterTimetableView.tsx', tt);
console.log('MORNING_EVENING_PREP_ACTIVE_SESSION_WIRED_CLEANLY');
