import React, { useState, useEffect } from 'react';
import { ClipboardList } from 'lucide-react';
import { EmptyState } from './EmptyState';

export function ScorecardTab({ scoreboard }) {
  const [selectedInnings, setSelectedInnings] = useState(
    scoreboard?.currentInnings || 1
  );

  useEffect(() => {
    if (scoreboard?.currentInnings) {
      setSelectedInnings(scoreboard.currentInnings);
    }
  }, [scoreboard?.edition, scoreboard?.currentInnings]);

  if (!scoreboard?.innings) return null;

  const inn =
    scoreboard.innings.find((i) => i.inningsNumber === selectedInnings) ||
    scoreboard.innings[0];

  return (
    <div className="space-y-5 animate-slide-up">
      {/* Innings selector */}
      <div className="flex flex-wrap gap-2">
        {scoreboard.innings.map((inningsItem) => (
          <button
            key={inningsItem.inningsNumber}
            type="button"
            onClick={() => setSelectedInnings(inningsItem.inningsNumber)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              selectedInnings === inningsItem.inningsNumber
                ? 'bg-[#00D09C] text-[#080D18]'
                : 'bg-[#172033] text-slate-300 ring-1 ring-white/10 hover:text-white'
            }`}
          >
            <span>{inningsItem.battingFlag}</span>
            <span>{inningsItem.battingTeam}</span>
            <span className="font-mono text-xs opacity-80">
              {inningsItem.totalRuns}/{inningsItem.wickets} ({inningsItem.overs})
            </span>
          </button>
        ))}
      </div>

      {inn.totalDeliveries === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={`${inn.battingTeam} innings has not started yet`}
          description="Batting and bowling statistics will populate live once the first ball is bowled."
        />
      ) : (
        <>
          {/* Batting Table */}
          <div className="card-surface overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
              <h3 className="text-sm font-bold text-white">
                {inn.battingTeam} Batting
              </h3>
              <span className="font-mono text-xs text-[#00D09C] tabular-nums">
                {inn.totalRuns}/{inn.wickets} ({inn.overs} ov) • RR {Number(inn.runRate).toFixed(2)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[500px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/5 bg-[#111827]/70 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    <th className="px-4 py-2.5 sm:px-5">Batter</th>
                    <th className="px-3 py-2.5 text-right">R</th>
                    <th className="px-3 py-2.5 text-right">B</th>
                    <th className="px-3 py-2.5 text-right">4s</th>
                    <th className="px-3 py-2.5 text-right">6s</th>
                    <th className="px-4 py-2.5 text-right sm:px-5">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {inn.batters.map((b) => (
                    <tr key={b.name} className="transition hover:bg-white/[0.03]">
                      <td className="px-4 py-3 sm:px-5">
                        <p className="font-semibold text-white">
                          {b.name}
                          {!b.isOut && <span className="ml-1 text-[#00D09C]">*</span>}
                        </p>
                        <p className="text-xs text-[#94A3B8]">{b.dismissal}</p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-white tabular-nums">
                        {b.runs}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {b.balls}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[#38BDF8] tabular-nums">
                        {b.fours}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[#00D09C] tabular-nums">
                        {b.sixes}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-300 tabular-nums sm:px-5">
                        {Number(b.strikeRate).toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#111827]/60 px-4 py-3 text-xs text-[#94A3B8] sm:px-5">
              <span>
                Extras: <strong className="text-white">{inn.extras.total}</strong>{' '}
                (W {inn.extras.wides}, NB {inn.extras.noBalls}, B {inn.extras.byes}, LB {inn.extras.legByes})
              </span>
              <span>
                Total: <strong className="font-mono text-white">{inn.totalRuns}/{inn.wickets}</strong> ({inn.overs} overs)
              </span>
            </div>
          </div>

          {/* Fall of Wickets */}
          {inn.fallOfWickets?.length > 0 && (
            <div className="card-surface rounded-2xl p-4 sm:p-5">
              <h3 className="text-sm font-bold text-white">Fall of Wickets</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {inn.fallOfWickets.map((fow) => (
                  <span
                    key={fow.wicketNumber}
                    className="rounded-xl border border-[#EF4444]/25 bg-[#EF4444]/8 px-3 py-1.5 text-xs text-slate-200"
                  >
                    <strong className="font-mono text-[#FCA5A5]">
                      {fow.wicketNumber}-{fow.score}
                    </strong>{' '}
                    {fow.player} <span className="font-mono text-[#94A3B8]">({fow.over})</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Bowling Table */}
          <div className="card-surface overflow-hidden rounded-2xl">
            <div className="border-b border-white/10 px-4 py-3 sm:px-5">
              <h3 className="text-sm font-bold text-white">
                {inn.bowlingTeam} Bowling
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/5 bg-[#111827]/70 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    <th className="px-4 py-2.5 sm:px-5">Bowler</th>
                    <th className="px-3 py-2.5 text-right">O</th>
                    <th className="px-3 py-2.5 text-right">M</th>
                    <th className="px-3 py-2.5 text-right">R</th>
                    <th className="px-3 py-2.5 text-right">W</th>
                    <th className="px-4 py-2.5 text-right sm:px-5">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {inn.bowlers.map((bw) => (
                    <tr key={bw.name} className="transition hover:bg-white/[0.03]">
                      <td className="px-4 py-3 font-semibold text-white sm:px-5">{bw.name}</td>
                      <td className="px-3 py-3 text-right font-mono text-slate-300 tabular-nums">
                        {bw.overs}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-400 tabular-nums">
                        {bw.maidens}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-200 tabular-nums">
                        {bw.runsConceded}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-[#00D09C] tabular-nums">
                        {bw.wickets}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[#38BDF8] tabular-nums sm:px-5">
                        {Number(bw.economy).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
