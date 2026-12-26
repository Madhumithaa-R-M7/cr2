import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Radio,
  Trophy,
  Sparkles,
  Target,
  MessageSquare,
  ArrowRight,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { BallBadge } from '../components/BallBadge';
import { ScoreSkeleton } from '../components/LoadingSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { getTeamBadgeColor } from '../utils/format';

export function HomePage() {
  const { isAuthenticated } = useAuth();
  const [match, setMatch] = useState(null);
  const [recentBalls, setRecentBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [wsReady, setWsReady] = useState(false);
  const [initialSince, setInitialSince] = useState(0);
  const editionRef = useRef(1);
  const refreshTimerRef = useRef(null);

  const loadHome = useCallback(async () => {
    setError('');
    try {
      const [matchRes, lbRes] = await Promise.all([
        api.getMatch('demo'),
        api.getLeaderboard('demo'),
      ]);
      const sb = matchRes.match || matchRes;
      editionRef.current = sb.edition || 1;
      setMatch(sb);
      setLeaderboard((lbRes.leaderboard || []).slice(0, 5));

      const since = Math.max(0, (sb.lastSeq || 0) - 6);
      const ballsRes = await api.getBalls('demo', since);
      const currentEdBalls = (ballsRes.balls || []).filter(
        (b) => (b.edition || 1) === (sb.edition || 1)
      );
      setRecentBalls([...currentEdBalls].reverse().slice(0, 4));
      setInitialSince(Math.max(sb.lastSeq || 0, ballsRes.lastSeq || 0));
      setWsReady(true);
    } catch (err) {
      setError(err.message || 'Unable to load live match data from backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshMatchOnly = useCallback(async () => {
    try {
      const matchRes = await api.getMatch('demo');
      const sb = matchRes.match || matchRes;
      editionRef.current = sb.edition || 1;
      setMatch(sb);
      setError('');
    } catch (err) {
      setError(err.message || 'Lost connection to live match API.');
    }
  }, []);

  useEffect(() => {
    loadHome();
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [loadHome]);

  useMatchSocket({
    matchId: 'demo',
    initialSince,
    enabled: wsReady,
    onBall: (ball) => {
      if ((ball.edition || 1) !== editionRef.current) return;
      setRecentBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        return [ball, ...prev].slice(0, 4);
      });
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        refreshMatchOnly();
      }, 150);
    },
    onCommentary: ({ seq, commentary, commentarySource }) => {
      setRecentBalls((prev) =>
        prev.map((b) => (b.seq === seq ? { ...b, commentary, commentarySource } : b))
      );
    },
    onLeaderboard: () => {
      api.getLeaderboard('demo')
        .then((res) => setLeaderboard((res.leaderboard || []).slice(0, 5)))
        .catch(() => {});
    },
    onMatchReset: () => {
      setRecentBalls([]);
      loadHome();
    },
    onInningsChange: () => {
      refreshMatchOnly();
    },
  });

  return (
    <div className="space-y-8 animate-slide-up">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#172033] via-[#10192b] to-[#080D18] p-6 shadow-2xl sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#00D09C]/15 blur-[90px]"
        />
        <div className="relative grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#FCA5A5]">
              <span className="relative h-2 w-2 rounded-full bg-[#EF4444] live-dot" />
              Live Match Centre
            </span>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
              Every Ball. Every Fan.{' '}
              <span className="bg-gradient-to-r from-[#00D09C] to-[#38BDF8] bg-clip-text text-transparent">
                Every Moment.
              </span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#94A3B8] sm:text-base">
              Follow real-time ball-by-ball updates over native WebSockets, predict the next over for leaderboard points, chat with AI-moderated fans, and ask grounded questions to Gemini.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/match/demo"
                className="inline-flex items-center gap-2 rounded-xl bg-[#00D09C] px-5 py-3 text-sm font-bold text-[#080D18] shadow-[0_0_24px_rgba(0,208,156,0.28)] transition hover:bg-[#00e6ac]"
              >
                <Radio className="h-4 w-4" />
                Enter Live Match
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!isAuthenticated && (
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  Create Free Account
                </Link>
              )}
            </div>
          </div>

          {/* Live Demo Match Card */}
          <div>
            {error && <ErrorBanner message={error} onRetry={loadHome} />}
            {loading ? (
              <ScoreSkeleton />
            ) : match ? (
              <Link
                to="/match/demo"
                className="group block rounded-2xl border border-[#00D09C]/30 bg-[#111827]/90 p-5 shadow-xl transition hover:-translate-y-0.5 hover:border-[#00D09C]/60"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#94A3B8]">{match.title}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EF4444]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#FCA5A5]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
                    {match.status}
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border bg-gradient-to-br px-2.5 py-1 text-xs font-bold ${getTeamBadgeColor(match.teamACode)}`}
                  >
                    <span>{match.teamAFlag}</span>
                    {match.teamACode}
                  </span>
                  <span className="text-[11px] font-bold text-[#94A3B8]">VS</span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border bg-gradient-to-br px-2.5 py-1 text-xs font-bold ${getTeamBadgeColor(match.teamBCode)}`}
                  >
                    <span>{match.teamBFlag}</span>
                    {match.teamBCode}
                  </span>
                </div>

                <div className="mt-5 flex items-baseline justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">
                      {match.battingTeam} • Inn {match.currentInnings}
                    </p>
                    <p className="mt-1 font-mono text-4xl font-extrabold text-white tabular-nums">
                      {match.totalRuns}
                      <span className="text-[#94A3B8]">/{match.wickets}</span>
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="text-sm font-bold text-slate-200">{match.overs} ov</p>
                    <p className="text-xs text-[#00D09C]">
                      RR {Number(match.runRate || 0).toFixed(2)}
                    </p>
                  </div>
                </div>

                {match.lastSixBalls?.length > 0 && (
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                    <div className="flex gap-1.5">
                      {match.lastSixBalls.map((b) => (
                        <BallBadge key={b.seq} ball={b} size="sm" />
                      ))}
                    </div>
                    <span className="text-xs font-semibold text-[#00D09C] transition group-hover:translate-x-0.5">
                      Open →
                    </span>
                  </div>
                )}
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {/* Feature Highlights Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Zap,
            title: 'Real-Time WebSocket',
            desc: 'Instant deliveries every 3 seconds with gap-free sequence replay on reconnect.',
            color: 'text-[#00D09C]',
          },
          {
            icon: Target,
            title: 'Over Predictions',
            desc: 'Predict 0–5, 6–10, or 11+ runs before each over locks and score live points.',
            color: 'text-[#38BDF8]',
          },
          {
            icon: MessageSquare,
            title: 'Moderated Fan Chat',
            desc: 'Live match room with 5 msg/10s rate limits and AI-powered abuse filtering (422).',
            color: 'text-[#FBBF24]',
          },
          {
            icon: ShieldCheck,
            title: 'Grounded Match AI',
            desc: 'Ask Gemini anything about the game using strictly verified MongoDB statistics.',
            color: 'text-[#00D09C]',
          },
        ].map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.title} className="card-surface rounded-2xl p-5 transition hover:border-white/25">
              <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#111827] ${f.color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-3 text-sm font-bold text-white">{f.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">{f.desc}</p>
            </div>
          );
        })}
      </section>

      {/* Bottom 3 Previews: Recent Balls | Leaderboard | Ask AI */}
      <section className="grid gap-5 lg:grid-cols-3">
        {/* Recent Balls */}
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-white">
              <Radio className="h-4 w-4 text-[#00D09C]" />
              Recent Balls
            </h2>
            <Link to="/match/demo?tab=commentary" className="text-xs font-semibold text-[#38BDF8] hover:underline">
              Full feed →
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {recentBalls.length > 0 ? (
              recentBalls.map((b) => (
                <div key={b.seq} className="flex items-start gap-2.5">
                  <BallBadge ball={b} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[11px] text-[#94A3B8]">
                      Over {b.displayOver} • {b.bowler} to {b.batter}
                    </p>
                    <p className="line-clamp-2 text-xs text-slate-200">{b.commentary}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#94A3B8]">Live deliveries will appear shortly.</p>
            )}
          </div>
        </div>

        {/* Leaderboard Preview */}
        <div className="card-surface rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-white">
              <Trophy className="h-4 w-4 text-[#FBBF24]" />
              Top Predictors
            </h2>
            <Link to="/match/demo?tab=leaderboard" className="text-xs font-semibold text-[#38BDF8] hover:underline">
              View all →
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {leaderboard.length > 0 ? (
              leaderboard.map((entry) => (
                <div
                  key={entry.userId}
                  className="flex items-center justify-between rounded-xl bg-[#111827] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-[#FBBF24]">#{entry.rank}</span>
                    <span className="font-semibold text-white">{entry.name}</span>
                  </div>
                  <span className="font-mono font-bold text-[#00D09C] tabular-nums">
                    {entry.totalPoints} pts
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#94A3B8]">
                Be the first fan to predict the next over and top the leaderboard!
              </p>
            )}
          </div>
        </div>

        {/* Ask AI Preview */}
        <div className="card-surface flex flex-col justify-between rounded-2xl p-5">
          <div>
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-white">
              <Sparkles className="h-4 w-4 text-[#38BDF8]" />
              Ask the Match AI
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
              Get instant, hallucination-free answers straight from the live database:
            </p>
            <ul className="mt-3 space-y-2 text-xs text-slate-200">
              <li className="rounded-lg bg-[#111827] px-3 py-2">&ldquo;Who is the top scorer?&rdquo;</li>
              <li className="rounded-lg bg-[#111827] px-3 py-2">&ldquo;What happened in the previous over?&rdquo;</li>
              <li className="rounded-lg bg-[#111827] px-3 py-2">&ldquo;What is the current run rate?&rdquo;</li>
            </ul>
          </div>
          <Link
            to="/match/demo?tab=ask-ai"
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#38BDF8]/15 px-4 py-2.5 text-xs font-bold text-[#38BDF8] ring-1 ring-[#38BDF8]/30 transition hover:bg-[#38BDF8]/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Launch AI Assistant
          </Link>
        </div>
      </section>
    </div>
  );
}
