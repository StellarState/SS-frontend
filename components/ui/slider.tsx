import * as React from "react";
import { cn } from "@/lib/utils";

/** Shared range slider (#845): native semantics, shared focus styling. */
const Slider = React.forwardRef<
  HTMLInputElement,
  Omit<React.ComponentProps<"input">, "type">
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    type="range"
    data-slot="slider"
    className={cn(
      "w-full accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Slider.displayName = "Slider";

export { Slider };
