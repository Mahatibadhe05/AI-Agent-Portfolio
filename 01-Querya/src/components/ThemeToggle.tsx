import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';

interface ThemeToggleProps {
  theme: ThemeMode;
  onChange: (theme: ThemeMode) => void;
  compact?: boolean;
}

export function ThemeToggle({ theme, onChange, compact = false }: ThemeToggleProps) {
  if (compact) {
    const isDark = theme === 'dark';
    return (
      <button
        type="button"
        onClick={() => onChange(isDark ? 'light' : 'dark')}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7E3EF] bg-white text-[#6B7280] transition-colors hover:border-[#7C3AED]/40 hover:text-[#7C3AED] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] dark:border-[#2A263A] dark:bg-[#191625] dark:text-[#A8A3BD] dark:hover:text-[#A78BFA]"
      >
        {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Color theme"
      className="inline-flex items-center rounded-full border border-[#E7E3EF] bg-[#ECE8F6]/70 p-1 dark:border-[#2A263A] dark:bg-[#171422]"
    >
      <button
        type="button"
        onClick={() => onChange('light')}
        aria-label="Light mode"
        aria-pressed={theme === 'light'}
        className={`flex h-7 w-9 items-center justify-center rounded-full transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C3AED] ${
          theme === 'light'
            ? 'bg-white text-[#7C3AED] shadow-xs dark:bg-[#272238] dark:text-[#C4B5FD]'
            : 'text-[#6B7280] hover:text-[#171526] dark:text-[#8E89A6] dark:hover:text-white'
        }`}
      >
        <Sun className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => onChange('dark')}
        aria-label="Dark mode"
        aria-pressed={theme === 'dark'}
        className={`flex h-7 w-9 items-center justify-center rounded-full transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7C3AED] ${
          theme === 'dark'
            ? 'bg-white text-[#7C3AED] shadow-xs dark:bg-[#272238] dark:text-[#C4B5FD]'
            : 'text-[#6B7280] hover:text-[#171526] dark:text-[#8E89A6] dark:hover:text-white'
        }`}
      >
        <Moon className="h-4 w-4" />
      </button>
    </div>
  );
}
