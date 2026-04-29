import { AppLayout } from "@/components/layout/AppLayout";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Activity, CheckCircle2, GitBranch, Network, Server, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export default function ApiHealth() {
  const health = useQuery({
    queryKey: ["health-page"],
    queryFn: api.health,
    refetchInterval: 3000,
    retry: false,
  });
  const summary = useQuery({
    queryKey: ["summary-health"],
    queryFn: api.graphSummary,
    refetchInterval: 5000,
    retry: false,
  });

  const online = health.isSuccess && !health.isError;
  const data = health.data;

  const nodeCount = data?.node_count ?? summary.data?.total_nodes ?? 0;
  const edgeCount = data?.edge_count ?? summary.data?.total_edges ?? 0;

  return (
    <AppLayout title="API Health" subtitle="Backend connectivity & graph stats">
      {/* Status Hero */}
      <div className={cn(
        "glass-card relative overflow-hidden p-8",
        online ? "ring-1 ring-success/30" : "ring-1 ring-destructive/40"
      )}>
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            background: online
              ? "radial-gradient(ellipse at top, hsl(var(--success) / 0.25), transparent 70%)"
              : "radial-gradient(ellipse at top, hsl(var(--destructive) / 0.3), transparent 70%)",
          }}
        />
        <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className={cn(
              "flex h-16 w-16 items-center justify-center rounded-2xl ring-1",
              online ? "bg-success/10 ring-success/40" : "bg-destructive/10 ring-destructive/40"
            )}>
              {online ? (
                <CheckCircle2 className="h-8 w-8 text-success" />
              ) : (
                <XCircle className="h-8 w-8 text-destructive" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h2 className="font-display text-3xl font-bold">
                  {online ? "Operational" : "Disconnected"}
                </h2>
                <span className={cn(
                  "pulse-dot",
                  online ? "text-success" : "text-destructive"
                )} style={{ color: online ? "hsl(var(--success))" : "hsl(var(--destructive))" }} />
              </div>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                Backend health endpoint
              </p>
              {data?.status && (
                <p className="mt-2 font-mono text-xs">
                  Status: <span className="text-foreground font-semibold">{String(data.status)}</span>
                </p>
              )}
              {!online && (
                <p className="mt-2 font-mono text-xs text-destructive">
                  Cannot reach backend. Ensure the backend service is running.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-border/60 bg-background/50 px-4 py-2">
            <Activity className="h-4 w-4 text-primary" />
            <span className="font-mono text-xs">Polling every 3s</span>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
        <HealthStat
          icon={Network}
          label="Connected Nodes"
          value={nodeCount.toLocaleString()}
          tone="primary"
          loading={health.isLoading}
        />
        <HealthStat
          icon={GitBranch}
          label="Total Edges"
          value={edgeCount.toLocaleString()}
          tone="default"
          loading={health.isLoading}
        />
        <HealthStat
          icon={Server}
          label="Connection State"
          value={online ? "ESTABLISHED" : "DOWN"}
          tone={online ? "success" : "danger"}
          loading={health.isLoading}
        />
      </div>

      {/* Raw payload */}
      <div className="mt-5 glass-card p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-base font-semibold">Raw Health Response</h3>
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            GET /api/health
          </span>
        </div>
        <pre className="rounded-md bg-background/60 p-4 text-xs font-mono text-muted-foreground overflow-auto border border-border/60 max-h-96">
{online ? JSON.stringify(data, null, 2) : `// Connection failed\n// ${health.error instanceof Error ? health.error.message : "Unknown error"}`}
        </pre>
      </div>
    </AppLayout>
  );
}

function HealthStat({
  icon: Icon,
  label,
  value,
  tone,
  loading,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  tone: "primary" | "success" | "danger" | "default";
  loading?: boolean;
}) {
  const colors = {
    primary: { bg: "bg-primary/10", ring: "ring-primary/30", text: "text-primary" },
    success: { bg: "bg-success/10", ring: "ring-success/30", text: "text-success" },
    danger: { bg: "bg-destructive/10", ring: "ring-destructive/30", text: "text-destructive" },
    default: { bg: "bg-muted/30", ring: "ring-border", text: "text-foreground" },
  }[tone];

  return (
    <div className="glass-card p-5">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {label}
        </p>
        <div className={cn("flex h-9 w-9 items-center justify-center rounded-lg ring-1", colors.bg, colors.ring)}>
          <Icon className={cn("h-4 w-4", colors.text)} />
        </div>
      </div>
      <p className={cn("mt-3 font-display text-3xl font-bold tabular-nums", colors.text)}>
        {loading ? <span className="inline-block h-8 w-24 animate-pulse rounded bg-muted/60" /> : value}
      </p>
    </div>
  );
}
