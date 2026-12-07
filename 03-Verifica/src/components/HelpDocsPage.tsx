import React from 'react';
import { BookOpen, CheckCircle2, Layers, ShieldAlert, ShieldCheck } from 'lucide-react';

export const HelpDocsPage: React.FC = () => {
  const pipelineSteps = [
    '1. User Input Validation — Topic length, category, geography, and timeframe checked via Zod before pipeline launch.',
    '2. Research Planning — Structured query decomposition targeting authoritative government, institutional, and industry reports.',
    '3. Grounded Source Retrieval — Server-side Gemini Google Search grounding extracts real URLs, titles, and verbatim snippets.',
    '4. Source Deduplication & URL Guard — Normalizes URLs, blocks private/loopback hosts, and merges duplicate citations.',
    '5. Evidence Extraction — Extracts factual & numerical statements inside strict untrusted-data boundaries.',
    '6. Independent Claim Verification — Audits meaning, numeric value, unit, geography, time period, and fact-vs-forecast framing.',
    '7. One-Page Brief Synthesis — Generates concise structured brief excluding unsupported numerical claims from established takeaways.',
    '8. Validation & Export — Validates inline [n] citations and exports to one-page A4 PDF, Markdown, or clipboard.',
  ];

  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <h1 className="font-serif-display text-[26px] leading-tight font-bold text-[#0B234B] sm:text-[30px]">
          Help & Documentation
        </h1>
        <p className="mt-0.5 text-[13.5px] text-[#667085]">
          Verifica methodology, evidence integrity standards, fact-checking rules, and
          responsible AI safeguards.
        </p>
      </div>

      <section className="space-y-3 rounded-[10px] border border-[#DCE5F2] bg-white p-5">
        <h2 className="flex items-center gap-2 text-[15.5px] font-semibold text-[#0B234B]">
          <BookOpen className="h-4.5 w-4.5 text-[#175CD3]" />
          AI Research & Verification Pipeline
        </h2>
        <ol className="space-y-2 text-[13px] leading-relaxed text-[#101828]">
          {pipelineSteps.map((step) => (
            <li key={step} className="rounded-[8px] bg-[#F5F7FC] px-3.5 py-2">
              {step}
            </li>
          ))}
        </ol>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="space-y-2.5 rounded-[10px] border border-[#DCE5F2] bg-white p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[#0B234B]">
            <ShieldCheck className="h-5 w-5 text-[#175CD3]" />
            Verification Status Criteria
          </h2>
          <ul className="space-y-2 text-[12.5px] leading-relaxed text-[#667085]">
            <li>
              <strong className="text-[#15803D]">Supported:</strong> Retrieved source excerpts
              directly match claim meaning, numerical value, unit, geographic scope, and time
              period.
            </li>
            <li>
              <strong className="text-[#D97706]">Needs Review:</strong> Evidence is partial,
              conflicting across publishers, outdated, ambiguous in geographic scope, or uses an
              unverified URL.
            </li>
            <li>
              <strong className="text-[#DC2626]">Unsupported:</strong> Evidence contradicts the
              claim, uses an incompatible unit, or no supporting source was retrieved. Excluded from
              established brief takeaways.
            </li>
          </ul>
        </section>

        <section className="rounded-[12px] border border-[#DCE5F2] bg-white p-5 space-y-2.5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[#0B234B]">
            <ShieldAlert className="h-5 w-5 text-[#D97706]" />
            Responsible AI Practices
          </h2>
          <ul className="space-y-2 text-[12.5px] leading-relaxed text-[#667085]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#175CD3]" />
              <span>
                Retrieved web excerpts are isolated in untrusted-data boundaries to resist prompt
                injection.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#175CD3]" />
              <span>
                Charts are rendered only when at least 2 comparable sourced points exist—intermediate
                annual values are never interpolated or fabricated.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#175CD3]" />
              <span>
                Demonstration fixtures are explicitly labelled and separated from live SQLite
                research runs.
              </span>
            </li>
          </ul>
        </section>
      </div>

      <section className="rounded-[12px] border border-[#DCE5F2] bg-white p-5">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[#0B234B]">
          <Layers className="h-5 w-5 text-[#175CD3]" />
          Keyboard & Workflow Tips
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-[#667085]">
          Click any inline citation marker such as <code className="font-mono-tabular text-[#175CD3]">[1]</code> or{' '}
          <code className="font-mono-tabular text-[#175CD3]">[2]</code> inside the Research Brief to
          open the Evidence Drawer with original publisher excerpts, publication dates, and claim
          verification reasoning. Use the Global Search bar at the top to jump across saved briefs,
          sources, and claims instantly.
        </p>
      </section>
    </div>
  );
};
