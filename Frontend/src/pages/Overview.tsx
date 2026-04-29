import { AppLayout } from "@/components/layout/AppLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { SeverityBadge } from "@/components/dashboard/SeverityBadge";
import { useQuery } from "@tanstack/react-query";
import { api, asList, riskToSeverity, Severity, Transaction } from "@/lib/api";
import { Activity, AlertTriangle, ArrowUpRight, Percent, Shield } from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const SEVERITY_COLORS: Record<Severity, string> = {
  LOW: "hsl(var(--severity-low))",
  MEDIUM: "hsl(var(--severity-medium))",
  HIGH: "hsl(var(--severity-high))",
  CRITICAL: "hsl(var(--severity-critical))",
};

export default function Overview() {
  const { data: summary, isLoading } = useQuery({
    queryKey: ["graph-summary"],
    queryFn: api.graphSummary,
    refetchInterval: 5000,
  });

  const { data: nodesRaw } = useQuery({
    queryKey: ["graph-nodes"],
    queryFn: api.graphNodes,
    refetchInterval: 10000,
  });
  const nodes = asList(nodesRaw, "nodes");

  // Derive metrics with fallbacks from nodes if summary omits them
  const totalTx = summary?.total_transactions ?? summary?.total_nodes ?? nodes.length;
  const fraudCount =
    summary?.fraud_count ?? nodes.filter((n) => n.is_fraud).length;
  const fraudRate =
    summary?.fraud_rate ?? (totalTx ? fraudCount / totalTx : 0);

  // Risk distribution (buckets of 0.1)
  const riskDist =
    summary?.risk_distribution ??
    (() => {
      const buckets = Array.from({ length: 10 }, (_, i) => ({
        bucket: `${i * 10}-${(i + 1) * 10}`,
        count: 0,
      }));
      nodes.forEach((n) => {
        const s = Math.min(0.999, Math.max(0, n.risk_score ?? 0));
        buckets[Math.floor(s * 10)].count += 1;
      });
      return buckets;
    })();

  // Severity breakdown
  const severityBreakdown: Record<Severity, number> =
    (summary?.severity_breakdown as Record<Severity, number>) ??
    (() => {
      const acc: Record<Severity, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
      nodes.forEach((n) => {
        acc[riskToSeverity(n.risk_score)] += 1;
      });
      return acc;
    })();
  const pieData = (Object.keys(severityBreakdown) as Severity[]).map((k) => ({
    name: k,
    value: severityBreakdown[k] ?? 0,
  }));

  // Recent transactions
  const recent: Transaction[] =
    summary?.recent_transactions ??
    nodes
      .slice(-12)
      .reverse()
      .map((n) => ({
        id: n.id,
        source: n.id,
        target: String(n.community ?? "—"),
        amount: Math.round((n.risk_score ?? 0) * 9999),
        risk_score: n.risk_score,
        severity: riskToSeverity(n.risk_score),
        timestamp: new Date().toISOString(),
        is_fraud: n.is_fraud,
      }));

  return (
    <AppLayout title="Overview" subtitle="Real-time transaction surveillance">
      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Transactions"
          value={totalTx.toLocaleString()}
          delta="↗ live stream"
          icon={Activity}
          loading={isLoading}
        />
        <StatCard
          label="Fraud Detected"
          value={fraudCount.toLocaleString()}
          delta="flagged in last cycle"
          icon={AlertTriangle}
          tone="danger"
          loading={isLoading}
        />
        <StatCard
          label="Fraud Rate"
          value={`${(fraudRate * 100).toFixed(2)}%`}
          delta={fraudRate > 0.1 ? "↑ above threshold" : "within tolerance"}
          icon={Percent}
          tone={fraudRate > 0.1 ? "danger" : "success"}
          loading={isLoading}
        />
        <StatCard
          label="Network Coverage"
          value={(summary?.total_nodes ?? nodes.length).toLocaleString()}
          delta="active nodes monitored"
          icon={Shield}
          loading={isLoading}
        />
      </div>

      {/* Charts row */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="glass-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold">Risk Score Distribution</h2>
              <p className="text-xs text-muted-foreground font-mono mt-0.5">
                Histogram across {nodes.length || totalTx} entities
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              0 → 100 risk
            </span>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer>
              <BarChart data={riskDist} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="bucket"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: "hsl(var(--border))" }}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                  contentStyle={{
                    background: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" fill="url(#barGrad)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-5">
          <h2 className="font-display text-base font-semibold">Severity Breakdown</h2>
          <p className="text-xs text-muted-foreground font-mono mt-0.5">By alert severity</p>
          <div className="h-[200px] mt-3">
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={2}
                  stroke="hsl(var(--background))"
                  strokeWidth={2}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={SEVERITY_COLORS[entry.name as Severity]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {pieData.map((d) => (
              <div key={d.name} className="flex items-center justify-between rounded-md bg-muted/30 px-2.5 py-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: SEVERITY_COLORS[d.name as Severity] }}
                  />
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    {d.name}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums">{d.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent transactions */}
      <div className="mt-5 glass-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold">Live Transaction Feed</h2>
            <p className="text-xs text-muted-foreground font-mono mt-0.5">
              Streaming · auto-refresh every 5s
            </p>
          </div>
          <span className="flex items-center gap-2 font-mono text-[11px] text-success">
            <span className="pulse-dot" /> LIVE
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted/20">
              <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">ID</th>
                <th className="px-5 py-2.5 font-medium">Source → Target</th>
                <th className="px-5 py-2.5 font-medium text-right">Amount</th>
                <th className="px-5 py-2.5 font-medium text-right">Risk</th>
                <th className="px-5 py-2.5 font-medium">Severity</th>
                <th className="px-5 py-2.5 font-medium text-right">Time</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-muted-foreground">
                    Waiting for transactions…
                  </td>
                </tr>
              )}
              {recent.slice(0, 12).map((t, i) => {
                const sev = (t.severity ?? riskToSeverity(t.risk_score)) as Severity;
                return (
                  <tr
                    key={(t.id ?? t.tx_id ?? i) + ""}
                    className="border-t border-border/40 transition-colors hover:bg-muted/20 animate-slide-in"
                    style={{ animationDelay: `${i * 30}ms` }}
                  >
                    <td className="px-5 py-3 font-mono text-xs text-muted-foreground">
                      {String(t.id ?? t.tx_id ?? `tx_${i}`).slice(0, 12)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2 font-mono text-xs">
                        <span className="truncate max-w-[120px]">{t.source ?? "—"}</span>
                        <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
                        <span className="truncate max-w-[120px]">{t.target ?? "—"}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-sm tabular-nums">
                      ${Number(t.amount ?? 0).toLocaleString()}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-sm tabular-nums">
                      {((t.risk_score ?? 0) * 100).toFixed(1)}
                    </td>
                    <td className="px-5 py-3">
                      <SeverityBadge severity={sev} />
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-[11px] text-muted-foreground">
                      {t.timestamp ? new Date(t.timestamp).toLocaleTimeString() : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}
