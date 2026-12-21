import * as React from "react";
import { cn } from "@/lib/utils";

/** Shared radio (#845): native semantics, shared focus/disabled styling. */
const Radio = React.forwardRef<
  HTMLInputElement,
  Omit<React.ComponentProps<"input">, "type">
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    type="radio"
    data-slot="radio"
    className={cn(
      "size-4 shrink-0 accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Radio.displayName = "Radio";

export { Radio };
