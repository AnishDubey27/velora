"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, User, ArrowLeft, Loader2, Sparkles, Copy, Check, TrendingUp, TrendingDown, Target, ShieldAlert, Zap, Pin, Activity, Square, RotateCcw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { DEEP_MODEL, DEFAULT_MODEL, isAllowedGeminiModel } from "@/lib/gemini";
import { BuiLoadingState } from "@/components/ui/bui-loading-state";
import { BuiThinkingState, REAL_PIPELINE_STEPS } from "@/components/ui/bui-thinking-state";
import { BuiStreamingText } from "@/components/ui/bui-streaming-text";
import { BuiPromptBar } from "@/components/ui/bui-prompt-bar";
import { BuiToolChips } from "@/components/ui/bui-tool-chips";
import { BuiModelSelector } from "@/components/ui/bui-model-selector";
import { BuiContextCards } from "@/components/ui/bui-context-cards";
import { BuiSelectionActions } from "@/components/ui/bui-selection-actions";

type Message = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type SkillContext = {
  skillId: string;
  displayMessage: string;
  hiddenPrompt: string;
  suggestions: string[];
};

// Helper: Extract text from React children safely
function extractText(children: any): string {
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(extractText).join("");
  if (children?.props?.children) return extractText(children.props.children);
  return "";
}

// ── Smart Infographic Components ──

function InfographicBlockquote({ children }: any) {
  const rawText = extractText(children);

  // 1. Trade Setup Infographic Card
  if (rawText.toUpperCase().includes("TRADE SETUP")) {
    const entryMatch = rawText.match(/(?:Entry:?|Entry Zone:?)\s*([^|]+)/i);
    const targetMatch = rawText.match(/(?:Target:?|Price Target:?)\s*([^|]+)/i);
    const stopMatch = rawText.match(/(?:Stop\s*Loss:?|Stop:?)\s*([^|]+)/i);
    const biasMatch = rawText.match(/(?:Bias:?|Conviction:?)\s*([^|]+)/i);

    const entry = entryMatch ? entryMatch[1].trim() : null;
    const target = targetMatch ? targetMatch[1].trim() : null;
    const stop = stopMatch ? stopMatch[1].trim() : null;
    const bias = biasMatch ? biasMatch[1].trim() : "Bullish";

    const isTargetInvalid = !target || target.toUpperCase() === "N/A" || target.toUpperCase().includes("N/A");
    const isStopInvalid = !stop || stop.toUpperCase() === "N/A" || stop.toUpperCase().includes("N/A");

    // Task D: Never render "N/A" for trade plan. If target and stop are both missing/invalid, omit card
    if (isTargetInvalid && isStopInvalid) {
      return (
        <blockquote className="my-3.5 rounded-2xl border-l-4 border-vel-teal bg-gradient-to-r from-vel-teal/20 via-cyan-500/10 to-transparent p-4 text-white/95 text-xs md:text-sm font-medium shadow-lg shadow-black/40 backdrop-blur-md">
          {children}
        </blockquote>
      );
    }

    const isBullish = bias.toLowerCase().includes("bull");
    const isBearish = bias.toLowerCase().includes("bear");

    return (
      <div className="my-4 rounded-2xl border border-vel-teal/30 bg-gradient-to-br from-[#0B1528] via-[#091120] to-[#050914] p-4 shadow-2xl backdrop-blur-xl">
        {/* Card Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-3">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-vel-teal/20 flex items-center justify-center border border-vel-teal/30">
              <Target size={15} className="text-vel-teal animate-pulse" />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider text-teal-300">
              Infographic Trade Setup
            </span>
          </div>
          <span className={cn(
            "px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border",
            isBullish && "bg-emerald-500/20 text-emerald-400 border-emerald-500/40 shadow-sm shadow-emerald-500/20",
            isBearish && "bg-rose-500/20 text-rose-400 border-rose-500/40 shadow-sm shadow-rose-500/20",
            !isBullish && !isBearish && "bg-amber-500/20 text-amber-400 border-amber-500/40"
          )}>
            {isBullish ? "🚀 Bullish Bias" : isBearish ? "📉 Bearish Bias" : "⚖️ Neutral"}
          </span>
        </div>

        {/* Visual Pillar Stat Boxes - Never render N/A */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* Entry Box */}
          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 flex flex-col">
            <span className="text-[11px] font-medium uppercase text-white/50 mb-1 flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Entry Zone
            </span>
            <span className="text-sm md:text-base font-bold text-white font-mono">
              {entry || "Current Market"}
            </span>
          </div>

          {/* Target Box */}
          {!isTargetInvalid && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3 flex flex-col">
              <span className="text-[11px] font-medium uppercase text-emerald-400 mb-1 flex items-center gap-1">
                <TrendingUp size={12} /> Price Target
              </span>
              <span className="text-sm md:text-base font-bold text-emerald-300 font-mono">
                {target}
              </span>
            </div>
          )}

          {/* Stop Loss Box */}
          {!isStopInvalid && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 flex flex-col">
              <span className="text-[11px] font-medium uppercase text-rose-400 mb-1 flex items-center gap-1">
                <TrendingDown size={12} /> Stop Loss
              </span>
              <span className="text-sm md:text-base font-bold text-rose-300 font-mono">
                {stop}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. Risk Score Infographic Card
  if (rawText.toUpperCase().includes("RISK SCORE")) {
    const scoreMatch = rawText.match(/RISK SCORE.*?:?\s*(\d+)\/10/i);
    const score = scoreMatch ? parseInt(scoreMatch[1], 10) : 5;

    const scoreLabel = score <= 3 ? "Low Risk" : score <= 6 ? "Moderate Risk" : "High Risk";

    return (
      <div className="my-4 rounded-2xl border border-white/15 bg-gradient-to-br from-[#120B1D] via-[#0E0A1A] to-[#070512] p-4 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Zap size={16} className="text-amber-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Risk Profile Radar
            </span>
          </div>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-white font-mono">
            {score}/10 — {scoreLabel}
          </span>
        </div>

        {/* Visual 10-Segment Progress Gauge */}
        <div className="flex gap-1 my-2">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className={cn(
                "h-2.5 flex-1 rounded-full transition-all duration-300",
                idx < score
                  ? idx < 3
                    ? "bg-emerald-400 shadow-sm shadow-emerald-400/50"
                    : idx < 6
                    ? "bg-amber-400 shadow-sm shadow-amber-400/50"
                    : "bg-rose-500 shadow-sm shadow-rose-500/50"
                  : "bg-white/10"
              )}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-white/70">{rawText}</p>
      </div>
    );
  }

  // 3. Key Takeaway Glassmorphic Banner
  return (
    <blockquote className="my-3.5 rounded-2xl border-l-4 border-vel-teal bg-gradient-to-r from-vel-teal/20 via-cyan-500/10 to-transparent p-4 text-white/95 text-xs md:text-sm font-medium shadow-lg shadow-black/40 backdrop-blur-md">
      <div className="flex items-center gap-2 mb-1 text-teal-300 font-bold uppercase text-[11px] tracking-wider">
        <Pin size={13} className="text-vel-teal" />
        <span>Executive Insight</span>
      </div>
      <div>{children}</div>
    </blockquote>
  );
}

// ── Smart Table Cell Badge Renderer ──
function SmartTableCell({ children }: any) {
  const rawText = extractText(children).trim();
  // Strip self-correction arrow patterns like "$3.92T → $1.50T" or "$100 -> $150"
  const text = rawText.replace(/(\$[\d.]+[TMBk]?)\s*(?:→|->)\s*(\$[\d.]+[TMBk]?)/g, "$2");
  const upper = text.toUpperCase();

  const isBuy = ["BUY", "STRONG BUY", "BULLISH", "BEAT", "OUTPERFORM", "POSITIVE"].includes(upper);
  const isSell = ["SELL", "STRONG SELL", "BEARISH", "MISS", "UNDERPERFORM", "NEGATIVE"].includes(upper);
  const isHold = ["HOLD", "NEUTRAL"].includes(upper);

  if (isBuy || isSell || isHold) {
    return (
      <td className="px-3.5 py-2.5 text-white/85">
        <span className={cn(
          "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border",
          isBuy && "bg-emerald-500/20 text-emerald-400 border-emerald-500/30 shadow-sm shadow-emerald-500/20",
          isSell && "bg-rose-500/20 text-rose-400 border-rose-500/30 shadow-sm shadow-rose-500/20",
          isHold && "bg-amber-500/20 text-amber-400 border-amber-500/30"
        )}>
          {isBuy ? "🟢 " : isSell ? "🔴 " : "🟡 "}{text}
        </span>
      </td>
    );
  }

  return <td className="px-3.5 py-2.5 text-white/85">{text !== rawText ? text : children}</td>;
}

const markdownComponents = {
  h1: ({ children }: any) => (
    <h1 className="text-base md:text-lg font-bold text-transparent bg-clip-text bg-gradient-to-r from-teal-300 via-cyan-200 to-white mt-5 mb-2 pb-1 border-b border-white/10 flex items-center gap-2">
      {children}
    </h1>
  ),
  h2: ({ children }: any) => (
    <h2 className="text-sm md:text-base font-bold text-teal-300 mt-4 mb-2 flex items-center gap-2">
      {children}
    </h2>
  ),
  h3: ({ children }: any) => (
    <h3 className="text-[13px] md:text-[14px] font-semibold text-cyan-200/90 mt-3.5 mb-1.5 flex items-center gap-1.5">
      {children}
    </h3>
  ),
  p: ({ children }: any) => (
    <p className="text-[14px] leading-relaxed text-white/90 my-2">
      {children}
    </p>
  ),
  blockquote: InfographicBlockquote,
  table: ({ children }: any) => (
    <div className="my-3 md:my-4 w-full overflow-x-auto rounded-xl md:rounded-2xl border border-white/15 bg-[#080D1A]/90 backdrop-blur-md shadow-2xl app-scroll">
      <table className="w-full min-w-[500px] text-left text-[11px] md:text-sm text-white/90 border-collapse">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }: any) => (
    <thead className="bg-vel-teal/20 text-vel-teal border-b border-white/10 font-semibold uppercase tracking-wider text-[10px] md:text-[11px]">
      {children}
    </thead>
  ),
  tr: ({ children }: any) => {
    // Sanitize filler/duplicated rows like "AMD Snapshot | AMD Snapshot" or "N/A" rows
    const childArray = Array.isArray(children) ? children : [children];
    const cellTexts = childArray.map((c: any) => extractText(c).trim());
    if (cellTexts.length >= 2) {
      const c0 = cellTexts[0].toLowerCase();
      const c1 = cellTexts[1].toLowerCase();
      if (c0 === c1 && c0.length > 0) return null;
      if (c0.includes("snapshot") && c1.includes("snapshot")) return null;
      if (c1.endsWith(". analysis") || c1 === "analysis") return null;
      // Drop any row where value is N/A or empty
      if (/^(?:n\/a|none|unavailable|n\/a on n\/a|\s*)$/i.test(c1)) return null;
    }
    if (cellTexts.some((c: string) => /^(?:n\/a|none|unavailable|n\/a on n\/a)$/i.test(c))) return null;
    return (
      <tr className="border-b border-white/5 last:border-0 hover:bg-white/[0.04] transition-colors">
        {children}
      </tr>
    );
  },
  th: ({ children }: any) => (
    <th className="px-3.5 py-2.5 font-semibold text-teal-300">
      {children}
    </th>
  ),
  td: SmartTableCell,
  ul: ({ children }: any) => (
    <ul className="my-2.5 space-y-2 pl-1">
      {children}
    </ul>
  ),
  ol: ({ children }: any) => (
    <ol className="my-2.5 space-y-2 list-decimal pl-5 text-white/90">
      {children}
    </ol>
  ),
  li: ({ children }: any) => (
    <li className="flex items-start gap-2.5 text-[14px] text-white/90 leading-relaxed">
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-vel-teal mt-2 shrink-0 shadow-sm shadow-vel-teal" />
      <span className="flex-1">{children}</span>
    </li>
  ),
  code: ({ inline, className, children }: any) => {
    if (inline) {
      return (
        <code className="rounded bg-white/10 px-1.5 py-0.5 text-[12px] font-mono text-cyan-300 border border-white/10">
          {children}
        </code>
      );
    }
    return (
      <div className="my-3 overflow-x-auto rounded-xl border border-white/10 bg-[#060A14] p-3 text-xs text-cyan-200 font-mono">
        <code>{children}</code>
      </div>
    );
  },
  strong: ({ children }: any) => (
    <strong className="font-semibold text-white bg-white/[0.08] border border-white/10 px-1.5 py-0.5 rounded text-[13.5px] shadow-sm">
      {children}
    </strong>
  ),
};

type ChatScreenProps = {
  initialPrompt?: string;
  skillContext?: SkillContext;
  onBack: () => void;
  isGuest?: boolean;
  /** Stable per-identity key so chat history never bleeds across guest/sign-in. */
  identityKey?: string;
};

// Suggestion buttons shown after stock-context AI responses (from Ask Velora AI button)
const STOCK_SUGGESTIONS = [
  { label: "Suggest buying points", icon: "📈" },
  { label: "Suggest selling points", icon: "📉" },
  { label: "Can I hold it?", icon: "🤔" },
  { label: "What's your overall bias?", icon: "🎯" },
  { label: "Tell me more about this company", icon: "🏢" },
];

const chatStorageKey = (identityKey: string) => `velora_chat_history_v2:${identityKey}`;

export function ChatScreen({ initialPrompt, skillContext, onBack, isGuest = false, identityKey = "guest" }: ChatScreenProps) {
  const [messages, setMessages] = useState<Message[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(chatStorageKey(identityKey));
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch {}
    }
    return [];
  });
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestions, setActiveSuggestions] = useState<{ label: string; icon?: string }[]>([]);
  const [activeSkillId, setActiveSkillId] = useState<string>("");
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("velora_chat_model_v1");
        if (saved && isAllowedGeminiModel(saved)) {
          return saved;
        }
      } catch {}
    }
    return DEFAULT_MODEL;
  });
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [thoughtDurations, setThoughtDurations] = useState<Record<number, number>>({});
  const requestStartTimeRef = useRef<number>(0);
  const endOfMessagesRef = useRef<HTMLDivElement>(null);
  const submittedPromptRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const isDeep = selectedModel === DEEP_MODEL;

  // Persist selected model across reloads and navigation
  useEffect(() => {
    try {
      localStorage.setItem("velora_chat_model_v1", selectedModel);
    } catch {}
  }, [selectedModel]);

  // Reload history when identity changes (guest <-> signed-in) so one
  // identity's conversation never shows under another.
  const loadedIdentityRef = useRef(identityKey);
  useEffect(() => {
    if (loadedIdentityRef.current === identityKey) return;
    loadedIdentityRef.current = identityKey;
    try {
      const saved = localStorage.getItem(chatStorageKey(identityKey));
      const parsed = saved ? JSON.parse(saved) : null;
      setMessages(Array.isArray(parsed) ? parsed : []);
    } catch {
      setMessages([]);
    }
    setThoughtDurations({});
    setActiveSkillId("");
    setActiveSuggestions([]);
  }, [identityKey]);

  // Persist chat history to localStorage on completion
  useEffect(() => {
    if (!isLoading && messages.length > 0) {
      try {
        const valid = messages.filter(m => m.content && m.content.trim() !== "");
        if (valid.length > 0) {
          localStorage.setItem(chatStorageKey(identityKey), JSON.stringify(valid));
        }
      } catch (e) {
        console.error("Failed to save chat history:", e);
      }
    }
  }, [messages, isLoading, identityKey]);

  const handleClearHistory = () => {
    setMessages([]);
    setThoughtDurations({});
    setActiveSkillId("");
    setActiveSuggestions([]);
    try {
      localStorage.removeItem(chatStorageKey(identityKey));
    } catch {}
  };

  const handleNewChat = () => {
    if (isLoading && abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsLoading(false);
    }
    handleClearHistory();
  };

  // Auto-submit initial prompt or skill context (only once per unique prompt)
  useEffect(() => {
    // Skill context takes priority
    if (skillContext && submittedPromptRef.current !== skillContext.displayMessage) {
      submittedPromptRef.current = skillContext.displayMessage;
      setActiveSkillId(skillContext.skillId);
      setActiveSuggestions(skillContext.suggestions.map(s => ({ label: s })));
      sendMessageWithHiddenContext(
        skillContext.displayMessage,
        skillContext.hiddenPrompt,
        skillContext.skillId
      );
      return;
    }

    // Legacy: stock-context from Ask Velora AI button
    if (initialPrompt && submittedPromptRef.current !== initialPrompt) {
      submittedPromptRef.current = initialPrompt;
      const isStock = initialPrompt.includes("portfolio") && initialPrompt.includes("Do not list any suggest buying");
      if (isStock) {
        const symbolMatch = initialPrompt.match(/have (\w+) in my portfolio/);
        const symbol = symbolMatch ? symbolMatch[1] : "";
        const displayMessage = symbol ? `Analyze ${symbol} for me` : "Analyze this stock for me";
        setActiveSuggestions(STOCK_SUGGESTIONS);
        sendMessageWithHiddenContext(displayMessage, initialPrompt, "");
      } else {
        sendMessage(initialPrompt);
      }
    }
  }, [initialPrompt, skillContext]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const readSSEStream = async (
    res: Response,
    onChunk: (chunk: string) => void,
    onDone: () => void,
    onError: (err: any) => void
  ) => {
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/event-stream") && contentType.includes("application/json")) {
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      if (data?.choices?.[0]?.message?.content) {
        onChunk(data.choices[0].message.content);
      }
      onDone();
      return;
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error("No readable stream response body");

    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(":")) continue;
          if (trimmed === "data: [DONE]") {
            onDone();
            return;
          }
          if (trimmed.startsWith("data: ")) {
            try {
              const parsed = JSON.parse(trimmed.slice(6));
              if (parsed.text) {
                onChunk(parsed.text);
              }
            } catch {
              // Ignore partial JSON chunks
            }
          }
        }
      }
      onDone();
    } catch (err) {
      onError(err);
    } finally {
      reader.releaseLock();
    }
  };

  const sendMessageWithHiddenContext = async (displayContent: string, hiddenPrompt: string, skillId?: string) => {
    if (isLoading) return;

    requestStartTimeRef.current = performance.now();
    setInput("");
    const targetIdx = messages.length + 1;
    setMessages((prev) => [
      ...prev,
      { role: "user", content: displayContent },
      { role: "assistant", content: "" }
    ]);
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const apiMessages: Message[] = [
        { role: "user", content: hiddenPrompt }
      ];

      const body: { messages: Message[]; model: string; skillId?: string } = {
        messages: apiMessages,
        model: selectedModel,
      };
      if (skillId) {
        body.skillId = skillId;
      }

      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        if (res.status === 401) {
          throw new Error(errJson.error || "Unauthorized. Please sign in to continue.");
        }
        throw new Error(errJson.error || `Server returned HTTP ${res.status}`);
      }

      await readSSEStream(
        res,
        (chunk) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              next[next.length - 1] = { ...last, content: last.content + chunk };
              return next;
            }
            return [...prev, { role: "assistant", content: chunk }];
          });
        },
        () => {
          const elapsed = (performance.now() - requestStartTimeRef.current) / 1000;
          setThoughtDurations((prev) => ({
            ...prev,
            [targetIdx]: Number(elapsed.toFixed(1)),
          }));
          setShowSuggestions(true);
          setIsLoading(false);
        },
        (err) => {
          if (err.name !== "AbortError") {
            console.error("Stream error:", err);
          }
          setIsLoading(false);
        }
      );
    } catch (err: any) {
      if (err.name !== "AbortError") {
        console.error(err);
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === "assistant" && !last.content) {
            next[next.length - 1] = { role: "assistant", content: `Error: ${err.message || "I encountered an error. Please try again."}` };
            return next;
          }
          return [...prev, { role: "assistant", content: `Error: ${err.message || "I encountered an error. Please try again."}` }];
        });
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  };

  const handleRerun = (index: number) => {
    let userPrompt = "";
    for (let j = index - 1; j >= 0; j--) {
      if (messages[j].role === "user") {
        userPrompt = messages[j].content;
        break;
      }
    }
    if (userPrompt) {
      sendMessage(userPrompt);
    }
  };

  const sendMessage = async (content: string) => {
    if (!content.trim() || isLoading) return;

    requestStartTimeRef.current = performance.now();
    setInput("");
    setShowSuggestions(false);
    const newMessages: Message[] = [
      ...messages,
      { role: "user", content: content.trim() },
      { role: "assistant", content: "" }
    ];
    const targetIdx = newMessages.length - 1;
    setMessages(newMessages);
    setIsLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const apiMessages = newMessages.filter(
        (m) => (m.role === "user" || m.role === "assistant") && m.content.trim() !== ""
      );
      const body: { messages: Message[]; model: string; skillId?: string } = {
        messages: apiMessages,
        model: selectedModel,
      };
      if (activeSkillId) {
        body.skillId = activeSkillId;
      }

      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        if (res.status === 401) {
          throw new Error(errJson.error || "Unauthorized. Please sign in to continue.");
        }
        throw new Error(errJson.error || `Server returned HTTP ${res.status}`);
      }

      await readSSEStream(
        res,
        (chunk) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              next[next.length - 1] = { ...last, content: last.content + chunk };
              return next;
            }
            return [...prev, { role: "assistant", content: chunk }];
          });
        },
        () => {
          const elapsed = (performance.now() - requestStartTimeRef.current) / 1000;
          setThoughtDurations((prev) => ({
            ...prev,
            [targetIdx]: Number(elapsed.toFixed(1)),
          }));
          setShowSuggestions(true);
          setIsLoading(false);
        },
        (err) => {
          if (err.name !== "AbortError") {
            console.error("Stream error:", err);
          }
          setIsLoading(false);
        }
      );
    } catch (err: any) {
      if (err.name !== "AbortError") {
        console.error(err);
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === "assistant" && !last.content) {
            next[next.length - 1] = { role: "assistant", content: `Error: ${err.message || "I encountered an error. Please try again."}` };
            return next;
          }
          return [...prev, { role: "assistant", content: `Error: ${err.message || "I encountered an error. Please try again."}` }];
        });
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="flex h-full flex-col bg-[#05080F] overflow-hidden min-w-0">
      <div className="flex items-center gap-3 px-3.5 py-2.5 md:px-4 md:py-3 border-b border-white/5 flex-none">
        <button 
          onClick={onBack}
          className="grid h-8 w-8 md:h-9 md:w-9 place-items-center rounded-xl bg-white/5 text-white/70 hover:bg-white/10 hover:text-white transition shrink-0"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-7 w-7 md:h-8 md:w-8 rounded-full bg-vel-teal/20 flex items-center justify-center shrink-0">
            <Bot size={15} className="text-vel-teal" />
          </div>
          <div className="min-w-0 truncate">
            <h2 className="text-[14px] md:text-[15px] font-semibold text-white truncate">Velora AI</h2>
            <p className="text-[10.5px] md:text-[11px] text-white/50 truncate">Powered by Google Gemini & Tavily</p>
          </div>
        </div>
        <div className="flex-1" />
        {messages.length > 0 && (
          <button
            onClick={handleNewChat}
            className="text-xs px-2 py-1 md:px-2.5 md:py-1.5 rounded-lg border border-white/10 text-white/70 hover:text-white hover:bg-white/10 transition flex items-center gap-1.5 shrink-0"
            title="Start fresh conversation"
          >
            <RotateCcw size={12} />
            <span className="hidden sm:inline">New Chat</span>
          </button>
        )}
        <BuiModelSelector selectedModel={selectedModel} onSelectModel={setSelectedModel} isGuest={isGuest} />
      </div>

      <div className="flex-1 overflow-y-auto app-scroll px-4 py-6 space-y-6">
        {messages.filter(m => m.role !== "system").length === 0 ? (
          <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center px-4 py-8 max-w-xl mx-auto space-y-6">
            <div className="h-14 w-14 rounded-2xl bg-vel-teal/10 border border-vel-teal/20 flex items-center justify-center shadow-lg shadow-vel-teal/10">
              <Bot size={28} className="text-vel-teal" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-white mb-2 tracking-tight">
                Velora Financial Intelligence
              </h1>
              <p className="text-xs md:text-sm text-white/60 max-w-md mx-auto leading-relaxed">
                Institutional-grade AI stock analysis, portfolio health diagnostics, and multi-ticker comparisons grounded in live market data.
              </p>
            </div>

            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {[
                { title: "Portfolio Health Check", desc: "Concentration, win rates, and exposure risk", prompt: "Run a full portfolio health check on my Velora portfolio" },
                { title: "Multi-Ticker Analysis", desc: "Compare NVDA & TSLA fundamentals", prompt: "Give me a combined full analysis of NVDA and TSLA" },
                { title: "Earnings & News Impact", desc: "Analyze recent price action and catalysts", prompt: "Why did Nvidia fall today?" },
                { title: "Stock Valuation", desc: "Current price, P/E ratio, and market cap", prompt: "What is Tesla's current stock price and P/E ratio?" },
              ].map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => sendMessage(item.prompt)}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left hover:border-vel-teal/40 hover:bg-white/[0.06] transition group"
                >
                  <div className="text-xs font-semibold text-white group-hover:text-teal-300 flex items-center justify-between">
                    <span>{item.title}</span>
                    <Sparkles size={13} className="text-vel-teal opacity-60 group-hover:opacity-100" />
                  </div>
                  <div className="text-[11px] text-white/50 mt-1 line-clamp-1">
                    {item.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.filter(m => m.role !== "system").map((msg, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "flex gap-2.5 md:gap-3 w-full",
              msg.role === "user" ? "ml-auto justify-end max-w-[90%] md:max-w-[75%]" : "justify-start max-w-full md:max-w-[90%]"
            )}
          >
            <div className={cn(
              "flex-none h-7 w-7 md:h-8 md:w-8 rounded-full flex items-center justify-center shrink-0",
              msg.role === "user" ? "bg-white/10" : "bg-vel-teal/20"
            )}>
              {msg.role === "user" ? <User size={13} className="text-white/70" /> : <Bot size={13} className="text-vel-teal" />}
            </div>
            <div className={cn(
              "min-w-0 flex-1 rounded-2xl px-3.5 py-3 md:px-5 md:py-4 text-[13.5px] md:text-[14px] leading-relaxed",
              msg.role === "user" 
                ? "bg-white/10 text-white max-w-fit" 
                : "bg-transparent border border-white/10 text-white/90 w-full overflow-hidden"
            )}>
              {msg.role === "user" ? (
                <div className="whitespace-pre-wrap break-words">{msg.content}</div>
              ) : !msg.content && isLoading && i === messages.length - 1 ? (
                <div className="flex flex-col gap-2 py-1">
                  <BuiLoadingState
                    isDeep={isDeep}
                    label={
                      isDeep
                        ? "Velora Deep Analyst is synthesizing market intelligence"
                        : "Velora is generating analysis"
                    }
                  />
                </div>
              ) : (
                <div className="w-full space-y-2 min-w-0">
                  {isDeep && (
                    <BuiThinkingState
                      durationSeconds={thoughtDurations[i]}
                      steps={REAL_PIPELINE_STEPS}
                    />
                  )}
                  <BuiStreamingText
                    content={msg.content}
                    isStreaming={isLoading && i === messages.length - 1}
                    onRerun={() => handleRerun(i)}
                    onFollowUp={(prompt) => sendMessage(prompt)}
                    followUps={
                      i === messages.length - 1 && showSuggestions
                        ? activeSuggestions.map((s) => s.label)
                        : undefined
                    }
                    markdownComponents={markdownComponents}
                  />
                </div>
              )}
            </div>
          </motion.div>
        )))}
        <div ref={endOfMessagesRef} />
      </div>

      {/* Composer Container: sits fully above mobile nav bar with clean clearance */}
      <div className="relative z-20 flex-none p-2.5 pb-1.5 md:p-4 bg-gradient-to-t from-[#05080F] via-[#05080F] to-transparent">
        <BuiPromptBar
          value={input}
          onChange={setInput}
          onSubmit={() => sendMessage(input)}
          onStop={handleStop}
          isLoading={isLoading}
          selectedModel={selectedModel}
          onSelectModel={setSelectedModel}
          isGuest={isGuest}
        />
        <p className="mt-1 md:mt-2 text-center text-[10px] text-white/40">
          Velora AI is a market intelligence and quantitative research tool. Insights are for educational purposes only, not financial advice.
        </p>
      </div>

      <BuiSelectionActions onAskAI={(selected) => sendMessage(`Analyze this excerpt: "${selected}"`)} />
    </div>
  );
}
