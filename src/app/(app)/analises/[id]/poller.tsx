"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { refreshAnalysis } from "../actions";

/** Consulta a Manus a cada 8 s enquanto a análise está em andamento. */
export function AnalysisPoller({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  useEffect(() => {
    if (status !== "RUNNING" && status !== "PENDING") return;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      if (status === "RUNNING") {
        const r = await refreshAnalysis(id).catch(() => null);
        if (r?.status === "COMPLETED" && r.reportId) return router.push(`/relatorios/${r.reportId}`);
        if (r && r.status !== "RUNNING") return router.refresh();
      } else {
        router.refresh();
      }
      timer = setTimeout(tick, status === "PENDING" ? 3000 : 8000);
    };
    let timer = setTimeout(tick, status === "PENDING" ? 2000 : 4000);
    return () => { stop = true; clearTimeout(timer); };
  }, [id, status, router]);
  return null;
}
