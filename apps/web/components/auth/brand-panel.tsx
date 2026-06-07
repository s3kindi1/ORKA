"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Boxes, Wallet, Megaphone, Sparkles, Zap } from "lucide-react";

// Rotating value props shown beneath the headline.
const ROTATING = [
  "Plan campaigns end to end.",
  "Track every riyal in real time.",
  "See every space and team.",
  "Decide faster with AI.",
];

const FEATURES = [
  { icon: Boxes, label: "Spaces & teams" },
  { icon: Wallet, label: "Hierarchical budgets" },
  { icon: Megaphone, label: "Campaign approvals" },
  { icon: Sparkles, label: "AI summaries" },
];

// Crisp, minimalist decorative shapes (no gradients) that gently drift.
const SHAPES = [
  { kind: "ring", size: 220, top: "6%", left: "10%", dur: 9, delay: 0 },
  { kind: "ring", size: 120, top: "64%", left: "6%", dur: 11, delay: 0.6 },
  { kind: "dot", size: 14, top: "26%", left: "74%", dur: 7, delay: 0.2, tint: "bg-blue-300" },
  { kind: "dot", size: 10, top: "78%", left: "66%", dur: 8, delay: 1, tint: "bg-emerald-300" },
  { kind: "dot", size: 8, top: "44%", left: "20%", dur: 6, delay: 0.4, tint: "bg-amber-300" },
  { kind: "diamond", size: 64, top: "16%", left: "62%", dur: 10, delay: 0.3 },
  { kind: "diamond", size: 40, top: "70%", left: "82%", dur: 12, delay: 0.8 },
] as const;

export function BrandPanel() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setI((p) => (p + 1) % ROTATING.length), 3200);
    return () => clearInterval(t);
  }, []);

  return (
    <aside className="relative hidden overflow-hidden border-r border-gray-100 bg-[#f5f5f7] px-12 py-14 lg:flex lg:flex-col lg:justify-between">
      {/* Drifting decorative shapes */}
      <div className="pointer-events-none absolute inset-0">
        {SHAPES.map((s, idx) => {
          const base = {
            position: "absolute" as const,
            top: s.top,
            left: s.left,
            width: s.size,
            height: s.size,
          };
          const float = reduce
            ? {}
            : {
                y: [0, -14, 0],
                x: [0, 6, 0],
                rotate: s.kind === "diamond" ? [45, 70, 45] : 0,
              };
          const cls =
            s.kind === "ring"
              ? "rounded-full border-2 border-gray-200/70"
              : s.kind === "diamond"
                ? "rounded-[10px] border-2 border-gray-200/80 rotate-45"
                : `rounded-full ${"tint" in s ? s.tint : "bg-gray-300"}`;
          return (
            <motion.div
              key={idx}
              style={base}
              className={cls}
              animate={float}
              transition={{ duration: s.dur, delay: s.delay, repeat: Infinity, ease: "easeInOut" }}
            />
          );
        })}
      </div>

      {/* Logo */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex items-center gap-2.5"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-900">
          <Zap size={17} className="text-white" />
        </span>
        <span className="text-lg font-semibold tracking-tight text-gray-900">ORKA</span>
      </motion.div>

      {/* Headline + rotating line */}
      <div className="relative z-10 max-w-md">
        <motion.h2
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="text-4xl font-semibold leading-tight tracking-tight text-gray-900"
        >
          Marketing intelligence,
          <br />
          unified.
        </motion.h2>
        <div className="mt-3 h-6 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.p
              key={i}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="text-base font-medium text-gray-500"
            >
              {ROTATING[i]}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>

      {/* Feature chips */}
      <motion.ul
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.1, delayChildren: 0.3 } } }}
        className="relative z-10 flex flex-wrap gap-2"
      >
        {FEATURES.map((f) => (
          <motion.li
            key={f.label}
            variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}
            className="flex items-center gap-1.5 rounded-full border border-gray-200 bg-white/70 px-3 py-1.5 text-xs font-medium text-gray-600 backdrop-blur"
          >
            <f.icon size={13} className="text-gray-400" />
            {f.label}
          </motion.li>
        ))}
      </motion.ul>
    </aside>
  );
}
