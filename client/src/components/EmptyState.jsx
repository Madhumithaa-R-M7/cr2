import React from 'react';

export function EmptyState({ icon: Icon, title, description, action = null }) {
  return (
    <div className="card-surface flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111827] text-[#38BDF8] ring-1 ring-white/10">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="text-base font-semibold text-white">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm text-[#94A3B8]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
