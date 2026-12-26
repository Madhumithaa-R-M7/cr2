import React from 'react';

export function Logo({ compact = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#00D09C]/20 to-[#38BDF8]/20 ring-1 ring-[#00D09C]/40 shadow-[0_0_20px_rgba(0,208,156,0.16)]">
        <svg viewBox="0 0 36 36" className="h-5 w-5" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="12" stroke="url(#kbGrad)" strokeWidth="3" />
          <path d="M12.5 11.5C16.5 15.5 16.5 20.5 12.5 24.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <path d="M23.5 11.5C19.5 15.5 19.5 20.5 23.5 24.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <defs>
            <linearGradient id="kbGrad" x1="6" y1="6" x2="30" y2="30">
              <stop stopColor="#00D09C" />
              <stop offset="1" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
        </svg>
        <span className="live-dot absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-extrabold tracking-tight text-white">
            Krik<span className="text-[#00D09C]">buzz</span>{' '}
            <span className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">Live</span>
          </span>
          <span className="mt-0.5 text-[10px] font-medium text-[#94A3B8]">
            Every Ball. Every Fan.
          </span>
        </div>
      )}
    </div>
  );
}
