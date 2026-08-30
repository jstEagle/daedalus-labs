import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-[8px] border text-sm font-semibold transition-[background,border-color,color,box-shadow] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        primary:
          "border-transparent bg-gradient-to-b from-[#3ee0a4] to-[#15a06c] text-[#06140e] shadow-[0_0_0_1px_rgba(52,211,153,0.4),0_10px_28px_-14px_rgba(52,211,153,0.9)] hover:from-[#50e7b0] hover:to-[#1eb178] focus-visible:outline-[var(--vc-green)]",
        secondary:
          "border-[var(--vc-border)] bg-[var(--vc-surface)] text-[var(--vc-text)] hover:border-[var(--vc-green)]/40 hover:bg-[var(--vc-inset)]",
        ghost: "border-transparent bg-transparent text-[var(--vc-muted)] hover:bg-white/[0.06] hover:text-[var(--vc-text)]",
        danger: "border-transparent bg-[var(--vc-danger)] text-[#3a0a12] hover:bg-[#ff8da0]",
      },
      size: {
        sm: "h-9 px-3",
        md: "h-11 px-4",
        lg: "h-12 px-5",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button className={cn(buttonVariants({ variant, size }), className)} ref={ref} {...props} />
  ),
);

Button.displayName = "Button";
