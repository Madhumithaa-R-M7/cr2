import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Bot,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function AskAITab({ matchId, scoreboard }) {
  const { isAuthenticated } = useAuth();
  const { error: toastError, info } = useToast();
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(false);

  const suggestions = [
    'Who is the top scorer?',
    scoreboard?.teamA ? `How many runs has ${scoreboard.teamA} scored?` : 'What is the current score?',
    'What is the current run rate?',
    'Who scored the most sixes?',
    'What happened in the previous over?',
    'How many wickets have fallen?',
  ];
  const [entries, setEntries] = useState([
    {
      role: 'assistant',
      text: "Hi! I'm Krikbuzz Live's AI Match Assistant. Ask me anything about the live score, top scorer, wickets, run rate, sixes, or previous over — I answer strictly from verified MongoDB match data.",
      source: 'system',
    },
  ]);

  const recognitionRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries.length, asking]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakText = (text) => {
    if (!speakEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.03;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech errors
    }
  };

  const askQuestion = async (qText) => {
    const clean = (qText || question).trim();
    if (!clean || asking) return;
    if (!isAuthenticated) {
      toastError('Please log in to ask the AI match assistant.');
      return;
    }

    setQuestion('');
    setEntries((prev) => [...prev, { role: 'user', text: clean }]);
    setAsking(true);

    try {
      const res = await api.askMatch(matchId, clean);
      setEntries((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          source: res.source,
        },
      ]);
      speakText(res.answer);
    } catch (err) {
      setEntries((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err.message || 'Unable to answer right now. Please try again.',
          isError: true,
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  // Bonus feature: Voice Ask (Speech-to-Text)
  const toggleVoiceInput = () => {
    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognition) {
      info('Voice input is not supported in this browser.');
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        askQuestion(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return (
    <div className="card-surface flex h-[560px] flex-col overflow-hidden rounded-2xl animate-slide-up">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#111827]/85 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#00D09C]/25 to-[#38BDF8]/25 text-[#38BDF8]">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Ask the Match AI</h3>
            <p className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8]">
              <ShieldCheck className="h-3 w-3 text-[#00D09C]" />
              Grounded in verified match data
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSpeakEnabled((v) => !v)}
          aria-pressed={speakEnabled}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
            speakEnabled
              ? 'border-[#00D09C]/40 bg-[#00D09C]/15 text-[#00D09C]'
              : 'border-white/10 bg-white/5 text-[#94A3B8] hover:text-white'
          }`}
        >
          {speakEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{speakEnabled ? 'Voice On' : 'Read Aloud'}</span>
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {entries.map((item, idx) => (
          <div
            key={idx}
            className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[78%] ${
                item.role === 'user'
                  ? 'rounded-tr-sm bg-[#38BDF8]/20 text-white ring-1 ring-[#38BDF8]/35'
                  : item.isError
                  ? 'rounded-tl-sm bg-[#EF4444]/12 text-[#FCA5A5] ring-1 ring-[#EF4444]/35'
                  : 'rounded-tl-sm bg-[#111827] text-slate-100 ring-1 ring-white/10'
              }`}
            >
              {item.role === 'assistant' && !item.isError && (
                <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#00D09C]">
                  <Sparkles className="h-3 w-3" />
                  <span>
                    {item.source === 'ai'
                      ? 'Gemini AI • Verified Data'
                      : item.source === 'deterministic'
                      ? 'Verified Stats Engine'
                      : 'Match Assistant'}
                  </span>
                </div>
              )}
              <p>{item.text}</p>
            </div>
          </div>
        ))}

        {asking && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm bg-[#111827] px-4 py-3 text-xs text-[#94A3B8] ring-1 ring-white/10">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00D09C]" />
              Querying verified match stats…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick suggestions */}
      <div className="flex gap-2 overflow-x-auto border-t border-white/5 bg-[#0e1525] px-4 py-2.5">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => askQuestion(s)}
            disabled={asking || !isAuthenticated}
            className="shrink-0 rounded-full border border-white/10 bg-[#172033] px-3 py-1 text-xs font-medium text-slate-200 transition hover:border-[#00D09C]/40 hover:text-[#00D09C] disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="border-t border-white/10 bg-[#111827]/90 p-3 sm:p-4">
        {isAuthenticated ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askQuestion();
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice input' : 'Ask with voice'}
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
                listening
                  ? 'border-[#EF4444] bg-[#EF4444]/20 text-[#FCA5A5]'
                  : 'border-white/10 bg-[#080D18] text-[#94A3B8] hover:text-white'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <label htmlFor="ask-ai-input" className="sr-only">
              Ask a question about the match
            </label>
            <input
              id="ask-ai-input"
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={300}
              placeholder="Ask about scores, batters, bowlers, run rate…"
              className="flex-1 rounded-xl border border-white/10 bg-[#080D18] px-3.5 py-2.5 text-sm text-white placeholder-[#94A3B8] transition focus:border-[#00D09C] focus:outline-none"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              aria-label="Ask AI"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#00D09C] px-4 text-sm font-bold text-[#080D18] transition hover:bg-[#00e6ac] disabled:opacity-50"
            >
              {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span className="hidden sm:inline">Ask</span>
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
            <span>Log in to ask questions to the AI Match Assistant.</span>
            <Link
              to="/login"
              className="rounded-lg bg-[#00D09C] px-3 py-1.5 font-bold text-[#080D18] transition hover:bg-[#00e6ac]"
            >
              Login to Ask AI
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
