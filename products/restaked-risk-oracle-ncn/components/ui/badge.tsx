import * as React from "react";
import { cn } from "@/lib/utils";

type BadgeTone = "default" | "success" | "warning" | "danger" | "info";

const tones: Record<BadgeTone, string> = {
  default: "border-[#1b2b2d] bg-[#0d1719] text-[#8aa3a1]",
  success: "border-[#0E9F6E]/20 bg-[#0E9F6E]/10 text-[#34d399]",
  warning: "border-[#D97706]/25 bg-[#F59E0B]/12 text-[#fcd34d]",
  danger: "border-[#DC2626]/20 bg-[#DC2626]/10 text-[#fca5a5]",
  info: "border-[#0284C7]/20 bg-[#0284C7]/10 text-[#7dd3fc]",
};

export function Badge({
  className,
  tone = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[4px] border px-2.5 py-1 text-xs font-bold uppercase tracking-[0px]",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
