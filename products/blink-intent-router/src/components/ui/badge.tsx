import type * as React from "react";
import { cn } from "@/lib/utils";

type BadgeTone = "blue" | "mint" | "amber" | "red" | "slate";

const toneClass: Record<BadgeTone, string> = {
  blue: "border-[#7c6cff]/30 bg-[#7c6cff]/12 text-[#b9aeff]",
  mint: "border-[#22d3ee]/30 bg-[#22d3ee]/12 text-[#7eecff]",
  amber: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  red: "border-red-400/30 bg-red-400/10 text-red-200",
  slate: "border-white/12 bg-white/[0.05] text-[#9a9eb4]",
};

export function Badge({ className, tone = "slate", ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide leading-none",
        toneClass[tone],
        className,
      )}
      {...props}
    />
  );
}
