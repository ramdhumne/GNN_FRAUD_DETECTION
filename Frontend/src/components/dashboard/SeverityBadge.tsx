import { Severity } from "@/lib/api";
import { cn } from "@/lib/utils";

const styles: Record<Severity, string> = {
  LOW: "bg-success/10 text-success ring-success/30",
  MEDIUM: "bg-warning/10 text-warning ring-warning/30",
  HIGH: "bg-[hsl(var(--severity-high))]/10 text-[hsl(var(--severity-high))] ring-[hsl(var(--severity-high))]/30",
  CRITICAL: "bg-primary/15 text-primary ring-primary/40",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 ring-1 font-mono text-[10px] font-semibold uppercase tracking-wider",
        styles[severity]
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {severity}
    </span>
  );
}
