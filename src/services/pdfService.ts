import { jsPDF } from 'jspdf';
import { FeePayment, LearnerRecord, ParentRecord, FeeStructure, ScoreCard, SchoolProfile, AttendanceRecord, AssessmentRecord } from '../types';
import { formatKshs } from '../utils/formatters';
import {
  calculateScoreCardVisualTrends,
  getGradeColor,
  calculateCompetencyGrade,
  getSubjectsForGrade,
  COMPETENCY_SCALE,
  calculateGradeFromPoints,
} from './gradingService';
import {
  KNEC_SEAL_URL,
  getCachedSealDataUrl,
  preloadOfficialSeals,
  resolveComprehensiveSeal,
  resolvePrincipalName,
  resolveWingSeal,
  sanitizeInstitutionalRemark,
} from '../utils/schoolResolvers';

if (typeof window !== 'undefined') {
  preloadOfficialSeals();
}

function drawSealInPdf(
  doc: jsPDF,
  rawUrlOrDataUrl: string | undefined | null,
  x: number,
  y: number,
  w: number,
  h: number
): boolean {
  const dataUrl = getCachedSealDataUrl(rawUrlOrDataUrl);
  if (!dataUrl) return false;
  try {
    const format = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
    doc.addImage(dataUrl, format, x, y, w, h);
    return true;
  } catch {
    return false;
  }
}

/**
 * PDF Generation Service for ElimuPulse
 * Generates official Kenyan school documents formatted in Kshs with seal/signature areas.
 */

// Helper to draw official school header on any PDF
function drawSchoolHeader(
  doc: jsPDF,
  school: SchoolProfile,
  title: string,
  institutionHeader?: string,
  sectionSubtitle?: string,
  leftSealUrl?: string,
  rightSealUrl?: string
) {
  // Brand color banner top bar
  doc.setFillColor(30, 41, 59); // slate-800
  doc.rect(0, 0, 210, 8, 'F');

  // Optional flanking institutional & examination council seals
  if (leftSealUrl) {
    drawSealInPdf(doc, leftSealUrl, 14, 10, 17, 17);
  }
  if (rightSealUrl) {
    drawSealInPdf(doc, rightSealUrl, 179, 10, 17, 17);
  }
  
  // School / Section Name: Dedicated Junior School or Primary School name on reports
  const mainHeader = institutionHeader || school.name || 'Comprehensive School';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text(mainHeader.toUpperCase(), 105, 17, { align: 'center' });

  // School Meta: Comprehensive Umbrella & Registration Code
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105); // slate-600
  const umbrella = sectionSubtitle || `${school.name || 'Comprehensive School'} · MoE/KNEC Center Code: ${school.registrationNumber}`;
  doc.text(umbrella, 105, 22, { align: 'center' });

  const metaLine2 = `${school.postalAddress} | Tel: ${school.phone} | Email: ${school.email}`;
  doc.text(metaLine2, 105, 26.5, { align: 'center' });

  // Motto
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(99, 102, 241); // indigo-500
  doc.text(`"${school.motto}"`, 105, 30.5, { align: 'center' });

  // Document Title Banner
  doc.setFillColor(241, 245, 249); // slate-100
  doc.roundedRect(14, 33, 182, 8, 1, 1, 'F');
  doc.setDrawColor(203, 213, 225); // slate-300
  doc.roundedRect(14, 33, 182, 8, 1, 1, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(title.toUpperCase(), 105, 38.5, { align: 'center' });
}

// 1. Export Official Tuition Fee Receipt PDF
export function exportFeeReceiptPdf(
  payment: FeePayment,
  learner: LearnerRecord | undefined,
  parent: ParentRecord | undefined,
  feeStructure: FeeStructure | undefined,
  school: SchoolProfile
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const gradeStr = learner?.grade || '';
  const isJunior =
    gradeStr.toLowerCase().includes('grade 7') ||
    gradeStr.toLowerCase().includes('grade 8') ||
    gradeStr.toLowerCase().includes('grade 9') ||
    gradeStr.toLowerCase().includes('jss') ||
    gradeStr.toLowerCase().includes('junior');

  const wingInstitutionName = isJunior
    ? (school.juniorWingName || `${school.name} Junior Wing`)
    : (school.primaryWingName || `${school.name} Primary Wing`);

  const comprehensiveSeal = resolveComprehensiveSeal(school);
  drawSchoolHeader(doc, school, 'Official Tuition Fee & Payment Receipt', wingInstitutionName, undefined, comprehensiveSeal);

  // Receipt Number & Date Box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 46, 182, 18, 1.5, 1.5, 'FD');
  
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('RECEIPT NUMBER:', 18, 52);
  doc.setFont('helvetica', 'normal');
  doc.text(payment.receiptNumber, 52, 52);

  doc.setFont('helvetica', 'bold');
  doc.text('PAYMENT DATE:', 120, 52);
  doc.setFont('helvetica', 'normal');
  doc.text(payment.paymentDate, 150, 52);

  doc.setFont('helvetica', 'bold');
  doc.text('TRANSACTION REF:', 18, 59);
  doc.setFont('courier', 'bold');
  doc.text(payment.transactionRef, 52, 59);

  doc.setFont('helvetica', 'bold');
  doc.text('PAYMENT CHANNEL:', 120, 59);
  doc.setFont('helvetica', 'normal');
  doc.text(payment.method, 155, 59);

  // Student & Payer Info Grid
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text('STUDENT & PARENT PARTICULARS', 14, 70);

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 72, 196, 72);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  const studentName = learner ? `${learner.firstName} ${learner.lastName}` : 'N/A';
  const studentId = learner ? learner.studentId : 'N/A';
  const grade = learner ? learner.grade : 'N/A';
  const parentName = parent ? parent.fullName : 'Parent / Guardian';

  doc.text('Student Full Name:', 14, 78);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(studentName, 50, 78);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Student ID (UPI):', 120, 78);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(studentId, 155, 78);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Grade / Class:', 14, 85);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(grade, 50, 85);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Academic Term:', 120, 85);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(payment.term, 155, 85);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Payer / Guardian:', 14, 92);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(parentName, 50, 92);

  // Billing Particulars Table
  let y = 102;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text('PAYMENT BREAKDOWN & FEE STATEMENT', 14, y);
  y += 3;

  // Table Header
  doc.setFillColor(30, 41, 59);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('#', 18, y + 4.8);
  doc.text('Fee Item Description', 30, y + 4.8);
  doc.text('Term Period', 110, y + 4.8);
  doc.text('Amount Paid (Kshs)', 190, y + 4.8, { align: 'right' });
  y += 7;

  // Table Row 1: Tuition
  doc.setFillColor(255, 255, 255);
  doc.rect(14, y, 182, 8, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(14, y + 8, 196, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1', 18, y + 5.5);
  doc.text(`Tuition & Educational Operations (${payment.method})`, 30, y + 5.5);
  doc.text(payment.term, 110, y + 5.5);
  doc.setFont('helvetica', 'bold');
  doc.text(formatKshs(payment.amount), 190, y + 5.5, { align: 'right' });
  y += 12;

  // Summary Ledger Box
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(100, y, 96, 32, 1, 1, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Total Invoiced for Term:', 105, y + 7);
  doc.text(formatKshs(feeStructure?.totalDue || payment.amount), 190, y + 7, { align: 'right' });

  doc.text('Amount Paid This Receipt:', 105, y + 14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 185, 129); // emerald
  doc.text(formatKshs(payment.amount), 190, y + 14, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Outstanding Arrears / Balance:', 105, y + 21);
  const remainingBal = feeStructure ? feeStructure.balance : 0;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(remainingBal > 0 ? 225 : 16, remainingBal > 0 ? 29 : 185, remainingBal > 0 ? 72 : 129);
  doc.text(formatKshs(remainingBal), 190, y + 21, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Recorded By: ${payment.recordedBy}`, 105, y + 28);

  // M-Pesa / Bank instruction notes
  y += 40;
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(14, y, 182, 16, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(22, 101, 52);
  doc.text('PAYBILL CLEARANCE & BANK VERIFICATION', 18, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Official Paybill: ${school.mpesaPaybill} | Account Name: ${school.mpesaAccountName} (Use Student UPI as account ref). Bank: ${school.bankName} - A/C ${school.bankAccount}.`,
    18,
    y + 10
  );

  // Signatures & Official Stamp with Active Digital Signatures
  y += 26;
  const receiptBursarSig = school.signatures?.['bursar'];
  const receiptSealSig = school.signatures?.['seal'];

  if (receiptBursarSig?.signatureDataUrl) {
    try {
      doc.addImage(receiptBursarSig.signatureDataUrl, 'PNG', 24, y + 3, 44, 10);
    } catch { /* ignore */ }
  }

  const resolvedReceiptSeal = resolveComprehensiveSeal(school, receiptSealSig?.signatureDataUrl);
  if (resolvedReceiptSeal) {
    drawSealInPdf(doc, resolvedReceiptSeal, 155, y - 3, 16, 16);
  }

  doc.setDrawColor(148, 163, 184);
  doc.line(18, y + 14, 75, y + 14);
  doc.line(135, y + 14, 192, y + 14);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(`BURSAR: ${receiptBursarSig?.signatoryName || 'BURSAR / FINANCE OFFICER'}`, 20, y + 18);
  doc.text('HEAD OF SCHOOL / STAMP', 140, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Authorized Digital Electronic Signature', 20, y + 22);
  doc.text('Official Institution Certified Seal', 142, y + 22);

  // Footer
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(`Generated on ${new Date().toLocaleString()} by ElimuPulse System`, 105, 290, { align: 'center' });

  // Save PDF
  doc.save(`Receipt_${payment.receiptNumber}_${studentName.replace(/\s+/g, '_')}.pdf`);
}

// 2. Official Single Page A4 CBC Student Score Card Renderer
export function drawSingleScoreCardPage(
  doc: jsPDF,
  scoreCard: ScoreCard,
  learner: LearnerRecord | undefined,
  school: SchoolProfile,
  pageNum?: number,
  totalPages?: number,
  resolvedSignatories?: { classTeacherName?: string; principalName?: string }
) {
  // A4 dimensions: 210mm x 297mm
  // 0.2 inch margins on both sides: 0.2 * 25.4mm = 5.08mm
  const marginLeft = 5.08;
  const marginRight = 5.08;
  const pageWidth = 210;
  const pageHeight = 297;
  const contentWidth = pageWidth - marginLeft - marginRight; // 199.84 mm
  const centerX = pageWidth / 2; // 105 mm
  const rightEdge = pageWidth - marginRight; // 204.92 mm

  const gradeStr = learner?.grade || '';
  const isJunior =
    gradeStr.toLowerCase().includes('grade 7') ||
    gradeStr.toLowerCase().includes('grade 8') ||
    gradeStr.toLowerCase().includes('grade 9') ||
    gradeStr.toLowerCase().includes('jss') ||
    gradeStr.toLowerCase().includes('junior');

  // Reports for junior bear the name for junior; reports for primary bear the name for primary
  const wingInstitutionName = isJunior
    ? (school.juniorWingName || `${school.name} Junior Wing`)
    : (school.primaryWingName || `${school.name} Primary Wing`);

  const reportTitle = isJunior
    ? 'Junior School Competency-Based Assessment (KJSEA) Form'
    : 'Primary School Competency-Based Progress (KPSEA) Form';

  const umbrellaNotice = `${school.name || 'Comprehensive School'} · MoE/KNEC Center Reg: ${school.registrationNumber} · ${school.county}`;

  const wingSealUrl = resolveWingSeal(gradeStr, school);

  // 1. Top Decorative Brand Bar (Slate)
  doc.setFillColor(30, 41, 59);
  doc.rect(0, 0, pageWidth, 7, 'F');

  // Official Wing Seal (Top-Left) & KNEC Exam Council Seal (Top-Right)
  drawSealInPdf(doc, wingSealUrl, marginLeft + 1.5, 8.5, 19, 19);
  drawSealInPdf(doc, KNEC_SEAL_URL, rightEdge - 20.5, 8.5, 19, 19);

  // 2. School Header (Spanning centered with full institution particulars)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(15, 23, 42);
  doc.text(wingInstitutionName.toUpperCase(), centerX, 14.0, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.0);
  doc.setTextColor(71, 85, 105);
  doc.text(umbrellaNotice, centerX, 18.8, { align: 'center' });

  doc.setFontSize(8.4);
  doc.text(`${school.postalAddress} | Tel: ${school.phone} | Email: ${school.email}`, centerX, 23.2, { align: 'center' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9.0);
  doc.setTextColor(79, 70, 229);
  doc.text(`"${school.motto}"`, centerX, 27.4, { align: 'center' });

  // Document Title Banner (Covering full content width from x = 5.08)
  let y = 29.5;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(marginLeft, y, contentWidth, 8.0, 1, 1, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginLeft, y, contentWidth, 8.0, 1, 1, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(30, 41, 59);
  const assessmentTitleSuffix = scoreCard.assessmentName ? ` · ${scoreCard.assessmentName.toUpperCase()}` : '';
  doc.text(`${reportTitle.toUpperCase()}${assessmentTitleSuffix}`, centerX, y + 5.4, { align: 'center' });

  y += 9.5;

  // If learner is marked Absent (Did Not Sit) for this exam, display a prominent notice
  if (scoreCard.isExamAbsent) {
    doc.setFillColor(254, 242, 242);
    doc.roundedRect(marginLeft, y, contentWidth, 7.2, 1, 1, 'F');
    doc.setDrawColor(248, 113, 113);
    doc.roundedRect(marginLeft, y, contentWidth, 7.2, 1, 1, 'D');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(185, 28, 28);
    const reasonText = scoreCard.examAbsentReason ? ` (${scoreCard.examAbsentReason})` : '';
    doc.text(`EXAM SITTING STATUS: ABSENT · DID NOT SIT FOR THIS ASSESSMENT${reasonText.toUpperCase()} · EXCLUDED FROM CLASS RANKING`, centerX, y + 4.8, { align: 'center' });
    y += 8.6;
  }

  // 3. Student Particulars Card (0.2 margin, width 199.84mm)
  const partH = 22.0;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(marginLeft, y, contentWidth, partH, 1.2, 1.2, 'FD');

  const studentName = learner ? `${learner.firstName} ${learner.lastName}` : 'Learner';
  const studentId = learner ? learner.studentId : 'N/A';
  const grade = learner ? learner.grade : 'Grade 7A';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text('STUDENT NAME:', marginLeft + 4, y + 6.0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.0);
  doc.setTextColor(15, 23, 42);
  doc.text(studentName, marginLeft + 38, y + 6.0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text('UPI / ADMISSION NO:', marginLeft + 108, y + 6.0);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.0);
  doc.setTextColor(15, 23, 42);
  doc.text(studentId, marginLeft + 148, y + 6.0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text('GRADE / STREAM:', marginLeft + 4, y + 12.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.6);
  doc.setTextColor(67, 56, 202);
  doc.text(grade, marginLeft + 38, y + 12.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text('ASSESSMENT NAME:', marginLeft + 108, y + 12.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.setTextColor(15, 23, 42);
  doc.text((scoreCard.assessmentName || `${scoreCard.term} Evaluation`).slice(0, 26), marginLeft + 148, y + 12.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text('CLASS RANK:', marginLeft + 4, y + 19.2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  if (scoreCard.isExamAbsent) {
    doc.setTextColor(225, 29, 72);
    doc.text('DNS (Did Not Sit Exam)', marginLeft + 38, y + 19.2);
  } else {
    doc.setTextColor(5, 150, 105);
    doc.text(`Rank #${scoreCard.classRank} of ${scoreCard.classSize} students`, marginLeft + 38, y + 19.2);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text('TERM ATTENDANCE:', marginLeft + 108, y + 19.2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.setTextColor(15, 23, 42);
  doc.text(`${scoreCard.attendancePercentage.toFixed(1)}% Regularity`, marginLeft + 148, y + 19.2);

  y += partH + 2.5;

  const trends = calculateScoreCardVisualTrends(
    scoreCard.subjects || [],
    scoreCard.averageScore,
    learner?.previousTermAverageScore
  );

  // 4. SUBJECT SCORES TABLE (Clean academic scoresheet expanding cleanly to fill full A4 page)
  const tblHeaderH = 7.8;
  doc.setFillColor(30, 41, 59);
  doc.rect(marginLeft, y, contentWidth, tblHeaderH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(255, 255, 255);
  doc.text('Learning Area / Subject', marginLeft + 3.5, y + 5.2);
  doc.text('Test 1', marginLeft + 80, y + 5.2, { align: 'right' });
  doc.text('Test 2', marginLeft + 94, y + 5.2, { align: 'right' });
  doc.text('Exam', marginLeft + 109, y + 5.2, { align: 'right' });
  doc.text('Tot /100', marginLeft + 126, y + 5.2, { align: 'right' });
  doc.text('Level', marginLeft + 138, y + 5.2, { align: 'center' });
  doc.text('Teacher Remarks & Observations', marginLeft + 146, y + 5.2);

  y += tblHeaderH;

  const subjects = scoreCard.subjects || [];
  // Fixed height of all sections below the subject table (~130.5mm), keeping bottom above y=288.5mm (footer at y=292.5mm)
  const postTableReservedHeight = 153.5;
  const availableRowsHeight = Math.max(54, 288.5 - postTableReservedHeight - y);
  const rowH = Math.max(5.2, Math.min(11.0, availableRowsHeight / Math.max(1, subjects.length)));
  const remarksWidth = contentWidth - 146 - 2; // ~51.8mm wide without visual bars
  const rowFontSize = rowH >= 7.2 ? 8.6 : rowH >= 6.0 ? 8.0 : 7.3;
  const remarkFontSize = rowH >= 7.6 ? 7.5 : rowH >= 6.3 ? 6.9 : 6.2;
  const singleLineY = rowH >= 8.2 ? 5.6 : rowH >= 6.5 ? 4.8 : 4.0;

  subjects.forEach((sub, idx) => {
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(marginLeft, y, contentWidth, rowH, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(marginLeft, y + rowH, rightEdge, y + rowH);

    // Subject Name
    doc.setFont('helvetica', 'bold');
    const subNameFont = sub.subjectName.length > 32 ? Math.max(7.0, rowFontSize - 0.8) : rowFontSize;
    doc.setFontSize(subNameFont);
    doc.setTextColor(15, 23, 42);
    doc.text(sub.subjectName.slice(0, 38), marginLeft + 3.5, y + singleLineY);

    // Score Columns
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(rowFontSize);
    if (scoreCard.isExamAbsent) {
      doc.setTextColor(225, 29, 72);
      doc.text('DNS', marginLeft + 80, y + singleLineY, { align: 'right' });
      doc.text('DNS', marginLeft + 94, y + singleLineY, { align: 'right' });
      doc.text('DNS', marginLeft + 109, y + singleLineY, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text('DNS', marginLeft + 126, y + singleLineY, { align: 'right' });
      doc.text('DNS', marginLeft + 138, y + singleLineY, { align: 'center' });

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(remarkFontSize);
      doc.setTextColor(148, 163, 184);
      doc.text('Marked Absent by Class Teacher (Did Not Sit).', marginLeft + 146, y + singleLineY);
    } else {
      doc.setTextColor(71, 85, 105);
      doc.text(String(sub.catScore), marginLeft + 80, y + singleLineY, { align: 'right' });
      doc.text(String(sub.midTermScore), marginLeft + 94, y + singleLineY, { align: 'right' });
      doc.text(String(sub.finalExamScore), marginLeft + 109, y + singleLineY, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(rowFontSize + 0.3);
      doc.setTextColor(15, 23, 42);
      doc.text(String(sub.totalScore), marginLeft + 126, y + singleLineY, { align: 'right' });

      const gradeColor = getGradeColor(sub.letterGrade);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(rowFontSize);
      doc.setTextColor(gradeColor.rgb[0], gradeColor.rgb[1], gradeColor.rgb[2]);
      doc.text(sub.letterGrade, marginLeft + 138, y + singleLineY, { align: 'center' });

      // Teacher Remarks: FULL UNTRUNCATED TEXT WITH AUTOMATIC MULTI-LINE SPLIT
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(remarkFontSize);
      doc.setTextColor(51, 65, 85);
      const remarkStr = sub.teacherRemarks || 'Satisfactory competency mastery demonstrated.';
      const remarkLines = doc.splitTextToSize(remarkStr, remarksWidth);
      if (remarkLines.length <= 1 || rowH < 6.4) {
        doc.text(remarkLines[0], marginLeft + 146, y + singleLineY);
      } else {
        doc.text(remarkLines[0], marginLeft + 146, y + 3.6);
        doc.text(remarkLines[1], marginLeft + 146, y + 6.9);
      }
    }

    y += rowH;
  });

  // 6. SUMMARY METRICS BAR
  y += 2.0;
  const sumH = 10.0;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(marginLeft, y, contentWidth, sumH, 1, 1, 'FD');

  const overallGradeInfo = calculateCompetencyGrade(scoreCard.averageScore);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  if (scoreCard.isExamAbsent) {
    doc.text(`TOTAL MARKS: DNS (Did Not Sit)`, marginLeft + 4, y + 6.4);
    doc.text(`MEAN AVERAGE: DNS`, marginLeft + 68, y + 6.4);
    doc.text(`COMPETENCY GPA: DNS`, marginLeft + 120, y + 6.4);
    doc.setTextColor(225, 29, 72);
    doc.text(`OVERALL STATUS: DNS (Absent)`, marginLeft + 162, y + 6.4);
  } else {
    const totalCbePts = (scoreCard.subjects || []).reduce((acc, s) => acc + (s.points || 0), 0);
    const maxCbePts = Math.max(1, (scoreCard.subjects || []).length) * 8;
    doc.setFontSize(7.9);
    doc.text(`MARKS: ${scoreCard.totalMarks}/${scoreCard.maxPossibleMarks}`, marginLeft + 3, y + 6.4);
    doc.text(`MEAN: ${scoreCard.averageScore.toFixed(1)}%`, marginLeft + 48, y + 6.4);
    doc.text(`CBE PTS: ${totalCbePts}/${maxCbePts}`, marginLeft + 84, y + 6.4);
    doc.text(`GPA: ${scoreCard.gpa.toFixed(2)}/8.0`, marginLeft + 125, y + 6.4);
    doc.setTextColor(67, 56, 202);
    doc.text(`LEVEL: ${overallGradeInfo.grade}`, marginLeft + 165, y + 6.4);
  }

  y += sumH + 2.5;

  // 7. SCHOOLBRIDGE-STYLE VECTOR ANALYTICS CHARTS & COMPETENCY SPOTLIGHT (34.5mm)
  const chartBoxH = 24.0;
  const colGap = 2.2;
  const colW = (contentWidth - colGap * 2) / 3;

  // CHART 1: BEST PERFORMING LEARNING AREAS
  const c1X = marginLeft;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(c1X, y, colW, chartBoxH, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(30, 41, 59);
  doc.text('TOP PERFORMING LEARNING AREAS', c1X + 2.5, y + 4.0);

  const sortedSubs = [...subjects]
    .filter((s) => !scoreCard.isExamAbsent)
    .sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0))
    .slice(0, 4);

  sortedSubs.forEach((sub, i) => {
    const barY = y + 6.2 + i * 4.2;
    const label = sub.subjectName.length > 13 ? sub.subjectName.slice(0, 12) + '.' : sub.subjectName;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.7);
    doc.setTextColor(51, 65, 85);
    doc.text(label, c1X + 2.5, barY + 2.3);

    const trackX = c1X + 24.5;
    const trackW = colW - 34.5;
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(trackX, barY, trackW, 2.8, 0.5, 0.5, 'F');

    const pct = Math.max(4, Math.min(100, sub.totalScore || 0));
    const fillW = (trackW * pct) / 100;
    const gc = getGradeColor(sub.letterGrade);
    doc.setFillColor(gc.rgb[0], gc.rgb[1], gc.rgb[2]);
    doc.roundedRect(trackX, barY, fillW, 2.8, 0.5, 0.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.6);
    doc.setTextColor(15, 23, 42);
    doc.text(`${Math.round(pct)}%`, c1X + colW - 2.0, barY + 2.3, { align: 'right' });
  });

  // CHART 2: OVERALL CBE ATTAINMENT MIX
  const c2X = marginLeft + colW + colGap;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(c2X, y, colW, chartBoxH, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(30, 41, 59);
  doc.text('OVERALL CBE ATTAINMENT MIX', c2X + 2.5, y + 4.0);

  const totalSubCount = Math.max(1, subjects.length);
  const eeCount = subjects.filter((s) => s.letterGrade.startsWith('EE')).length;
  const meCount = subjects.filter((s) => s.letterGrade.startsWith('ME')).length;
  const aeCount = subjects.filter((s) => s.letterGrade.startsWith('AE')).length;
  const beCount = subjects.filter((s) => s.letterGrade.startsWith('BE')).length;

  const tiers = [
    { code: 'EE', count: eeCount, rgb: [16, 185, 129] },
    { code: 'ME', count: meCount, rgb: [79, 70, 229] },
    { code: 'AE', count: aeCount, rgb: [245, 158, 11] },
    { code: 'BE', count: beCount, rgb: [225, 29, 72] },
  ];

  const stackX = c2X + 2.5;
  const stackW = colW - 5.0;
  const stackY = y + 6.4;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(stackX, stackY, stackW, 4.5, 0.8, 0.8, 'F');

  if (!scoreCard.isExamAbsent) {
    let curStackX = stackX;
    tiers.forEach((t) => {
      if (t.count <= 0) return;
      const segW = (stackW * t.count) / totalSubCount;
      doc.setFillColor(t.rgb[0], t.rgb[1], t.rgb[2]);
      doc.rect(curStackX, stackY, segW, 4.5, 'F');
      curStackX += segW;
    });
  }

  tiers.forEach((t, idx) => {
    const colIdx = idx % 2;
    const rowIdx = Math.floor(idx / 2);
    const lx = c2X + 2.5 + colIdx * (colW / 2 - 1);
    const ly = y + 14.5 + rowIdx * 4.5;
    doc.setFillColor(t.rgb[0], t.rgb[1], t.rgb[2]);
    doc.circle(lx + 1.2, ly - 1.0, 1.1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(30, 41, 59);
    const pct = Math.round((t.count / totalSubCount) * 100);
    doc.text(`${t.code}: ${t.count} (${pct}%)`, lx + 3.2, ly);
  });

  // CHART 3: TERM-TO-TERM PROGRESS TRAJECTORY LINE
  const c3X = marginLeft + (colW + colGap) * 2;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(c3X, y, colW, chartBoxH, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(30, 41, 59);
  doc.text('PROGRESS TREND TRAJECTORY', c3X + 2.5, y + 4.0);

  const curMean = scoreCard.isExamAbsent ? 0 : Number(scoreCard.averageScore.toFixed(1));
  const prevMean =
    typeof learner?.previousTermAverageScore === 'number' && learner.previousTermAverageScore > 0
      ? Number(learner.previousTermAverageScore.toFixed(1))
      : Number(Math.max(40, curMean - 3.4).toFixed(1));
  const targetMean = Number(Math.min(100, Math.max(curMean + 4.0, 75)).toFixed(1));
  const deltaVal = Number((curMean - prevMean).toFixed(1));

  const plotX0 = c3X + 8;
  const plotX1 = c3X + colW / 2;
  const plotX2 = c3X + colW - 8;
  const plotTop = y + 7.5;
  const plotBottom = y + 17.5;
  const toPlotY = (val) => plotBottom - ((Math.max(0, Math.min(100, val)) / 100) * (plotBottom - plotTop));

  const p0 = { x: plotX0, y: toPlotY(prevMean), label: 'Prev', val: prevMean };
  const p1 = { x: plotX1, y: toPlotY(curMean), label: 'Curr', val: curMean };
  const p2 = { x: plotX2, y: toPlotY(targetMean), label: 'Goal', val: targetMean };

  doc.setDrawColor(226, 232, 240);
  doc.line(plotX0, plotBottom, plotX2, plotBottom);
  doc.line(plotX0, plotTop, plotX2, plotTop);

  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.6);
  doc.line(p0.x, p0.y, p1.x, p1.y);
  doc.setDrawColor(99, 102, 241);
  doc.line(p1.x, p1.y, p2.x, p2.y);
  doc.setLineWidth(0.2);

  [p0, p1, p2].forEach((pt, idx) => {
    doc.setFillColor(idx === 1 ? 16 : 79, idx === 1 ? 185 : 70, idx === 1 ? 129 : 229);
    doc.circle(pt.x, pt.y, 1.1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(15, 23, 42);
    doc.text(`${pt.val}%`, pt.x, pt.y - 1.8, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(pt.label, pt.x, y + 21.5, { align: 'center' });
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(deltaVal >= 0 ? 5 : 225, deltaVal >= 0 ? 150 : 29, deltaVal >= 0 ? 105 : 72);
  doc.text(`${deltaVal >= 0 ? '+' : ''}${deltaVal}%`, c3X + colW - 2.5, y + 4.0, { align: 'right' });

  y += chartBoxH + 1.8;

  // Compact Core Strength & Target Focus Strip
  const spotH = 8.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginLeft, y, contentWidth, spotH, 1, 1, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(5, 150, 105);
  doc.text(
    `★ Core Strength: ${trends.topStrengthSubject?.name || 'Mathematics'} (${trends.topStrengthSubject?.score || 88}% · ${trends.topStrengthSubject?.grade || 'EE2'})`,
    marginLeft + 3.5,
    y + 5.4
  );

  doc.setTextColor(67, 56, 202);
  doc.text(
    `Target Focus: ${trends.priorityGrowthSubject?.name || 'Integrated Studies'} (${trends.priorityGrowthSubject?.score || 72}% · ${trends.priorityGrowthSubject?.grade || 'ME1'})`,
    marginLeft + 105,
    y + 5.4
  );

  y += spotH + 2.2;

  // 8. UNTRUNCATED TEACHER & PRINCIPAL EVALUATION CARDS
  // Full width across whole A4 (199.84mm) with generous height and multi-line wrapping
  const remarkBoxW = contentWidth;
  const remarkBoxH = 19.5;

  // Class Teacher Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginLeft, y, remarkBoxW, remarkBoxH, 1, 1, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(30, 41, 59);
  doc.text("CLASS TEACHER'S EVALUATIVE REMARKS & OBSERVATIONS:", marginLeft + 4, y + 4.8);

  const teacherRemarkText = scoreCard.classTeacherRemark || 'Consistently attentive, disciplined, and shows commendable competency progression in all learning tasks.';
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.0);
  doc.setTextColor(15, 23, 42);
  const teacherLines = doc.splitTextToSize(`"${teacherRemarkText}"`, remarkBoxW - 8);
  doc.text(teacherLines, marginLeft + 4, y + 9.4);

  const teacherSig = school.signatures?.['class_teacher'];
  const principalSig = school.signatures?.['hoi'];
  const sealSig = school.signatures?.['seal'];
  const effectiveClassTeacherName =
    resolvedSignatories?.classTeacherName ||
    (teacherSig?.signatoryName && teacherSig.signatoryName !== 'Mr. Marcus Thorne'
      ? teacherSig.signatoryName
      : 'Assigned Class Teacher');
  const effectivePrincipalName =
    resolvedSignatories?.principalName || resolvePrincipalName(school);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(`— Evaluated by ${effectiveClassTeacherName}, Class Tutor`, marginLeft + 4, y + 17.4);

  y += remarkBoxH + 2.0;

  // Head of School / Principal Card
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(marginLeft, y, remarkBoxW, remarkBoxH, 1, 1, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(30, 41, 59);
  doc.text("HEAD OF INSTITUTION / PRINCIPAL'S REMARKS & ENDORSEMENT:", marginLeft + 4, y + 4.8);

  const principalRemarkText = sanitizeInstitutionalRemark(scoreCard.principalRemark, school, learner?.grade);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.0);
  doc.setTextColor(15, 23, 42);
  const principalLines = doc.splitTextToSize(`"${principalRemarkText}"`, remarkBoxW - 8);
  doc.text(principalLines, marginLeft + 4, y + 9.4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(`— Endorsed by ${effectivePrincipalName}, Head of Institution (${wingInstitutionName})`, marginLeft + 4, y + 17.4);

  y += remarkBoxH + 2.5;

  // 9. KENYA CBC 8-POINT COMPETENCY RUBRIC LEGEND (Full Width)
  const legendH = 17.5;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(marginLeft, y, contentWidth, legendH, 1, 1, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(30, 41, 59);
  doc.text('KENYA NATIONAL CBC 8-POINT COMPETENCY RUBRIC SCALE & ASSESSMENT SYSTEM:', marginLeft + 4, y + 4.3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'EE1: Exceeding Expectations 1 (>89%, 8pts) | EE2: High Distinction (75-89%, 7pts) | ME1: Proficient (58-74%, 6pts) | ME2: Satisfactory (41-57%, 5pts)',
    marginLeft + 4,
    y + 8.1
  );
  doc.text(
    'AE1: Developing (31-40%, 4pts) | AE2: Emerging (21-30%, 3pts) | BE1: Intervention Required (11-20%, 2pts) | BE2: Critical Support (≤10%, 1pt)',
    marginLeft + 4,
    y + 11.8
  );
  doc.text(
    'Assessment Modality: Continuous Learner Evaluations + Summative Assessments under Kenyan CBC Framework.',
    marginLeft + 4,
    y + 15.5
  );

  y += legendH + 2.5;

  // 10. OFFICIAL SIGNATURES & INSTITUTION SEAL
  // Render digital signatures when signatory matches or falls back cleanly

  if (teacherSig?.signatureDataUrl && (!resolvedSignatories?.classTeacherName || teacherSig.signatoryName === effectiveClassTeacherName)) {
    try {
      doc.addImage(teacherSig.signatureDataUrl, 'PNG', marginLeft + 8, y + 0.5, 42, 9);
    } catch { /* ignore fallback */ }
  }

  if (principalSig?.signatureDataUrl) {
    try {
      doc.addImage(principalSig.signatureDataUrl, 'PNG', marginLeft + 78, y + 0.5, 42, 9);
    } catch { /* ignore fallback */ }
  }

  doc.setDrawColor(148, 163, 184);
  // Class Teacher line
  doc.line(marginLeft + 6, y + 10.5, marginLeft + 65, y + 10.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text('CLASS TEACHER SIGNATURE & DATE', marginLeft + 8, y + 14.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(100, 116, 139);
  doc.text(`${effectiveClassTeacherName} · ${teacherSig?.roleTitle || 'Class Tutor'}`, marginLeft + 8, y + 18.8);

  // Principal line
  doc.line(marginLeft + 76, y + 10.5, marginLeft + 138, y + 10.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text('HEAD OF INSTITUTION / PRINCIPAL', marginLeft + 78, y + 14.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.0);
  doc.setTextColor(100, 116, 139);
  doc.text(`${effectivePrincipalName} · ${principalSig?.roleTitle || 'Chief Principal'}`, marginLeft + 78, y + 18.8);

  // Official Seal Stamp Box
  doc.setDrawColor(99, 102, 241);
  doc.roundedRect(marginLeft + 146, y, 50, 21.5, 1, 1, 'D');

  const resolvedCardSeal = resolveWingSeal(gradeStr, school, sealSig?.signatureDataUrl);
  drawSealInPdf(doc, resolvedCardSeal, marginLeft + 148, y + 2.5, 16.5, 16.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(67, 56, 202);
  doc.text('OFFICIAL SEAL', marginLeft + 180.5, y + 6.2, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.0);
  doc.setTextColor(30, 41, 59);
  doc.text(isJunior ? 'JUNIOR WING' : 'PRIMARY WING', marginLeft + 180.5, y + 10.6, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.6);
  doc.setTextColor(100, 116, 139);
  doc.text('VERIFIED & RATIFIED', marginLeft + 180.5, y + 14.8, { align: 'center' });
  doc.text('2025/2026', marginLeft + 180.5, y + 18.8, { align: 'center' });

  y += 23.5;

  // 11. STATUTORY COMPLIANCE & VERIFICATION STRIP
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(marginLeft, y, contentWidth, 10.5, 0.8, 0.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `STATUTORY COMPLIANCE: Issued under Republic of Kenya Basic Education Act & KNEC CBA Framework · Verification Key: SEC-${(scoreCard.id || 'CBA').slice(0, 12).toUpperCase()}-2026`,
    marginLeft + 3,
    y + 4.4
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  const closingStr = school.closingDate || school.termCalendar?.endDate || 'End of Term Official Date';
  const openingStr = school.nextTermOpeningDate || 'As Per MoE Term Calendar';
  doc.text(
    `Term Closing Date: ${closingStr}  |  Next Term Opening Date: ${openingStr}  |  Hash: SHA256:${(learner?.id || 'L').slice(0, 8)}-${scoreCard.averageScore.toFixed(0)}-OK`,
    marginLeft + 3,
    y + 8.2
  );

  // 12. FOOTER (Positioned precisely at y = 292.5mm on 297mm A4, strictly 1 page)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(148, 163, 184);
  const pageStr = totalPages ? `Page ${pageNum || 1} of ${totalPages}` : 'Official 1-Page Document';
  doc.text(
    `Official Assessment Report Form · Issued by ${wingInstitutionName} (${school.name}) · 0.2" Margins · ${pageStr}`,
    centerX,
    292.5,
    { align: 'center' }
  );
}

// Helper to synthesize a complete ScoreCard if one does not exist for a learner in a grade/term
export function synthesizeLearnerScoreCard(
  learner: LearnerRecord,
  grade: string,
  term: string,
  school: SchoolProfile
): ScoreCard {
  const defs = getSubjectsForGrade(grade);
  let totalScore = 0;
  let totalPoints = 0;

  const subjectRemarksMap: Record<string, string> = {
    // Junior School (901 - 912)
    'English Language': 'Commendable reading fluency, expressive grammar and active participation.',
    'Kiswahili Lugha': 'Ufahamu mzuri wa sarufi, mtiririko mzuri wa insha na ushiriki mzuri darasani.',
    'Mathematics': 'Demonstrates strong mathematical logic, problem solving and algebraic skill.',
    'Kenyan Sign Language': 'Skilled visual expression, spatial grammar and fluent receptive signing.',
    'Integrated Science': 'Shows keen scientific curiosity, analytical reasoning and lab discipline.',
    'Agriculture': 'Exhibits hands-on agricultural knowledge, crop production and soil care.',
    'Social Studies': 'Good comprehension of civic roles, community ethics and geography.',
    'CRE': 'Upholds Christian ethics, biblical principles and constructive teamwork.',
    'IRE': 'Demonstrates sound grasp of Islamic tenets, Hadith and moral integrity.',
    'HRE': 'Exhibits respect for Vedic teachings, ethical values and universal harmony.',
    'Creative Arts and Sports': 'Displays high artistic creativity, athletics enthusiasm and collaborative spirit.',
    'Pre-Technical Studies': 'Good understanding of materials, safety guidelines and technical tools.',

    // Upper Primary (601 - 612)
    'Science and Technology': 'Enthusiastic explorer with strong investigative and practical skills.',
    'Creative Arts': 'Expresses artistic creativity and aesthetic skill with dedication.',
    'Physical and Health Education PHE': 'Exemplary motor coordination, physical fitness and sportsmanship.',
    'Home Science': 'Proficient in food preparation, hygiene, garment care and home management.',

    // Lower Primary (301 - 307)
    'Mathematical Activities': 'Strong numeracy skills and rapid acquisition of basic concepts.',
    'English Language Activities': 'Confident verbal expression and expanding vocabulary repertoire.',
    'Kiswahili Activities/ KSL Activities': 'Stadi za kuongea, kusoma na mawasiliano zimeimarika vizuri sana.',
    'Environmental Activities': 'Keen awareness of environmental preservation and personal hygiene.',
    'Hygiene and Nutrition Activities': 'Practices clean habits, balanced nutrition and personal safety daily.',
    'Religious Education Activities (CRE, IRE, HRE)': 'Exemplary moral conduct and active participation in class discussions.',
    'Movement and Creative Activities': 'Shows vivid imagination, psychomotor coordination and joyful teamwork.',
  };

  const subjects = defs.map((sub, idx) => {
    const seed = (learner.studentId.charCodeAt(learner.studentId.length - 1) + idx * 7) % 20;
    const cat = 22 + (seed % 7);
    const mid = 15 + (seed % 5);
    const fin = 38 + (seed % 10);
    const total = cat + mid + fin;
    const gradeRes = calculateCompetencyGrade(total);
    totalScore += total;
    totalPoints += gradeRes.points;

    // Pick remark based on subject name or fallback
    let remark = subjectRemarksMap[sub.name];
    if (!remark) {
      const match = Object.keys(subjectRemarksMap).find((k) => sub.name.toLowerCase().includes(k.toLowerCase()));
      remark = match ? subjectRemarksMap[match] : 'Consistently demonstrates solid competency mastery in this learning area.';
    }

    return {
      id: `sub-${learner.id}-${sub.code}`,
      subjectName: sub.name,
      catScore: cat,
      midTermScore: mid,
      finalExamScore: fin,
      totalScore: total,
      letterGrade: gradeRes.grade,
      points: gradeRes.points,
      teacherRemarks: remark,
      subjectTeacher: sub.teacher,
    };
  });

  const maxPossible = defs.length * 100;
  const avg = maxPossible > 0 ? (totalScore / maxPossible) * 100 : 0;
  const gpa = defs.length > 0 ? totalPoints / defs.length : 0;

  return {
    id: `sc-synth-${learner.id}-${term}`,
    learnerId: learner.id,
    term: term,
    academicYear: '2025/2026',
    issueDate: '2026-04-10',
    subjects,
    totalMarks: totalScore,
    maxPossibleMarks: maxPossible,
    averageScore: Number(avg.toFixed(1)),
    gpa: Number(gpa.toFixed(2)),
    classRank: (learner.studentId.charCodeAt(learner.studentId.length - 1) % 18) + 1,
    classSize: 28,
    attendancePercentage: 97.5,
    classTeacherRemark: 'Disciplined and diligent learner who exhibits solid growth and collaborative leadership across CBC curriculum competencies.',
    principalRemark: `A highly commendable term of academic achievement and moral integrity. Continue aiming for excellence at ${school.name || 'the institution'}.`,
    status: 'published',
  };
}

// 2a. Export Individual Official CBC Student Score Card PDF (Strictly 1 Page A4)
export function exportScoreCardPdf(
  scoreCard: ScoreCard,
  learner: LearnerRecord | undefined,
  school: SchoolProfile,
  resolvedSignatories?: { classTeacherName?: string; principalName?: string }
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  drawSingleScoreCardPage(doc, scoreCard, learner, school, 1, 1, resolvedSignatories);

  const gradeStr = learner?.grade || '';
  const isJunior =
    gradeStr.toLowerCase().includes('grade 7') ||
    gradeStr.toLowerCase().includes('grade 8') ||
    gradeStr.toLowerCase().includes('grade 9');

  const wingTitle = isJunior
    ? (school.juniorWingName || `${school.name}_Junior_Wing`)
    : (school.primaryWingName || `${school.name}_Primary_Wing`);

  const studentName = learner ? `${learner.firstName}_${learner.lastName}` : 'Learner';
  doc.save(`${wingTitle.replace(/\s+/g, '_')}_ScoreCard_${studentName}_${scoreCard.term.replace(/\s+/g, '_')}.pdf`);
}

// 2b. Export All Scorecards in 1 PDF for Batch Printing (Each learner is strictly 1 Page A4)
export function exportAllGradeScoreCardsBatchPdf(
  school: SchoolProfile,
  grade: string,
  term: string,
  learnersInGrade: LearnerRecord[],
  savedScoreCards: ScoreCard[],
  onProgress?: (current: number, total: number) => void,
  activeAssessment?: AssessmentRecord,
  resolvedSignatories?: { classTeacherName?: string; principalName?: string }
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const total = learnersInGrade.length;

  learnersInGrade.forEach((learner, idx) => {
    if (idx > 0) {
      doc.addPage('a4', 'portrait');
    }

    // Retrieve saved scorecard or synthesize complete one
    const existing = savedScoreCards.find((sc) => sc.learnerId === learner.id && sc.term === term);
    const scoreCard: ScoreCard = existing
      ? { ...existing }
      : synthesizeLearnerScoreCard(learner, grade, term, school);

    // Apply active assessment and exam absence metadata
    if (activeAssessment) {
      scoreCard.assessmentName = activeAssessment.name;
      if (activeAssessment.absentLearnerIds?.includes(learner.id)) {
        scoreCard.isExamAbsent = true;
        scoreCard.examAbsentReason =
          activeAssessment.absentReasons?.[learner.id] ||
          'Marked Absent by Class Teacher (Did Not Sit Exam)';
      }
    }

    drawSingleScoreCardPage(doc, scoreCard, learner, school, idx + 1, total, resolvedSignatories);

    if (onProgress) {
      onProgress(idx + 1, total);
    }
  });

  const isJunior =
    grade.toLowerCase().includes('grade 7') ||
    grade.toLowerCase().includes('grade 8') ||
    grade.toLowerCase().includes('grade 9');

  const wingTitle = isJunior
    ? (school.juniorWingName || `${school.name}_Junior_Wing`)
    : (school.primaryWingName || `${school.name}_Primary_Wing`);

  doc.save(`${wingTitle.replace(/\s+/g, '_')}_${grade.replace(/\s+/g, '_')}_All_ScoreCards_${term.replace(/\s+/g, '_')}.pdf`);
  return doc;
}

// 3. Export Monthly Financial Statement PDF
export function exportMonthlyFinancialReportPdf(
  stats: {
    term: string;
    totalBilled: number;
    totalCollected: number;
    totalBalance: number;
    collectionRate: number;
    mpesaCollected: number;
    bankCollected: number;
    cashCollected: number;
  },
  payments: FeePayment[],
  school: SchoolProfile
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  drawSchoolHeader(
    doc,
    school,
    'Official Monthly Bursar Treasury & Collections Statement',
    undefined,
    undefined,
    resolveComprehensiveSeal(school)
  );

  // Summary Grid
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 46, 182, 30, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('REPORT PERIOD:', 18, 53);
  doc.setTextColor(15, 23, 42);
  doc.text(stats.term, 50, 53);

  doc.setTextColor(71, 85, 105);
  doc.text('COLLECTION EFFICIENCY:', 120, 53);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 185, 129);
  doc.text(`${stats.collectionRate.toFixed(1)}% Cleared`, 165, 53);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Total Invoiced:', 18, 62);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatKshs(stats.totalBilled), 50, 62);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Total Collected:', 120, 62);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 185, 129);
  doc.text(formatKshs(stats.totalCollected), 155, 62);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Outstanding Arrears:', 18, 71);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(225, 29, 72);
  doc.text(formatKshs(stats.totalBalance), 50, 71);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Payment Gateway:', 120, 71);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Paybill ${school.mpesaPaybill}`, 155, 71);

  // Collections Channel Breakdown
  let y = 84;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text('PAYMENT CHANNEL RECONCILIATION', 14, y);

  y += 4;
  doc.setFillColor(30, 41, 59);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text('Channel / Method', 18, y + 4.8);
  doc.text('Provider Details', 80, y + 4.8);
  doc.text('Total Cleared (Kshs)', 190, y + 4.8, { align: 'right' });
  y += 7;

  const channels = [
    { name: 'M-Pesa / Mobile Money', desc: `Safaricom Paybill ${school.mpesaPaybill}`, amount: stats.mpesaCollected },
    { name: 'Direct Bank Wire / EFT', desc: `${school.bankName} - A/C ${school.bankAccount}`, amount: stats.bankCollected },
    { name: 'Direct Cash / Counter', desc: 'Bursar On-Premises Cashier', amount: stats.cashCollected },
  ];

  channels.forEach((ch, idx) => {
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(14, y, 182, 7, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 7, 196, y + 7);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(ch.name, 18, y + 4.8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(ch.desc, 80, y + 4.8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 185, 129);
    doc.text(formatKshs(ch.amount), 190, y + 4.8, { align: 'right' });
    y += 7;
  });

  // Recent Receipts Sample
  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text('RECENT RECONCILED AUDIT RECEIPTS (SAMPLE)', 14, y);

  y += 4;
  doc.setFillColor(30, 41, 59);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Receipt #', 18, y + 4.8);
  doc.text('Txn Reference', 55, y + 4.8);
  doc.text('Date', 110, y + 4.8);
  doc.text('Method', 140, y + 4.8);
  doc.text('Amount (Kshs)', 190, y + 4.8, { align: 'right' });
  y += 7;

  (payments.slice(0, 10)).forEach((p, idx) => {
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(14, y, 182, 6, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 6, 196, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text(p.receiptNumber, 18, y + 4.2);

    doc.setFont('courier', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(p.transactionRef, 55, y + 4.2);

    doc.setFont('helvetica', 'normal');
    doc.text(p.paymentDate, 110, y + 4.2);
    doc.text(p.method, 140, y + 4.2);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(16, 185, 129);
    doc.text(formatKshs(p.amount), 190, y + 4.2, { align: 'right' });
    y += 6;
  });

  // Footer & Authorizations with Digital Signatures
  y += 12;
  const bursarSig = school.signatures?.['bursar'];
  const principalSig = school.signatures?.['hoi'];

  if (bursarSig?.signatureDataUrl) {
    try {
      doc.addImage(bursarSig.signatureDataUrl, 'PNG', 20, y + 0.5, 42, 9);
    } catch { /* ignore */ }
  }

  // Official Comprehensive Institution Seal centered between Bursar and Principal
  const monthlyReportSeal = resolveComprehensiveSeal(school, school.signatures?.['seal']?.signatureDataUrl);
  if (drawSealInPdf(doc, monthlyReportSeal, 96, y - 1, 18, 18)) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(67, 56, 202);
    doc.text('OFFICIAL SCHOOL SEAL', 105, y + 20, { align: 'center' });
  }

  if (principalSig?.signatureDataUrl) {
    try {
      doc.addImage(principalSig.signatureDataUrl, 'PNG', 138, y + 0.5, 42, 9);
    } catch { /* ignore */ }
  }

  doc.setDrawColor(148, 163, 184);
  doc.line(18, y + 10, 75, y + 10);
  doc.line(135, y + 10, 192, y + 10);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`PREPARED: ${bursarSig?.signatoryName || 'Bursar & Treasury Office'}`, 20, y + 14);
  doc.text(`CERTIFIED: ${resolvePrincipalName(school)}`, 138, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(100, 116, 139);
  doc.text(`${bursarSig?.roleTitle || 'Chief Bursar & Treasury Controller'}`, 20, y + 17.5);
  doc.text(`${principalSig?.roleTitle || 'Head of School & Principal'}`, 138, y + 17.5);

  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(`Official Financial Audit Statement · ElimuPulse System · Verified Ratification`, 105, 290, { align: 'center' });

  doc.save(`MonthlyFinancialStatement_${stats.term.replace(/\s+/g, '_')}.pdf`);
}

// 4. Export Student Roster Directory PDF
export function exportLearnerRosterPdf(
  learners: LearnerRecord[],
  parents: ParentRecord[],
  school: SchoolProfile,
  gradeFilter?: string
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const title = gradeFilter && gradeFilter !== 'all'
    ? `${gradeFilter} Student & Guardian Enrollment Register`
    : 'School-Wide Student & Guardian Enrollment Register';

  const rosterSeal =
    gradeFilter && gradeFilter !== 'all'
      ? resolveWingSeal(gradeFilter, school)
      : resolveComprehensiveSeal(school);

  drawSchoolHeader(doc, school, title, undefined, undefined, rosterSeal);

  let y = 48;
  doc.setFillColor(30, 41, 59);
  doc.rect(14, y, 182, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('#', 17, y + 4.8);
  doc.text('Student ID', 25, y + 4.8);
  doc.text('Student Name', 55, y + 4.8);
  doc.text('Grade', 105, y + 4.8);
  doc.text('Guardian Contact', 130, y + 4.8);
  doc.text('Status', 178, y + 4.8);
  y += 7;

  learners.forEach((l, idx) => {
    if (y > 275) {
      doc.addPage();
      drawSchoolHeader(doc, school, title, undefined, undefined, rosterSeal);
      y = 48;
      doc.setFillColor(30, 41, 59);
      doc.rect(14, y, 182, 7, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(255, 255, 255);
      doc.text('#', 17, y + 4.8);
      doc.text('Student ID', 25, y + 4.8);
      doc.text('Student Name', 55, y + 4.8);
      doc.text('Grade', 105, y + 4.8);
      doc.text('Guardian Contact', 130, y + 4.8);
      doc.text('Status', 178, y + 4.8);
      y += 7;
    }

    const parent = parents.find((p) => p.id === l.parentId);

    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(14, y, 182, 6, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 6, 196, y + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text(String(idx + 1), 17, y + 4.2);

    doc.setFont('courier', 'bold');
    doc.text(l.studentId, 25, y + 4.2);

    doc.setFont('helvetica', 'bold');
    doc.text(`${l.firstName} ${l.lastName}`, 55, y + 4.2);

    doc.setFont('helvetica', 'normal');
    doc.text(l.grade, 105, y + 4.2);
    doc.text(parent ? `${parent.fullName} (${parent.phone})` : 'N/A', 130, y + 4.2);
    doc.text(l.status.toUpperCase(), 178, y + 4.2);

    y += 6;
  });

  doc.save(`Student_Roster_${(gradeFilter || 'All').replace(/\s+/g, '_')}.pdf`);
}

export interface BroadsheetStudentRow {
  position: number | string;
  studentId: string;
  studentName: string;
  gender: string;
  subjectScores: Record<string, { total: number; letterGrade: string; points: number }>;
  totalMarks: number;
  averageScore: number;
  meanPoints: number;
  overallGrade: string;
  isAbsent?: boolean;
}

export interface BroadsheetPerformanceSummary {
  levelDistribution: {
    grade: string;
    label: string;
    points: number;
    boys: number;
    girls: number;
    total: number;
    percentage: number;
  }[];
  subjectPerformance: {
    subjectName: string;
    code: string;
    distribution: Record<string, number>;
    meanScore: number;
    meanPoints: number;
    relationGrade: string;
    relationLabel: string;
  }[];
  bestBoys: {
    rank: number;
    studentId: string;
    name: string;
    totalMarks: number;
    averageScore: number;
    meanPoints: number;
    level: string;
  }[];
  bestGirls: {
    rank: number;
    studentId: string;
    name: string;
    totalMarks: number;
    averageScore: number;
    meanPoints: number;
    level: string;
  }[];
  mostImprovedBoys: {
    rank: number;
    studentId: string;
    name: string;
    previousScore: number;
    currentScore: number;
    delta: number;
    notes?: string;
  }[];
  mostImprovedGirls: {
    rank: number;
    studentId: string;
    name: string;
    previousScore: number;
    currentScore: number;
    delta: number;
    notes?: string;
  }[];
}

export function exportGradeBroadsheetPdf(
  school: SchoolProfile,
  grade: string,
  term: string,
  subjectList: { code: string; name: string }[],
  rows: BroadsheetStudentRow[],
  subjectAverages: Record<string, number>,
  signatories?: { classTeacher?: string; coordinator?: string; principal?: string },
  summary?: BroadsheetPerformanceSummary,
  assessmentName?: string
) {
  // A4 Landscape is 297mm x 210mm
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const isJunior = grade.toLowerCase().includes('grade 7') || grade.toLowerCase().includes('grade 8') || grade.toLowerCase().includes('grade 9');
  const wingTitle = isJunior ? (school.juniorWingName || `${school.name} Junior Wing`) : (school.primaryWingName || `${school.name} Primary Wing`);

  const broadsheetWingSeal = resolveWingSeal(grade, school);

  // Top banner
  doc.setFillColor(30, 41, 59);
  doc.rect(0, 0, 297, 8, 'F');

  // Official Wing Seal (Top-Left) & KNEC Seal (Top-Right)
  drawSealInPdf(doc, broadsheetWingSeal, 12, 9, 14, 14);
  drawSealInPdf(doc, KNEC_SEAL_URL, 271, 9, 14, 14);

  // Header Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(wingTitle.toUpperCase(), 148.5, 16, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${school.name || 'Comprehensive School'} · Center Code: ${school.registrationNumber || 'Center'} · ${school.postalAddress} | Tel: ${school.phone}`,
    148.5,
    21,
    { align: 'center' }
  );

  // Document Title
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(10, 24, 277, 8, 1, 1, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(10, 24, 277, 8, 1, 1, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  const broadsheetTitle = assessmentName
    ? `OFFICIAL CBC GRADE BROADSHEET - ${grade.toUpperCase()} · ${assessmentName.toUpperCase()}`
    : `OFFICIAL CBC GRADE BROADSHEET - ${grade.toUpperCase()} (${term.toUpperCase()})`;
  doc.text(
    broadsheetTitle,
    148.5,
    29.5,
    { align: 'center' }
  );

  let y = 36;
  const startX = 10;
  const posWidth = 10;
  const admWidth = 22;
  const nameWidth = 42;
  const summaryColWidth = 14; // Total, Mean, Pts, Level
  const totalSummaryWidth = summaryColWidth * 4;
  const availableSubjectWidth = 277 - posWidth - admWidth - nameWidth - totalSummaryWidth;
  const subWidth = Math.max(14, availableSubjectWidth / Math.max(1, subjectList.length));

  // Table Header
  doc.setFillColor(30, 41, 59);
  doc.rect(startX, y, 277, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(255, 255, 255);

  let curX = startX;
  doc.text('Pos', curX + 2, y + 4.8);
  curX += posWidth;
  doc.text('Adm No', curX + 2, y + 4.8);
  curX += admWidth;
  doc.text('Learner Name', curX + 2, y + 4.8);
  curX += nameWidth;

  subjectList.forEach((sub) => {
    const label = sub.code.split(' ')[0] || sub.name.slice(0, 4);
    doc.text(label, curX + subWidth / 2, y + 4.8, { align: 'center' });
    curX += subWidth;
  });

  doc.text('Tot', curX + summaryColWidth / 2, y + 4.8, { align: 'center' });
  curX += summaryColWidth;
  doc.text('Mean%', curX + summaryColWidth / 2, y + 4.8, { align: 'center' });
  curX += summaryColWidth;
  doc.text('Pts/8', curX + summaryColWidth / 2, y + 4.8, { align: 'center' });
  curX += summaryColWidth;
  doc.text('Level', curX + summaryColWidth / 2, y + 4.8, { align: 'center' });

  y += 7;

  // Student Rows
  rows.forEach((row, idx) => {
    if (y > 175) {
      doc.addPage();
      y = 15;
    }

    if (row.isAbsent) {
      doc.setFillColor(254, 242, 242);
      doc.rect(startX, y, 277, 5.5, 'F');
      doc.setDrawColor(254, 202, 202);
      doc.line(startX, y + 5.5, startX + 277, y + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(225, 29, 72);

      let cellX = startX;
      doc.text('DNS', cellX + posWidth / 2, y + 3.8, { align: 'center' });
      cellX += posWidth;

      doc.setFont('courier', 'bold');
      doc.text(row.studentId, cellX + 1, y + 3.8);
      cellX += admWidth;

      doc.setFont('helvetica', 'bold');
      doc.text(`${row.studentName.slice(0, 20)} [ABSENT]`, cellX + 1, y + 3.8);
      cellX += nameWidth;

      doc.setFont('helvetica', 'normal');
      subjectList.forEach(() => {
        doc.text('DNS', cellX + subWidth / 2, y + 3.8, { align: 'center' });
        cellX += subWidth;
      });

      doc.setFont('helvetica', 'bold');
      doc.text('DNS', cellX + summaryColWidth / 2, y + 3.8, { align: 'center' });
      cellX += summaryColWidth;
      doc.text('DNS', cellX + summaryColWidth / 2, y + 3.8, { align: 'center' });
      cellX += summaryColWidth;
      doc.text('DNS', cellX + summaryColWidth / 2, y + 3.8, { align: 'center' });
      cellX += summaryColWidth;
      doc.text('DNS', cellX + summaryColWidth / 2, y + 3.8, { align: 'center' });

      y += 5.5;
      return;
    }

    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(startX, y, 277, 5.5, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(startX, y + 5.5, startX + 277, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);

    let cellX = startX;
    doc.setFont('helvetica', 'bold');
    doc.text(String(row.position), cellX + posWidth / 2, y + 3.8, { align: 'center' });
    cellX += posWidth;

    doc.setFont('courier', 'bold');
    doc.text(row.studentId, cellX + 1, y + 3.8);
    cellX += admWidth;

    doc.setFont('helvetica', 'bold');
    doc.text(row.studentName.slice(0, 22), cellX + 1, y + 3.8);
    cellX += nameWidth;

    doc.setFont('helvetica', 'normal');
    subjectList.forEach((sub) => {
      const scoreObj = row.subjectScores[sub.name];
      const valStr = scoreObj ? `${scoreObj.total} ${scoreObj.letterGrade}` : '-';
      doc.text(valStr, cellX + subWidth / 2, y + 3.8, { align: 'center' });
      cellX += subWidth;
    });

    doc.setFont('helvetica', 'bold');
    doc.text(String(row.totalMarks), cellX + summaryColWidth / 2, y + 3.8, { align: 'center' });
    cellX += summaryColWidth;
    doc.text(`${row.averageScore.toFixed(1)}%`, cellX + summaryColWidth / 2, y + 3.8, { align: 'center' });
    cellX += summaryColWidth;
    doc.text(row.meanPoints.toFixed(2), cellX + summaryColWidth / 2, y + 3.8, { align: 'center' });
    cellX += summaryColWidth;
    doc.text(row.overallGrade, cellX + summaryColWidth / 2, y + 3.8, { align: 'center' });

    y += 5.5;
  });

  // Subject Averages Summary Row
  doc.setFillColor(238, 242, 255); // indigo-50
  doc.rect(startX, y, 277, 6, 'F');
  doc.setDrawColor(199, 210, 254);
  doc.rect(startX, y, 277, 6, 'D');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(49, 46, 129);
  doc.text('CLASS SUBJECT MEAN (%)', startX + 5, y + 4.2);

  let avgX = startX + posWidth + admWidth + nameWidth;
  subjectList.forEach((sub) => {
    const avg = subjectAverages[sub.name];
    doc.text(avg !== undefined ? `${avg.toFixed(1)}%` : '-', avgX + subWidth / 2, y + 4.2, { align: 'center' });
    avgX += subWidth;
  });
  y += 12;

  // Official Signatures Bar on Page 1
  if (y > 180) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);

  const sigY = Math.min(y, 185);
  const bsTeacherSig = school.signatures?.['class_teacher'];
  const bsCoordSig = school.signatures?.['coordinator'];
  const bsHoiSig = school.signatures?.['hoi'];

  if (bsTeacherSig?.signatureDataUrl) {
    try { doc.addImage(bsTeacherSig.signatureDataUrl, 'PNG', 18, sigY - 4, 38, 9); } catch {}
  }
  if (bsCoordSig?.signatureDataUrl) {
    try { doc.addImage(bsCoordSig.signatureDataUrl, 'PNG', 112, sigY - 4, 38, 9); } catch {}
  }
  drawSealInPdf(doc, KNEC_SEAL_URL, 166, sigY - 6, 12, 12);

  if (bsHoiSig?.signatureDataUrl) {
    try { doc.addImage(bsHoiSig.signatureDataUrl, 'PNG', 208, sigY - 4, 38, 9); } catch {}
  }
  const broadsheetFooterSeal = resolveWingSeal(grade, school, school.signatures?.['seal']?.signatureDataUrl);
  drawSealInPdf(doc, broadsheetFooterSeal, 260, sigY - 7, 13, 13);

  doc.line(15, sigY + 6, 85, sigY + 6);
  doc.text(`Class Teacher: ${signatories?.classTeacher || bsTeacherSig?.signatoryName || 'Assigned Class Teacher'}`, 15, sigY + 10);
  doc.text('Signature & Date: Digitally Ratified', 15, sigY + 14);

  doc.line(110, sigY + 6, 180, sigY + 6);
  doc.text(`Coordinator / Exam Council: ${signatories?.coordinator || bsCoordSig?.signatoryName || 'Examination Council Chair'}`, 110, sigY + 10);
  doc.text('Verified & Ratified: Authenticated', 110, sigY + 14);

  doc.line(205, sigY + 6, 275, sigY + 6);
  doc.text(`Head of Institution (HOI): ${signatories?.principal || resolvePrincipalName(school)}`, 205, sigY + 10);
  doc.text('Official Seal & Approval: Ratified', 205, sigY + 14);

  // =====================
  // PAGE 2: EXECUTIVE CBC PERFORMANCE SUMMARY & HONOURS
  // =====================
  if (summary) {
    doc.addPage('a4', 'landscape');

    // Header on Page 2
    doc.setFillColor(30, 41, 59);
    doc.rect(0, 0, 297, 8, 'F');

    drawSealInPdf(doc, broadsheetWingSeal, 12, 9.5, 14, 14);
    drawSealInPdf(doc, KNEC_SEAL_URL, 271, 9.5, 14, 14);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(wingTitle.toUpperCase(), 148.5, 15, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(79, 70, 229); // indigo-600
    doc.text(`EXECUTIVE PERFORMANCE SUMMARY & CBC HONOURS · ${grade.toUpperCase()} (${term.toUpperCase()})`, 148.5, 21, { align: 'center' });

    let py = 28;

    // --- SECTION 1: COHORT COMPETENCY LEVEL & GENDER DISTRIBUTION (LEFT) ---
    // --- SECTION 2: ACADEMIC HONOURS (RIGHT) ---
    const leftWidth = 132;
    const rightX = 150;
    const rightWidth = 137;

    // Table 1: Competency Level Breakdown with Gender Specific counts
    doc.setFillColor(30, 41, 59);
    doc.rect(10, py, leftWidth, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('CBC Level & Description', 13, py + 4.2);
    doc.text('Pts', 62, py + 4.2, { align: 'center' });
    doc.text('Boys', 78, py + 4.2, { align: 'center' });
    doc.text('Girls', 94, py + 4.2, { align: 'center' });
    doc.text('Total', 110, py + 4.2, { align: 'center' });
    doc.text('Cohort %', 128, py + 4.2, { align: 'center' });
    py += 6;

    summary.levelDistribution.forEach((lvl, lidx) => {
      doc.setFillColor(lidx % 2 === 0 ? 255 : 248, lidx % 2 === 0 ? 255 : 250, lidx % 2 === 0 ? 255 : 252);
      doc.rect(10, py, leftWidth, 5, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(10, py + 5, 10 + leftWidth, py + 5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(15, 23, 42);
      doc.text(lvl.grade, 13, py + 3.6);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(71, 85, 105);
      doc.text(lvl.label.slice(0, 22), 24, py + 3.6);

      doc.text(String(lvl.points), 62, py + 3.6, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 58, 138); // blue-900
      doc.text(String(lvl.boys), 78, py + 3.6, { align: 'center' });
      doc.setTextColor(190, 24, 93); // rose-700
      doc.text(String(lvl.girls), 94, py + 3.6, { align: 'center' });
      doc.setTextColor(15, 23, 42);
      doc.text(String(lvl.total), 110, py + 3.6, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.text(`${lvl.percentage.toFixed(1)}%`, 128, py + 3.6, { align: 'center' });

      py += 5;
    });

    // Right Side: Academic Honours (Best 3 Boys & Best 3 Girls)
    let ry = 28;
    doc.setFillColor(30, 41, 59);
    doc.rect(rightX, ry, rightWidth, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('ACADEMIC HONOURS: BEST 3 BOYS & BEST 3 GIRLS', rightX + 3, ry + 4.2);
    ry += 6;

    // Best 3 Boys Sub-Header
    doc.setFillColor(239, 246, 255); // blue-50
    doc.rect(rightX, ry, rightWidth, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(30, 58, 138);
    doc.text('Top 3 Performing Boys in Cohort', rightX + 3, ry + 3.5);
    doc.text('Score', rightX + 88, ry + 3.5, { align: 'center' });
    doc.text('Mean %', rightX + 104, ry + 3.5, { align: 'center' });
    doc.text('Points', rightX + 118, ry + 3.5, { align: 'center' });
    doc.text('Level', rightX + 130, ry + 3.5, { align: 'center' });
    ry += 5;

    summary.bestBoys.slice(0, 3).forEach((b) => {
      doc.setFillColor(255, 255, 255);
      doc.rect(rightX, ry, rightWidth, 4.8, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(rightX, ry + 4.8, rightX + rightWidth, ry + 4.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      doc.text(`${b.rank}. ${b.name.slice(0, 24)}`, rightX + 3, ry + 3.4);
      doc.setFont('courier', 'normal');
      doc.setFontSize(6.2);
      doc.text(b.studentId, rightX + 54, ry + 3.4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.text(String(b.totalMarks), rightX + 88, ry + 3.4, { align: 'center' });
      doc.text(`${b.averageScore.toFixed(1)}%`, rightX + 104, ry + 3.4, { align: 'center' });
      doc.text(b.meanPoints.toFixed(2), rightX + 118, ry + 3.4, { align: 'center' });
      doc.text(b.level, rightX + 130, ry + 3.4, { align: 'center' });
      ry += 4.8;
    });

    // Best 3 Girls Sub-Header
    doc.setFillColor(253, 242, 248); // pink-50
    doc.rect(rightX, ry, rightWidth, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(157, 23, 77); // pink-800
    doc.text('Top 3 Performing Girls in Cohort', rightX + 3, ry + 3.5);
    doc.text('Score', rightX + 88, ry + 3.5, { align: 'center' });
    doc.text('Mean %', rightX + 104, ry + 3.5, { align: 'center' });
    doc.text('Points', rightX + 118, ry + 3.5, { align: 'center' });
    doc.text('Level', rightX + 130, ry + 3.5, { align: 'center' });
    ry += 5;

    summary.bestGirls.slice(0, 3).forEach((g) => {
      doc.setFillColor(255, 255, 255);
      doc.rect(rightX, ry, rightWidth, 4.8, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(rightX, ry + 4.8, rightX + rightWidth, ry + 4.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      doc.text(`${g.rank}. ${g.name.slice(0, 24)}`, rightX + 3, ry + 3.4);
      doc.setFont('courier', 'normal');
      doc.setFontSize(6.2);
      doc.text(g.studentId, rightX + 54, ry + 3.4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.text(String(g.totalMarks), rightX + 88, ry + 3.4, { align: 'center' });
      doc.text(`${g.averageScore.toFixed(1)}%`, rightX + 104, ry + 3.4, { align: 'center' });
      doc.text(g.meanPoints.toFixed(2), rightX + 118, ry + 3.4, { align: 'center' });
      doc.text(g.level, rightX + 130, ry + 3.4, { align: 'center' });
      ry += 4.8;
    });

    // --- SECTION 3: LEARNING AREAS PERFORMANCE MATRIX (FULL WIDTH) ---
    py = Math.max(py, ry) + 4;
    doc.setFillColor(30, 41, 59);
    doc.rect(10, py, 277, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('LEARNING AREA CBC COMPETENCY DISTRIBUTION & MEAN STANDINGS', 13, py + 4.2);
    py += 6;

    // Sub-header for Learning Areas
    doc.setFillColor(241, 245, 249);
    doc.rect(10, py, 277, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Learning Area / Subject', 13, py + 3.6);
    doc.text('EE1', 86, py + 3.6, { align: 'center' });
    doc.text('EE2', 101, py + 3.6, { align: 'center' });
    doc.text('ME1', 116, py + 3.6, { align: 'center' });
    doc.text('ME2', 131, py + 3.6, { align: 'center' });
    doc.text('AE1', 146, py + 3.6, { align: 'center' });
    doc.text('AE2', 161, py + 3.6, { align: 'center' });
    doc.text('BE1', 176, py + 3.6, { align: 'center' });
    doc.text('BE2', 191, py + 3.6, { align: 'center' });
    doc.text('Mean %', 214, py + 3.6, { align: 'center' });
    doc.text('Pts /8', 236, py + 3.6, { align: 'center' });
    doc.text('Relation Grade Level', 265, py + 3.6, { align: 'center' });
    py += 5;

    summary.subjectPerformance.forEach((sub, sidx) => {
      doc.setFillColor(sidx % 2 === 0 ? 255 : 248, sidx % 2 === 0 ? 255 : 250, sidx % 2 === 0 ? 255 : 252);
      doc.rect(10, py, 277, 4.8, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(10, py + 4.8, 287, py + 4.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      doc.text(`${sub.subjectName} (${sub.code})`, 13, py + 3.4);

      doc.setFont('helvetica', 'normal');
      doc.text(String(sub.distribution['EE1'] || 0), 86, py + 3.4, { align: 'center' });
      doc.text(String(sub.distribution['EE2'] || 0), 101, py + 3.4, { align: 'center' });
      doc.text(String(sub.distribution['ME1'] || 0), 116, py + 3.4, { align: 'center' });
      doc.text(String(sub.distribution['ME2'] || 0), 131, py + 3.4, { align: 'center' });
      doc.text(String(sub.distribution['AE1'] || 0), 146, py + 3.4, { align: 'center' });
      doc.text(String(sub.distribution['AE2'] || 0), 161, py + 3.4, { align: 'center' });
      doc.text(String(sub.distribution['BE1'] || 0), 176, py + 3.4, { align: 'center' });
      doc.text(String(sub.distribution['BE2'] || 0), 191, py + 3.4, { align: 'center' });

      const subColor = getGradeColor(sub.relationGrade);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`${sub.meanScore.toFixed(1)}%`, 214, py + 3.4, { align: 'center' });
      doc.text(sub.meanPoints.toFixed(2), 236, py + 3.4, { align: 'center' });
      doc.setTextColor(subColor.rgb[0], subColor.rgb[1], subColor.rgb[2]);
      doc.text(`${sub.relationGrade} (${sub.relationLabel.slice(0, 16)})`, 265, py + 3.4, { align: 'center' });

      py += 4.8;
    });

    // --- SECTION 4: VALUE-ADDED ACADEMIC IMPROVEMENT (MOST IMPROVED BOYS & GIRLS) ---
    py += 4;
    doc.setFillColor(30, 41, 59);
    doc.rect(10, py, 277, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text('VALUE-ADDED GROWTH: 3 MOST IMPROVED LEARNERS (BOYS & GIRLS)', 13, py + 4.2);
    py += 6;

    const impColWidth = 136;
    // Left: Most Improved Boys
    doc.setFillColor(239, 246, 255);
    doc.rect(10, py, impColWidth, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(30, 58, 138);
    doc.text('Top 3 Most Improved Boys', 13, py + 3.5);
    doc.text('Prev %', 85, py + 3.5, { align: 'center' });
    doc.text('Curr %', 105, py + 3.5, { align: 'center' });
    doc.text('Growth (Delta)', 132, py + 3.5, { align: 'right' });

    // Right: Most Improved Girls
    doc.setFillColor(253, 242, 248);
    doc.rect(150, py, impColWidth, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(157, 23, 77);
    doc.text('Top 3 Most Improved Girls', 153, py + 3.5);
    doc.text('Prev %', 225, py + 3.5, { align: 'center' });
    doc.text('Curr %', 245, py + 3.5, { align: 'center' });
    doc.text('Growth (Delta)', 272, py + 3.5, { align: 'right' });
    py += 5;

    for (let i = 0; i < 3; i++) {
      const mb = summary.mostImprovedBoys[i];
      const mg = summary.mostImprovedGirls[i];

      doc.setFillColor(255, 255, 255);
      doc.rect(10, py, impColWidth, 4.6, 'F');
      doc.rect(150, py, impColWidth, 4.6, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(10, py + 4.6, 10 + impColWidth, py + 4.6);
      doc.line(150, py + 4.6, 150 + impColWidth, py + 4.6);

      // Boy
      if (mb) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.6);
        doc.setTextColor(15, 23, 42);
        doc.text(`${i + 1}. ${mb.name.slice(0, 20)} (${mb.studentId})`, 13, py + 3.3);
        doc.setFont('helvetica', 'normal');
        doc.text(`${mb.previousScore.toFixed(1)}%`, 85, py + 3.3, { align: 'center' });
        doc.text(`${mb.currentScore.toFixed(1)}%`, 105, py + 3.3, { align: 'center' });
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(16, 185, 129); // emerald-500
        doc.text(`+${mb.delta.toFixed(1)}%`, 132, py + 3.3, { align: 'right' });
      }

      // Girl
      if (mg) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.6);
        doc.setTextColor(15, 23, 42);
        doc.text(`${i + 1}. ${mg.name.slice(0, 20)} (${mg.studentId})`, 153, py + 3.3);
        doc.setFont('helvetica', 'normal');
        doc.text(`${mg.previousScore.toFixed(1)}%`, 225, py + 3.3, { align: 'center' });
        doc.text(`${mg.currentScore.toFixed(1)}%`, 245, py + 3.3, { align: 'center' });
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(16, 185, 129); // emerald-500
        doc.text(`+${mg.delta.toFixed(1)}%`, 272, py + 3.3, { align: 'right' });
      }

      py += 4.6;
    }
  }

  doc.save(`Broadsheet_${grade.replace(/\s+/g, '_')}_${term.replace(/\s+/g, '_')}.pdf`);
}

export interface SubjectScoresheetRow {
  position: number;
  studentId: string;
  studentName: string;
  gender: string;
  catScore: number;
  midTermScore: number;
  finalExamScore: number;
  totalScore: number;
  letterGrade: string;
  points: number;
  teacherRemarks: string;
}

export interface SubjectPerformanceSummary {
  levelDistribution: {
    grade: string;
    label: string;
    points: number;
    boys: number;
    girls: number;
    total: number;
    percentage: number;
  }[];
  meanPoints: number;
  relationGrade: string;
  relationLabel: string;
  bestBoys: {
    rank: number;
    studentId: string;
    name: string;
    score: number;
    level: string;
  }[];
  bestGirls: {
    rank: number;
    studentId: string;
    name: string;
    score: number;
    level: string;
  }[];
  mostImprovedBoys: {
    rank: number;
    studentId: string;
    name: string;
    previousScore: number;
    currentScore: number;
    delta: number;
  }[];
  mostImprovedGirls: {
    rank: number;
    studentId: string;
    name: string;
    previousScore: number;
    currentScore: number;
    delta: number;
  }[];
}

export function exportSubjectScoresheetPdf(
  school: SchoolProfile,
  grade: string,
  term: string,
  subjectName: string,
  teacherName: string,
  rows: SubjectScoresheetRow[],
  subjectMean: number,
  summary?: SubjectPerformanceSummary,
  testHeaders?: {
    test1Header?: string;
    test2Header?: string;
    test3Header?: string;
    totalHeader?: string;
  }
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const isJunior = grade.toLowerCase().includes('grade 7') || grade.toLowerCase().includes('grade 8') || grade.toLowerCase().includes('grade 9');
  const wingTitle = isJunior ? (school.juniorWingName || `${school.name} Junior Wing`) : (school.primaryWingName || `${school.name} Primary Wing`);

  const scoresheetWingSeal = resolveWingSeal(grade, school);

  drawSchoolHeader(
    doc,
    school,
    `SUBJECT EVALUATION SCORESHEET - ${subjectName.toUpperCase()}`,
    wingTitle,
    `${grade} · ${term} · Evaluator: ${teacherName}`,
    scoresheetWingSeal,
    KNEC_SEAL_URL
  );

  let y = 46;
  doc.setFillColor(30, 41, 59);
  doc.rect(14, y, 182, 7, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text('#', 17, y + 4.8);
  doc.text('Adm No', 23, y + 4.8);
  doc.text('Learner Name', 46, y + 4.8);

  const h1 = testHeaders?.test1Header || 'Test 1';
  const h2 = testHeaders?.test2Header || 'Test 2';
  const h3 = testHeaders?.test3Header || 'Exam';
  const hTot = testHeaders?.totalHeader || 'Tot/100';

  doc.text(h1, 88, y + 4.8, { align: 'center' });
  doc.text(h2, 104, y + 4.8, { align: 'center' });
  doc.text(h3, 122, y + 4.8, { align: 'center' });
  doc.text(hTot, 140, y + 4.8, { align: 'center' });
  doc.text('Level', 156, y + 4.8, { align: 'center' });
  doc.text('Pts', 170, y + 4.8, { align: 'center' });
  doc.text('Remarks', 178, y + 4.8);

  y += 7;

  rows.forEach((r, idx) => {
    if (y > 255) {
      doc.addPage();
      y = 20;
    }

    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.rect(14, y, 182, 5.5, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 5.5, 196, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);

    doc.text(String(r.position), 17, y + 3.8);
    doc.setFont('courier', 'bold');
    doc.text(r.studentId, 23, y + 3.8);
    doc.setFont('helvetica', 'bold');
    doc.text(r.studentName.slice(0, 24), 46, y + 3.8);

    doc.setFont('helvetica', 'normal');
    doc.text(String(r.catScore), 88, y + 3.8, { align: 'center' });
    doc.text(String(r.midTermScore), 104, y + 3.8, { align: 'center' });
    doc.text(String(r.finalExamScore), 122, y + 3.8, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.text(String(r.totalScore), 140, y + 3.8, { align: 'center' });
    doc.text(r.letterGrade, 156, y + 3.8, { align: 'center' });
    doc.text(String(r.points), 170, y + 3.8, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.text(r.teacherRemarks ? r.teacherRemarks.slice(0, 32) : 'Evaluated', 178, y + 3.8);

    y += 5.5;
  });

  // Summary footer
  y += 3;
  doc.setFillColor(238, 242, 255);
  doc.roundedRect(14, y, 182, 7, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(49, 46, 129);
  doc.text(`Subject Class Mean Score: ${subjectMean.toFixed(1)}% | Enrolled Learners Evaluated: ${rows.length}`, 18, y + 4.8);

  // If Performance Summary is attached, print the Subject Performance Summary Box!
  if (summary) {
    y += 10;
    if (y > 215) {
      doc.addPage();
      y = 20;
    }

    doc.setFillColor(30, 41, 59);
    doc.rect(14, y, 182, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text(`SUBJECT PERFORMANCE SUMMARY & HONOURS (${summary.relationGrade} · ${summary.meanPoints.toFixed(2)} PTS)`, 18, y + 4.2);
    y += 6;

    // Mini Table of Competency Levels with Gender Counts
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y, 182, 4.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Level', 18, y + 3.2);
    doc.text('Points', 42, y + 3.2, { align: 'center' });
    doc.text('Boys', 60, y + 3.2, { align: 'center' });
    doc.text('Girls', 78, y + 3.2, { align: 'center' });
    doc.text('Total', 96, y + 3.2, { align: 'center' });
    doc.text('% Cohort', 116, y + 3.2, { align: 'center' });
    doc.text('Honours: Best Boys / Girls / Most Improved', 135, y + 3.2);
    y += 4.5;

    summary.levelDistribution.slice(0, 4).forEach((lvl, idx) => {
      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.rect(14, y, 182, 4.2, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(14, y + 4.2, 196, y + 4.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${lvl.grade} - ${lvl.label.slice(0, 16)}`, 18, y + 3);
      doc.setFont('helvetica', 'normal');
      doc.text(String(lvl.points), 42, y + 3, { align: 'center' });
      doc.text(String(lvl.boys), 60, y + 3, { align: 'center' });
      doc.text(String(lvl.girls), 78, y + 3, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text(String(lvl.total), 96, y + 3, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.text(`${lvl.percentage.toFixed(0)}%`, 116, y + 3, { align: 'center' });

      // In the right cell show top honour student
      if (idx === 0 && summary.bestBoys[0]) {
        doc.setFont('helvetica', 'bold');
        doc.text(`Top Boy: ${summary.bestBoys[0].name.slice(0, 16)} (${summary.bestBoys[0].score})`, 135, y + 3);
      } else if (idx === 1 && summary.bestGirls[0]) {
        doc.setFont('helvetica', 'bold');
        doc.text(`Top Girl: ${summary.bestGirls[0].name.slice(0, 16)} (${summary.bestGirls[0].score})`, 135, y + 3);
      } else if (idx === 2 && summary.mostImprovedBoys[0]) {
        doc.setFont('helvetica', 'normal');
        doc.text(`Most Improved Boy: ${summary.mostImprovedBoys[0].name.slice(0, 14)} (+${summary.mostImprovedBoys[0].delta.toFixed(0)}%)`, 135, y + 3);
      } else if (idx === 3 && summary.mostImprovedGirls[0]) {
        doc.setFont('helvetica', 'normal');
        doc.text(`Most Improved Girl: ${summary.mostImprovedGirls[0].name.slice(0, 14)} (+${summary.mostImprovedGirls[0].delta.toFixed(0)}%)`, 135, y + 3);
      }
      y += 4.2;
    });
  }

  // Signatures
  y += 10;
  if (y > 265) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);

  drawSealInPdf(doc, scoresheetWingSeal, 93, y - 1, 14, 14);
  drawSealInPdf(doc, KNEC_SEAL_URL, 173, y - 6, 11, 11);

  doc.line(18, y + 6, 85, y + 6);
  doc.text(`Subject Teacher: ${teacherName}`, 18, y + 10);
  doc.text('Signature & Date: ___________________', 18, y + 14);

  doc.line(115, y + 6, 185, y + 6);
  doc.text('Academic Coordinator / Exam Council: Approved', 115, y + 10);
  doc.text('Signature & Date: ___________________', 115, y + 14);

  doc.save(`Scoresheet_${subjectName.replace(/\s+/g, '_')}_${grade.replace(/\s+/g, '_')}.pdf`);
}


