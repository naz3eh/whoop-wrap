import Link from "next/link";
import { FanStack } from "@/components/FanStack";
import { Notice } from "@/components/Notice";
import { APP_NAME, DISCLAIMER } from "@/config/brand";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-between gap-5 px-5 pt-[calc(env(safe-area-inset-top)+20px)] pb-[calc(env(safe-area-inset-bottom)+16px)] lg:max-w-6xl lg:px-10">
      <header className="flex items-center justify-between">
        <span className="text-base font-bold text-cream">{APP_NAME}</span>
        <Link href="/privacy" className="inline-flex min-h-11 items-center text-base text-cream/80 underline-offset-4 hover:underline">
          Privacy
        </Link>
      </header>

      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-16">
        <div className="flex flex-col gap-5 lg:order-1">
          <h1 className="font-display text-[clamp(2.6rem,11vw,4.25rem)] leading-[0.95] text-lime lg:text-[5.5rem]">your year of sleep, strain and recovery, in eleven cards.</h1>
          <div className="lg:hidden">
            <FanStack />
          </div>
          <div className="flex flex-col gap-3 lg:max-w-md">
            <Notice />
            <p className="text-base text-cream/85 lg:text-lg">Sign in and this tab reads your year through the WHOOP API, builds the cards, and keeps nothing.</p>
            {/* A plain-text button: no WHOOP logo or official lockup. Full navigation, since the route redirects. */}
            <a
              href="/api/auth/login"
              className="inline-flex min-h-14 items-center justify-center rounded-full bg-lime px-6 text-lg font-bold text-ink transition-transform duration-150 hover:bg-[#d4f85c] active:scale-[0.98]"
            >
              Sign in with WHOOP
            </a>
            <Link href="/demo" className="inline-flex min-h-11 items-center justify-center text-base font-bold text-cream underline underline-offset-4">
              See a demo
            </Link>
          </div>
        </div>
        <div className="hidden lg:order-2 lg:block">
          <FanStack />
        </div>
      </div>

      <footer className="text-sm leading-snug text-cream/75">
        {DISCLAIMER}{" "}
        <Link href="/privacy" className="underline underline-offset-2">
          Privacy
        </Link>
      </footer>
    </main>
  );
}
