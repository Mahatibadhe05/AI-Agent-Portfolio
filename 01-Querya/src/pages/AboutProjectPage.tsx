import {
  ArrowRight,
  BookCheck,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileSearch,
  Info,
  MessageSquare,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { QueryaMark } from '../components/QueryaLogo';

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'User Question',
    detail: 'Student asks about exams, internships, faculty, or campus rules.',
    icon: MessageSquare,
  },
  {
    step: '02',
    title: 'Document Retrieval',
    detail: 'Hybrid semantic & keyword search over indexed KJSIT documents.',
    icon: FileSearch,
  },
  {
    step: '03',
    title: 'Relevant Context',
    detail: 'Top-ranked verified document chunks with page metadata selected.',
    icon: Database,
  },
  {
    step: '04',
    title: 'Gemini AI',
    detail: 'Strict grounding prompt constrains synthesis to retrieved chunks.',
    icon: Sparkles,
  },
  {
    step: '05',
    title: 'Grounded Answer',
    detail: 'Cited response with [1] references or safe refusal when missing.',
    icon: BookCheck,
  },
];

const CORE_PRINCIPLES = [
  {
    title: 'Retrieval-Augmented Generation (RAG)',
    description:
      'Separates reasoning from institutional memory by retrieving live excerpts from KJSIT documents at query time instead of relying on static model weights.',
    icon: Database,
  },
  {
    title: 'Document Grounding',
    description:
      'Every generated statement is constrained to the retrieved syllabus, circular, or policy context supplied in the prompt window.',
    icon: BookCheck,
  },
  {
    title: 'Source Citations',
    description:
      'Inline numbered references such as [1] and [2] map directly to expandable document cards with page numbers and verifiable supporting excerpts.',
    icon: FileSearch,
  },
  {
    title: 'Hallucination Mitigation',
    description:
      'Retrieval similarity thresholds, citation validation checks, and automated evaluation suites identify unsupported claims before deployment.',
    icon: ShieldCheck,
  },
  {
    title: 'Refusal Behaviour',
    description:
      'When documents lack the required facts, Querya responds transparently with "I don\'t know based on the available college documents."',
    icon: ShieldAlert,
  },
  {
    title: 'Responsible AI Principles',
    description:
      'Prioritizes transparency, privacy-first local handling, human feedback loops, and strict separation between verified facts and system errors.',
    icon: Scale,
  },
];

const TECH_STACK = [
  { area: 'Frontend', tools: 'React 19, TypeScript, Tailwind CSS v4, Lucide React, Motion' },
  { area: 'Backend API', tools: 'Express, TypeScript, Multer, Origin-Restricted CORS (Port 8000)' },
  { area: 'PDF Extraction & RAG', tools: 'PDF.js (pdfjs-dist), Overlapping Chunks, Cosine + Keyword Retrieval' },
  { area: 'AI & Embeddings', tools: 'Google Gemini API (gemini-3.5-flash-lite & gemini-embedding-001, 768d)' },
  { area: 'Evaluation & Storage', tools: '30-Case Benchmark Suite, Human Review Overrides, Local JSON Persistence' },
];

export function AboutProjectPage() {
  return (
    <div className="h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto flex w-full max-w-[960px] flex-col gap-7 pb-6">
        {/* Hero Overview */}
        <section className="rounded-2xl border border-[#E7E3EF] bg-white p-6 sm:p-8 dark:border-[#272336] dark:bg-[#151320]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EDE9FE] dark:bg-[#261D3E]">
                <QueryaMark size={30} />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-[-0.02em] text-[#171526] dark:text-[#F5F3FA]">
                  Querya
                </h2>
                <p className="text-xs font-medium text-[#7C3AED] dark:text-[#C4B5FD]">
                  Ask. Discover. Know. · AI Engineering Internship Portfolio Project
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div>
              <h3 className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                Project Objective
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#322E46] dark:text-[#CFCBE0]">
                Build a trustworthy, citation-first AI knowledge assistant tailored for students of K J Somaiya Institute of Technology (KJSIT) to navigate institutional circulars, exam rules, and academic guidelines.
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                Problem Statement
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#322E46] dark:text-[#CFCBE0]">
                Critical campus information is scattered across long PDFs, notices, and portals. General chatbots frequently invent college policies or fail to cite which document a rule came from.
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                Proposed AI Solution
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#322E46] dark:text-[#CFCBE0]">
                A Retrieval-Augmented Generation (RAG) workspace paired with an empirical evaluation dashboard that verifies grounding, enforces source citations, and refuses unanswered queries honestly.
              </p>
            </div>
          </div>
        </section>

        {/* Independent Project Disclaimer */}
        <section
          aria-label="Project disclaimer"
          className="flex items-start gap-3 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FA] px-5 py-4 text-sm text-[#4C1D95] dark:border-[#30264C] dark:bg-[#191529] dark:text-[#C4B5FD]"
        >
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#7C3AED] dark:text-[#A78BFA]" />
          <div>
            <p className="font-semibold">Independent Student Project Notice</p>
            <p className="mt-1 text-xs leading-relaxed text-[#4C1D95]/90 dark:text-[#C4B5FD]/90">
              Querya is an independent student AI engineering internship portfolio project built for learning and demonstration purposes. It is{' '}
              <strong>not an official K J Somaiya Institute of Technology (KJSIT) service</strong>, and all institutional rules should be verified against official college notices.
            </p>
          </div>
        </section>

        {/* Implemented RAG Pipeline Architecture Diagram */}
        <section className="rounded-2xl border border-[#E7E3EF] bg-white p-6 dark:border-[#272336] dark:bg-[#151320]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#171526] dark:text-[#F5F3FA]">
                RAG Pipeline Architecture
              </h3>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                End-to-end grounded question answering pipeline over official KJSIEIT documents
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-[#16A34A] dark:text-[#4ADE80]">
              Implemented Pipeline
            </span>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-5">
            {PIPELINE_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="relative flex flex-col">
                  <div className="flex h-full flex-col rounded-xl border border-[#E7E3EF] bg-[#FAF9FC] p-3.5 dark:border-[#2A263A] dark:bg-[#191625]">
                    <div className="flex items-center justify-between">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-[#9CA3AF] tabular-nums">
                        {item.step}
                      </span>
                    </div>
                    <h4 className="mt-3 text-xs font-semibold text-[#171526] dark:text-[#F5F3FA]">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                      {item.detail}
                    </p>
                  </div>

                  {idx < PIPELINE_STEPS.length - 1 && (
                    <div
                      aria-hidden="true"
                      className="hidden md:flex absolute top-1/2 -right-2.5 z-10 h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border border-[#E7E3EF] bg-white text-[#7C3AED] dark:border-[#2A263A] dark:bg-[#151320] dark:text-[#A78BFA]"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Implemented vs Limitations Matrix */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[#E7E3EF] bg-white p-6 dark:border-[#272336] dark:bg-[#151320]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A] dark:text-[#4ADE80]">
              <CheckCircle2 className="h-4 w-4" />
              <h3>Implemented End-to-End</h3>
            </div>
            <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#322E46] dark:text-[#CFCBE0]">
              <li>• PDF.js page-by-page extraction across 8 official KJSIEIT PDFs (110 pages, 125 chunks)</li>
              <li>• Persistent 768-dim Gemini embedding index (`gemini-embedding-001`) with hash caching</li>
              <li>• Hybrid cosine similarity + keyword retrieval with document filter support</li>
              <li>• Server-side Gemini generation (`gemini-3.5-flash-lite`) with strict grounding &amp; refusal</li>
              <li>• Citation validation rejecting nonexistent source IDs or unverified excerpts</li>
              <li>• 30-case evaluation suite, human reviewer overrides, CSV export &amp; local JSON persistence</li>
              <li>• Complete Querya UI with light/dark themes, source cards, refusal cards &amp; error states</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#E7E3EF] bg-white p-6 dark:border-[#272336] dark:bg-[#151320]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
              <Clock className="h-4 w-4" />
              <h3>Known Limitations &amp; Future Scope</h3>
            </div>
            <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#322E46] dark:text-[#CFCBE0]">
              <li>• Source documents are historical college manuals; policies are not auto-verified as current</li>
              <li>• No OCR pipeline yet for scanned image-only PDFs</li>
              <li>• Keyword-based automated grading can flag valid paraphrases (requires human review)</li>
              <li>• Conversational follow-ups do not yet rewrite ambiguous pronouns before retrieval</li>
              <li>• Local JSON storage is designed for single-user internship demo rather than multi-tenant auth</li>
            </ul>
          </div>
        </section>

        {/* AI Design Principles Grid */}
        <section>
          <h3 className="text-base font-semibold text-[#171526] dark:text-[#F5F3FA]">
            Core AI Architecture &amp; Reliability Principles
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_PRINCIPLES.map(({ title, description, icon: Icon }) => (
              <div
                key={title}
                className="rounded-2xl border border-[#E7E3EF] bg-white p-5 dark:border-[#272336] dark:bg-[#151320]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]">
                  <Icon className="h-4 w-4" />
                </div>
                <h4 className="mt-3.5 text-sm font-semibold text-[#171526] dark:text-[#F5F3FA]">
                  {title}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Technology Stack */}
        <section className="rounded-2xl border border-[#E7E3EF] bg-white p-6 dark:border-[#272336] dark:bg-[#151320]">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#7C3AED] dark:text-[#A78BFA]" />
            <h3 className="text-base font-semibold text-[#171526] dark:text-[#F5F3FA]">
              Technology Stack
            </h3>
          </div>
          <dl className="mt-4 divide-y divide-[#E7E3EF] text-sm dark:divide-[#242033]">
            {TECH_STACK.map((row) => (
              <div
                key={row.area}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <dt className="text-xs font-semibold text-[#171526] dark:text-[#F5F3FA]">
                  {row.area}
                </dt>
                <dd className="text-xs text-[#6B7280] sm:text-right dark:text-[#9CA3AF]">
                  {row.tools}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
