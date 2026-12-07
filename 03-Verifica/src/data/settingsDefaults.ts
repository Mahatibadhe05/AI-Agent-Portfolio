import type { AppSettings } from '../types/verifica';

export const DEFAULT_SETTINGS: AppSettings = {
  defaultCategory: 'Market Research',
  defaultGeography: 'India',
  defaultTimePeriod: 'Last 5 years',
  strictCitationMode: true,
  showDemoBanner: true,
  excludeUnsupportedFromBrief: true,
  exportIncludeLimitations: true,
};
