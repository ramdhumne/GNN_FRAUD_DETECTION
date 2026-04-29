import { AppLayout } from "@/components/layout/AppLayout";
import { useQuery } from "@tanstack/react-query";
import { api, asList, Community, riskToSeverity } from "@/lib/api";
import { useState } from "react";
import { SeverityBadge } from "@/components/dashboard/SeverityBadge";
import { Share2, Users, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

export default function FraudRings() {
  const { data, isLoading } = useQuery({
    queryKey: ["communities"],
    queryFn: api.communities,
    refetchInterval: 10000,
  });
  const communities = asList<Community>(data, "communities");
  const [selectedId, setSelectedId] = useState<string | number | null>(null);

  const selected = communities.find((c) => (c.cluster_id ?? c.id) === selectedId);

  return (
    <AppLayout title="Fraud Rings" subtitle="Community detection · suspicious clusters">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {communities.length} clusters detected
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Sorted by risk
            </span>
          </div>

          {isLoading && (
            <div className="glass-card p-12 text-center text-muted-foreground">Loading clusters…</div>
          )}

          {!isLoading && communities.length === 0 && (
            <div className="glass-card p-12 text-center">
              <Share2 className="mx-auto h-8 w-8 text-muted-foreground/50" />
              <p className="mt-3 text-sm text-muted-foreground">No clusters reported by backend.</p>
            </div>
          )}

          <div className="space-y-2.5">
            {[...communities]
              .sort((a, b) => (b.risk_score ?? 0) - (a.risk_score ?? 0))
              .map((c, i) => {
                const id = c.cluster_id ?? c.id;
                const isActive = id === selectedId;
                const sev = c.severity ?? riskToSeverity(c.risk_score);
                return (
                  <button
                    key={String(id)}
                    onClick={() => setSelectedId(id)}
                    className={cn(
                      "group w-full glass-card p-4 text-left transition-all hover:border-primary/40 hover:translate-x-0.5",
                      isActive && "border-primary/60 ring-1 ring-primary/30 shadow-[var(--shadow-glow)]"
                    )}
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 ring-1 ring-primary/30 font-mono text-xs font-bold text-primary">
                          #{String(id).slice(0, 4)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-display font-semibold truncate">
                              Cluster {String(id)}
                            </span>
                            <SeverityBadge severity={sev} />
                          </div>
                          <div className="mt-1 flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Users className="h-3 w-3" /> {c.size ?? c.members?.length ?? 0} nodes
                            </span>
                            <span>·</span>
                            <span>Risk {((c.risk_score ?? 0) * 100).toFixed(1)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="hidden sm:block w-28">
                          <div className="h-1.5 w-full rounded-full bg-muted/60 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-primary/60 to-primary"
                              style={{ width: `${Math.min(100, (c.risk_score ?? 0) * 100)}%` }}
                            />
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </button>
                );
              })}
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="sticky top-20 glass-card p-5 max-h-[calc(100vh-7rem)] overflow-auto">
            {!selected ? (
              <div className="py-12 text-center">
                <Share2 className="mx-auto h-10 w-10 text-muted-foreground/40" />
                <p className="mt-3 font-display font-semibold">Select a cluster</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Click any ring to inspect its members and signals.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Cluster Detail
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold">
                      #{String(selected.cluster_id ?? selected.id)}
                    </h3>
                  </div>
                  <button
                    onClick={() => setSelectedId(null)}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-muted/30 p-3">
                    <p className="font-mono text-[10px] uppercase text-muted-foreground">Size</p>
                    <p className="mt-1 font-display text-lg font-bold">
                      {selected.size ?? selected.members?.length ?? 0}
                    </p>
                  </div>
                  <div className="rounded-lg bg-primary/10 p-3 ring-1 ring-primary/30">
                    <p className="font-mono text-[10px] uppercase text-primary">Risk</p>
                    <p className="mt-1 font-display text-lg font-bold text-primary">
                      {((selected.risk_score ?? 0) * 100).toFixed(1)}
                    </p>
                  </div>
                </div>

                <div className="mt-5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground mb-2">
                    Members ({selected.members?.length ?? 0})
                  </p>
                  <div className="space-y-1.5 max-h-80 overflow-auto pr-1">
                    {(selected.members ?? []).map((m, i) => {
                      const id = typeof m === "string" ? m : m.id;
                      const score = typeof m === "string" ? undefined : m.risk_score;
                      return (
                        <div
                          key={String(id) + i}
                          className="flex items-center justify-between rounded-md border border-border/50 bg-card/40 px-3 py-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                            <span className="font-mono text-xs truncate">{id}</span>
                          </div>
                          {score !== undefined && (
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              {(score * 100).toFixed(0)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {(!selected.members || selected.members.length === 0) && (
                      <p className="text-xs text-muted-foreground italic">
                        No member list provided.
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
