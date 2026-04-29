import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  value: string | number;
  delta?: string;
  icon: LucideIcon;
  tone?: "default" | "danger" | "success" | "warning";
  loading?: boolean;
}

const tones = {
  default: { ring: "ring-border/60", icon: "text-foreground", bg: "bg-muted/40" },
  danger: { ring: "ring-primary/30", icon: "text-primary", bg: "bg-primary/10" },
  success: { ring: "ring-success/30", icon: "text-success", bg: "bg-success/10" },
  warning: { ring: "ring-warning/30", icon: "text-warning", bg: "bg-warning/10" },
};

export function StatCard({ label, value, delta, icon: Icon, tone = "default", loading }: Props) {
  const t = tones[tone];
  return (
    <div className="glass-card stat-glow relative overflow-hidden p-5 transition-all hover:border-border">
      <div className="relative flex items-start justify-between">
        <div className="space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            {label}
          </p>
          <div className="font-display text-3xl font-bold tracking-tight tabular-nums">
            {loading ? (
              <span className="inline-block h-8 w-24 animate-pulse rounded bg-muted/60" />
            ) : (
              value
            )}
          </div>
          {delta && (
            <p className={cn("text-xs font-mono", tone === "danger" ? "text-primary" : "text-muted-foreground")}>
              {delta}
            </p>
          )}
        </div>
        <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg ring-1", t.ring, t.bg)}>
          <Icon className={cn("h-5 w-5", t.icon)} />
        </div>
      </div>
    </div>
  );
}
