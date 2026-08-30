import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex h-11 items-center justify-center gap-2 rounded-[14px] px-4 text-sm font-semibold transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-gradient-to-b from-[#ffce5c] to-[#f0a92a] text-[#1a1408] shadow-[0_16px_38px_-16px_rgba(244,183,64,0.95)] hover:-translate-y-0.5 hover:brightness-105",
        coral: "bg-[var(--coral)] text-[#2a0c0b] shadow-[0_16px_38px_-16px_rgba(239,111,108,0.8)] hover:-translate-y-0.5 hover:brightness-110",
        soft: "border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--teal)] hover:bg-[var(--mint)]",
        ghost: "text-[var(--ink)] hover:bg-[var(--mint)]",
        outline: "border border-[var(--line)] bg-transparent text-[var(--ink)] hover:bg-[var(--surface)]"
      },
      size: {
        sm: "h-9 rounded-[12px] px-3 text-xs",
        md: "h-11 px-4",
        lg: "h-12 px-5 text-base"
      }
    },
    defaultVariants: {
      variant: "primary",
      size: "md"
    }
  }
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />
  )
);

Button.displayName = "Button";
