import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Target, Lock, CheckCircle2, Clock, Sparkles, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { EmptyState } from './EmptyState';
import { ErrorBanner } from './ErrorBanner';

const BUCKETS = [
  { id: '0-5', label: '0–5 runs', hint: 'Tight / wicket over' },
  { id: '6-10', label: '6–10 runs', hint: 'Steady scoring' },
  { id: '11+', label: '11+ runs', hint: 'Big hitting over' },
];

export function PredictionsTab({ matchId, scoreboard, onPredicted }) {
  const { isAuthenticated } = useAuth();
  const { success, error: toastError } = useToast();
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [myPredictions, setMyPredictions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const nextOver = scoreboard?.nextPredictableOver ?? null;
  const currentInnings = scoreboard?.currentInnings || 1;

  const fetchMine = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.getMyPredictions(matchId);
      setMyPredictions(res.predictions || []);
    } catch (err) {
      setLoadError(err.message || 'Could not load your predictions.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, matchId]);

  useEffect(() => {
    fetchMine();
  }, [fetchMine, scoreboard?.currentOver, scoreboard?.edition]);

  const existingForNextOver = myPredictions.find(
    (p) => p.innings === currentInnings && p.over === nextOver
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated || !nextOver || existingForNextOver) return;
    setSubmitting(true);
    try {
      const res = await api.submitPrediction(matchId, {
        innings: currentInnings,
        over: nextOver,
        bucket: selectedBucket,
      });
      setMyPredictions((prev) => [res.prediction, ...prev]);
      success(`Prediction locked: ${selectedBucket} runs for Over ${nextOver}!`);
      onPredicted?.();
    } catch (err) {
      toastError(err.message || 'Could not submit prediction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 animate-slide-up">
      {/* Interactive Prediction Card */}
      <div className="relative overflow-hidden rounded-2xl border border-[#00D09C]/25 bg-gradient-to-br from-[#172033] via-[#131e31] to-[#0f1b2b] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00D09C]/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#00D09C]">
              <Target className="h-3.5 w-3.5" />
              Next Over Prediction
            </span>
            <h3 className="mt-2.5 text-lg font-bold text-white sm:text-xl">
              How many runs will be scored in{' '}
              <span className="text-[#00D09C]">
                {nextOver ? `Over ${nextOver}` : 'the next over'}
              </span>
              ?
            </h3>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Innings {currentInnings} • Exact match:{' '}
              <strong className="text-[#00D09C]">10 pts</strong> • Adjacent bucket:{' '}
              <strong className="text-[#38BDF8]">3 pts</strong> • Locked once the over begins.
            </p>
          </div>
          {nextOver && (
            <div className="rounded-xl bg-[#111827] px-3 py-2 text-right ring-1 ring-white/10">
              <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Status</p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#00D09C]">
                {existingForNextOver ? (
                  <>
                    <Lock className="h-3 w-3 text-[#FBBF24]" />
                    <span className="text-[#FBBF24]">Submitted</span>
                  </>
                ) : (
                  <>
                    <Clock className="h-3 w-3" />
                    Open
                  </>
                )}
              </p>
            </div>
          )}
        </div>

        {!isAuthenticated ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111827]/80 p-4">
            <p className="text-sm text-slate-200">
              Sign in to lock your prediction and climb the live leaderboard.
            </p>
            <div className="flex gap-2">
              <Link
                to="/login"
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/5"
              >
                Login
              </Link>
              <Link
                to="/signup"
                className="rounded-xl bg-[#00D09C] px-4 py-2 text-xs font-bold text-[#080D18] transition hover:bg-[#00e6ac]"
              >
                Sign Up Free
              </Link>
            </div>
          </div>
        ) : !nextOver ? (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-4 text-sm text-[#FBBF24]">
            <Lock className="h-4 w-4 shrink-0" />
            <span>No upcoming over is open for predictions right now.</span>
          </div>
        ) : existingForNextOver ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00D09C]/35 bg-[#00D09C]/10 p-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#00D09C]" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Prediction locked for Innings {existingForNextOver.innings}, Over{' '}
                  {existingForNextOver.over}:{' '}
                  <span className="font-mono text-[#00D09C]">
                    {existingForNextOver.bucket} runs
                  </span>
                </p>
                <p className="text-xs text-[#94A3B8]">
                  Cannot be edited after submission. Points are awarded automatically when Over{' '}
                  {existingForNextOver.over} concludes.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Predicted runs bucket">
              {BUCKETS.map((b) => {
                const active = selectedBucket === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedBucket(b.id)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-[#00D09C] bg-[#00D09C]/15 shadow-[0_0_24px_rgba(0,208,156,0.16)]'
                        : 'border-white/10 bg-[#111827]/80 hover:border-white/25'
                    }`}
                  >
                    <p
                      className={`font-mono text-lg font-extrabold ${
                        active ? 'text-[#00D09C]' : 'text-white'
                      }`}
                    >
                      {b.label}
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">{b.hint}</p>
                  </button>
                );
              })}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#00D09C] px-5 py-3 text-sm font-bold text-[#080D18] transition hover:bg-[#00e6ac] disabled:opacity-60 sm:w-auto"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Lock Prediction for Over {nextOver} ({selectedBucket})
            </button>
          </form>
        )}
      </div>

      {/* My Predictions History */}
      <div>
        <h3 className="mb-3 text-sm font-bold text-white">Your Predictions (Current Edition)</h3>
        {loadError && <ErrorBanner message={loadError} onRetry={fetchMine} />}
        {!isAuthenticated ? (
          <EmptyState
            icon={Target}
            title="Track your prediction accuracy"
            description="Once signed in, all your pending and scored over predictions appear here."
          />
        ) : loading ? (
          <div className="skeleton h-28 rounded-2xl" />
        ) : myPredictions.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No predictions submitted yet"
            description="Pick a run bucket for the upcoming over above to start earning leaderboard points."
          />
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {myPredictions.map((p) => (
              <div
                key={p.id}
                className="card-surface flex items-center justify-between gap-3 rounded-2xl p-4"
              >
                <div>
                  <p className="text-xs font-semibold text-[#94A3B8]">
                    Innings {p.innings} • Over {p.over}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-white">
                    Picked: <span className="font-mono text-[#38BDF8]">{p.bucket}</span>
                  </p>
                  {p.status === 'scored' && (
                    <p className="mt-0.5 text-xs text-[#94A3B8]">
                      Actual: <span className="font-mono text-white">{p.actualRuns} runs</span> ({p.actualBucket})
                    </p>
                  )}
                </div>
                <div className="text-right">
                  {p.status === 'pending' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F59E0B]/15 px-2.5 py-1 text-xs font-semibold text-[#FBBF24]">
                      <Clock className="h-3 w-3" />
                      Pending
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 font-mono text-xs font-bold ${
                        p.points === 10
                          ? 'bg-[#00D09C]/20 text-[#00D09C]'
                          : p.points === 3
                          ? 'bg-[#38BDF8]/20 text-[#38BDF8]'
                          : 'bg-slate-700/60 text-slate-300'
                      }`}
                    >
                      +{p.points} pts
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
