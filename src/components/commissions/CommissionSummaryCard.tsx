import CollaboratorAvatar from "@/components/ui/CollaboratorAvatar";
import SpecialtyText from "@/components/collaborators/SpecialtyText";
import Badge from "@/components/ui/Badge";
import Card from "@/components/ui/Card";
import { formatCurrency, cn } from "@/lib/utils";
import type { CommissionSummaryRow } from "@/lib/commissions";
import type { SummaryProfile } from "@/lib/hooks/useCommissionSummary";

export default function CommissionSummaryCard({
  row,
}: {
  row: CommissionSummaryRow<SummaryProfile>;
}) {
  const { profile } = row;
  return (
    <Card
      className="animate-fadeIn"
      style={{ borderLeftWidth: 3, borderLeftColor: profile.avatar_color || "#C7A593" }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CollaboratorAvatar
            name={profile.full_name}
            color={profile.avatar_color}
            photoUrl={profile.photo_url}
            size={44}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-medium text-text">{profile.full_name}</p>
              {!profile.is_active && <Badge tone="neutral">Inativa</Badge>}
            </div>
            <div className="flex min-w-0 items-center gap-1 text-xs text-textDim">
              <SpecialtyText specialty={profile.specialty} />
              <span className="shrink-0">
                · {row.count} atendimento{row.count === 1 ? "" : "s"}
              </span>
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs text-textDim">Saldo pendente</p>
          <p
            className={cn(
              "font-display text-2xl",
              row.balance < 0 ? "text-danger" : "text-gold-light"
            )}
          >
            {formatCurrency(row.balance)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-1.5 rounded-btn bg-surface2 p-3 text-xs">
        <Line label="Total de comissões acumuladas" value={formatCurrency(row.accumulated)} />
        <Line label="Total já pago" value={`- ${formatCurrency(row.paid)}`} />
        <Line label="Vales descontados" value={`- ${formatCurrency(row.valesDeducted)}`} />
        {row.valesOpen > 0 && (
          <Line label="Vales em aberto (a descontar)" value={`- ${formatCurrency(row.valesOpen)}`} />
        )}
      </div>
      {row.balance < 0 && (
        <p className="mt-2 text-xs text-textDim">
          Saldo negativo: os vales em aberto superam as comissões a receber.
        </p>
      )}
    </Card>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-textDim">
      <span>{label}</span>
      <span className="shrink-0 text-text">{value}</span>
    </div>
  );
}
