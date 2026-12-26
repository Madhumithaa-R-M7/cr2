import React from 'react';

export function ScoreSkeleton() {
  return (
    <div className="card-surface rounded-2xl p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <div className="skeleton h-5 w-40 rounded-full" />
        <div className="skeleton h-6 w-20 rounded-full" />
      </div>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <div className="skeleton h-12 w-44 rounded-xl" />
          <div className="skeleton h-4 w-56 rounded-full" />
        </div>
        <div className="flex gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-8 w-8 rounded-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ListSkeleton({ rows = 5 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="card-surface flex items-center gap-3 rounded-xl p-4">
          <div className="skeleton h-9 w-9 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5 w-1/3 rounded-full" />
            <div className="skeleton h-3 w-4/5 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
