import { useEffect, useRef, useState } from 'react';
import { getWsBaseUrl } from '../services/api';

/**
 * Native WebSocket hook connecting to:
 *   /ws?matchId=<id>&since=<lastSeq>
 *
 * Handles automatic exponential-backoff reconnection, sequence replay,
 * client-side deduplication, and heartbeat ping.
 */
export function useMatchSocket({
  matchId,
  initialSince = 0,
  enabled = true,
  onBall,
  onCommentary,
  onChat,
  onLeaderboard,
  onInningsChange,
  onMatchReset,
  onMatchCompleted,
}) {
  const [status, setStatus] = useState('connecting'); // connecting | live | reconnecting | offline
  const [lastSeq, setLastSeq] = useState(initialSince);
  const lastSeqRef = useRef(initialSince);
  const seenSeqsRef = useRef(new Set());
  const callbacksRef = useRef({});

  callbacksRef.current = {
    onBall,
    onCommentary,
    onChat,
    onLeaderboard,
    onInningsChange,
    onMatchReset,
    onMatchCompleted,
  };

  useEffect(() => {
    if (initialSince > lastSeqRef.current) {
      lastSeqRef.current = initialSince;
      setLastSeq(initialSince);
    }
  }, [initialSince]);

  useEffect(() => {
    if (!enabled || !matchId) return undefined;

    let ws = null;
    let closedByUser = false;
    let reconnectTimer = null;
    let pingTimer = null;
    let attempt = 0;

    const connect = () => {
      if (closedByUser) return;
      const since = lastSeqRef.current || 0;
      const wsUrl = `${getWsBaseUrl()}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        attempt = 0;
        setStatus('live');
        pingTimer = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // ignore
            }
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!msg || !msg.type) return;

        if (msg.type === 'ball') {
          const seq = Number(msg.seq);
          if (!Number.isFinite(seq) || seenSeqsRef.current.has(seq)) return;
          seenSeqsRef.current.add(seq);
          if (seq > lastSeqRef.current) {
            lastSeqRef.current = seq;
            setLastSeq(seq);
          }
          callbacksRef.current.onBall?.(msg);
        } else if (msg.type === 'commentary') {
          callbacksRef.current.onCommentary?.(msg);
        } else if (msg.type === 'chat' && msg.message) {
          callbacksRef.current.onChat?.(msg.message);
        } else if (msg.type === 'leaderboard') {
          callbacksRef.current.onLeaderboard?.(msg);
        } else if (msg.type === 'innings_change') {
          callbacksRef.current.onInningsChange?.(msg);
        } else if (msg.type === 'match_reset') {
          callbacksRef.current.onMatchReset?.(msg);
        } else if (msg.type === 'match_completed') {
          callbacksRef.current.onMatchCompleted?.(msg);
        } else if (msg.type === 'synced') {
          setStatus('live');
        }
      };

      ws.onclose = () => {
        clearInterval(pingTimer);
        if (!closedByUser) {
          scheduleReconnect();
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      };
    };

    const scheduleReconnect = () => {
      if (closedByUser) return;
      attempt += 1;
      const delay = Math.min(8000, 500 * Math.pow(1.6, attempt));
      setStatus(attempt >= 4 ? 'offline' : 'reconnecting');
      reconnectTimer = setTimeout(connect, delay);
    };

    connect();

    return () => {
      closedByUser = true;
      clearInterval(pingTimer);
      clearTimeout(reconnectTimer);
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, [matchId, enabled]);

  return {
    status,
    lastSeq,
    markSeen: (seq) => {
      const n = Number(seq);
      if (Number.isFinite(n)) {
        seenSeqsRef.current.add(n);
        if (n > lastSeqRef.current) {
          lastSeqRef.current = n;
          setLastSeq(n);
        }
      }
    },
  };
}
