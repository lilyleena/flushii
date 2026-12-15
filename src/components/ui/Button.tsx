"use client";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";
import { haptic } from "@/features/telegram/haptics";
import { Loader2 } from "lucide-react";

export const buttonStyles = cva(
  "chunky relative inline-flex select-none items-center justify-center gap-2 rounded-2xl font-display font-semibold leading-none transition-transform duration-100 active:translate-y-[3px] active:shadow-[0_1px_0_0_var(--ink)] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-lavender",
  {
    variants: {
      variant: {
        primary: "bg-pink text-plum hover:brightness-105",
        secondary: "bg-card text-ink hover:bg-soft-pink",
        lavender: "bg-lavender text-plum hover:brightness-105",
        blue: "bg-baby-blue text-plum hover:brightness-105",
        ghost: "border-transparent bg-transparent text-ink shadow-none active:translate-y-0 active:shadow-none hover:bg-tint",
        danger: "bg-[#ff8a8a] text-plum hover:brightness-105",
      },
      size: {
        sm: "h-10 px-4 text-sm",
        md: "h-12 px-5 text-base",
        lg: "h-14 px-6 text-lg",
        icon: "h-12 w-12",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonStyles> {
  loading?: boolean;
  quiet?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { className, variant, size, block, loading, quiet, disabled, children, onClick, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(buttonStyles({ variant, size, block }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={(e) => {
        if (!quiet) haptic.impact("light");
        onClick?.(e);
      }}
      {...rest}
    >
      {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

export const IconButton = forwardRef<HTMLButtonElement, Props & { label: string }>(function IconButton(
  { label, className, variant = "secondary", ...rest },
  ref,
) {
  return <Button ref={ref} aria-label={label} title={label} variant={variant} size="icon" className={cn("rounded-full", className)} {...rest} />;
});
