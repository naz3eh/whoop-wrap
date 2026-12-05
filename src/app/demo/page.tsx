import type { Metadata } from "next";
import { DemoText } from "./DemoText";

export const metadata: Metadata = { title: "Demo" };

export default function DemoPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-6 py-12">
      <h1 className="font-display text-4xl text-lime">demo year</h1>
      <DemoText />
    </main>
  );
}
