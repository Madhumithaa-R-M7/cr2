import React from 'react';
import { formatBallLabel, getBallBadgeClasses } from '../utils/format';

export function BallBadge({ ball, size = 'md', animate = false }) {
  const label = formatBallLabel(ball);
  const sizeClass =
    size === 'sm'
      ? 'h-7 min-w-7 px-1.5 text-[11px]'
      : size === 'lg'
      ? 'h-10 min-w-10 px-2.5 text-sm font-extrabold'
      : 'h-8 min-w-8 px-2 text-xs';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border font-mono font-bold tabular-nums transition-transform ${sizeClass} ${getBallBadgeClasses(ball)} ${animate ? 'animate-ball-pop' : ''}`}
      title={
        ball?.isWicket
          ? `Wicket! ${ball.wicketType || ''}`
          : ball?.extraType
          ? `${ball.extraType} (${ball.extras} extra)`
          : `${ball?.runs ?? 0} run${ball?.runs === 1 ? '' : 's'}`
      }
    >
      {label}
    </span>
  );
}
