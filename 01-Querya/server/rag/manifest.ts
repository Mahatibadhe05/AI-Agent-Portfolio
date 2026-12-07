import type { ApprovedDocumentSpec } from '../types';

export const APPROVED_DOCUMENTS_MANIFEST: ApprovedDocumentSpec[] = [
  {
    id: 'doc_01_about_institute',
    filename: '01+About+Institute.pdf',
    displayTitle: '1. About Institute',
    category: 'Governance, Admissions & Induction',
  },
  {
    id: 'doc_02_programs_departments',
    filename: '02+Programs+and+Departments.pdf',
    displayTitle: '2. Programs & Departments',
    category: 'Departments, Programs & Committees',
  },
  {
    id: 'doc_03_academic_processes',
    filename: '03+Academic+Processes.pdf',
    displayTitle: '3. Academic Processes',
    category: 'Teaching-Learning, Labs, Discipline & Anti-Plagiarism',
  },
  {
    id: 'doc_06_examination_policy',
    filename: '06+Examination++Policy.pdf',
    displayTitle: '6. Examination Policy Manual (Part I)',
    category: 'Examinations, CBCGS Grading & Assessment',
  },
  {
    id: 'doc_07_library_manual',
    filename: '07+Handbook+Library+Manual+April+2022.pdf',
    displayTitle: '7. Library: Knowledge Resource Hub Policies',
    category: 'Library Circulation, Timings & Resources',
  },
  {
    id: 'doc_08_training_placement',
    filename: '08+Handbook+Training+and+Placement.pdf',
    displayTitle: '8. Training and Placement Policies',
    category: 'Placements, Internships & Guidelines',
  },
  {
    id: 'doc_09_student_welfare',
    filename: '09+Student+Welfare+policies.pdf',
    displayTitle: '9. Student Welfare Policies',
    category: 'Student Council, Clubs, Cells & Anti-Ragging',
  },
  {
    id: 'doc_10_infrastructure_policy',
    filename: '10++Infrastructure+Policy.pdf',
    displayTitle: '10. Infrastructure Policy',
    category: 'Estate Committee & Infrastructure Procedures',
  },
];

const BY_FILENAME = new Map<string, ApprovedDocumentSpec>(
  APPROVED_DOCUMENTS_MANIFEST.map((entry) => [entry.filename, entry])
);

export function findApprovedDocumentByFilename(
  filename: string
): ApprovedDocumentSpec | undefined {
  return BY_FILENAME.get(filename.trim());
}
