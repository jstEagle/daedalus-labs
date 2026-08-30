import * as React from "react";
import { cn } from "@/lib/utils";

type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "border-[var(--vc-border)] bg-[var(--vc-inset)] text-[var(--vc-muted)]",
  success: "border-[#34d399]/35 bg-[#34d399]/12 text-[var(--vc-success)]",
  warning: "border-[#f0b429]/35 bg-[#f0b429]/12 text-[var(--vc-warning)]",
  danger: "border-[#fb7185]/35 bg-[#fb7185]/12 text-[var(--vc-danger)]",
  info: "border-[#60a5fa]/35 bg-[#60a5fa]/12 text-[var(--vc-info)]",
};

export function Badge({
  className,
  tone = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[4px] border px-2 py-1 text-[11px] font-bold uppercase tracking-[0.08em]",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
