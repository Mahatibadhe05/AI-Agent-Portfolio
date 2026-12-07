import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, Save } from 'lucide-react';
import type {
  AppSettings,
  GeographicScope,
  ResearchCategory,
  TimePeriod,
} from '../types/verifica';

interface SettingsPageProps {
  settings: AppSettings;
  hasGeminiKey: boolean;
  onSaveSettings: (next: AppSettings) => Promise<void>;
}

const CATEGORIES: ResearchCategory[] = [
  'Market Research',
  'Industry Analysis',
  'Competitive Intelligence',
  'Technology Trends',
  'Consumer Trends',
  'Economic Research',
];

const GEOGRAPHIES: GeographicScope[] = [
  'Global',
  'India',
  'United States',
  'Europe',
  'Asia-Pacific',
  'Custom region',
];

const TIME_PERIODS: TimePeriod[] = [
  'Last year',
  'Last 3 years',
  'Last 5 years',
  'Custom date range',
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  hasGeminiKey,
  onSaveSettings,
}) => {
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      await onSaveSettings(form);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2200);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <h1 className="font-serif-display text-[26px] leading-tight font-bold text-[#0B234B] sm:text-[30px]">
          Settings
        </h1>
        <p className="mt-0.5 text-[13.5px] text-[#667085]">
          Configure default research parameters, citation strictness, and PDF export behavior.
          Preferences persist locally in SQLite.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-[10px] border border-[#DCE5F2] bg-white p-5 shadow-[0_1px_2px_rgba(11,35,75,0.03)] sm:p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="default-cat"
              className="mb-1.5 block text-[12.5px] font-semibold text-[#0B234B]"
            >
              Default Category
            </label>
            <select
              id="default-cat"
              value={form.defaultCategory}
              onChange={(e) =>
                setForm({ ...form, defaultCategory: e.target.value as ResearchCategory })
              }
              className="h-10 w-full rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[13px] text-[#101828]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="default-geo"
              className="mb-1.5 block text-[12.5px] font-semibold text-[#0B234B]"
            >
              Default Geography
            </label>
            <select
              id="default-geo"
              value={form.defaultGeography}
              onChange={(e) =>
                setForm({ ...form, defaultGeography: e.target.value as GeographicScope })
              }
              className="h-10 w-full rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[13px] text-[#101828]"
            >
              {GEOGRAPHIES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="default-period"
              className="mb-1.5 block text-[12.5px] font-semibold text-[#0B234B]"
            >
              Default Time Horizon
            </label>
            <select
              id="default-period"
              value={form.defaultTimePeriod}
              onChange={(e) =>
                setForm({ ...form, defaultTimePeriod: e.target.value as TimePeriod })
              }
              className="h-10 w-full rounded-[9px] border border-[#DCE5F2] bg-[#F5F7FC] px-3 text-[13px] text-[#101828]"
            >
              {TIME_PERIODS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3 border-t border-[#DCE5F2] pt-5">
          <h2 className="text-[14px] font-semibold text-[#0B234B]">
            Evidence & Export Guardrails
          </h2>

          <label className="flex items-start gap-3 rounded-[10px] border border-[#DCE5F2] bg-[#F5F7FC]/60 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.strictCitationMode}
              onChange={(e) => setForm({ ...form, strictCitationMode: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-[#DCE5F2] accent-[#175CD3]"
            />
            <div>
              <p className="text-[13px] font-semibold text-[#101828]">
                Enforce Strict Inline Numerical Citations
              </p>
              <p className="text-[12px] text-[#667085]">
                Require every quantitative claim in brief takeaways and charts to resolve to a
                canonical retrieved source ID.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-[10px] border border-[#DCE5F2] bg-[#F5F7FC]/60 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.excludeUnsupportedFromBrief}
              onChange={(e) =>
                setForm({ ...form, excludeUnsupportedFromBrief: e.target.checked })
              }
              className="mt-1 h-4 w-4 rounded border-[#DCE5F2] accent-[#175CD3]"
            />
            <div>
              <p className="text-[13px] font-semibold text-[#101828]">
                Withhold Unsupported Claims from Final Brief
              </p>
              <p className="text-[12px] text-[#667085]">
                Claims marked Unsupported during fact-checking remain visible in the Fact-Checks
                audit table but are excluded from established brief findings.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-[10px] border border-[#DCE5F2] bg-[#F5F7FC]/60 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.exportIncludeLimitations}
              onChange={(e) =>
                setForm({ ...form, exportIncludeLimitations: e.target.checked })
              }
              className="mt-1 h-4 w-4 rounded border-[#DCE5F2] accent-[#175CD3]"
            />
            <div>
              <p className="text-[13px] font-semibold text-[#101828]">
                Include Research Limitations in A4 PDF Exports
              </p>
              <p className="text-[12px] text-[#667085]">
                Appends explicit verification disclosures and evidence gap notes at the footer of
                exported PDF briefs.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-[10px] border border-[#DCE5F2] bg-[#F5F7FC]/60 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.showDemoBanner}
              onChange={(e) => setForm({ ...form, showDemoBanner: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-[#DCE5F2] accent-[#175CD3]"
            />
            <div>
              <p className="text-[13px] font-semibold text-[#101828]">
                Show Demo Fixture Notice Banner in Workspace
              </p>
              <p className="text-[12px] text-[#667085]">
                Displays the informational banner explaining that the loaded India EV brief is a
                demonstration fixture separated from SQLite history.
              </p>
            </div>
          </label>
        </div>

        <div className="rounded-[10px] border border-[#DCE5F2] bg-[#EAF2FF]/50 p-3.5 text-[12.5px] text-[#0B234B]">
          <strong>Server Retrieval Status:</strong>{' '}
          {hasGeminiKey
            ? 'Gemini API key is configured on the server; both Live Web and Local PDF Knowledge Base modes are available.'
            : 'Gemini API key is not configured. Offline Local PDF Knowledge Base research works at ₹0; add GEMINI_API_KEY in .env to enable live grounded web search.'}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#DCE5F2] pt-4">
          {saveError && (
            <span role="alert" className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#DC2626]">
              <AlertCircle className="h-4 w-4" />
              {saveError}
            </span>
          )}
          {savedToast && (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#15803D]">
              <Check className="h-4 w-4" />
              Preferences saved
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#175CD3] px-5 text-[13px] font-semibold text-white hover:bg-[#1248A8] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
