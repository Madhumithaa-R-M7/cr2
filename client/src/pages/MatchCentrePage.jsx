import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  LayoutGrid,
  Radio,
  ClipboardList,
  Target,
  Trophy,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { api, cacheScorecard, getCachedScorecard } from '../services/api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { useToast } from '../context/ToastContext';
import {
  requestWicketNotifications,
  showWicketNotification,
} from '../utils/notifications';
import { ScoreHeader } from '../components/ScoreHeader';
import { ScoreSkeleton } from '../components/LoadingSkeleton';
import { ErrorBanner } from '../components/ErrorBanner';
import { OverviewTab } from '../components/OverviewTab';
import { CommentaryTab } from '../components/CommentaryTab';
import { ScorecardTab } from '../components/ScorecardTab';
import { PredictionsTab } from '../components/PredictionsTab';
import { LeaderboardTab } from '../components/LeaderboardTab';
import { ChatTab } from '../components/ChatTab';
import { AskAITab } from '../components/AskAITab';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'commentary', label: 'Commentary', icon: Radio },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { id: 'predictions', label: 'Predictions', icon: Target },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'chat', label: 'Fan Chat', icon: MessageSquare },
  { id: 'ask-ai', label: 'Ask AI', icon: Sparkles },
];

export function MatchCentrePage() {
  const { id: matchId = 'demo' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'overview'
  );

  const { info, success, error: toastError } = useToast();

  const [scoreboard, setScoreboard] = useState(null);
  const [balls, setBalls] = useState([]); // newest first for UI
  const [chatMessages, setChatMessages] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [currentUserRank, setCurrentUserRank] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chatLoading, setChatLoading] = useState(true);
  const [lbLoading, setLbLoading] = useState(false);
  const [error, setError] = useState('');
  const [lbError, setLbError] = useState('');
  const [initialSince, setInitialSince] = useState(0);
  const [wsReady, setWsReady] = useState(false);
  const [wicketAlertsEnabled, setWicketAlertsEnabled] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );

  const refreshTimerRef = useRef(null);
  const seenChatIdsRef = useRef(new Set());
  const editionRef = useRef(1);
  const [isCachedView, setIsCachedView] = useState(false);

  const changeTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'overview' ? {} : { tab: tabId }, { replace: true });
  };

  const fetchScoreboard = useCallback(async ({ allowCache = false } = {}) => {
    try {
      const res = await api.getMatch(matchId);
      const sb = res.match || res;
      editionRef.current = sb.edition || 1;
      setScoreboard(sb);
      setIsCachedView(false);
      cacheScorecard(matchId, sb);
      return sb;
    } catch (err) {
      if (allowCache && !navigator.onLine) {
        const cached = getCachedScorecard(matchId);
        if (cached?.data) {
          editionRef.current = cached.data.edition || 1;
          setScoreboard(cached.data);
          setIsCachedView(true);
        }
      }
      throw err;
    }
  }, [matchId]);

  const scheduleScoreboardRefresh = useCallback(() => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      fetchScoreboard()
        .then(() => setError(''))
        .catch((err) => {
          setError(err.message || 'Unable to refresh live scoreboard.');
        });
    }, 180);
  }, [fetchScoreboard]);

  const fetchLeaderboard = useCallback(async () => {
    setLbLoading(true);
    setLbError('');
    try {
      const res = await api.getLeaderboard(matchId);
      setLeaderboard(res.leaderboard || []);
      setCurrentUserRank(res.currentUserRank || null);
    } catch (err) {
      setLbError(err.message || 'Could not load leaderboard.');
    } finally {
      setLbLoading(false);
    }
  }, [matchId]);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const sb = await fetchScoreboard({ allowCache: true });
      const [ballsRes, chatRes] = await Promise.all([
        api.getBalls(matchId, 0),
        api.getChat(matchId),
      ]);

      const fetchedBalls = (ballsRes.balls || []).filter(
        (b) => (b.edition || 1) === (sb.edition || 1)
      );
      setBalls([...fetchedBalls].reverse());

      const maxSeq = Math.max(sb.lastSeq || 0, ballsRes.lastSeq || 0);
      setInitialSince(maxSeq);

      const msgs = chatRes.messages || [];
      msgs.forEach((m) => seenChatIdsRef.current.add(m.id));
      setChatMessages(msgs);
      setChatLoading(false);

      fetchLeaderboard();
      setWsReady(true);
    } catch (err) {
      setError(err.message || 'Failed to load match centre.');
      setChatLoading(false);
    } finally {
      setLoading(false);
    }
  }, [matchId, fetchScoreboard, fetchLeaderboard]);

  useEffect(() => {
    loadInitial();
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [loadInitial]);

  // Native WebSocket connection with automatic sequence replay
  const { status: wsStatus, lastSeq, markSeen } = useMatchSocket({
    matchId,
    initialSince,
    enabled: wsReady,
    onBall: (ball) => {
      if ((ball.edition || 1) !== editionRef.current) return;
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        return [ball, ...prev].slice(0, 250);
      });
      if (ball.isWicket && wicketAlertsEnabled) {
        showWicketNotification(ball, scoreboard?.title || 'Krikbuzz Live');
      }
      scheduleScoreboardRefresh();
    },
    onCommentary: ({ seq, commentary, commentarySource }) => {
      setBalls((prev) =>
        prev.map((b) =>
          b.seq === seq ? { ...b, commentary, commentarySource } : b
        )
      );
    },
    onChat: (message) => {
      if (seenChatIdsRef.current.has(message.id)) return;
      seenChatIdsRef.current.add(message.id);
      setChatMessages((prev) => [...prev, message]);
    },
    onLeaderboard: (event) => {
      if (event.leaderboard) {
        fetchLeaderboard();
        info(`Over ${event.over} scored (${event.actualRuns} runs • ${event.actualBucket}) — Leaderboard updated!`);
      }
    },
    onInningsChange: (event) => {
      info(event.message || 'Second innings has begun!');
      fetchScoreboard().catch(() => {});
    },
    onMatchCompleted: (event) => {
      success(event.message || 'Match completed!');
      fetchScoreboard().catch(() => {});
    },
    onMatchReset: (event) => {
      info(event.message || 'A new match edition has started!');
      if (event.edition) editionRef.current = event.edition;
      setBalls([]);
      fetchScoreboard().catch((err) => setError(err.message || 'Failed to sync reset match.'));
    },
  });

  // Mark initially fetched balls as seen so WS won't duplicate them
  useEffect(() => {
    if (initialSince > 0) {
      markSeen(initialSince);
    }
  }, [initialSince, markSeen]);

  const handleToggleWicketAlerts = async () => {
    if (wicketAlertsEnabled) {
      setWicketAlertsEnabled(false);
      info('Wicket notifications muted.');
      return;
    }
    const perm = await requestWicketNotifications();
    if (perm === 'granted') {
      setWicketAlertsEnabled(true);
      success('Wicket notifications enabled!');
    } else if (perm === 'unsupported') {
      toastError('Browser notifications are not supported here.');
    } else {
      toastError('Notification permission denied in browser settings.');
    }
  };

  return (
    <div className="space-y-5">
      {isCachedView && (
        <ErrorBanner
          message="You are offline — showing last saved scorecard snapshot. Reconnect for live updates."
          onRetry={loadInitial}
        />
      )}
      {error && !isCachedView && <ErrorBanner message={error} onRetry={loadInitial} />}

      {loading && !scoreboard ? (
        <ScoreSkeleton />
      ) : (
        <ScoreHeader
          scoreboard={scoreboard}
          wsStatus={wsStatus}
          lastBallSeq={lastSeq}
          wicketAlertsEnabled={wicketAlertsEnabled}
          onToggleWicketAlerts={handleToggleWicketAlerts}
        />
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Match Centre sections"
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-white/10 bg-[#111827]/90 p-1.5"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => changeTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'bg-[#00D09C] text-[#080D18] shadow-sm'
                  : 'text-[#94A3B8] hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div role="tabpanel">
        {activeTab === 'overview' && (
          <OverviewTab
            scoreboard={scoreboard}
            recentBalls={balls}
            matchId={matchId}
            onJumpToTab={changeTab}
          />
        )}
        {activeTab === 'commentary' && <CommentaryTab balls={balls} />}
        {activeTab === 'scorecard' && <ScorecardTab scoreboard={scoreboard} />}
        {activeTab === 'predictions' && (
          <PredictionsTab
            matchId={matchId}
            scoreboard={scoreboard}
            onPredicted={fetchLeaderboard}
          />
        )}
        {activeTab === 'leaderboard' && (
          <LeaderboardTab
            leaderboard={leaderboard}
            currentUserRank={currentUserRank}
            loading={lbLoading}
            error={lbError}
            onRefresh={fetchLeaderboard}
          />
        )}
        {activeTab === 'chat' && (
          <ChatTab
            matchId={matchId}
            messages={chatMessages}
            loading={chatLoading}
          />
        )}
        {activeTab === 'ask-ai' && <AskAITab matchId={matchId} scoreboard={scoreboard} />}
      </div>
    </div>
  );
}
