import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Play,
  Square,
  RotateCcw,
  PlusCircle,
  Users,
  Radio,
  Activity,
  Sparkles,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ErrorBanner } from '../components/ErrorBanner';
import { BallBadge } from '../components/BallBadge';
import { formatTimeWithSeconds } from '../utils/format';

export function AdminPage() {
  const { success, error: toastError } = useToast();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState('');
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setError('');
    try {
      const data = await api.getAdminOverview('demo');
      setOverview(data);
    } catch (err) {
      setError(err.message || 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    const timer = setInterval(loadOverview, 5000);
    return () => clearInterval(timer);
  }, [loadOverview]);

  const runAction = async (action) => {
    setActionBusy(action);
    try {
      const res = await api.controlSimulator('demo', { action });
      success(res.message || `Action "${action}" executed.`);
      await loadOverview();
    } catch (err) {
      toastError(err.message || `Could not perform "${action}".`);
    } finally {
      setActionBusy('');
    }
  };

  if (loading && !overview) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-20 rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const simRunning = Boolean(overview?.simulator?.running);

  return (
    <div className="space-y-6 animate-slide-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F59E0B]/15 text-[#FBBF24] ring-1 ring-[#F59E0B]/35">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-white sm:text-2xl">Admin Control Centre</h1>
            <p className="text-xs text-[#94A3B8]">
              Monitor match telemetry, connected fans, AI service &amp; demo simulator.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#172033] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/5"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadOverview} />}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Total Users</span>
            <Users className="h-4 w-4 text-[#38BDF8]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-white tabular-nums">
            {overview?.totalUsers ?? 0}
          </p>
        </div>

        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Connected Fans (WS)</span>
            <Radio className="h-4 w-4 text-[#00D09C]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-[#00D09C] tabular-nums">
            {overview?.connectedFans ?? 0}
          </p>
        </div>

        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>Total Balls Generated</span>
            <Activity className="h-4 w-4 text-[#FBBF24]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-white tabular-nums">
            {overview?.totalBallsGenerated ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-[#94A3B8]">
            Current Score: {overview?.match?.totalRuns ?? 0}/{overview?.match?.wickets ?? 0} ({overview?.match?.overs ?? '0.0'} ov)
          </p>
        </div>

        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>AI Service Status</span>
            <Sparkles className="h-4 w-4 text-[#38BDF8]" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-white capitalize">
            {overview?.aiService?.mode === 'live' ? 'Gemini Live' : 'Fallback Mode'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#94A3B8]">
            Model: {overview?.aiService?.model || 'N/A'}
          </p>
        </div>
      </div>

      {/* Simulator Controls */}
      <div className="card-surface rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Demo Match Simulator (`demo`)</h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Status:{' '}
              <span className={`font-bold ${simRunning ? 'text-[#00D09C]' : 'text-[#FBBF24]'}`}>
                {simRunning ? 'RUNNING' : 'PAUSED'}
              </span>{' '}
              • Interval: {overview?.simulator?.intervalMs ?? 3000}ms • Edition #{overview?.match?.edition ?? 1}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={actionBusy !== '' || simRunning}
              onClick={() => runAction('start')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#00D09C] px-4 py-2 text-xs font-bold text-[#080D18] transition hover:bg-[#00e6ac] disabled:opacity-45"
            >
              {actionBusy === 'start' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Start
            </button>
            <button
              type="button"
              disabled={actionBusy !== '' || !simRunning}
              onClick={() => runAction('stop')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EF4444]/20 px-4 py-2 text-xs font-bold text-[#FCA5A5] ring-1 ring-[#EF4444]/40 transition hover:bg-[#EF4444]/30 disabled:opacity-45"
            >
              {actionBusy === 'stop' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Square className="h-3.5 w-3.5" />}
              Stop
            </button>
            <button
              type="button"
              disabled={actionBusy !== ''}
              onClick={() => runAction('ball')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#38BDF8]/15 px-4 py-2 text-xs font-bold text-[#38BDF8] ring-1 ring-[#38BDF8]/35 transition hover:bg-[#38BDF8]/25 disabled:opacity-45"
            >
              {actionBusy === 'ball' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="h-3.5 w-3.5" />}
              Bowl 1 Ball
            </button>
            <button
              type="button"
              disabled={actionBusy !== ''}
              onClick={() => runAction('reset')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-4 py-2 text-xs font-bold text-[#FBBF24] transition hover:bg-[#F59E0B]/25 disabled:opacity-45"
            >
              {actionBusy === 'reset' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
              Reset Demo Match
            </button>
          </div>
        </div>
      </div>

      {/* Recent Ball Events Table */}
      <div className="card-surface overflow-hidden rounded-2xl">
        <div className="border-b border-white/10 px-5 py-3.5">
          <h2 className="text-sm font-bold text-white">Recent Ball Events</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/5 bg-[#111827]/70 uppercase tracking-wider text-[#94A3B8]">
                <th className="px-4 py-2.5">Seq</th>
                <th className="px-3 py-2.5">Ed / Inn / Ov</th>
                <th className="px-3 py-2.5">Delivery</th>
                <th className="px-3 py-2.5">Matchup</th>
                <th className="px-3 py-2.5">Commentary</th>
                <th className="px-4 py-2.5 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(overview?.recentBalls || []).map((b) => (
                <tr key={b.seq} className="hover:bg-white/[0.03]">
                  <td className="px-4 py-2.5 font-mono font-bold text-[#38BDF8]">#{b.seq}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-300">
                    Ed.{b.edition} • I{b.innings} • {b.displayOver}
                  </td>
                  <td className="px-3 py-2.5">
                    <BallBadge ball={b} size="sm" />
                  </td>
                  <td className="px-3 py-2.5 text-slate-200">
                    {b.bowler} → {b.batter}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#94A3B8]">
                      {b.commentarySource}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[#94A3B8]">
                    {formatTimeWithSeconds(b.timestamp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
