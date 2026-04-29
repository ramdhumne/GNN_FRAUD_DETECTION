import { AppLayout } from "@/components/layout/AppLayout";
import { useQuery } from "@tanstack/react-query";
import { api, asList, GraphNode, riskToSeverity } from "@/lib/api";
import { useMemo, useState } from "react";
import { SeverityBadge } from "@/components/dashboard/SeverityBadge";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Filter = "all" | "fraud" | "clean";

export default function GraphExplorer() {
  const { data, isLoading } = useQuery({
    queryKey: ["graph-nodes-page"],
    queryFn: api.graphNodes,
    refetchInterval: 10000,
  });
  const nodes = asList<GraphNode>(data, "nodes");

  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GraphNode | null>(null);

  const filtered = useMemo(() => {
    return nodes
      .filter((n) => {
        if (filter === "fraud" && !n.is_fraud) return false;
        if (filter === "clean" && n.is_fraud) return false;
        if (query && !String(n.id).toLowerCase().includes(query.toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => (b.risk_score ?? 0) - (a.risk_score ?? 0));
  }, [nodes, filter, query]);

  const counts = useMemo(
    () => ({
      all: nodes.length,
      fraud: nodes.filter((n) => n.is_fraud).length,
      clean: nodes.filter((n) => !n.is_fraud).length,
    }),
    [nodes]
  );

  return (
    <AppLayout title="Graph Explorer" subtitle="Inspect nodes & risk signals">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3 space-y-3">
          {/* Toolbar */}
          <div className="glass-card p-3 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by node ID…"
                className="w-full rounded-md border border-border/60 bg-input/50 pl-9 pr-3 py-2 text-sm font-mono placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none focus:ring-1 focus:ring-primary/40"
              />
            </div>
            <div className="flex rounded-md border border-border/60 bg-card/50 p-0.5">
              {(["all", "fraud", "clean"] as Filter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "px-3 py-1.5 rounded text-xs font-mono uppercase tracking-wider transition-colors",
                    filter === f
                      ? f === "fraud"
                        ? "bg-primary text-primary-foreground shadow-[var(--shadow-glow)]"
                        : "bg-foreground/10 text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {f} ({counts[f]})
                </button>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto max-h-[calc(100vh-14rem)] overflow-y-auto">
              <table className="w-full">
                <thead className="sticky top-0 bg-card/95 backdrop-blur z-10">
                  <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border/60">
                    <th className="px-4 py-3 font-medium">Node ID</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium text-right">Risk</th>
                    <th className="px-4 py-3 font-medium">Severity</th>
                    <th className="px-4 py-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading && (
                    <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-muted-foreground">Loading…</td></tr>
                  )}
                  {!isLoading && filtered.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-muted-foreground">No nodes match filters.</td></tr>
                  )}
                  {filtered.slice(0, 200).map((n) => {
                    const isActive = selected?.id === n.id;
                    const sev = riskToSeverity(n.risk_score);
                    return (
                      <tr
                        key={String(n.id)}
                        onClick={() => setSelected(n)}
                        className={cn(
                          "cursor-pointer border-b border-border/30 transition-colors",
                          isActive ? "bg-primary/10" : "hover:bg-muted/20"
                        )}
                      >
                        <td className="px-4 py-2.5 font-mono text-xs">
                          <span className="flex items-center gap-2">
                            <span className={cn("h-1.5 w-1.5 rounded-full", n.is_fraud ? "bg-primary" : "bg-success")} />
                            {String(n.id)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground uppercase">
                          {n.type ?? "node"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                          {((n.risk_score ?? 0) * 100).toFixed(1)}
                        </td>
                        <td className="px-4 py-2.5"><SeverityBadge severity={sev} /></td>
                        <td className="px-4 py-2.5 text-right">
                          <span className={cn(
                            "font-mono text-[10px] uppercase tracking-wider",
                            n.is_fraud ? "text-primary" : "text-success"
                          )}>
                            {n.is_fraud ? "FRAUD" : "CLEAN"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Detail panel */}
        <div className="lg:col-span-2">
          <div className="sticky top-20 glass-card p-5">
            {!selected ? (
              <div className="py-12 text-center">
                <Search className="mx-auto h-10 w-10 text-muted-foreground/40" />
                <p className="mt-3 font-display font-semibold">Select a node</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Click a row to view full details and metadata.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Node Detail
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold truncate">{String(selected.id)}</h3>
                  </div>
                  <button
                    onClick={() => setSelected(null)}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 space-y-2">
                  <Stat label="Risk Score" value={`${((selected.risk_score ?? 0) * 100).toFixed(1)}`} highlight />
                  <Stat label="Severity" value={riskToSeverity(selected.risk_score)} />
                  <Stat label="Type" value={selected.type ?? "node"} />
                  <Stat label="Degree" value={String(selected.degree ?? "—")} />
                  <Stat label="Community" value={String(selected.community ?? "—")} />
                  <Stat label="Status" value={selected.is_fraud ? "FRAUD" : "CLEAN"} danger={selected.is_fraud} />
                </div>

                <div className="mt-5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground mb-2">
                    Raw Payload
                  </p>
                  <pre className="rounded-md bg-background/60 p-3 text-[11px] font-mono text-muted-foreground overflow-auto max-h-60 border border-border/60">
{JSON.stringify(selected, null, 2)}
                  </pre>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

function Stat({ label, value, highlight, danger }: { label: string; value: string; highlight?: boolean; danger?: boolean }) {
  return (
    <div className={cn(
      "flex items-center justify-between rounded-md px-3 py-2 border",
      highlight ? "border-primary/30 bg-primary/10" : danger ? "border-primary/30 bg-primary/5" : "border-border/50 bg-muted/20"
    )}>
      <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className={cn(
        "font-mono text-sm tabular-nums",
        highlight && "text-primary font-bold",
        danger && "text-primary font-semibold"
      )}>{value}</span>
    </div>
  );
}
