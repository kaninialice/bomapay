"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, House, Plus, User, Users } from "lucide-react";
import { useWallet } from "./WalletProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, authLoading } = useWallet();

  const isAuthScreen =
    pathname.startsWith("/login") || pathname.startsWith("/register");
  const isStickyCtaScreen =
    pathname.startsWith("/create") ||
    pathname.startsWith("/pot/") ||
    pathname.startsWith("/goal/");
  const isGuestWelcome = pathname === "/" && !authLoading && !user;

  const hideTabBar = isAuthScreen || isStickyCtaScreen || isGuestWelcome;

  const tabClass = (active: boolean) =>
    `flex flex-col items-center justify-center gap-[4px] w-[54px] min-h-[48px] transition-colors duration-150 ${
      active
        ? "text-[#F2A05E]"
        : "text-white/55 hover:text-white/85"
    }`;

  return (
    <div className="min-h-[100dvh] w-full flex justify-center">
      <div
        className={`w-full max-w-[430px] min-h-[100dvh] flex flex-col relative sm:border-x sm:border-[#E1DACE] ${
          isGuestWelcome ? "bg-[#0E3B2A]" : "bg-[#F6F3ED]"
        }`}
      >
        <main className="flex-1 flex flex-col">{children}</main>

        {/* Floating Dark Pill Tab Bar */}
        {!hideTabBar && (
          <nav
            aria-label="Primary navigation"
            style={{
              bottom: "calc(20px + env(safe-area-inset-bottom, 0px))",
            }}
            className="fixed left-1/2 -translate-x-1/2 w-[calc(100%-40px)] max-w-[390px] h-[68px] rounded-[34px] bg-[#101A14] boma-tabbar-shadow z-30 flex items-center justify-around px-[8px]"
          >
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={tabClass(pathname === "/")}
            >
              <House className="w-[22px] h-[22px]" aria-hidden="true" />
              <span className="font-display font-medium text-[10px] leading-none">
                Home
              </span>
            </Link>

            <Link
              href="/family"
              aria-current={pathname.startsWith("/family") ? "page" : undefined}
              className={tabClass(pathname.startsWith("/family"))}
            >
              <Users className="w-[22px] h-[22px]" aria-hidden="true" />
              <span className="font-display font-medium text-[10px] leading-none">
                Boma
              </span>
            </Link>

            <Link
              href="/create"
              aria-label="New goal"
              className="w-[50px] h-[50px] rounded-full bg-[#F2A05E] hover:bg-[#EC914B] active:scale-[0.96] text-[#141714] flex items-center justify-center transition-all duration-150 shrink-0"
            >
              <Plus className="w-[24px] h-[24px] stroke-[2.25]" aria-hidden="true" />
            </Link>

            <Link
              href="/activity"
              aria-current={
                pathname.startsWith("/activity") ? "page" : undefined
              }
              className={tabClass(pathname.startsWith("/activity"))}
            >
              <Activity className="w-[22px] h-[22px]" aria-hidden="true" />
              <span className="font-display font-medium text-[10px] leading-none">
                Ledger
              </span>
            </Link>

            <Link
              href={user ? "/profile" : "/login"}
              aria-current={
                pathname.startsWith("/profile") ? "page" : undefined
              }
              className={tabClass(pathname.startsWith("/profile"))}
            >
              <User className="w-[22px] h-[22px]" aria-hidden="true" />
              <span className="font-display font-medium text-[10px] leading-none">
                Profile
              </span>
            </Link>
          </nav>
        )}
      </div>
    </div>
  );
}
