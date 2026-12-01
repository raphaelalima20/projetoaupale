"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchAll } from "@/lib/supabase/fetchAll";
import { computeCommissionSummary, type CommissionSummaryRow } from "@/lib/commissions";
import type { Commission, CommissionPayment, Profile, Vale } from "@/lib/types/database";

export type SummaryProfile = Pick<
  Profile,
  | "id"
  | "full_name"
  | "specialty"
  | "photo_url"
  | "avatar_color"
  | "is_active"
  | "role"
  | "is_also_collaborator"
>;

/** Consolidado de todos os tempos por colaboradora (somente admin, por RLS). */
export function useCommissionSummary() {
  const [supabase] = useState(() => createClient());
  const [rows, setRows] = useState<CommissionSummaryRow<SummaryProfile>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestRef = useRef(0);

  const refetch = useCallback(async () => {
    const request = ++requestRef.current;
    try {
      const [profiles, commissions, payments, vales] = await Promise.all([
        fetchAll<SummaryProfile>((from, to) =>
          supabase
            .from("profiles")
            .select(
              "id, full_name, specialty, photo_url, avatar_color, is_active, role, is_also_collaborator"
            )
            .order("id")
            .range(from, to)
        ),
        fetchAll<Commission>((from, to) =>
          supabase.from("commissions").select("*").order("id").range(from, to)
        ),
        fetchAll<CommissionPayment>((from, to) =>
          supabase.from("commission_payments").select("*").order("id").range(from, to)
        ),
        fetchAll<Vale>((from, to) =>
          supabase.from("vales").select("*").order("id").range(from, to)
        ),
      ]);
      if (request !== requestRef.current) return;
      setRows(computeCommissionSummary(profiles, commissions, payments, vales));
      setError("");
    } catch {
      if (request !== requestRef.current) return;
      setError("Não foi possível carregar o resumo. Tente novamente.");
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    refetch();
    const channel = supabase.channel("commission-summary");
    for (const table of ["commissions", "commission_payments", "vales"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => refetch());
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, refetch]);

  return { rows, loading, error, refetch };
}
