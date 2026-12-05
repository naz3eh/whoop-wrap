import { APP_NAME, DISCLAIMER } from "@/config/brand";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <h1 className="font-display text-6xl text-lime">{APP_NAME}</h1>
      <p className="max-w-md text-base">{DISCLAIMER}</p>
    </main>
  );
}
