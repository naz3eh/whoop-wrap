"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonState = "idle" | "busy" | "done";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
  state?: ButtonState;
  icon?: ReactNode;
  busyLabel?: string;
  doneLabel?: string;
};

const VARIANTS = {
  primary: "bg-lime text-ink hover:bg-[#d4f85c] active:bg-[#b3dd2c]",
  secondary: "bg-[#262626] text-cream hover:bg-[#333] active:bg-[#1c1c1c]",
  ghost: "bg-transparent text-cream underline-offset-4 hover:underline",
};

/** A button with pressed, busy and done states. Tap targets are at least 44 by 44 px. */
export function Button({ variant = "secondary", state = "idle", icon, busyLabel, doneLabel, children, className = "", disabled, ...rest }: Props) {
  const label = state === "busy" && busyLabel ? busyLabel : state === "done" && doneLabel ? doneLabel : children;
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || state === "busy"}
      aria-busy={state === "busy"}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-4 text-base font-bold transition-[transform,background-color] duration-150 active:scale-[0.97] disabled:cursor-progress disabled:opacity-70 motion-reduce:transition-none motion-reduce:active:scale-100 ${VARIANTS[variant]} ${className}`}
    >
      {state === "busy" ? <span className="spinner" aria-hidden /> : icon}
      <span>{label}</span>
    </button>
  );
}
