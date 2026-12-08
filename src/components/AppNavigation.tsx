"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "@/components/ui/Icon";
import { BrandMark } from "@/components/BrandMark";

const tabs: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Лиды", icon: "inbox" },
  { href: "/telegram", label: "Telegram", icon: "send" },
  { href: "/sources", label: "Источники", icon: "database" },
  { href: "/settings", label: "Настройки", icon: "settings" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppNavigation() {
  const pathname = usePathname();

  return (
    <>
      <header className="safe-top sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 md:h-16 md:px-6">
          <Link href="/" className="flex items-center gap-3">
            <BrandMark size={36} />
            <span className="flex flex-col leading-none">
              <span className="text-sm font-semibold tracking-tight">YSF Router</span>
              <span className="mt-1 text-[11px] text-muted-foreground">Центр спроса</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Основная навигация">
            {tabs.map((tab) => {
              const active = isActive(pathname, tab.href);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-brand/10 text-foreground"
                      : "text-muted-foreground hover:bg-muted/10 hover:text-foreground"
                  )}
                >
                  <Icon name={tab.icon} size={18} />
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 safe-bottom"
        aria-label="Основная навигация"
      >
        <div className="mx-auto flex max-w-md items-stretch justify-around px-2 py-1.5">
          {tabs.map((tab) => {
            const active = isActive(pathname, tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-medium transition-colors",
                  active ? "text-brand" : "text-muted-foreground"
                )}
              >
                <Icon name={tab.icon} size={21} strokeWidth={active ? 2.4 : 2} />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}