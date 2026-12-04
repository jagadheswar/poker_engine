"use client";

import { motion } from "framer-motion";
import clsx from "clsx";
import { Sparkles } from "lucide-react";
import type { Card } from "@/lib/engine";
import { SUIT_SYMBOL, isRed } from "@/lib/engine";

export type CardSize = "xs" | "sm" | "md" | "lg";

const sizeClasses: Record<CardSize, string> = {
  xs: "h-14 w-10 rounded-md text-sm",
  sm: "h-[4.5rem] w-[3.15rem] rounded-lg text-base",
  md: "h-24 w-[4.25rem] rounded-lg text-lg",
  lg: "h-36 w-[6.2rem] rounded-xl text-3xl",
};

export interface PlayingCardProps {
  card: Card;
  hidden?: boolean;
  size?: CardSize;
  index?: number;
  highlight?: boolean;
  clickable?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  staticCard?: boolean;
  className?: string;
  deal?: boolean;
}

export function PlayingCard({
  card,
  hidden = false,
  size = "md",
  index = 0,
  highlight = false,
  clickable = false,
  disabled = false,
  onClick,
  staticCard = false,
  className,
  deal = true,
}: PlayingCardProps) {
  const red = isRed(card);
  const symbol = SUIT_SYMBOL[card.suit];

  return (
    <motion.div
      initial={deal && !staticCard ? { opacity: 0, y: -38, rotate: -10, scale: 0.9 } : false}
      animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 24, delay: deal && !staticCard ? index * 0.055 : 0 }}
      whileHover={clickable && !disabled ? { y: -8, scale: 1.04 } : undefined}
      whileTap={clickable && !disabled ? { scale: 0.97 } : undefined}
      onClick={clickable && !disabled ? onClick : undefined}
      role={clickable ? "button" : undefined}
      tabIndex={clickable && !disabled ? 0 : undefined}
      onKeyDown={
        clickable && !disabled
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={clsx(
        "relative inline-flex shrink-0 select-none flex-col items-center justify-between border px-1.5 py-1.5 shadow-card",
        sizeClasses[size],
        hidden
          ? "card-back"
          : "border-slate-300 bg-gradient-to-b from-white to-slate-100 text-slate-900",
        !hidden && red && "text-rose-600",
        highlight && "ring-2 ring-gold-400 ring-offset-2 ring-offset-felt-900",
        clickable && !disabled && "cursor-pointer",
        disabled && "opacity-45 grayscale",
        className,
      )}
      aria-label={hidden ? "Face-down card" : card.label}
    >
      {hidden ? (
        <Sparkles className="m-auto h-5 w-5 text-white/70" aria-hidden="true" />
      ) : (
        <>
          <span className="self-start font-bold leading-none tracking-tight">
            {card.rank}
            <span className="block text-[0.8em] leading-none">{symbol}</span>
          </span>
          <span className="pointer-events-none absolute inset-0 grid place-items-center text-[1.7em] leading-none opacity-90">
            {symbol}
          </span>
          <span className="self-end rotate-180 font-bold leading-none tracking-tight">
            {card.rank}
            <span className="block text-[0.8em] leading-none">{symbol}</span>
          </span>
        </>
      )}
    </motion.div>
  );
}

export function CardRow({
  cards,
  size = "md",
  hiddenCount = 0,
  overlap = false,
  highlightIndices = [],
  onCardClick,
  clickable = false,
  staticCard = false,
}: {
  cards: readonly Card[];
  size?: CardSize;
  hiddenCount?: number;
  overlap?: boolean;
  highlightIndices?: number[];
  onCardClick?: (index: number) => void;
  clickable?: boolean;
  staticCard?: boolean;
}) {
  return (
    <div className={clsx("flex items-start", overlap && "-space-x-6 sm:-space-x-8")}>
      {cards.map((card, i) => (
        <PlayingCard
          key={`${card.label}-${i}`}
          card={card}
          size={size}
          index={i}
          hidden={i < hiddenCount}
          highlight={highlightIndices.includes(i)}
          clickable={clickable}
          staticCard={staticCard}
          onClick={() => onCardClick?.(i)}
        />
      ))}
    </div>
  );
}
