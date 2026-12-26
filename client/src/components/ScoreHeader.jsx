import React from 'react';
import { Bell, BellOff, Wifi, WifiOff, MapPin, Trophy, Zap } from 'lucide-react';
import { BallBadge } from './BallBadge';
import { getTeamBadgeColor } from '../utils/format';

export function ScoreHeader({
  scoreboard,
  wsStatus,
  wicketAlertsEnabled,
  onToggleWicketAlerts,
  lastBallSeq,
}) {
  if (!scoreboard) return null;

  const isLive = scoreboard.status === 'live';
  const inn1 = scoreboard.innings?.[0];

  const statusConfig = {
    live: { label: 'WS LIVE', color: 'text-[#00D09C] border-[#00D09C]/35 bg-[#00D09C]/10', icon: Wifi },
    connecting: { label: 'SYNCING', color: 'text-[#38BDF8] border-[#38BDF8]/35 bg-[#38BDF8]/10', icon: Wifi },
    reconnecting: { label: 'REPLAYING', color: 'text-[#FBBF24] border-[#F59E0B]/35 bg-[#F59E0B]/10', icon: Wifi },
    offline: { label: 'OFFLINE', color: 'text-[#FCA5A5] border-[#EF4444]/35 bg-[#EF4444]/10', icon: WifiOff },
  }[wsStatus] || { label: 'CONNECTING', color: 'text-slate-300 border-white/15 bg-white/5', icon: Wifi };

  const StatusIcon = statusConfig.icon;

  return (
    <section
      aria-label="Live Match Scoreboard"
      className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#172033] via-[#131d30] to-[#0e1626] p-4 shadow-2xl sm:p-6"
    >
      {/* Top accent line */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#00D09C] via-[#38BDF8] to-[#00D09C]/40"
      />

      {/* Match meta row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EF4444]/15 px-2.5 py-1 font-bold uppercase tracking-wider text-[#FCA5A5] ring-1 ring-[#EF4444]/40">
              <span className="relative h-2 w-2 rounded-full bg-[#EF4444] live-dot" />
              Live
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8]/15 px-2.5 py-1 font-bold uppercase tracking-wider text-[#38BDF8] ring-1 ring-[#38BDF8]/30">
              <Trophy className="h-3 w-3" />
              {scoreboard.status === 'completed' ? 'Completed' : scoreboard.status}
            </span>
          )}
          <span className="font-medium text-slate-300">{scoreboard.title}</span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <MapPin className="h-3 w-3 text-[#38BDF8]" />
            {scoreboard.venue}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusConfig.color}`}
            title={`WebSocket sequence #${lastBallSeq || scoreboard.lastSeq || 0}`}
          >
            <StatusIcon className="h-3 w-3" />
            {statusConfig.label}
          </span>
          <button
            type="button"
            onClick={onToggleWicketAlerts}
            aria-label={wicketAlertsEnabled ? 'Disable wicket notifications' : 'Enable wicket notifications'}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
              wicketAlertsEnabled
                ? 'border-[#00D09C]/40 bg-[#00D09C]/15 text-[#00D09C]'
                : 'border-white/15 bg-white/5 text-[#94A3B8] hover:text-white'
            }`}
          >
            {wicketAlertsEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
            <span className="hidden sm:inline">Wicket Alerts</span>
          </button>
        </div>
      </div>

      {/* Teams & Primary Score */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-xl border bg-gradient-to-br px-3 py-1.5 text-sm font-bold ${getTeamBadgeColor(scoreboard.teamACode)}`}
            >
              <span className="text-base" aria-hidden="true">{scoreboard.teamAFlag}</span>
              {scoreboard.teamA}
            </span>
            <span className="text-xs font-bold uppercase tracking-widest text-[#94A3B8]">vs</span>
            <span
              className={`inline-flex items-center gap-2 rounded-xl border bg-gradient-to-br px-3 py-1.5 text-sm font-bold ${getTeamBadgeColor(scoreboard.teamBCode)}`}
            >
              <span className="text-base" aria-hidden="true">{scoreboard.teamBFlag}</span>
              {scoreboard.teamB}
            </span>
            <span className="rounded-lg bg-[#111827] px-2 py-1 text-[11px] font-semibold text-[#94A3B8]">
              Innings {scoreboard.currentInnings} • Ed. #{scoreboard.edition || 1}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="text-sm font-semibold uppercase tracking-wider text-[#38BDF8]">
              {scoreboard.battingTeam}
            </span>
            <div className="font-mono text-4xl font-extrabold tracking-tight text-white tabular-nums sm:text-5xl">
              {scoreboard.totalRuns}
              <span className="text-[#94A3B8]">/{scoreboard.wickets}</span>
            </div>
            <span className="font-mono text-lg font-semibold text-[#94A3B8] tabular-nums">
              ({scoreboard.overs} ov)
            </span>
          </div>

          {/* Metrics pills */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg bg-[#111827] px-2.5 py-1.5 font-medium text-slate-300">
              CRR:{' '}
              <strong className="font-mono text-[#00D09C] tabular-nums">
                {Number(scoreboard.runRate || 0).toFixed(2)}
              </strong>
            </span>
            <span className="rounded-lg bg-[#111827] px-2.5 py-1.5 font-medium text-slate-300">
              4s:{' '}
              <strong className="font-mono text-[#38BDF8] tabular-nums">
                {scoreboard.fours || 0}
              </strong>
              {' • '}6s:{' '}
              <strong className="font-mono text-[#00D09C] tabular-nums">
                {scoreboard.sixes || 0}
              </strong>
            </span>
            <span className="rounded-lg bg-[#111827] px-2.5 py-1.5 font-medium text-slate-300">
              Extras:{' '}
              <strong className="font-mono text-[#FBBF24] tabular-nums">
                {scoreboard.extras?.total || 0}
              </strong>
            </span>
            {scoreboard.currentInnings === 2 && scoreboard.target !== null && (
              <>
                <span className="rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2.5 py-1.5 font-semibold text-[#38BDF8]">
                  Target: <span className="font-mono tabular-nums">{scoreboard.target}</span>
                </span>
                <span className="rounded-lg border border-[#00D09C]/30 bg-[#00D09C]/10 px-2.5 py-1.5 font-semibold text-[#00D09C]">
                  Need {scoreboard.runsNeeded} off {scoreboard.ballsRemaining}b (RRR:{' '}
                  {Number(scoreboard.requiredRunRate || 0).toFixed(2)})
                </span>
              </>
            )}
          </div>

          {/* 1st innings summary chip when in 2nd innings */}
          {scoreboard.currentInnings === 2 && inn1 && (
            <p className="mt-2.5 text-xs text-[#94A3B8]">
              1st Innings: {inn1.battingTeam} {inn1.totalRuns}/{inn1.wickets} ({inn1.overs} ov)
            </p>
          )}

          {scoreboard.resultText && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#00D09C]/40 bg-[#00D09C]/15 px-3 py-1.5 text-sm font-bold text-[#00D09C]">
              <Trophy className="h-4 w-4" />
              {scoreboard.resultText}
            </div>
          )}
        </div>

        {/* Last 6 Balls */}
        <div className="rounded-xl border border-white/10 bg-[#111827]/80 p-3.5 lg:min-w-[270px]">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3 w-3 text-[#00D09C]" />
              Last 6 Balls
            </span>
            <span className="font-mono text-slate-400">#{lastBallSeq || scoreboard.lastSeq || 0}</span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {scoreboard.lastSixBalls?.length > 0 ? (
              scoreboard.lastSixBalls.map((b) => (
                <BallBadge key={b.seq} ball={b} size="md" animate />
              ))
            ) : (
              <span className="text-xs text-[#94A3B8]">Waiting for first ball…</span>
            )}
          </div>
        </div>
      </div>

      {/* Crease snapshot: Current batters & bowler */}
      {(scoreboard.currentBatters?.length > 0 || scoreboard.currentBowler) && (
        <div className="mt-5 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {scoreboard.currentBatters?.slice(0, 2).map((b) => (
            <div
              key={b.name}
              className="flex items-center justify-between rounded-xl bg-[#111827]/80 px-3.5 py-2.5 ring-1 ring-white/5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {b.name}
                  {b.onStrike && <span className="ml-1 text-[#00D09C]">*</span>}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  SR {Number(b.strikeRate || 0).toFixed(1)} • {b.fours}×4 {b.sixes}×6
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <span className="text-base font-bold text-white">{b.runs}</span>
                <span className="ml-1 text-xs text-[#94A3B8]">({b.balls})</span>
              </div>
            </div>
          ))}
          {scoreboard.currentBowler && (
            <div className="flex items-center justify-between rounded-xl bg-[#111827]/80 px-3.5 py-2.5 ring-1 ring-[#38BDF8]/20 sm:col-span-2 lg:col-span-1">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#38BDF8]">
                  {scoreboard.currentBowler.name}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Bowling • Econ {Number(scoreboard.currentBowler.economy || 0).toFixed(2)}
                </p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <span className="text-base font-bold text-white">
                  {scoreboard.currentBowler.wickets}/{scoreboard.currentBowler.runsConceded}
                </span>
                <span className="ml-1.5 text-xs text-[#94A3B8]">
                  ({scoreboard.currentBowler.overs})
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
