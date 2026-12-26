export function formatBallLabel(ball) {
  if (!ball) return '';
  if (ball.label) return ball.label;
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return ball.extras > 1 ? `${ball.extras}Wd` : 'Wd';
  if (ball.extraType === 'no-ball') return ball.runs > 0 ? `${ball.runs}+Nb` : 'Nb';
  if (ball.extraType === 'bye') return `${ball.extras}B`;
  if (ball.extraType === 'leg-bye') return `${ball.extras}Lb`;
  return String(ball.runs ?? 0);
}

export function formatTime(isoString) {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function formatTimeWithSeconds(isoString) {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function getTeamInitials(code, name) {
  if (code) return code.toUpperCase().slice(0, 3);
  if (!name) return 'TM';
  return name.toUpperCase().slice(0, 3);
}

export function getTeamBadgeColor(code) {
  const c = (code || '').toUpperCase();
  if (c === 'IND') return 'from-sky-500/25 to-blue-600/25 text-sky-300 border-sky-400/30';
  if (c === 'AUS') return 'from-amber-400/25 to-emerald-600/25 text-amber-300 border-amber-400/30';
  if (c === 'ENG') return 'from-red-500/25 to-indigo-600/25 text-red-300 border-red-400/30';
  return 'from-emerald-500/25 to-cyan-600/25 text-emerald-300 border-emerald-400/30';
}

export function getBallBadgeClasses(ball) {
  if (!ball) return 'bg-slate-800 text-slate-300 border-slate-700';
  if (ball.isWicket) {
    return 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/50 shadow-[0_0_12px_rgba(239,68,68,0.22)]';
  }
  if (ball.runs === 6) {
    return 'bg-[#00D09C]/20 text-[#00D09C] border-[#00D09C]/50 shadow-[0_0_12px_rgba(0,208,156,0.24)]';
  }
  if (ball.runs === 4) {
    return 'bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/50 shadow-[0_0_12px_rgba(56,189,248,0.2)]';
  }
  if (ball.extraType === 'wide' || ball.extraType === 'no-ball' || ball.extraType === 'bye' || ball.extraType === 'leg-bye') {
    return 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/40';
  }
  if (ball.runs === 0) {
    return 'bg-slate-800/80 text-slate-400 border-slate-700/80';
  }
  return 'bg-slate-700/50 text-white border-slate-600/60';
}
