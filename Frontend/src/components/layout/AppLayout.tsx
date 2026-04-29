import { ReactNode } from "react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "./AppSidebar";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

interface Props {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AppLayout({ title, subtitle, children }: Props) {
  const { data: health, isError } = useQuery({
    queryKey: ["health-ping"],
    queryFn: api.health,
    refetchInterval: 5000,
    retry: false,
  });

  const online = !!health && !isError;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />

        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/60 bg-background/80 px-5 backdrop-blur-xl">
            <div className="flex items-center gap-3">
              <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
              <div className="h-5 w-px bg-border" />
              <div className="flex flex-col leading-tight">
                <h1 className="font-display text-[15px] font-semibold tracking-tight">{title}</h1>
                {subtitle && (
                  <span className="text-[11px] text-muted-foreground font-mono">{subtitle}</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden md:flex items-center gap-2 rounded-full border border-border/60 bg-card/50 px-3 py-1.5">
                <span
                  className={`pulse-dot ${online ? "text-success" : "text-destructive"}`}
                  style={{ color: online ? "hsl(var(--success))" : "hsl(var(--destructive))" }}
                />
                <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  {online ? "Backend Online" : "Backend Offline"}
                </span>
              </div>
              <div className="hidden md:flex items-center gap-2 rounded-full border border-border/60 bg-card/50 px-3 py-1.5">
                <div className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Real-time
                </span>
              </div>
            </div>
          </header>

          <main className="flex-1 overflow-auto p-5 md:p-7 animate-fade-in">{children}</main>
        </div>
      </div>
    </SidebarProvider>
  );
}
