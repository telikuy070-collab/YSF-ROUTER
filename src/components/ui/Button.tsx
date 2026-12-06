"use client";

import { forwardRef, ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "destructive";
  size?: "sm" | "md" | "lg" | "icon";
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", disabled, children, ...props }, ref) => {
    const base = "inline-flex items-center justify-center font-medium rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none touch-manipulation";
    const variants: Record<string, string> = {
      primary: "bg-brand text-brand-fg hover:bg-brand/90",
      secondary: "bg-card text-foreground border border-border hover:bg-muted/50",
      ghost: "hover:bg-muted/50",
      danger: "bg-red-500 text-white hover:bg-red-600",
      destructive: "bg-destructive text-destructive-fg hover:bg-destructive/90",
    };
    const sizes: Record<string, string> = {
      sm: "h-10 px-3 text-sm min-h-[44px]",
      md: "h-12 px-4 text-sm min-h-[44px]",
      lg: "h-14 px-6 text-base min-h-[44px]",
      icon: "h-12 w-12 min-h-[44px] min-w-[44px]",
    };
    return (
      <button
        ref={ref}
        className={cn(base, variants[variant], sizes[size], className)}
        disabled={disabled}
        {...props}
      >
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";