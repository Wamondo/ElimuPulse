export type UserRole = 'admin' | 'teacher' | 'bursar' | 'parent' | 'learner' | 'owner' | 'student' | 'superadmin';

export type TeacherType = 'class_teacher' | 'subject_teacher' | 'guidance_counseling' | 'hoi' | 'deputy_hoi' | 'exam_council' | 'senior_teacher';

export type OwnerDesignation =
  | 'owner'
  | 'hoi'
  | 'deputy_hoi'
  | 'senior_teacher'
  | 'exam_council'
  | 'class_teacher'
  | 'subject_teacher'
  | 'guidance_counseling'
  | 'bursar'
  | 'registry_clerk'
  | 'parent';

export interface UserSession {
  id: string;
  name: string;
  role: UserRole;
  email: string;
  phone: string; // Registered mobile phone
  idNumber: string; // National ID or Staff ID used as password
  title: string;
  isOwner?: boolean; // True for the verified application owner
  ownerDesignation?: OwnerDesignation;
  adminDesignation?: OwnerDesignation; // Specific leadership role for logged-in staff // Current active responsibility for the owner
  learnerId?: string; // If role is parent, associated child ID
  parentId?: string; // If role is parent, parent profile ID
  teacherType?: TeacherType; // If role is teacher, class_teacher or subject_teacher
  teacherGrade?: string; // If class teacher, assigned represented grade (e.g. 'Grade 7A')
  registeredSubjects?: string[]; // Registered subjects taught by this teacher
  schoolId?: string; // Associated institution/school ID
  department?: string;
  wing?: string;
  schoolName?: string;
  designation?: string;
  teacherId?: string;
}

export interface TeacherRecord {
  id: string;
  name: string;
  phone: string;
  nationalOrStaffId: string;
  email: string;
  teacherType: TeacherType;
  assignedGrade?: string; // If class teacher
  registeredSubjects: string[];
  subjectGrades?: Record<string, string[]>; // Specific grades taught per registered learning area
  department: string;
  wing?: 'Primary' | 'Junior' | 'Both';
  schoolId?: string;
  subject?: string;
  role?: string;
  tscNumber?: string;
  nationalId?: string;
  title?: string;
}

export interface ParentRecord {
  id: string;
  fullName: string;
  relationship: 'Mother' | 'Father' | 'Guardian';
  nationalId: string; // Sensitive - encrypted
  phone: string; // Sensitive - encrypted
  alternatePhone?: string; // Sensitive - encrypted
  email: string; // Sensitive - encrypted
  homeAddress: string; // Sensitive - encrypted
  occupation: string;
  preferredChannel: 'sms' | 'email' | 'call';
  encryptedPayload?: string; // AES-GCM ciphertext representation
  schoolId?: string;
  name?: string;
}

export interface LearnerRecord {
  id: string;
  studentId: string; // e.g. STU-2026-001
  firstName: string;
  lastName: string;
  grade: string; // e.g. 'Grade 5A', 'Grade 6B', 'Grade 7A', 'Grade 8A'
  dateOfBirth: string;
  gender: 'Female' | 'Male' | 'Other';
  parentId: string;
  emergencyMedicalNotes?: string;
  enrollmentDate: string;
  status: 'active' | 'graduated' | 'inactive';
  photoPlaceholderColor: string;
  previousTermAverageScore?: number; // Previous term baseline % for calculating academic improvement
  schoolId?: string;
  learningAreas?: string[];
  name?: string;
}

export interface FeePayment {
  id: string;
  transactionRef: string;
  receiptNumber: string;
  learnerId: string;
  parentId: string;
  term: string; // e.g. "Term 1 - 2026"
  amount: number;
  paymentDate: string;
  method: 'Bank Transfer' | 'M-Pesa / Mobile Money' | 'Card' | 'Cash';
  status: 'completed' | 'pending_verification' | 'reversed';
  recordedBy: string;
  notes?: string;
  schoolId?: string;
}

export interface FeeStructure {
  id: string;
  learnerId: string;
  term: string;
  tuitionFee: number;
  sportsAndActivityFee: number;
  learningMaterialsFee: number;
  discountOrScholarship: number;
  totalDue: number;
  amountPaid: number;
  balance: number;
  dueDate: string;
  status: 'paid' | 'partial' | 'pending' | 'overdue';
  schoolId?: string;
  totalBilled?: number;
  totalPaid?: number;
}

export interface PaymentReminder {
  id: string;
  learnerId: string;
  parentId: string;
  term: string;
  amountDue: number;
  dueDate: string;
  type: 'upcoming_due' | 'due_today' | 'overdue_first_notice' | 'final_demand';
  channel: 'sms' | 'email' | 'in_app';
  status: 'sent' | 'scheduled' | 'delivered';
  scheduledDate: string;
  sentDate?: string;
  messagePreview: string;
  schoolId?: string;
}

export type CompetencyGrade = 'EE1' | 'EE2' | 'ME1' | 'ME2' | 'AE1' | 'AE2' | 'BE1' | 'BE2';

export interface SubjectScore {
  id: string;
  subjectName: string;
  catScore: number; // Test 1 Score
  midTermScore: number; // Test 2 Score
  finalExamScore: number; // Test 3 Score
  test1Score?: number;
  test2Score?: number;
  test3Score?: number;
  test1Max?: number;
  test2Max?: number;
  test3Max?: number;
  totalScore: number; // Evaluated total score (max 100 or normalized to 100%)
  letterGrade: CompetencyGrade;
  points: number; // 8-point scale (8, 7, 6, 5, 4, 3, 2, 1)
  teacherRemarks: string;
  subjectTeacher: string;
}

export interface ScoreCard {
  id: string;
  learnerId: string;
  term: string;
  academicYear: string;
  issueDate: string;
  assessmentName?: string; // Specific assessment e.g. "Term 1 Summative Assessment 2026"
  assessmentType?: string; // e.g. "End of Term Exam", "Evaluation", etc.
  isExamAbsent?: boolean; // If class teacher marked student absent for this assessment
  examAbsentReason?: string;
  subjects: SubjectScore[];
  totalMarks: number;
  maxPossibleMarks: number;
  averageScore: number;
  gpa: number; // 8.0 point scale
  classRank: number;
  classSize: number;
  attendancePercentage: number;
  classTeacherRemark: string;
  principalRemark: string;
  status: 'draft' | 'published';
  schoolId?: string;
}

export type AttendanceSession = 'morning' | 'afternoon';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface AttendanceRecord {
  id: string;
  learnerId: string;
  date: string; // YYYY-MM-DD
  session?: AttendanceSession; // Morning (session 1) or Afternoon (session 2)
  status: AttendanceStatus;
  reason?: string;
  markedBy: string;
  schoolId?: string;
}

export interface SubjectAssessmentWeighting {
  test1Max: number;
  test2Max: number;
  test3Max: number;
  test1Name?: string;
  test2Name?: string;
  test3Name?: string;
}

export interface AssessmentRecord {
  id: string;
  grade: string;
  term: string;
  academicYear: string;
  name: string; // e.g. "Term 1 Final Summative Assessment 2026"
  type: 'Opener Exam' | 'Mid-Term Evaluation' | 'End of Term Exam' | 'Continuous Assessment (CAT)';
  dateAdministered: string;
  deadline?: string;
  marksDeadline?: string;
  status: 'draft' | 'requested' | 'in_progress' | 'submitted' | 'published' | 'completed';
  instructions?: string;
  absentLearnerIds: string[]; // Class teacher marked absent / did not sit
  absentReasons?: Record<string, string>;
  requestedAt?: string;
  requestedBy?: string;
  schoolId?: string;
  // Test names configured by class teacher (e.g. "Assessment 1", "Random Test 1", "Test 2", "Main Exam")
  test1Name?: string;
  test2Name?: string;
  test3Name?: string;
  // Subject teacher test weighting / maximum marks per subject (e.g. out of 100, 70, 50, etc.)
  subjectMaxScores?: Record<string, SubjectAssessmentWeighting>;
}

export interface SubjectMarksSubmission {
  id: string; // `subm-${grade}-${term}-${subjectName}`
  assessmentId?: string;
  grade: string;
  term: string;
  subjectName: string;
  subjectCode?: string;
  teacherName: string;
  submittedAt?: string;
  deadline?: string;
  status: 'pending' | 'in_progress' | 'submitted';
  totalEligible?: number;
  totalLearners?: number;
  eligibleLearners?: number;
  recordedCount?: number;
  absentCount?: number;
  recordedLearners?: number | string[];
  isComplete?: boolean;
  notes?: string;
  schoolId?: string;
  // Custom test names and subject teacher maximum marks
  test1Name?: string;
  test1Max?: number;
  test2Name?: string;
  test2Max?: number;
  test3Name?: string;
  test3Max?: number;
  totalMax?: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userName: string;
  userRole: UserRole;
  action: string;
  details: string;
  securityFlag?: boolean;
  schoolId?: string;
}

export interface DigitalSignatureRecord {
  id: string;
  role: 'hoi' | 'bursar' | 'coordinator' | 'class_teacher' | 'seal';
  roleTitle: string;
  signatoryName: string;
  signatureDataUrl: string; // Base64 PNG image (with transparency)
  sourceType: 'draw' | 'upload' | 'preset';
  updatedAt: string;
  dateStr?: string;
  isVerified: boolean;
  verificationCode: string;
}

export interface AcademicCalendarSegment {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  status: 'active' | 'interrupted' | 'completed';
  interruptionReason?: string;
}

export interface AcademicTermCalendar {
  academicYear: string;
  termNumber: 'Term 1' | 'Term 2' | 'Term 3';
  termLabel: string; // e.g. "Term 1 - 2026"
  startDate: string;
  endDate: string;
  marksDeadline?: string;
  requiredDeliverables: string[];
  isDateLocked: boolean;
  startedAt?: string;
  status: 'not_started' | 'active' | 'interrupted' | 'completed';
  interruptedDate?: string;
  interruptionReason?: string;
  attendanceRecordedUpToDate?: string;
  attendanceSnapshotRecordsCount?: number;
  attendanceSnapshotPresentRate?: number;
  segments: AcademicCalendarSegment[];
}

export interface SchoolProfile {
  id: string;
  name: string; // e.g. Mwivona Comprehensive School
  primaryWingName: string; // e.g. Mwivona Primary School
  juniorWingName: string; // e.g. Mwivona Junior School
  registrationNumber: string; // MoE / KNEC Registration Code
  county: string;
  subCounty: string;
  postalAddress: string;
  email: string;
  phone: string; // Kenyan format: 07... or 01...
  motto: string;
  curriculum: string; // e.g., 'Kenyan CBC (Competency-Based Curriculum Grades 1 - 9)'
  principalName?: string; // Head of Institution
  bankName: string;
  bankAccount: string;
  mpesaPaybill: string;
  mpesaAccountName: string;
  academicYear: string;
  currentTerm: string;
  termCalendar?: AcademicTermCalendar;
  signatures?: Record<string, DigitalSignatureRecord>;
  isLocked?: boolean; // Whether the school is locked (faculty & admin login suspended)
  lockedAt?: string; // Timestamp when locked
  lockReason?: string; // Reason for lock
  registeredAt?: string; // Registration timestamp
  approvedByOwner?: boolean; // Explicitly approved by the App Owner
  approvedByOwnerPhone?: string; // App Owner phone (0716235185)
  approvedAt?: string; // Timestamp when approved by owner
  knecCode?: string;
  registrationCode?: string;
  mpesaPaybillNumber?: string;
  mpesaAccountNumber?: string;
  bankAccountDetails?: string;
}

export interface GradeLevel {
  id: string;
  name: string; // e.g., 'Grade 1', 'Grade 7A', 'Grade 8B'
  level: number; // -1 (PP1), 0 (PP2), 1 to 9
  tier: 'Pre-Primary' | 'Lower Primary' | 'Upper Primary' | 'Junior School';
  wing?: 'Primary' | 'Junior'; // Primary School (Grades 1-6) or Junior School (Grades 7-9)
  stream?: string; // e.g., 'A', 'B', 'East', 'West'
  classTeacherId?: string; // Associated TeacherRecord ID
  roomNumber?: string;
  capacity?: number;
  schoolId?: string;
  classTeacherName?: string;
  classTeacher?: string;
}

export interface SubjectDefinition {
  id: string;
  code: string;
  name: string;
  category: 'Languages' | 'Sciences' | 'Humanities' | 'Technical & Applied' | 'Creative Arts & Sports';
  applicableGrades: number[]; // e.g. [7, 8, 9] for Junior School, [1, 2, 3] for Lower Primary
  assignedTeacherId?: string;
  description?: string;
  schoolId?: string;
  gradeLevel?: string;
}

export interface AdminAccount {
  id: string;
  name: string;
  phone: string; // 07... or 01...
  nationalOrStaffId: string; // Used as password
  role: 'admin' | 'bursar';
  designation?: OwnerDesignation;
  wing?: 'Primary' | 'Junior' | 'Both'; // Wing scope for Senior Teacher / Deputy HOI
  title: string;
  email: string;
  assignedDate: string;
  schoolId?: string;
}

export interface OwnerOtpChallenge {
  otpCode: string;
  expiresAt: number; // Unix timestamp in ms
  targetDeviceId: string;
  targetDeviceName: string;
  requestedAt: string;
  attemptsLeft: number;
}

export interface OwnerDeviceLock {
  id: string; // 'owner_device_lock'
  activeDeviceId: string; // UUID of the single authorized phone
  activeDeviceName: string; // Friendly name of current active phone/device
  authorizedPhone: string; // Strictly '0716235185'
  authorizedId: string; // Strictly '34233496'
  lastActiveAt: string; // ISO date
  registeredAt: string; // ISO date
  pendingChallenge?: OwnerOtpChallenge | null;
  lastOtpDispatchedTo?: string; // '0716235185'
}

export interface LoginResult {
  success: boolean;
  error?: string;
  session?: UserSession;
  requiresOtp?: boolean;
  challengeDetails?: {
    phone: string;
    targetDeviceId: string;
    expiresAt: number;
    dispatchedOtpPreview?: string; // Preview code for on-screen notification alert
  };
}



// === SCHOOLBRIDGE PARITY UPGRADE: PHASE 1 TYPES ===
export type StaffDesignation = OwnerDesignation;
export type SchoolWing = 'all' | 'primary' | 'junior';

export interface StrandAssessment {
  id: string;
  learnerId: string;
  grade: string;
  term: string;
  subjectName: string;
  strand: string;
  subStrand: string;
  rating: CompetencyGrade;
  remarks?: string;
  assessedBy: string;
  assessedAt: string;
  schoolId?: string;
}

export interface SchemeOfWorkEntry {
  id: string;
  grade: string;
  term: string;
  subjectName: string;
  teacherId?: string;
  teacherName: string;
  totalStrands: number;
  coveredStrands: number;
  totalSubStrands: number;
  coveredSubStrands: number;
  totalOutcomes: number;
  coveredOutcomes: number;
  totalLessons: number;
  taughtLessons: number;
  recordOfWorkNotes: string;
  lastUpdated: string;
  schoolId?: string;
  academicYear?: string;
  wing?: 'Primary School' | 'Junior School';
  documentType?: 'Scheme of Work' | 'Lesson Plan';
  lessonTopic?: string;
  fileName?: string;
  status?: 'submitted' | 'endorsed' | 'approved' | 'revision_requested';
  endorsedBy?: string;
  endorsedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  supervisoryRemarks?: string;
}

export interface ExamScheduleEntry {
  id: string;
  term: string;
  examTitle: string;
  grade: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  invigilatorId?: string;
  invigilatorName: string;
  status: 'scheduled' | 'in_progress' | 'completed';
  schoolId?: string;
  approvalStatus?: 'pending_approval' | 'approved';
  createdBy?: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface MarkEditAuditRecord {
  id: string;
  learnerId: string;
  learnerName: string;
  grade: string;
  term: string;
  subjectName: string;
  fieldEdited: string;
  previousValue: number;
  newValue: number;
  editedBy: string;
  editedByRole: string;
  editedAt: string;
  schoolId?: string;
}

export type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';

export interface TimetableSlot {
  id: string;
  grade: string;
  day: DayOfWeek;
  lessonNumber: number; // 1 to 8
  timeRange: string; // e.g. '08:20 - 09:00'
  subjectName: string;
  teacherId: string;
  teacherName: string;
  room?: string;
  schoolId?: string;
}

export interface SubstituteLog {
  id: string;
  date: string;
  grade: string;
  lessonNumber: number;
  subjectName: string;
  absentTeacherName: string;
  substituteTeacherId: string;
  substituteTeacherName: string;
  reason: string;
  assignedBy: string;
  schoolId?: string;
}

export interface LearnerRecord {
  coCurriculars?: string[];
  cbePathwayPreference?: 'STEM' | 'Social Sciences' | 'Arts & Sports Science' | 'Undecided';
}

export interface SchoolProfile {
  closingDate?: string;
  nextTermOpeningDate?: string;
}
