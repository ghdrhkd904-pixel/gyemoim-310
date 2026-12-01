import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/format";

const button = cva(
  "inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap select-none transition-[background-color,transform,opacity] active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none",
  {
    variants: {
      variant: {
        primary: "bg-brand text-white hover:bg-brand-strong",
        soft: "bg-brand-soft text-brand hover:bg-[#d6e9ff]",
        secondary: "bg-fill text-ink-2 hover:bg-fill-2",
        ghost: "bg-transparent text-ink-2 hover:bg-fill",
        danger: "bg-out-soft text-out hover:bg-[#ffdede]",
      },
      size: {
        xl: "h-14 px-5 text-[17px] rounded-btn",
        lg: "h-12 px-4 text-[16px] rounded-btn",
        md: "h-11 px-4 text-[15px] rounded-[12px]",
        // 보이는 크기는 38px, 손가락 닿는 영역은 위아래로 넓혀 46px
        sm: "relative h-[38px] px-3 text-[14px] rounded-[10px] after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
        icon: "h-11 w-11 rounded-full",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "lg" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button>;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, block, ...p }, ref) => (
  <button ref={ref} className={cn(button({ variant, size, block }), className)} {...p} />
));
Button.displayName = "Button";
