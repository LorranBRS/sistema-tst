-- Perfil de cada técnico (nome nos documentos, registro, assinatura, tema...) fica no próprio cadastro
-- de membro, e não nos dados compartilhados da equipe.
alter table public.membros add column perfil jsonb not null default '{}'::jsonb;

create policy "membro edita o próprio perfil" on public.membros for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke update on public.membros from authenticated, anon;
grant update (perfil) on public.membros to authenticated;
