"use client";

import { ReactNode, useState, useEffect, useMemo } from "react";
import { useSWRConfig, type Cache, type ScopedMutator } from "swr";
import { BottomNav } from "@/components/bottom-nav";
import { TopBar } from "@/components/top-bar";
import { SidebarDrawer } from "@/components/sidebar-drawer";
import { GlobalSearchModal } from "@/components/global-search";
import { OnboardingModal } from "@/components/onboarding-modal";
import { WatchlistDrawer } from "@/components/watchlist-drawer";
import { VeloraVideoLogo } from "@/components/ui/velora-video-logo";
import type { NavKey } from "@/lib/types";
import { Atom, LayoutDashboard, FileText, PieChart, HelpCircle, LogOut } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { cn } from "@/lib/utils";

const SUPABASE_AUTH_KEY_PATTERN = /^(sb-|supabase)/i;

/**
 * Expire all Supabase auth cookies (including chunked tokens), clear any
 * Supabase keys from Web Storage, and optionally purge the SWR cache so a
 * signed-out session or cached user data cannot silently restore on reload.
 */
export async function clearSupabaseBrowserState(swr?: {
  mutate: ScopedMutator;
  cache: Cache<unknown>;
}) {
  if (typeof window === "undefined") return;

  try {
    const rawCookies = document.cookie ? document.cookie.split(";") : [];
    const namesToClear = new Set<string>();

    for (const entry of rawCookies) {
      const eqIdx = entry.indexOf("=");
      const rawName = (eqIdx === -1 ? entry : entry.slice(0, eqIdx)).trim();
      if (!rawName) continue;

      let decodedName = rawName;
      try {
        decodedName = decodeURIComponent(rawName);
      } catch {
        // Keep raw cookie name when malformed
      }

      if (SUPABASE_AUTH_KEY_PATTERN.test(decodedName) || SUPABASE_AUTH_KEY_PATTERN.test(rawName)) {
        namesToClear.add(rawName);
        namesToClear.add(decodedName);
      }
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (supabaseUrl) {
      try {
        const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
        if (projectRef) {
          const baseKey = `sb-${projectRef}-auth-token`;
          namesToClear.add(baseKey);
          namesToClear.add(`${baseKey}-code-verifier`);
          namesToClear.add(`${baseKey}-user`);
          for (let i = 0; i < 10; i++) {
            namesToClear.add(`${baseKey}.${i}`);
          }
        }
      } catch {
        // Ignore malformed URL
      }
    }

    const currentPath = window.location.pathname || "/";
    const paths = currentPath === "/" ? ["/"] : ["/", currentPath];
    const hostname = window.location.hostname;
    const domains: Array<string | null> = [null];

    if (hostname && hostname !== "localhost" && !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) {
      domains.push(hostname, `.${hostname}`);
      const parts = hostname.split(".");
      if (parts.length >= 2) {
        const rootDomain = parts.slice(-2).join(".");
        domains.push(rootDomain, `.${rootDomain}`);
      }
    }

    const secureFlags = window.location.protocol === "https:" ? ["", "; Secure"] : [""];

    for (const name of namesToClear) {
      for (const path of paths) {
        for (const domain of domains) {
          for (const secure of secureFlags) {
            const domainAttr = domain ? `; Domain=${domain}` : "";
            document.cookie = `${name}=; Path=${path}${domainAttr}; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; SameSite=Lax${secure}`;
          }
        }
      }
    }
  } catch (err) {
    console.error("[auth] Failed clearing Supabase cookies:", err);
  }

  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);
        if (key && SUPABASE_AUTH_KEY_PATTERN.test(key)) {
          storage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access errors in restricted contexts
    }
  }

  if (swr) {
    for (const key of Array.from(swr.cache.keys())) {
      swr.cache.delete(key);
    }
    await swr.mutate(() => true, undefined, { revalidate: false }).catch(() => undefined);
  }
}

export async function signOutAndRedirectToLogin(
  supabase: ReturnType<typeof createClient>,
  swr?: {
    mutate: ScopedMutator;
    cache: Cache<unknown>;
  },
  targetPath: string = "/login"
) {
  try {
    await supabase.auth.stopAutoRefresh().catch(() => undefined);

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const signOutPromise = supabase.auth.signOut({ scope: "global" });
    const timeoutPromise = new Promise<{ error: Error }>((resolve) => {
      timeoutId = setTimeout(
        () => resolve({ error: new Error("Timed out waiting for global signOut") }),
        5000
      );
    });

    const { error } = await Promise.race([signOutPromise, timeoutPromise]);
    if (timeoutId) clearTimeout(timeoutId);

    if (error) {
      console.error("[auth] Global signOut failed:", error);
      const { error: localError } = await supabase.auth.signOut({ scope: "local" });
      if (localError) {
        console.error("[auth] Local signOut failed:", localError);
      }
    }
  } catch (err) {
    console.error("[auth] Unexpected error during signOut:", err);
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch (localErr) {
      console.error("[auth] Local signOut fallback failed:", localErr);
    }
  } finally {
    await clearSupabaseBrowserState(swr);
    window.location.assign(targetPath);
  }
}

const navItems = [
  { key: "research" as NavKey, label: "Research", icon: Atom },
  { key: "dashboard" as NavKey, label: "Dashboard", icon: LayoutDashboard },
  { key: "headlines" as NavKey, label: "Headlines", icon: FileText },
  { key: "portfolio" as NavKey, label: "Portfolio", icon: PieChart },
];

type AppShellProps = {
  active: NavKey;
  onNavigate: (key: NavKey) => void;
  onDashboard: () => void;
  onViewStock?: (symbol: string) => void;
  onStartChat?: (prompt: string) => void;
  isGuest?: boolean;
  onGuestSignUp?: () => void;
  children: ReactNode;
};

export function AppShell({ 
  active, 
  onNavigate, 
  onDashboard, 
  onViewStock,
  onStartChat,
  isGuest = false,
  onGuestSignUp,
  children 
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const supabase = useMemo(() => createClient(), []);
  const { mutate, cache } = useSWRConfig();

  useEffect(() => {
    // Check if it's the first visit to open tour automatically
    const hasVisited = localStorage.getItem("velora_has_visited");
    if (hasVisited !== "true") {
      setOnboardingOpen(true);
      localStorage.setItem("velora_has_visited", "true");
    }
  }, []);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    await signOutAndRedirectToLogin(supabase, { mutate, cache }, "/login");
  };

  return (
    <div className="h-dvh overflow-hidden bg-[#05070C] text-vel-text">
      <section className="relative mx-auto h-dvh w-full max-w-[1480px] overflow-hidden bg-[#070A11] md:rounded-3xl md:border md:border-white/10 md:shadow-2xl flex">
        
        {/* Background gradient */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(0,212,255,0.09),transparent_40%),linear-gradient(180deg,rgba(7,10,17,0.3),#070A11_75%)] z-0" />
        
        {/* Persistent Desktop Sidebar with Hardware-Accelerated 120fps CSS Hover Overlay */}
        <div className="group/sidebar hidden md:block relative z-30 flex-none w-[72px] h-full">
          <div className="absolute top-0 left-0 bottom-0 flex flex-col border-r border-white/10 bg-[#0A0F1C] transition-[width,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] w-[72px] group-hover/sidebar:w-64 group-hover/sidebar:shadow-[20px_0_50px_rgba(0,0,0,0.85)] group-hover/sidebar:border-r-white/20 h-full overflow-hidden will-change-[width]">
            
            {/* Sidebar Header */}
            <div className="flex items-center border-b border-white/10 px-4 h-[64px] flex-none overflow-hidden">
              <div className="flex items-center gap-3 min-w-max">
                <VeloraVideoLogo size="sm" glow={false} />
                <span className="text-[15px] font-extrabold tracking-[0.2em] text-white bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-all duration-150 translate-x-[-6px] group-hover/sidebar:translate-x-0">
                  VELORA
                </span>
              </div>
            </div>

            {/* Navigation Items */}
            <nav className="p-2.5 pt-5 flex-1 overflow-y-auto no-scrollbar flex flex-col gap-1.5">
              {navItems.map(({ key, label, icon: Icon }) => {
                const isActive = active === key || (key === "research" && active === "chat");
                return (
                  <button
                    key={key}
                    onClick={() => onNavigate(key)}
                    className={cn(
                      "flex items-center h-12 w-full rounded-2xl transition-all relative px-3 gap-3.5 min-w-max text-left",
                      isActive 
                        ? "bg-white/10 text-[#00D4FF]" 
                        : "text-white/70 hover:bg-white/5 hover:text-white"
                    )}
                  >
                    <div className="h-6 w-6 flex items-center justify-center shrink-0">
                      <Icon size={21} strokeWidth={isActive ? 2.3 : 2} />
                    </div>
                    <span className="text-[15px] font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-all duration-150 translate-x-[-6px] group-hover/sidebar:translate-x-0 pointer-events-none group-hover/sidebar:pointer-events-auto">
                      {label}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Sidebar Footer */}
            <div className="p-2.5 border-t border-white/10 bg-[#0A0F1C]/80 flex flex-col gap-1.5 flex-none">
              {/* Walkthrough */}
              <button
                onClick={() => setOnboardingOpen(true)}
                className="flex items-center h-11 w-full rounded-xl transition-all border border-cyan-500/10 bg-cyan-500/[0.02] text-cyan-400/80 hover:text-cyan-400 hover:bg-cyan-500/10 px-3 gap-3.5 min-w-max text-left"
              >
                <div className="h-5 w-5 flex items-center justify-center shrink-0">
                  <HelpCircle size={18} strokeWidth={2} />
                </div>
                <span className="text-[13.5px] font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-all duration-150 translate-x-[-6px] group-hover/sidebar:translate-x-0 pointer-events-none group-hover/sidebar:pointer-events-auto">
                  App Walkthrough
                </span>
              </button>

              {/* Logout */}
              <button
                onClick={() => void handleLogout()}
                disabled={isLoggingOut}
                className="flex items-center h-11 w-full rounded-xl transition-all border border-red-500/10 bg-red-500/[0.02] text-red-400/80 hover:text-red-400 hover:bg-red-500/10 px-3 gap-3.5 min-w-max text-left disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <div className="h-5 w-5 flex items-center justify-center shrink-0">
                  <LogOut size={18} strokeWidth={2} />
                </div>
                <span className="text-[13.5px] font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-all duration-150 translate-x-[-6px] group-hover/sidebar:translate-x-0 pointer-events-none group-hover/sidebar:pointer-events-auto">
                  {isLoggingOut ? "Logging out..." : "Log Out"}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Content Pane */}
        <div className="relative z-10 flex h-dvh flex-1 flex-col overflow-hidden">
          <TopBar 
            onDashboard={onDashboard} 
            onMenuClick={() => setDrawerOpen(true)} 
            onSearchClick={() => setSearchOpen(true)}
            onWatchlistClick={() => setWatchlistOpen(true)}
          />

          {isGuest && (
            <div
              data-testid="guest-mode-banner"
              className="md:hidden flex-none border-b border-amber-400/20 bg-amber-400/10 px-3 py-1.5 text-[11px] leading-snug text-amber-100/90"
            >
              <p>
                You&apos;re exploring Velora as a guest. Portfolio &amp; chat use a sample demo portfolio.{" "}
                <button
                  type="button"
                  onClick={() => onGuestSignUp?.()}
                  data-testid="guest-banner-signup"
                  className="font-semibold text-vel-teal underline underline-offset-2 hover:text-white"
                >
                  Sign up to save your own data
                </button>
                .
              </p>
            </div>
          )}

          {/* Main scrollable area (clears fixed mobile bottom nav) */}
          {(() => {
            const isChatActive = active === "chat" || active === "research";
            return (
              <main
                className={cn(
                  "flex-1 z-10 min-w-0",
                  isChatActive
                    ? "overflow-hidden flex flex-col p-0 pb-[calc(76px+env(safe-area-inset-bottom))] md:pb-0 md:px-8 md:pt-4"
                    : "overflow-y-auto overscroll-y-contain px-4 pb-24 pt-2 md:px-8 md:pb-12 md:pt-6 app-scroll"
                )}
              >
                <div className={cn("mx-auto max-w-5xl w-full min-w-0", isChatActive && "h-full flex flex-col")}>
                  {children}
                </div>
              </main>
            );
          })()}

          <div className="md:hidden">
            <BottomNav active={active} onNavigate={onNavigate} />
          </div>
        </div>

        <SidebarDrawer 
          active={active}
          onNavigate={onNavigate}
          isOpen={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onOpenTour={() => setOnboardingOpen(true)}
          onLogout={handleLogout}
          isLoggingOut={isLoggingOut}
        />

        <OnboardingModal
          isOpen={onboardingOpen}
          onClose={() => setOnboardingOpen(false)}
          onNavigate={onNavigate}
        />

        <GlobalSearchModal
          isOpen={searchOpen}
          onClose={() => setSearchOpen(false)}
          onSelect={(symbol) => {
            setSearchOpen(false);
            if (onViewStock) {
              onViewStock(symbol);
            } else if (onStartChat) {
              onStartChat(`Give me an analysis on ${symbol}`);
            }
          }}
        />

        <WatchlistDrawer
          isOpen={watchlistOpen}
          onClose={() => setWatchlistOpen(false)}
          isGuest={isGuest}
          onGuestSignUp={onGuestSignUp}
          onSelect={(symbol) => {
            if (onViewStock) onViewStock(symbol);
          }}
        />
      </section>
    </div>
  );
}
