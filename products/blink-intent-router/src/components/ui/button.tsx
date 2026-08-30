import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-[8px] border px-4 py-2 text-sm font-semibold tracking-normal transition-[background,border-color,color,transform,box-shadow] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c6cff] disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        primary:
          "border-transparent bg-gradient-to-b from-[#8b7bff] to-[#6d5bf6] text-[#0a0a12] shadow-[0_0_0_1px_rgba(124,108,255,0.5),0_10px_28px_-12px_rgba(124,108,255,0.9)] hover:from-[#9b8cff] hover:to-[#7c6cff]",
        secondary:
          "border-white/12 bg-white/[0.04] text-[#edeef7] hover:border-[#7c6cff]/40 hover:bg-[#7c6cff]/10 hover:text-white",
        ghost: "border-transparent bg-transparent text-[#9a9eb4] hover:bg-white/[0.06] hover:text-white",
        danger:
          "border-transparent bg-gradient-to-b from-[#ff6b5e] to-[#e23b2e] text-white hover:from-[#ff7d71] hover:to-[#f04a3c]",
      },
      size: {
        sm: "min-h-8 px-3 text-xs",
        md: "min-h-10 px-4 text-sm",
        lg: "min-h-12 px-5 text-base",
        icon: "h-10 w-10 px-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
