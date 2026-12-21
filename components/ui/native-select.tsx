import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Shared native <select> (#845).
 *
 * Keeps native select semantics (form submission, keyboard, label
 * association via id/htmlFor, change events) while sharing the focus,
 * disabled, and invalid styling of Input/SelectTrigger. Use the Radix
 * Select in components/ui/select.tsx for rich/custom dropdowns; use this
 * for plain form/filter selects.
 */
const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.ComponentProps<"select">
>(({ className, style, children, ...props }, ref) => (
  <select
    ref={ref}
    data-slot="native-select"
    className={cn(
      "h-9 appearance-none rounded-md border border-input bg-transparent bg-[length:1rem] bg-[position:right_0.5rem_center] bg-no-repeat px-3 pr-8 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:bg-input/30",
      className
    )}
    style={{
      backgroundImage:
        "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      ...style,
    }}
    {...props}
  >
    {children}
  </select>
));
NativeSelect.displayName = "NativeSelect";

export { NativeSelect };
