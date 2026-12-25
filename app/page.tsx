"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import { AnimatePresence, motion } from "framer-motion";
import { AppShell, clearSupabaseBrowserState, signOutAndRedirectToLogin } from "@/components/app-shell";
import { createClient } from "@/utils/supabase/client";
import { isGuestUser } from "@/lib/guest";
import { DashboardScreen } from "@/components/screens/dashboard-screen";
import { HeadlinesScreen } from "@/components/screens/headlines-screen";
import { PortfolioScreen } from "@/components/screens/portfolio-screen";
import { ResearchScreen } from "@/components/screens/research-screen";
import { SkillLibraryScreen } from "@/components/screens/skill-library-screen";
import { ChatScreen, type SkillContext } from "@/components/screens/chat-screen";
import { SkillIntakeScreen } from "@/components/screens/skill-intake-screen";
import { RedditTrendingScreen } from "@/components/screens/reddit-trending-screen";
import { InsiderTradingScreen } from "@/components/screens/insider-trading-screen";
import { CongressTradingScreen } from "@/components/screens/congress-trading-screen";
import { SuperInvestorsScreen } from "@/components/screens/super-investors-screen";
import { SuperInvestorProfileScreen } from "@/components/screens/super-investor-profile-screen";
import { StockDetailScreen } from "@/components/screens/stock-detail-screen";
import type { NavKey, Skill } from "@/lib/types";
import { cn } from "@/lib/utils";

const screenVariants = {
  enter: { opacity: 0, y: 12, filter: "blur(8px)" },
  center: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: { opacity: 0, y: -10, filter: "blur(8px)" }
};

export default function Home() {
  const [active, setActive] = useState<NavKey>("research");
  const [skillLibraryOpen, setSkillLibraryOpen] = useState(false);
  const [chatPrompt, setChatPrompt] = useState<string>("");
  const [skillContext, setSkillContext] = useState<SkillContext | undefined>(undefined);
  const [selectedSkill, setSelectedSkill] = useState<Skill | undefined>(undefined);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [selectedInvestorCik, setSelectedInvestorCik] = useState<string>("");
  const [selectedStockSymbol, setSelectedStockSymbol] = useState<string>("");
  const [previousScreen, setPreviousScreen] = useState<NavKey>("research");
  const [authStatus, setAuthStatus] = useState<"checking" | "authenticated" | "unauthenticated">("checking");
  const [isGuest, setIsGuest] = useState(false);
  const [userId, setUserId] = useState("");

  const supabase = useMemo(() => createClient(), []);
  const { mutate, cache } = useSWRConfig();

  const handleGuestSignUp = useCallback(() => {
    void signOutAndRedirectToLogin(supabase, { mutate, cache }, "/login?mode=signup");
  }, [supabase, mutate, cache]);

  useEffect(() => {
    let cancelled = false;
    let signOutTimer: ReturnType<typeof setTimeout> | null = null;

    const redirectToLogin = () => {
      if (cancelled) return;
      setAuthStatus("unauthenticated");
      void clearSupabaseBrowserState({ mutate, cache });
      window.location.replace("/login");
    };

    const verifySession = async (isBackgroundRefresh = false) => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          redirectToLogin();
          return;
        }

        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();

        if (cancelled) return;

        if (error) {
          // On background tab focus while already authenticated, ignore transient network errors
          if (isBackgroundRefresh && error.name === "AuthRetryableFetchError") {
            return;
          }
          redirectToLogin();
          return;
        }

        if (!user) {
          redirectToLogin();
          return;
        }

        setIsGuest(isGuestUser(user));
        setUserId(user.id);
        setAuthStatus("authenticated");
      } catch (err) {
        if (cancelled) return;
        console.error("[auth] Failed to verify session:", err);
        if (!isBackgroundRefresh) {
          redirectToLogin();
        }
      }
    };

    void verifySession(false);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (!session && event !== "INITIAL_SESSION")) {
        // Defer briefly so an active handleLogout finishes clearing cookies/SWR cleanly
        if (signOutTimer) clearTimeout(signOutTimer);
        signOutTimer = setTimeout(() => {
          redirectToLogin();
        }, 50);
      } else if (event === "SIGNED_IN" && session) {
        if (signOutTimer) {
          clearTimeout(signOutTimer);
          signOutTimer = null;
        }
        setIsGuest(isGuestUser(session.user));
        setUserId(session.user.id);
        setAuthStatus("authenticated");
      }
    });

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void verifySession(false);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void verifySession(true);
      }
    };

    window.addEventListener("pageshow", handlePageShow);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      if (signOutTimer) clearTimeout(signOutTimer);
      subscription.unsubscribe();
      window.removeEventListener("pageshow", handlePageShow);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [supabase, mutate, cache]);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  // Sync state from URL on initial load and popstate
  useEffect(() => {
    const parseUrlState = () => {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab") as NavKey | null;
      const stockParam = params.get("stock");
      const cikParam = params.get("cik");

      if (stockParam) {
        setSelectedStockSymbol(stockParam.toUpperCase());
        setActive("stock-detail");
      } else if (cikParam && tabParam === "super-investor-profile") {
        setSelectedInvestorCik(cikParam);
        setActive("super-investor-profile");
      } else if (tabParam === "research") {
        setActive("chat");
      } else if (tabParam) {
        setActive(tabParam);
      }
    };

    parseUrlState();
    window.addEventListener("popstate", parseUrlState);
    return () => window.removeEventListener("popstate", parseUrlState);
  }, []);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    let cancelled = false;

    fetch("/api/skills")
      .then((res) => res.json())
      .then((rows) => {
        if (cancelled) return;
        if (Array.isArray(rows)) {
          setSkills(rows);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [authStatus]);

  const updateUrl = (key: NavKey, extraParams?: Record<string, string>) => {
    const url = new URL(window.location.href);
    url.searchParams.delete("tab");
    url.searchParams.delete("stock");
    url.searchParams.delete("cik");

    if (key === "stock-detail" && extraParams?.stock) {
      url.searchParams.set("stock", extraParams.stock);
    } else if (key === "super-investor-profile" && extraParams?.cik) {
      url.searchParams.set("tab", "super-investor-profile");
      url.searchParams.set("cik", extraParams.cik);
    } else {
      url.searchParams.set("tab", key === "research" ? "chat" : key);
    }

    window.history.pushState(null, "", url.pathname + (url.search ? url.search : ""));
  };

  const handleNavigate = (key: NavKey) => {
    setSkillLibraryOpen(false);
    if (key === "research") {
      setActive("chat");
      updateUrl("chat");
      return;
    }
    setActive(key);
    updateUrl(key);
  };

  const handleViewStock = (symbol: string) => {
    setPreviousScreen(active);
    setSelectedStockSymbol(symbol);
    setActive("stock-detail");
    updateUrl("stock-detail", { stock: symbol });
  };

  const handleSelectSkill = (skill: Skill) => {
    setSkillLibraryOpen(false);
    setSelectedSkill(skill);

    if (skill.inputType === "none") {
      setChatPrompt("");
      setSkillContext({
        skillId: skill.id,
        displayMessage: skill.displayMessage,
        hiddenPrompt: skill.hiddenPrompt,
        suggestions: skill.suggestions,
      });
      setActive("chat");
    } else {
      setActive("skill-intake");
    }
  };

  const handleSkillIntakeSubmit = (symbols: string[]) => {
    if (!selectedSkill) return;

    let { displayMessage, hiddenPrompt } = selectedSkill;
    
    // Replace {symbol} or {symbol1}, {symbol2}
    if (selectedSkill.inputType === "single_stock" && symbols[0]) {
      displayMessage = displayMessage.replace(/{symbol}/g, symbols[0]);
      hiddenPrompt = hiddenPrompt.replace(/{symbol}/g, symbols[0]);
    } else if (selectedSkill.inputType === "two_stocks" && symbols.length === 2) {
      displayMessage = displayMessage.replace(/{symbol1}/g, symbols[0]).replace(/{symbol2}/g, symbols[1]);
      hiddenPrompt = hiddenPrompt.replace(/{symbol1}/g, symbols[0]).replace(/{symbol2}/g, symbols[1]);
    }

    setChatPrompt("");
    setSkillContext({
      skillId: selectedSkill.id,
      displayMessage,
      hiddenPrompt,
      suggestions: selectedSkill.suggestions,
    });
    setActive("chat");
  };

  const handleAnalyzePortfolio = () => {
    const portfolioSkill = skills.find((skill) => skill.id === "portfolio-checkup");

    setChatPrompt("");
    setSkillContext({
      skillId: portfolioSkill?.id || "portfolio-checkup",
      displayMessage: portfolioSkill?.displayMessage || "Analyze my whole portfolio using Velora",
      hiddenPrompt:
        portfolioSkill?.hiddenPrompt ||
        "Analyze my entire portfolio. Assess diversification, concentration risk, overall risk/reward, and suggest specific improvements based on my current holdings.",
      suggestions: portfolioSkill?.suggestions || [
        "How should I rebalance this portfolio?",
        "Which position creates the most risk?",
        "What should I research next?",
      ],
    });
    setActive("chat");
  };

  const screen = useMemo(() => {
    if (skillLibraryOpen) {
      return (
        <SkillLibraryScreen 
          skills={skills} 
          onClose={() => setSkillLibraryOpen(false)} 
          onSelectSkill={handleSelectSkill}
        />
      );
    }

    switch (active) {
      case "dashboard":
        return <DashboardScreen onNavigate={handleNavigate} onViewStock={handleViewStock} onGuestSignUp={handleGuestSignUp} />;
      case "headlines":
        return <HeadlinesScreen />;
      case "portfolio":
        return <PortfolioScreen onViewStock={handleViewStock} onAnalyzePortfolio={handleAnalyzePortfolio} onGuestSignUp={handleGuestSignUp} />;
      case "skill-intake":
        if (!selectedSkill) {
          setActive("research");
          return null;
        }
        return (
          <SkillIntakeScreen 
            skill={selectedSkill}
            onSubmit={handleSkillIntakeSubmit}
            onBack={() => setActive("research")}
          />
        );
      case "chat":
        return (
          <ChatScreen
            initialPrompt={chatPrompt}
            skillContext={skillContext}
            isGuest={isGuest}
            identityKey={isGuest ? "guest" : userId || "user"}
            onBack={() => {
              setActive("dashboard");
              updateUrl("dashboard");
              setChatPrompt("");
              setSkillContext(undefined);
            }} 
          />
        );
      case "reddit-trending":
        return <RedditTrendingScreen onBack={() => { setActive("dashboard"); updateUrl("dashboard"); }} />;
      case "insider-trading":
        return <InsiderTradingScreen onBack={() => { setActive("dashboard"); updateUrl("dashboard"); }} />;
      case "congress-trading":
        return <CongressTradingScreen onBack={() => { setActive("dashboard"); updateUrl("dashboard"); }} />;
      case "super-investors":
        return (
          <SuperInvestorsScreen 
            onBack={() => { setActive("dashboard"); updateUrl("dashboard"); }} 
            onViewProfile={(cik: string) => {
              setSelectedInvestorCik(cik);
              setActive("super-investor-profile");
              updateUrl("super-investor-profile", { cik });
            }}
          />
        );
      case "super-investor-profile":
        return (
          <SuperInvestorProfileScreen 
            cik={selectedInvestorCik} 
            onBack={() => { setActive("super-investors"); updateUrl("super-investors"); }} 
          />
        );
      case "stock-detail":
        return (
          <StockDetailScreen
            symbol={selectedStockSymbol}
            isGuest={isGuest}
            onGuestSignUp={handleGuestSignUp}
            onBack={() => { setActive(previousScreen); updateUrl(previousScreen); }}
            onStartChat={(prompt) => {
              setSkillContext(undefined);
              setChatPrompt(prompt);
              setActive("chat");
              updateUrl("chat");
            }}
          />
        );
      case "research":
      default:
        return (
          <ChatScreen
            initialPrompt={chatPrompt}
            skillContext={skillContext}
            isGuest={isGuest}
            identityKey={isGuest ? "guest" : userId || "user"}
            onBack={() => {
              setActive("dashboard");
              updateUrl("dashboard");
              setChatPrompt("");
              setSkillContext(undefined);
            }} 
          />
        );
    }
  }, [active, skillLibraryOpen, skills, selectedInvestorCik, selectedStockSymbol, previousScreen, selectedSkill, chatPrompt, skillContext, isGuest, userId, handleGuestSignUp]);

  if (authStatus !== "authenticated") {
    return (
      <div
        className="min-h-dvh bg-[#05070C]"
        aria-busy={authStatus === "checking"}
      />
    );
  }

  return (
    <AppShell 
      active={active} 
      onNavigate={handleNavigate}
      onDashboard={() => { setActive("dashboard"); updateUrl("dashboard"); }}
      onViewStock={handleViewStock}
      isGuest={isGuest}
      onGuestSignUp={handleGuestSignUp}
      onStartChat={(prompt) => {
        setSkillContext(undefined);
        setChatPrompt(prompt);
        setActive("chat");
        updateUrl("chat");
      }}
    >
      <AnimatePresence mode="wait">
        <motion.main
          key={`${active}-${skillLibraryOpen ? "library" : "main"}-${active === "super-investor-profile" ? selectedInvestorCik : ""}-${active === "stock-detail" ? selectedStockSymbol : ""}`}
          variants={screenVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={cn("min-h-full", (active === "chat" || active === "research") && "h-full flex flex-col min-w-0")}
        >
          {screen}
        </motion.main>
      </AnimatePresence>
    </AppShell>
  );
}
