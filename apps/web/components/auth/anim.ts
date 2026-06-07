import type { Variants } from "framer-motion";

// Shared entrance choreography for the auth forms. A container staggers its
// children; each item fades + slides up with an Apple-style ease.
export const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.08 } },
};

export const item: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};

// Error nudge — a quick horizontal shake on appearance.
export const errorReveal = {
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] },
  transition: { duration: 0.4 },
};
