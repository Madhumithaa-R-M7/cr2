import React, { useState, useEffect } from 'react';
import { Flame, Award, Zap, Sparkles, TrendingUp, Loader2 } from 'lucide-react';
import { BallBadge } from './BallBadge';
import { api } from '../services/api';
import { EmptyState } from './EmptyState';

export function OverviewTab({ scoreboard, recentBalls, matchId, onJumpToTab }) {
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  useEffect(() => {
    setSummary(null);
    setSummaryError('');
  }, [matchId, scoreboard?.edition, scoreboard?.currentInnings]);

  if (!scoreboard) return null;

  const activeInn =
    scoreboard.innings?.find((i) => i.inningsNumber === scoreboard.currentInnings) ||
    scoreboard.innings?.[0];
  const recentOvers = [...(activeInn?.oversSummary || [])].reverse().slice(0, 6);

  const loadSummary = async () => {
    setSummaryLoading(true);
    setSummaryError('');
    try {
      const res = await api.getInningsSummary(matchId, scoreboard.currentInnings);
      setSummary(res);
    } catch (err) {
      setSummaryError(err.message || 'Could not load AI innings summary.');
    } finally {
      setSummaryLoading(false);
    }
  };

  return (
    <div className="space-y-5 animate-slide-up">
      {/* Key Match Leaders */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card-surface rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            <Flame className="h-4 w-4 text-[#00D09C]" />
            Top Scorer
          </div>
          {scoreboard.topScorer ? (
            <div className="mt-2.5">
              <p className="truncate text-base font-bold text-white">{scoreboard.topScorer.name}</p>
              <p className="mt-0.5 font-mono text-sm text-[#00D09C] tabular-nums">
                {scoreboard.topScorer.runs} runs ({scoreboard.topScorer.balls}b) • SR{' '}
                {Number(scoreboard.topScorer.strikeRate).toFixed(1)}
              </p>
            </div>
          ) : (
            <p className="mt-2.5 text-sm text-[#94A3B8]">No runs scored yet</p>
          )}
        </div>

        <div className="card-surface rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            <Award className="h-4 w-4 text-[#38BDF8]" />
            Best Bowler
          </div>
          {scoreboard.bestBowler ? (
            <div className="mt-2.5">
              <p className="truncate text-base font-bold text-white">{scoreboard.bestBowler.name}</p>
              <p className="mt-0.5 font-mono text-sm text-[#38BDF8] tabular-nums">
                {scoreboard.bestBowler.wickets}/{scoreboard.bestBowler.runsConceded} ({scoreboard.bestBowler.overs} ov)
              </p>
            </div>
          ) : (
            <p className="mt-2.5 text-sm text-[#94A3B8]">No wickets taken yet</p>
          )}
        </div>

        <div className="card-surface rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            <Zap className="h-4 w-4 text-[#F59E0B]" />
            Most Sixes
          </div>
          {scoreboard.mostSixes ? (
            <div className="mt-2.5">
              <p className="truncate text-base font-bold text-white">{scoreboard.mostSixes.name}</p>
              <p className="mt-0.5 font-mono text-sm text-[#FBBF24] tabular-nums">
                {scoreboard.mostSixes.sixes} six{scoreboard.mostSixes.sixes === 1 ? '' : 'es'} ({scoreboard.mostSixes.runs} runs)
              </p>
            </div>
          ) : (
            <p className="mt-2.5 text-sm text-[#94A3B8]">No sixes hit yet</p>
          )}
        </div>
      </div>

      {/* Over-by-Over Breakdown + Quick AI Summary */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="inline-flex items-center gap-2 text-sm font-bold text-white">
              <TrendingUp className="h-4 w-4 text-[#00D09C]" />
              Recent Overs Summary
            </h3>
            <button
              type="button"
              onClick={() => onJumpToTab('predictions')}
              className="text-xs font-semibold text-[#38BDF8] hover:underline"
            >
              Predict next over →
            </button>
          </div>
          {recentOvers.length > 0 ? (
            <div className="mt-4 space-y-2.5">
              {recentOvers.map((ov) => (
                <div
                  key={ov.over}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#111827] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-[#38BDF8]">
                      OV {ov.over}
                    </span>
                    <span className="text-xs text-[#94A3B8]">{ov.bowler}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {ov.deliveries.map((d) => (
                      <BallBadge key={d.seq} ball={d} size="sm" />
                    ))}
                  </div>
                  <span className="font-mono text-xs font-bold text-white tabular-nums">
                    {ov.runs} runs
                    {ov.wickets > 0 && (
                      <span className="ml-1 text-[#EF4444]">• {ov.wickets}W</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState
                title="No overs recorded yet"
                description="Live over breakdowns will appear as soon as deliveries are bowled."
              />
            </div>
          )}
        </div>

        {/* Bonus Feature: AI Innings Summary */}
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 text-sm font-bold text-white">
              <Sparkles className="h-4 w-4 text-[#38BDF8]" />
              AI Innings Summary
            </h3>
            <button
              type="button"
              onClick={loadSummary}
              disabled={summaryLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#00D09C]/15 px-3 py-1.5 text-xs font-semibold text-[#00D09C] ring-1 ring-[#00D09C]/35 transition hover:bg-[#00D09C]/25 disabled:opacity-60"
            >
              {summaryLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {summary ? 'Refresh Summary' : 'Generate Summary'}
            </button>
          </div>
          {summaryError && (
            <p className="mt-3 text-xs text-[#FCA5A5]">{summaryError}</p>
          )}
          {summary ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm leading-relaxed text-slate-200">{summary.summary}</p>
              {summary.highlights?.length > 0 && (
                <ul className="space-y-2">
                  {summary.highlights.map((h, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 rounded-xl bg-[#111827] px-3 py-2 text-xs text-slate-200"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#38BDF8]/15 font-mono text-[10px] font-bold text-[#38BDF8]">
                        {i + 1}
                      </span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-[#94A3B8]">
                Grounded strictly in stored match data ({summary.source === 'ai' ? 'Gemini AI' : 'deterministic engine'}).
              </p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-[#94A3B8]">
              Generate an instant AI-powered recap with 3 verified highlights from the current innings.
            </p>
          )}
        </div>
      </div>

      {/* Latest 5 balls preview */}
      <div className="card-surface rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Latest Ball-by-Ball Commentary</h3>
          <button
            type="button"
            onClick={() => onJumpToTab('commentary')}
            className="text-xs font-semibold text-[#00D09C] hover:underline"
          >
            View full feed →
          </button>
        </div>
        {recentBalls?.length > 0 ? (
          <div className="mt-3 divide-y divide-white/5">
            {recentBalls.slice(0, 5).map((b) => (
              <div key={b.seq} className="flex items-start gap-3 py-3">
                <div className="flex w-12 shrink-0 flex-col items-center gap-1">
                  <BallBadge ball={b} size="sm" />
                  <span className="font-mono text-[10px] text-[#94A3B8]">{b.displayOver}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-300">
                    {b.bowler} to {b.batter}
                    <span className="ml-2 rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8]">
                      Inn {b.innings}
                    </span>
                  </p>
                  <p className="mt-0.5 text-sm text-white">{b.commentary}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#94A3B8]">Deliveries will stream in live here.</p>
        )}
      </div>
    </div>
  );
}
