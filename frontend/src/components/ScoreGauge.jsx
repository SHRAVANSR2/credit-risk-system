import React, { useState, useEffect, useRef } from "react";

/**
 * Shared animated ScoreGauge component.
 * Used by both ResultCard and ApplicationDetail.
 *
 * Props:
 *   score    — numeric score (0–maxScore)
 *   maxScore — defaults to 10
 *   size     — "sm" (140px) | "md" (150px, default)
 */
export default function ScoreGauge({ score, maxScore = 10, size = "md" }) {
  const [displayed, setDisplayed] = useState(0);
  const animRef = useRef(null);

  useEffect(() => {
    const duration = 1200;
    const start    = performance.now();
    const animate  = (now) => {
      const pct   = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - pct, 3); // ease-out cubic
      setDisplayed(score * eased);
      if (pct < 1) animRef.current = requestAnimationFrame(animate);
    };
    animRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animRef.current);
  }, [score]);

  const pct    = Math.min(Math.max(displayed / maxScore, 0), 1);
  const target = Math.min(Math.max(score    / maxScore, 0), 1);
  const color  = target > 0.8 ? "#10b981" : target >= 0.3 ? "#f59e0b" : "#ef4444";

  const dim    = size === "sm" ? 140 : 150;
  const cx     = dim / 2;
  const radius = size === "sm" ? 56 : 56;
  const circ   = 2 * Math.PI * radius;
  const dash   = circ * 0.75;
  const offset = dash * (1 - pct);

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={dim} height={dim} className="-rotate-[135deg]">
        <circle cx={cx} cy={cx} r={radius} fill="none" stroke="#1e293b"
          strokeWidth="10" strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" />
        <circle cx={cx} cy={cx} r={radius} fill="none" stroke={color}
          strokeWidth="10" strokeDasharray={`${dash} ${circ}`}
          strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.16,1,0.3,1)" }} />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-3xl font-bold" style={{ color }}>
          {displayed.toFixed(2)}
        </span>
        <span className="text-zinc-400 text-xs mt-0.5">/ {maxScore}</span>
      </div>
    </div>
  );
}