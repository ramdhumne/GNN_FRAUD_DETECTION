import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Network, type Options } from "vis-network/standalone";
import { DataSet } from "vis-data/standalone";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { ZoomIn, ZoomOut, Maximize2, AlertTriangle, Activity, ShieldAlert, Network as NetIcon, Gauge } from "lucide-react";
import { api, asList, type GraphNode, type GraphEdge, type Community } from "@/lib/api";

const COLOR_FRAUD = "#ff0040";
const COLOR_LEGIT = "#00d4ff";
const COLOR_CLUSTER = "#ff7a00";
const BG = "#0a0a0f";

interface SelectedNode extends GraphNode {}

export default function NetworkGraphPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const networkRef = useRef<Network | null>(null);
  const [selected, setSelected] = useState<SelectedNode | null>(null);
  const [hover, setHover] = useState<{ node: GraphNode; x: number; y: number } | null>(null);

  const graphQuery = useQuery({ queryKey: ["graph-full"], queryFn: api.graphFull });
  const communitiesQuery = useQuery({ queryKey: ["communities"], queryFn: api.communities });

  const { nodes, edges, suspiciousIds, fraudIds, stats } = useMemo(() => {
    const data = graphQuery.data;
    const rawNodes: GraphNode[] = data?.nodes ?? [];
    const rawEdges: GraphEdge[] = data?.edges ?? [];
    const communities = asList<Community>(communitiesQuery.data as never);
    const suspicious = new Set<string>();
    let suspiciousClusters = 0;
    for (const c of communities) {
      const isSus = (c.risk_score ?? 0) >= 0.6 || c.severity === "HIGH" || c.severity === "CRITICAL";
      if (!isSus) continue;
      suspiciousClusters++;
      for (const m of c.members ?? []) {
        const id = typeof m === "string" ? m : m.id;
        if (id) suspicious.add(String(id));
      }
    }
    const fraud = new Set<string>();
    let maxRisk = 0;
    for (const n of rawNodes) {
      const r = n.risk_score ?? 0;
      if (r > maxRisk) maxRisk = r;
      if (n.is_fraud || r >= 0.7) fraud.add(String(n.id));
    }
    return {
      nodes: rawNodes,
      edges: rawEdges,
      suspiciousIds: suspicious,
      fraudIds: fraud,
      stats: {
        total: rawNodes.length,
        fraud: fraud.size,
        clusters: suspiciousClusters,
        maxRisk,
      },
    };
  }, [graphQuery.data, communitiesQuery.data]);

  useEffect(() => {
    if (!containerRef.current || !nodes.length) return;

    const visNodes = new DataSet(
      nodes.map((n) => {
        const id = String(n.id);
        const fraud = fraudIds.has(id);
        const inCluster = suspiciousIds.has(id);
        const color = fraud ? COLOR_FRAUD : inCluster ? COLOR_CLUSTER : COLOR_LEGIT;
        const risk = n.risk_score ?? 0;
        const baseSize = 10 + Math.min(18, (n.degree ?? 1) * 2);
        const size = fraud || inCluster ? baseSize + 8 : baseSize;
        return {
          id,
          label: `${Math.round(risk * 100)}%`,
          title: undefined,
          color: {
            background: color,
            border: fraud ? "#ff5577" : inCluster ? "#ffb066" : "#7fe7ff",
            highlight: { background: color, border: "#ffffff" },
          },
          font: { color: "#e6f7ff", size: 11, face: "ui-monospace, SFMono-Regular, Menlo, monospace", strokeWidth: 0 },
          borderWidth: fraud ? 3 : inCluster ? 2 : 1,
          shape: "dot",
          size,
          shadow: { enabled: true, color: fraud ? "rgba(255,0,64,0.85)" : inCluster ? "rgba(255,122,0,0.7)" : "rgba(0,212,255,0.7)", size: fraud ? 28 : 18, x: 0, y: 0 },
        };
      }),
    );

    const validIds = new Set(nodes.map((n) => String(n.id)));
    const visEdges = new DataSet(
      edges
        .filter((e) => validIds.has(String(e.source)) && validIds.has(String(e.target)))
        .map((e, i) => {
          const fromFraud = fraudIds.has(String(e.source));
          const toFraud = fraudIds.has(String(e.target));
          const bothFraud = fromFraud && toFraud;
          const anyFraud = fromFraud || toFraud;
          const color = bothFraud ? "rgba(255,0,64,0.85)" : anyFraud ? "rgba(255,122,0,0.55)" : "rgba(0,212,255,0.35)";
          return {
            id: e.id ?? `e-${i}`,
            from: String(e.source),
            to: String(e.target),
            color: { color, highlight: "#ffffff" },
            width: bothFraud ? 2.2 : Math.max(0.8, Math.min(3, e.weight ?? 1)),
            shadow: bothFraud ? { enabled: true, color: "rgba(255,0,64,0.7)", size: 10, x: 0, y: 0 } : false,
            smooth: { enabled: true, type: "continuous", roundness: 0.4 },
          };
        }),
    );

    const options: Options = {
      autoResize: true,
      physics: {
        stabilization: { iterations: 220 },
        barnesHut: { gravitationalConstant: -9000, springLength: 130, springConstant: 0.04 },
      },
      interaction: { hover: true, tooltipDelay: 99999, navigationButtons: false },
      nodes: { shape: "dot" },
    };

    const network = new Network(containerRef.current, { nodes: visNodes, edges: visEdges }, options);
    networkRef.current = network;

    network.on("click", (params) => {
      const id = params.nodes?.[0];
      setSelected(id ? nodes.find((n) => String(n.id) === String(id)) ?? null : null);
    });

    network.on("hoverNode", (params) => {
      const found = nodes.find((n) => String(n.id) === String(params.node));
      if (!found) return;
      const dom = params.event?.center ?? { x: 0, y: 0 };
      setHover({ node: found, x: dom.x, y: dom.y });
    });
    network.on("blurNode", () => setHover(null));
    network.on("dragStart", () => setHover(null));
    network.on("zoom", () => setHover(null));

    return () => {
      network.destroy();
      networkRef.current = null;
    };
  }, [nodes, edges, suspiciousIds, fraudIds]);

  const zoom = (factor: number) => {
    const net = networkRef.current;
    if (!net) return;
    net.moveTo({ scale: net.getScale() * factor });
  };
  const fit = () => networkRef.current?.fit({ animation: { duration: 400, easingFunction: "easeInOutQuad" } });

  const isLoading = graphQuery.isLoading || communitiesQuery.isLoading;
  const error = graphQuery.error || communitiesQuery.error;
  const threat = stats.fraud > 0;

  return (
    <AppLayout title="Network Graph" subtitle="Live transaction graph with fraud cluster overlay">
      <style>{`
        @keyframes ng-blink { 0%, 60% { opacity: 1; } 70%, 100% { opacity: 0.25; } }
        @keyframes ng-scan { 0% { transform: translateY(-10%); } 100% { transform: translateY(110%); } }
        @keyframes ng-pulse-text { 0%, 100% { text-shadow: 0 0 8px rgba(255,0,64,0.9), 0 0 24px rgba(255,0,64,0.6); } 50% { text-shadow: 0 0 14px rgba(255,0,64,1), 0 0 40px rgba(255,0,64,0.85); } }
        .ng-grid {
          background-color: ${BG};
          background-image:
            linear-gradient(rgba(0,212,255,0.07) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,212,255,0.07) 1px, transparent 1px),
            radial-gradient(circle at 50% 50%, rgba(0,212,255,0.08), transparent 70%);
          background-size: 32px 32px, 32px 32px, 100% 100%;
        }
        .ng-title { animation: ng-pulse-text 2.4s ease-in-out infinite; }
        .ng-blink { animation: ng-blink 1s steps(2, start) infinite; }
        .ng-scanline {
          position: absolute; left: 0; right: 0; height: 80px; pointer-events: none;
          background: linear-gradient(to bottom, transparent, rgba(0,212,255,0.12), transparent);
          animation: ng-scan 6s linear infinite;
        }
        .ng-vignette { box-shadow: inset 0 0 120px rgba(0,0,0,0.85); }
      `}</style>

      <div className="flex flex-col gap-4">
        {/* Header bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ff0040]/30 bg-[#0a0a0f] px-4 py-3">
          <div className="flex items-center gap-3">
            <h1 className="ng-title font-mono text-xl tracking-[0.25em] text-[#ff0040]">
              LIVE THREAT NETWORK
            </h1>
            {threat && (
              <span className="ng-blink rounded-md border border-[#ff0040] bg-[#ff0040]/15 px-2 py-1 font-mono text-[10px] font-bold tracking-widest text-[#ff5577]">
                ⚠ THREAT DETECTED
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <NeonBtn onClick={() => zoom(1.25)} aria-label="Zoom in"><ZoomIn className="h-4 w-4" /></NeonBtn>
            <NeonBtn onClick={() => zoom(0.8)} aria-label="Zoom out"><ZoomOut className="h-4 w-4" /></NeonBtn>
            <NeonBtn onClick={fit} aria-label="Fit"><Maximize2 className="h-4 w-4" /></NeonBtn>
          </div>
        </div>

        {/* Graph container */}
        <div className="relative overflow-hidden rounded-xl border border-[#00d4ff]/20 bg-[#0a0a0f]">
          <div className="ng-vignette absolute inset-0 z-10 pointer-events-none" />
          <div className="ng-scanline z-10" />

          {isLoading && (
            <div className="ng-grid flex h-[72vh] items-center justify-center">
              <div className="font-mono text-sm tracking-widest text-[#00d4ff]/70">// INITIALIZING NETWORK SCAN...</div>
            </div>
          )}
          {error && !isLoading && (
            <div className="ng-grid flex h-[72vh] items-center justify-center text-[#ff5577]">
              <AlertTriangle className="mr-2 h-5 w-5" />
              <span className="font-mono">CONNECTION FAILED</span>
            </div>
          )}
          {!isLoading && !error && (
            <div ref={containerRef} className="ng-grid h-[72vh] w-full" />
          )}

          {/* Floating stats panel */}
          <div className="absolute right-4 top-4 z-20 w-[220px] rounded-lg border border-[#00d4ff]/30 bg-black/70 p-3 backdrop-blur-md">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#00d4ff]/70">// SYSTEM STATS</div>
            <StatLine icon={<NetIcon className="h-3.5 w-3.5" />} label="Total Nodes" value={stats.total.toString()} accent="#00d4ff" />
            <StatLine icon={<ShieldAlert className="h-3.5 w-3.5" />} label="Fraud Nodes" value={stats.fraud.toString()} accent="#ff0040" />
            <StatLine icon={<Activity className="h-3.5 w-3.5" />} label="Susp. Clusters" value={stats.clusters.toString()} accent="#ff7a00" />
            <StatLine icon={<Gauge className="h-3.5 w-3.5" />} label="Max Risk" value={`${Math.round(stats.maxRisk * 100)}%`} accent={stats.maxRisk >= 0.7 ? "#ff0040" : "#00d4ff"} />
          </div>

          {/* Legend */}
          <div className="absolute bottom-4 left-4 z-20 rounded-lg border border-[#00d4ff]/30 bg-black/70 p-3 font-mono text-[11px] text-white/80 backdrop-blur-md">
            <div className="mb-1.5 text-[10px] uppercase tracking-[0.2em] text-[#00d4ff]/70">// LEGEND</div>
            <LegendDot color={COLOR_LEGIT} label="LEGITIMATE" />
            <LegendDot color={COLOR_FRAUD} label="FRAUD" pulse />
            <LegendDot color={COLOR_CLUSTER} label="SUSPICIOUS CLUSTER" />
          </div>

          {/* Selected node panel */}
          {selected && (
            <div className="absolute bottom-4 right-4 z-20 w-[280px] rounded-lg border border-[#ff0040]/40 bg-black/80 p-3 font-mono text-xs text-white/90 backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.2em] text-[#ff0040]">// TARGET LOCKED</span>
                <button onClick={() => setSelected(null)} className="text-white/50 hover:text-white">×</button>
              </div>
              <DetailRow label="ID" value={String(selected.id)} />
              {selected.label && <DetailRow label="LABEL" value={selected.label} />}
              <DetailRow label="RISK" value={selected.risk_score != null ? `${(selected.risk_score * 100).toFixed(1)}%` : "—"} accent={(selected.risk_score ?? 0) >= 0.7 ? "#ff0040" : "#00d4ff"} />
              <DetailRow label="STATUS" value={selected.is_fraud ? "FRAUD" : "LEGITIMATE"} accent={selected.is_fraud ? "#ff0040" : "#00d4ff"} />
              {selected.community != null && <DetailRow label="COMMUNITY" value={String(selected.community)} />}
              {selected.degree != null && <DetailRow label="DEGREE" value={String(selected.degree)} />}
            </div>
          )}

          {/* Hover popup */}
          {hover && (
            <div
              className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full rounded-md border border-[#00d4ff]/50 bg-black/90 px-3 py-2 font-mono text-[11px] text-white shadow-[0_0_20px_rgba(0,212,255,0.4)]"
              style={{ left: hover.x, top: hover.y - 12 }}
            >
              <div className="text-[10px] tracking-widest text-[#00d4ff]/80">NODE</div>
              <div className="font-bold">{String(hover.node.id)}</div>
              <div>RISK: <span style={{ color: (hover.node.risk_score ?? 0) >= 0.7 ? "#ff0040" : "#00d4ff" }}>{Math.round((hover.node.risk_score ?? 0) * 100)}%</span></div>
              <div>STATUS: <span style={{ color: hover.node.is_fraud ? "#ff0040" : "#00d4ff" }}>{hover.node.is_fraud ? "FRAUD" : "LEGIT"}</span></div>
              {hover.node.degree != null && <div>DEGREE: {hover.node.degree}</div>}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

function NeonBtn({ children, onClick, ...rest }: React.ComponentProps<typeof Button>) {
  return (
    <Button
      onClick={onClick}
      size="icon"
      variant="outline"
      className="border-[#ff0040]/60 bg-[#ff0040]/10 text-[#ff5577] shadow-[0_0_12px_rgba(255,0,64,0.4)] hover:bg-[#ff0040]/20 hover:text-white hover:shadow-[0_0_20px_rgba(255,0,64,0.7)]"
      {...rest}
    >
      {children}
    </Button>
  );
}

function StatLine({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent: string }) {
  return (
    <div className="flex items-center justify-between py-1 font-mono text-xs">
      <span className="flex items-center gap-1.5 text-white/70" style={{ color: accent }}>{icon}<span className="text-white/70">{label}</span></span>
      <span className="font-bold" style={{ color: accent, textShadow: `0 0 8px ${accent}80` }}>{value}</span>
    </div>
  );
}

function LegendDot({ color, label, pulse }: { color: string; label: string; pulse?: boolean }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span
        className={pulse ? "ng-blink" : ""}
        style={{
          display: "inline-block",
          width: 10, height: 10, borderRadius: "50%",
          backgroundColor: color,
          boxShadow: `0 0 10px ${color}, 0 0 18px ${color}80`,
        }}
      />
      <span>{label}</span>
    </div>
  );
}

function DetailRow({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <span className="text-white/50">{label}</span>
      <span className="truncate" style={accent ? { color: accent, textShadow: `0 0 8px ${accent}70` } : undefined}>{value}</span>
    </div>
  );
}
