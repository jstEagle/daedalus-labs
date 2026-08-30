import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[4px] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#35D0BA] disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        primary: "bg-[#35D0BA] text-[#062b2d] hover:bg-[#67e3d2]",
        sentinel: "bg-[#11525c] text-white hover:bg-[#1c6e74]",
        outline:
          "border border-[#1b2b2d] bg-[#0d1719] text-[#e6f1ef] hover:border-[#35D0BA] hover:bg-[#0f2a29]",
        ghost: "text-[#8aa3a1] hover:bg-[#0f2a29] hover:text-[#e6f1ef]",
        danger: "bg-[#DC2626] text-white hover:bg-[#b91c1c]",
      },
      size: {
        sm: "h-8 px-3",
        md: "h-10 px-4",
        lg: "h-12 px-5 text-[15px]",
        icon: "size-10",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export function Button({
  className,
  variant,
  size,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
