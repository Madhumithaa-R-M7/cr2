import React from 'react';
import { Trophy, Medal, RefreshCw } from 'lucide-react';
import { EmptyState } from './EmptyState';
import { ErrorBanner } from './ErrorBanner';

export function LeaderboardTab({
  leaderboard = [],
  currentUserRank = null,
  loading = false,
  error = '',
  onRefresh,
}) {
  const rankBadge = (rank) => {
    if (rank === 1) {
      return (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/40">
          <Trophy className="h-4 w-4" />
        </span>
      );
    }
    if (rank === 2) {
      return (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-300/20 text-slate-200 ring-1 ring-slate-300/40">
          <Medal className="h-4 w-4" />
        </span>
      );
    }
    if (rank === 3) {
      return (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-orange-400/20 text-orange-300 ring-1 ring-orange-400/40">
          <Medal className="h-4 w-4" />
        </span>
      );
    }
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#111827] font-mono text-xs font-bold text-[#94A3B8]">
        {rank}
      </span>
    );
  };

  return (
    <div className="space-y-4 animate-slide-up">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white">Live Prediction Leaderboard</h3>
          <p className="text-xs text-[#94A3B8]">
            Updates automatically as each over finishes.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#172033] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={onRefresh} />}

      {/* Current user's standing card */}
      {currentUserRank && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#00D09C]/35 bg-[#00D09C]/10 px-4 py-3">
          <div className="flex items-center gap-3">
            {rankBadge(currentUserRank.rank)}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#00D09C]">
                Your Standing
              </p>
              <p className="text-sm font-bold text-white">{currentUserRank.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-5 font-mono text-sm tabular-nums">
            <div className="text-right">
              <p className="text-[10px] font-sans uppercase text-[#94A3B8]">Exact</p>
              <p className="font-bold text-[#38BDF8]">
                {currentUserRank.correctPredictions}/{currentUserRank.totalPredictions}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-sans uppercase text-[#94A3B8]">Points</p>
              <p className="text-lg font-extrabold text-[#00D09C]">
                {currentUserRank.totalPoints}
              </p>
            </div>
          </div>
        </div>
      )}

      {loading && leaderboard.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-16 rounded-2xl" />
          ))}
        </div>
      ) : leaderboard.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No leaderboard entries yet"
          description="Submit a prediction in the Predictions tab to claim the #1 spot on the board."
        />
      ) : (
        <div className="card-surface overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-[#111827]/80 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                  <th className="px-4 py-3 sm:px-5">Rank</th>
                  <th className="px-3 py-3">Fan</th>
                  <th className="px-3 py-3 text-right">Correct</th>
                  <th className="px-3 py-3 text-right">Total Picks</th>
                  <th className="px-4 py-3 text-right sm:px-5">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {leaderboard.map((entry) => {
                  const isMe = currentUserRank?.userId === entry.userId;
                  const isTopThree = entry.rank <= 3;
                  return (
                    <tr
                      key={entry.userId}
                      className={`transition ${
                        isMe
                          ? 'bg-[#00D09C]/10'
                          : isTopThree
                          ? 'bg-white/[0.025] hover:bg-white/[0.05]'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-4 py-3 sm:px-5">{rankBadge(entry.rank)}</td>
                      <td className="px-3 py-3">
                        <span className="font-semibold text-white">{entry.name}</span>
                        {isMe && (
                          <span className="ml-2 rounded-md bg-[#00D09C]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#00D09C]">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[#38BDF8] tabular-nums">
                        {entry.correctPredictions}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {entry.totalPredictions}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-base font-extrabold text-[#00D09C] tabular-nums sm:px-5">
                        {entry.totalPoints}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
