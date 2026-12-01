-- TST na Mão: dados de cada técnico na nuvem.
-- Um documento JSON por usuário (o mesmo formato do backup), com versão para detectar
-- edição em dois aparelhos ao mesmo tempo. Cada usuário só enxerga e altera o próprio registro (RLS).

create table if not exists public.dados_usuario (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  dados jsonb not null,
  versao bigint not null default 1,
  atualizado_em timestamptz not null default now()
);

alter table public.dados_usuario enable row level security;

create policy "dono lê os próprios dados" on public.dados_usuario
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "dono cria o próprio registro" on public.dados_usuario
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "dono altera os próprios dados" on public.dados_usuario
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "dono apaga os próprios dados" on public.dados_usuario
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Salvar com controle de versão: só grava se a nuvem ainda estiver na versão que o aparelho conhece.
-- Retorna a nova versão, ou null quando outro aparelho salvou antes (conflito).
create or replace function public.salvar_dados(p_dados jsonb, p_versao_base bigint)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  nova bigint;
begin
  if p_versao_base is null or p_versao_base = 0 then
    insert into public.dados_usuario (user_id, dados, versao, atualizado_em)
    values ((select auth.uid()), p_dados, 1, now())
    on conflict (user_id) do nothing
    returning versao into nova;
  else
    update public.dados_usuario
       set dados = p_dados, versao = versao + 1, atualizado_em = now()
     where user_id = (select auth.uid()) and versao = p_versao_base
    returning versao into nova;
  end if;
  return nova;
end;
$$;

revoke execute on function public.salvar_dados(jsonb, bigint) from public, anon;
grant execute on function public.salvar_dados(jsonb, bigint) to authenticated;

-- Fotos das inspeções e ocorrências: bucket privado, uma pasta por usuário (<user_id>/<foto>.jpg).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "fotos: dono lê" on storage.objects
  for select to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "fotos: dono envia" on storage.objects
  for insert to authenticated with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "fotos: dono substitui" on storage.objects
  for update to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "fotos: dono apaga" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
