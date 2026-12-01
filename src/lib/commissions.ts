import { getWeekDays, toISODate } from "./schedule";
import type { Commission, CommissionPayment, Vale } from "./types/database";

export interface WeekdayBreakdown {
  date: Date;
  weekday: number;
  total: number;
  count: number;
}

/** Sums commissions per calendar day for the given Mon–Sat week. */
export function computeWeekdayBreakdown(
  commissions: Commission[],
  weekStart: Date
): WeekdayBreakdown[] {
  return getWeekDays(weekStart).map((day) => {
    const iso = toISODate(day);
    const dayCommissions = commissions.filter((c) => c.commission_date === iso);
    return {
      date: day,
      weekday: day.getDay(),
      total: dayCommissions.reduce((sum, c) => sum + c.commission_value, 0),
      count: dayCommissions.length,
    };
  });
}

export interface CommissionTotals {
  totalCommission: number;
  totalService: number;
  count: number;
}

export function computeTotals(commissions: Commission[]): CommissionTotals {
  return {
    totalCommission: commissions.reduce((sum, c) => sum + c.commission_value, 0),
    totalService: commissions.reduce((sum, c) => sum + c.service_value, 0),
    count: commissions.length,
  };
}

/** The dynamic pending period: from the oldest pending commission's date to today. */
export function computePendingPeriod(pendingCommissions: Commission[]): {
  start: string | null;
  end: string;
} {
  const dates = pendingCommissions.map((c) => c.commission_date).sort();
  return {
    start: dates.length > 0 ? dates[0] : null,
    end: toISODate(new Date()),
  };
}

export function groupByCollaborator(commissions: Commission[]): Map<string, Commission[]> {
  const map = new Map<string, Commission[]>();
  for (const c of commissions) {
    if (!c.collaborator_id) continue; // colaboradora excluída
    const list = map.get(c.collaborator_id) ?? [];
    list.push(c);
    map.set(c.collaborator_id, list);
  }
  return map;
}

export interface CommissionSummaryRow<P> {
  profile: P;
  count: number;
  /** Todas as comissões, pagas e pendentes. */
  accumulated: number;
  /** Valor efetivamente pago (já líquido dos vales descontados). */
  paid: number;
  valesDeducted: number;
  valesOpen: number;
  /** accumulated - paid - vales (descontados + em aberto). Negativo = deve ao salão. */
  balance: number;
}

interface SummaryCollaborator {
  id: string;
  full_name: string;
  role: string;
  is_active: boolean;
  is_also_collaborator?: boolean;
}

/** Consolidado de todos os tempos, quem tem mais a receber primeiro. */
export function computeCommissionSummary<P extends SummaryCollaborator>(
  profiles: P[],
  commissions: Commission[],
  payments: CommissionPayment[],
  vales: Vale[]
): CommissionSummaryRow<P>[] {
  const byId = new Map<string, CommissionSummaryRow<P>>();
  for (const profile of profiles) {
    byId.set(profile.id, {
      profile,
      count: 0,
      accumulated: 0,
      paid: 0,
      valesDeducted: 0,
      valesOpen: 0,
      balance: 0,
    });
  }

  const withHistory = new Set<string>();
  function rowFor(id: string | null) {
    const row = id ? byId.get(id) : undefined;
    if (row) withHistory.add(row.profile.id);
    return row;
  }

  for (const c of commissions) {
    const row = rowFor(c.collaborator_id);
    if (!row) continue;
    row.count += 1;
    row.accumulated += c.commission_value;
  }
  for (const p of payments) {
    const row = rowFor(p.collaborator_id);
    if (!row) continue;
    row.paid += p.total_amount;
    row.valesDeducted += p.vale_amount || 0;
  }
  for (const v of vales) {
    if (v.commission_payment_id) continue; // já contado em payments.vale_amount
    const row = rowFor(v.colaboradora_id);
    if (row) row.valesOpen += v.valor;
  }

  return Array.from(byId.values())
    .filter(
      ({ profile }) =>
        withHistory.has(profile.id) ||
        (profile.is_active && (profile.role === "collaborator" || !!profile.is_also_collaborator))
    )
    .map((row) => ({
      ...row,
      // Arredonda para centavos: evita "-R$ 0,00" por erro de ponto flutuante.
      balance:
        Math.round((row.accumulated - row.paid - row.valesDeducted - row.valesOpen) * 100) / 100 || 0,
    }))
    .sort(
      (a, b) =>
        b.balance - a.balance || a.profile.full_name.localeCompare(b.profile.full_name, "pt-BR")
    );
}

export interface AccumulativeRow extends Commission {
  runningTotal: number;
}

/** Sorts by date and computes a running total — lets a collaborator audit her balance. */
export function computeAccumulative(commissions: Commission[]): AccumulativeRow[] {
  const sorted = [...commissions].sort(
    (a, b) =>
      a.commission_date.localeCompare(b.commission_date) ||
      a.created_at.localeCompare(b.created_at)
  );
  let running = 0;
  return sorted.map((c) => {
    running += c.commission_value;
    return { ...c, runningTotal: running };
  });
}
