"use client";

import {
  Award,
  BookOpen,
  Crown,
  Flame,
  Layers,
  Lock,
  Medal,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";

const iconRegistry: Record<
  string,
  React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>
> = {
  trophy: Trophy,
  award: Award,
  flame: Flame,
  crown: Crown,
  target: Target,
  star: Star,
  sparkles: Sparkles,
  book: BookOpen,
  layers: Layers,
  medal: Medal,
  "trending-up": TrendingUp,
  zap: Zap,
};

const tierThemes: Record<
  string,
  {
    outer: string;
    inner: string;
    rim: string;
    glow: string;
    label: string;
    pill: string;
  }
> = {
  BRONZE: {
    outer: "from-amber-700 via-orange-500 to-amber-900",
    inner: "from-amber-500 to-orange-700",
    rim: "ring-amber-300/60",
    glow: "shadow-amber-900/30",
    label: "Bronze",
    pill: "bg-amber-100 text-amber-800 border-amber-200",
  },
  SILVER: {
    outer: "from-slate-300 via-slate-100 to-slate-500",
    inner: "from-slate-400 to-slate-600",
    rim: "ring-white/80",
    glow: "shadow-slate-500/30",
    label: "Silver",
    pill: "bg-slate-100 text-slate-700 border-slate-300",
  },
  GOLD: {
    outer: "from-yellow-300 via-amber-400 to-yellow-600",
    inner: "from-amber-400 to-yellow-600",
    rim: "ring-yellow-200/80",
    glow: "shadow-amber-500/35",
    label: "Gold",
    pill: "bg-yellow-100 text-yellow-800 border-yellow-300",
  },
  PLATINUM: {
    outer: "from-cyan-300 via-indigo-400 to-violet-600",
    inner: "from-indigo-500 to-cyan-600",
    rim: "ring-cyan-200/80",
    glow: "shadow-indigo-500/40",
    label: "Platinum",
    pill: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
};

export const BADGE_ICON_OPTIONS = Object.keys(iconRegistry);

export function getTierBadgeClass(tier: string): string {
  return (tierThemes[tier] ?? tierThemes.BRONZE).pill;
}

export default function BadgeArtwork({
  tier,
  iconKey,
  locked = false,
  size = "md",
}: {
  tier: string;
  iconKey: string;
  locked?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const theme = tierThemes[tier] ?? tierThemes.BRONZE;
  const Icon = iconRegistry[iconKey] ?? Trophy;

  const dims =
    size === "sm"
      ? { box: "h-12 w-12", inner: "h-9 w-9", icon: 18 }
      : size === "lg"
      ? { box: "h-20 w-20", inner: "h-15 w-15", icon: 30 }
      : { box: "h-16 w-16", inner: "h-12 w-12", icon: 24 };

  return (
    <div className="relative inline-flex items-center justify-center select-none">
      <div
        className={`relative flex ${dims.box} items-center justify-center rounded-2xl bg-gradient-to-br ${
          locked ? "from-slate-200 via-slate-300 to-slate-400" : theme.outer
        } p-1.5 shadow-lg ${
          locked ? "shadow-slate-300/40 opacity-75 grayscale" : theme.glow
        } ring-2 ${locked ? "ring-slate-300/70" : theme.rim} transition-transform duration-300`}
      >
        {/* 3D specular highlight */}
        <div className="pointer-events-none absolute inset-x-2 top-1 h-2 rounded-full bg-white/35 blur-[1px]" />

        <div
          className={`flex ${dims.inner} items-center justify-center rounded-xl bg-gradient-to-b ${
            locked ? "from-slate-400 to-slate-500" : theme.inner
          } text-white shadow-inner`}
        >
          <Icon size={dims.icon} strokeWidth={2.2} />
        </div>
      </div>

      {locked && (
        <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-700 text-white shadow">
          <Lock size={11} />
        </span>
      )}
    </div>
  );
}
