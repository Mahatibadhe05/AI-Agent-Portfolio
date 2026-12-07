import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { ClaimRecord, ResearchBrief, SourceRecord } from '../types/verifica';

interface FactChecksPageProps {
  activeBrief: ResearchBrief | null;
  onSelectSource: (source: SourceRecord) => void;
}

export const FactChecksPage: React.FC<FactChecksPageProps> = ({
  activeBrief,
  onSelectSource,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ClaimRecord['status']>('ALL');

  const claims = activeBrief?.claims || [];
  const sources = activeBrief?.sources || [];

  const total = claims.length;
  const supported = claims.filter((c) => c.status === 'supported').length;
  const needsReview = claims.filter((c) => c.status === 'needs_review').length;
  const unsupported = claims.filter((c) => c.status === 'unsupported').length;
  const coverage = total > 0 ? Math.round((supported / total) * 1000) / 10 : 0;

  const chartData = [
    { name: 'Supported', value: supported, color: '#0B234B' },
    { name: 'Needs Review', value: needsReview, color: '#60A5FA' },
    { name: 'Unsupported', value: unsupported, color: '#DC2626' },
  ].filter((d) => d.value > 0);

  const filteredClaims = useMemo(() => {
    const q = search.trim().toLowerCase();
    return claims.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.text.toLowerCase().includes(q) ||
        c.reasoning.toLowerCase().includes(q) ||
        c.geographicScope.toLowerCase().includes(q)
      );
    });
  }, [claims, search, statusFilter]);

  const sourceById = new Map(sources.map((s) => [s.id, s]));

  const renderStatus = (status: ClaimRecord['status']) => {
    if (status === 'supported') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#15803D]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Supported
        </span>
      );
    }
    if (status === 'needs_review') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#D97706]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Needs Review
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#DC2626]">
        <XCircle className="h-4 w-4 shrink-0" />
        Unsupported
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif-display text-[26px] leading-tight font-bold text-[#0B234B] sm:text-[30px]">
          Fact-Checks & Claim Verification
        </h1>
        <p className="mt-0.5 text-[13.5px] text-[#667085]">
          Independent claim-level audit comparing extracted statements against retrieved source
          excerpts for numerical accuracy, unit consistency, geographic scope, and time horizon.
        </p>
      </div>

      {/* Epistemic Disclaimer */}
      <div className="flex items-start gap-2 rounded-[10px] border border-[#DCE5F2] bg-[#F5F8FF] px-4 py-2.5 text-[12px] text-[#0B234B]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#175CD3]" />
        <span>
          Automated verification cross-checks extracted evidence for meaning, unit, geographic,
          and numerical alignment; it is a decision-support audit rather than an absolute guarantee
          of truth. Unsupported numerical claims are excluded from established brief takeaways.
        </span>
      </div>

      {/* Summary Stats + Donut */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 lg:col-span-8">
          {[
            { label: 'Total Analysed', value: String(total), color: 'text-[#0B234B]' },
            { label: 'Supported', value: String(supported), color: 'text-[#15803D]' },
            { label: 'Needs Review', value: String(needsReview), color: 'text-[#D97706]' },
            { label: 'Unsupported', value: String(unsupported), color: 'text-[#DC2626]' },
            { label: 'Coverage', value: `${coverage}%`, color: 'text-[#175CD3]' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="flex flex-col justify-center rounded-[10px] border border-[#DCE5F2] bg-white px-3.5 py-3"
            >
              <span className={`font-mono-tabular text-[22px] font-bold ${stat.color}`}>
                {stat.value}
              </span>
              <span className="mt-0.5 text-[11.5px] font-medium text-[#667085]">{stat.label}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-4 rounded-[12px] border border-[#DCE5F2] bg-white p-4 lg:col-span-4">
          <div className="relative h-[108px] w-[108px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    chartData.length > 0
                      ? chartData
                      : [{ name: 'Empty', value: 1, color: '#E2E8F0' }]
                  }
                  dataKey="value"
                  innerRadius={33}
                  outerRadius={47}
                  strokeWidth={2}
                  stroke="#FFFFFF"
                >
                  {(chartData.length > 0
                    ? chartData
                    : [{ name: 'Empty', value: 1, color: '#E2E8F0' }]
                  ).map((d, idx) => (
                    <Cell key={idx} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono-tabular text-[18px] font-bold text-[#0B234B]">
                {total}
              </span>
              <span className="text-[10.5px] text-[#667085]">Claims</span>
            </div>
          </div>

          <div className="space-y-1.5 text-[12px]">
            <p className="font-semibold text-[#0B234B]">Status Distribution</p>
            <p className="text-[#667085]">
              Supported: <strong className="text-[#0B234B]">{supported}</strong>
            </p>
            <p className="text-[#667085]">
              Needs Review: <strong className="text-[#D97706]">{needsReview}</strong>
            </p>
            <p className="text-[#667085]">
              Unsupported: <strong className="text-[#DC2626]">{unsupported}</strong>
            </p>
          </div>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#DCE5F2] bg-white p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#667085]" />
          <input
            type="text"
            aria-label="Search claim verification table"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search claims, reasoning, or scope..."
            className="h-9 w-full rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] pr-3 pl-9 text-[13px] text-[#101828] focus:border-[#175CD3] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-[9px] bg-[#F5F7FC] p-1">
          {(['ALL', 'supported', 'needs_review', 'unsupported'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-[7px] px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white text-[#0B234B] shadow-sm'
                  : 'text-[#667085] hover:text-[#101828]'
              }`}
            >
              {st === 'ALL'
                ? 'All'
                : st === 'supported'
                ? 'Supported'
                : st === 'needs_review'
                ? 'Needs Review'
                : 'Unsupported'}
            </button>
          ))}
        </div>
      </div>

      {/* Claim-Level Evidence Table */}
      {filteredClaims.length === 0 ? (
        <div className="rounded-[12px] border border-[#DCE5F2] bg-white p-8 text-center">
          <ShieldCheck className="mx-auto h-7 w-7 text-[#175CD3]" />
          <p className="mt-2 text-[14px] font-semibold text-[#0B234B]">
            No Claims to Display
          </p>
          <p className="mt-1 text-[13px] text-[#667085]">
            Generate a research brief or load the demo brief to review claim-level verification.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[12px] border border-[#DCE5F2] bg-white">
          <table className="w-full min-w-[780px] border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[#DCE5F2] bg-[#F5F7FC] text-[11.5px] font-semibold text-[#667085]">
                <th className="px-4 py-3">Claim</th>
                <th className="px-4 py-3">Type / Scope</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Sources</th>
                <th className="px-4 py-3">Verification Reasoning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE5F2]">
              {filteredClaims.map((claim) => (
                <tr key={claim.id} className="align-top hover:bg-[#F5F7FC]/60">
                  <td className="px-4 py-3.5 max-w-[300px]">
                    <p className="font-mono-tabular text-[11px] font-semibold text-[#175CD3]">
                      {claim.id}
                    </p>
                    <p className="mt-0.5 font-medium text-[#101828]">{claim.text}</p>
                  </td>
                  <td className="px-4 py-3.5 text-[#667085]">
                    <p className="capitalize font-medium text-[#0B234B]">{claim.claimType}</p>
                    <p className="text-[11.5px]">
                      {claim.geographicScope} · {claim.timePeriod}
                    </p>
                    {claim.unit && (
                      <p className="font-mono-tabular text-[11px]">Unit: {claim.unit}</p>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {renderStatus(claim.status)}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      {claim.sourceIds.length === 0 ? (
                        <span className="text-[#667085]">None</span>
                      ) : (
                        claim.sourceIds.map((sid) => {
                          const src = sourceById.get(sid);
                          if (!src) return null;
                          return (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => onSelectSource(src)}
                              className="font-mono-tabular rounded border border-[#DCE5F2] bg-[#EAF2FF]/60 px-2 py-0.5 text-[11.5px] font-semibold text-[#175CD3] hover:bg-[#EAF2FF]"
                            >
                              [{src.citationNumber}] {src.publisher}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 max-w-[320px] leading-relaxed text-[#667085]">
                    {claim.reasoning}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
