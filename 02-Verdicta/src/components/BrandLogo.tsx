import React from 'react';

interface BrandLogoProps {
  collapsed?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ collapsed = false }) => {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <svg
        width="38"
        height="38"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        {/* Minimal conversation bubble outline incorporating a crisp green V-checkmark */}
        <path
          d="M20 4C10.611 4 3 10.716 3 19C3 23.108 4.864 26.83 7.893 29.538L6.5 35.5L12.75 32.89C15.012 33.61 17.454 34 20 34C29.389 34 37 27.284 37 19C37 10.716 29.389 4 20 4Z"
          fill="#EAF4ED"
          stroke="#237A43"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 17.2L18.6 24.4L28.5 13.2"
          stroke="#184D38"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 17.2L18.6 24.4L28.5 13.2"
          stroke="#237A43"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {!collapsed && (
        <div className="min-w-0">
          <div className="text-[20px] font-extrabold tracking-tight text-[#184D38] leading-none">
            Verdicta
          </div>
          <div className="mt-1 text-[11px] font-medium text-[#52695E] whitespace-nowrap">
            From feedback to foresight.
          </div>
        </div>
      )}
    </div>
  );
};
