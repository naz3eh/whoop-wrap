import type { Metadata } from "next";
import { DemoClient } from "./DemoClient";

export const metadata: Metadata = {
  title: "Demo",
  description: "A synthetic year, built the same way as a real one.",
};

export default function DemoPage() {
  return <DemoClient />;
}
