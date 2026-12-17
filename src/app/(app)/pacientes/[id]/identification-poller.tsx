"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { refreshIdentifications } from "./exam-actions";

/** Enquanto há exames sendo identificados, consulta a Manus a cada 8 s e atualiza a ficha. */
export function IdentificationPoller({ patientId, pending }: { patientId: string; pending: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!pending) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (stop) return;
      const left = await refreshIdentifications(patientId).catch(() => pending);
      if (stop) return;
      if (left !== pending) return router.refresh();
      timer = setTimeout(tick, 8000);
    };
    timer = setTimeout(tick, 4000);
    return () => { stop = true; clearTimeout(timer); };
  }, [patientId, pending, router]);
  return null;
}
