import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME, DISCLAIMER } from "@/config/brand";

export const metadata: Metadata = { title: "Privacy", description: `How ${APP_NAME} handles your WHOOP data.` };

const SUPPORT = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "";

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 py-12 text-base leading-relaxed text-bone">
      <Link href="/" className="inline-flex min-h-11 items-center text-bone/80 underline underline-offset-4">
        Back to {APP_NAME}
      </Link>
      <h1 className="font-display text-5xl leading-none text-accent">privacy</h1>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold">What is read</h2>
        <p>
          When you sign in with WHOOP, you give this site permission to read six things through the official WHOOP API: recovery, cycles (day strain), sleep,
          workouts, your basic profile and your body measurement. The permissions asked for are <code>read:recovery</code>, <code>read:cycles</code>,{" "}
          <code>read:sleep</code>, <code>read:workout</code>, <code>read:profile</code> and <code>read:body_measurement</code>, and nothing else. From the profile
          only your first name is kept; the email address and last name that come with it are dropped as soon as the response is read.
        </p>
        <p>
          The body measurement is your height, your weight and the max heart rate WHOOP calculated for you. The max heart rate is used to show how close your
          hardest efforts came to it. Your weight and height never appear on a shareable card or image. A private view of them in your own browser tab is off
          by default.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold">How it is used</h2>
        <p>
          The data is used only to build your cards while you have the site open. Your browser asks the site for one page of records at a time, the site passes
          each request to WHOOP and hands the page straight back, and your browser turns the year into a small set of totals and averages. The raw records are
          then let go. The cards are drawn from those totals when you view them and are not kept.
        </p>
        <p>The server stores nothing. There is no database and there are no logs of your WHOOP data. Server logs record only which kind of request ran and its status code.</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold">What stays in your browser</h2>
        <p>
          Your WHOOP access token sits in an encrypted, httpOnly cookie that scripts on the page cannot read. It expires when the token does, at most about an
          hour after you sign in. The computed totals sit in your browser&apos;s session storage until you close the tab.
        </p>
        <p>Disconnect revokes this site&apos;s access at WHOOP and clears both the cookie and the session storage.</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold">What does not happen</h2>
        <ul className="list-disc pl-5">
          <li>No analytics or tracking scripts run on any page of this site.</li>
          <li>No WHOOP data is sent to any language model or other AI system. All card text comes from fixed templates.</li>
          <li>Your data is not sold, licensed, shared with anyone or shown to other people. There are no public share links; you decide what to share.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold">Contact</h2>
        <p>{SUPPORT ? <>Questions or problems: <a className="underline underline-offset-2" href={`mailto:${SUPPORT}`}>{SUPPORT}</a>.</> : "A support contact has not been set for this copy of the site."}</p>
      </section>

      <p className="text-sm text-bone/75">{DISCLAIMER}</p>
    </main>
  );
}
