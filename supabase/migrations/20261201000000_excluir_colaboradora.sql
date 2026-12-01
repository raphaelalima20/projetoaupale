-- =====================================================================================
-- AUPALE — Excluir colaboradora preservando o histórico financeiro
-- Aditiva às migrações anteriores. Pode ser colada com o app rodando; pode rodar de novo.
--
-- Antes: commissions/vales eram apagados junto com o perfil (cascade) e commission_payments
-- impedia a exclusão (restrict). Agora os três ficam no banco, só desvinculados (null).
-- commission_payments.collaborator_name já guarda o nome, então os relatórios não mudam.
-- =====================================================================================
alter table public.commissions         alter column collaborator_id drop not null;
alter table public.commission_payments alter column collaborator_id drop not null;
alter table public.vales               alter column colaboradora_id drop not null;

alter table public.commissions
  drop constraint if exists commissions_collaborator_id_fkey,
  add  constraint commissions_collaborator_id_fkey
       foreign key (collaborator_id) references public.profiles (id) on delete set null;

alter table public.commission_payments
  drop constraint if exists commission_payments_collaborator_id_fkey,
  add  constraint commission_payments_collaborator_id_fkey
       foreign key (collaborator_id) references public.profiles (id) on delete set null;

alter table public.vales
  drop constraint if exists vales_colaboradora_id_fkey,
  add  constraint vales_colaboradora_id_fkey
       foreign key (colaboradora_id) references public.profiles (id) on delete set null;
