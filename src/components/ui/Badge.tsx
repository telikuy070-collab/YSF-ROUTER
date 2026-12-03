"use client";

import { forwardRef, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "primary" | "success" | "warning" | "danger" | "outline";
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = "default", children, ...props }, ref) => {
    const variants: Record<string, string> = {
      default: "bg-muted/20 text-muted-foreground",
      primary: "bg-brand/15 text-brand",
      success: "bg-green-500/15 text-green-600 dark:text-green-400",
      warning: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400",
      danger: "bg-red-500/15 text-red-600 dark:text-red-400",
      outline: "border border-border bg-transparent",
    };
    return (
      <span
        ref={ref}
        className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium", variants[variant], className)}
        {...props}
      >
        {children}
      </span>
    );
  }
);
Badge.displayName = "Badge";