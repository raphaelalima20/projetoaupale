import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseISODate, toISODate } from "@/lib/schedule";
import { formatCurrency, formatDate } from "@/lib/utils";

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") {
    return NextResponse.json(
      { error: "Apenas administradoras podem excluir colaboradoras." },
      { status: 403 }
    );
  }

  const { id } = params;
  if (id === user.id) {
    return NextResponse.json(
      { error: "Você não pode excluir sua própria conta." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const { data: target } = await admin.from("profiles").select("id, role, is_active").eq("id", id).single();
  if (!target) {
    return NextResponse.json({ error: "Colaboradora não encontrada." }, { status: 404 });
  }
  if (target.role !== "collaborator") {
    return NextResponse.json(
      { error: "Contas de administradora não podem ser excluídas por aqui." },
      { status: 400 }
    );
  }

  const today = toISODate(new Date());

  const [appointmentsResult, commissionsResult, valesResult] = await Promise.all([
    admin
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("collaborator_id", id)
      .eq("status", "agendado")
      .gte("appointment_date", today),
    // Só bloqueia o que de fato falta pagar: comissões pagas ou de valor 0 não contam.
    admin
      .from("commissions")
      .select("commission_value, commission_date")
      .eq("collaborator_id", id)
      .eq("is_paid", false)
      .gt("commission_value", 0)
      .order("commission_date", { ascending: true }),
    admin.from("vales").select("valor").eq("colaboradora_id", id).is("commission_payment_id", null),
  ]);

  // Sem conseguir verificar, não exclui.
  if (appointmentsResult.error || commissionsResult.error || valesResult.error) {
    return NextResponse.json(
      { error: "Não foi possível verificar as pendências da colaboradora. Tente novamente." },
      { status: 500 }
    );
  }

  if ((appointmentsResult.count ?? 0) > 0) {
    return NextResponse.json(
      {
        error:
          "Esta colaboradora tem agendamentos futuros pendentes. Cancele-os antes de excluir.",
      },
      { status: 400 }
    );
  }

  const openCommissions = commissionsResult.data ?? [];
  if (openCommissions.length > 0) {
    const total = openCommissions.reduce((sum, c) => sum + Number(c.commission_value), 0);
    const since = formatDate(parseISODate(openCommissions[0].commission_date));
    return NextResponse.json(
      {
        error: `Esta colaboradora tem ${formatCurrency(total)} em comissões a pagar (desde ${since}). ${
          target.is_active ? "Pague-as" : "Reative-a e pague-as"
        } antes de excluir.`,
      },
      { status: 400 }
    );
  }

  // Vale em aberto não bloqueia: avisa uma vez e só segue com a confirmação explícita.
  const openVales = valesResult.data ?? [];
  const confirmedVales = new URL(request.url).searchParams.get("confirmarVales") === "1";
  if (openVales.length > 0 && !confirmedVales) {
    const total = openVales.reduce((sum, v) => sum + Number(v.valor), 0);
    return NextResponse.json(
      {
        requiresConfirmation: true,
        warning: `Esta colaboradora tem ${formatCurrency(total)} em vales ainda não descontados. Se excluir, esse valor não poderá mais ser descontado.`,
      },
      { status: 409 }
    );
  }

  // profiles.id referencia auth.users(id) on delete cascade — apagar o usuário remove o perfil.
  // Comissões, pagamentos e vales ficam no banco, desvinculados (on delete set null, migração
  // 20261201000000). Sem essa migração o banco recusa excluir quem já recebeu pagamentos.
  const { error: deleteError } = await admin.auth.admin.deleteUser(id);
  if (deleteError) {
    console.error("Falha ao excluir colaboradora:", deleteError.message);
    return NextResponse.json(
      {
        error:
          "O banco recusou a exclusão. Confira se a migração 20261201000000_excluir_colaboradora.sql já foi aplicada no Supabase.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
