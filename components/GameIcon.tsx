import { Club, Crown, Diamond, Heart, Spade } from "lucide-react";
import clsx from "clsx";

const icons = {
  spade: Spade,
  heart: Heart,
  diamond: Diamond,
  club: Club,
  crown: Crown,
} as const;

export type GameIconKey = keyof typeof icons;

export function GameIcon({ icon, className }: { icon: string; className?: string }) {
  const Component = icons[icon as GameIconKey] ?? Spade;
  return <Component className={clsx("h-6 w-6", className)} aria-hidden="true" />;
}
