"use client";
import { ArrowLeft, Camera, Home, Image as ImageIcon, User, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useChromeStore } from "@/features/telegram/chrome-store";
import { useBackHandler } from "@/features/telegram/chrome-hooks";
import { useTelegram } from "@/features/telegram/TelegramProvider";
import { useAuthErrorStore } from "@/services/http";
import { cn } from "@/lib/utils";
import { Button, IconButton } from "./ui/Button";
import { PixelIcon } from "./ui/Pixel";
import { Toaster } from "./ui/Toast";

const TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/create", label: "Create", icon: Camera },
  { href: "/group", label: "Group", icon: Users },
  { href: "/gallery", label: "Gallery", icon: ImageIcon },
  { href: "/profile", label: "Profile", icon: User },
] as const;

const TITLES: Record<string, string> = {
  "/create": "New photo strip",
  "/group": "Group booth",
  "/gallery": "My gallery",
  "/profile": "Profile",
};

const isRoot = (p: string) => p === "/" || TABS.some((t) => t.href === p);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { mode } = useTelegram();
  const main = useChromeStore((s) => s.main);
  const back = useChromeStore((s) => s.backStack.at(-1));
  const immersive = useChromeStore((s) => s.immersive);
  const authError = useAuthErrorStore((s) => s.error);

  useBackHandler(
    isRoot(pathname)
      ? null
      : pathname.startsWith("/group/") || pathname.startsWith("/join/")
        ? () => router.push("/group")
        : () => (window.history.length > 1 ? router.back() : router.push("/")),
  );

  if (mode === "none") return <OpenInTelegram />;

  const showNav = !immersive && (isRoot(pathname) || pathname === "/group");
  const title = pathname.startsWith("/join") || pathname.startsWith("/group/") ? "Group booth" : (TITLES[pathname] ?? "");
  const inApp = mode !== "telegram";

  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-col overflow-hidden bg-paper sm:border-x-2 sm:border-line" style={{ height: "var(--tg-viewport-stable-height, 100dvh)" }}>
      <header
        className="flex shrink-0 items-center gap-2 px-4 pb-2"
        style={{ paddingTop: "calc(var(--sat) + var(--csat) + 10px)" }}
      >
        {inApp && back ? (
          <IconButton label="Back" onClick={back.fn} className="h-11 w-11" data-testid="back-button"><ArrowLeft className="h-5 w-5" /></IconButton>
        ) : null}
        {pathname === "/" ? (
          <Link href="/" className="flex items-center gap-2" aria-label="Flushii home">
            <PixelIcon name="camera" size={30} />
            <span className="font-display text-2xl font-bold tracking-tight">Flushii</span>
          </Link>
        ) : (
          <h1 className="font-display text-xl font-semibold">{title}</h1>
        )}
        {mode === "mock" && <MockBadge />}
      </header>

      {authError && (
        <div role="alert" data-testid="auth-error" className="mx-4 mb-2 rounded-2xl border-2 border-ink bg-[#ffd6d6] px-4 py-3 text-sm font-semibold">
          {authError.code === "INIT_DATA_EXPIRED"
            ? "Your Telegram session expired. Close and reopen Flushii from the chat to continue."
            : "We couldn't verify your Telegram session. Reopen Flushii from Telegram."}
        </div>
      )}

      <main id="main" className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-4">{children}</main>

      {mode !== "telegram" && main && (
        <div className="shrink-0 border-t-2 border-line bg-paper px-4 pb-3 pt-3" data-testid="main-action-bar">
          <Button size="lg" block onClick={main.onClick} disabled={main.disabled} loading={main.loading} data-testid="main-action">
            {main.text}
          </Button>
        </div>
      )}

      {showNav && (
        <nav aria-label="Main" className="shrink-0 border-t-2 border-ink bg-card" style={{ paddingBottom: "var(--sab)" }}>
          <ul className="grid grid-cols-5">
            {TABS.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    data-testid={`nav-${label.toLowerCase()}`}
                    className="flex h-[58px] flex-col items-center justify-center gap-0.5"
                  >
                    <span className={cn("flex h-8 w-12 items-center justify-center rounded-full transition-colors", active ? "bg-pink text-plum" : "text-muted")}>
                      <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.6 : 2.1} />
                    </span>
                    <span className={cn("font-pixel text-[11px] leading-none", active ? "text-ink" : "text-muted")}>{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      <Toaster />
    </div>
  );
}

function MockBadge() {
  const { user, setMockUser } = useTelegram();
  return (
    <label className="ml-auto flex items-center gap-1 rounded-full border-2 border-dashed border-line px-2 py-1 font-pixel text-[11px] text-muted" title="Development mock of the Telegram identity">
      <span aria-hidden>mock:</span>
      <select
        aria-label="Mock Telegram user"
        data-testid="mock-user-select"
        className="bg-transparent font-pixel text-[11px] text-ink outline-none"
        value={Object.entries({ alice: 1001, bob: 1002, charlie: 1003, david: 1004, mia: 1000 }).find(([, id]) => id === user?.id)?.[0] ?? "mia"}
        onChange={(e) => setMockUser(e.target.value)}
      >
        {["mia", "alice", "bob", "charlie", "david"].map((k) => <option key={k} value={k}>{k}</option>)}
      </select>
    </label>
  );
}

function OpenInTelegram() {
  const bot = process.env.NEXT_PUBLIC_TG_BOT_USERNAME;
  return (
    <div className="mx-auto flex h-dvh max-w-[480px] flex-col items-center justify-center gap-4 px-8 text-center" data-testid="open-in-telegram">
      <PixelIcon name="camera" size={72} className="anim-bob" />
      <h1 className="font-display text-3xl font-bold">Open Flushii in Telegram</h1>
      <p className="text-muted">Flushii is a Telegram Mini App. Launch it from the bot so we can safely recognise you.</p>
      {bot && <a className="chunky rounded-2xl bg-pink px-6 py-4 font-display font-semibold" href={`https://t.me/${bot}`}>Open @{bot}</a>}
    </div>
  );
}
