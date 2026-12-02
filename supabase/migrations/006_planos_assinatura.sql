-- TST na Mão – v2.2: plano Grátis x Pro com assinatura pela Stripe.
-- Grátis: módulos do dia a dia, 1 empresa e até 30 colaboradores.
-- Pro: tudo liberado, sem limites, mais equipe, link do cliente, lembretes e PDF.
-- Toda conta nova tem 14 dias de teste do Pro (contados da criação do espaço).
-- A assinatura vale para o ESPAÇO inteiro (o dono assina e a equipe toda usa).

create table public.assinaturas (
  espaco_id uuid primary key references public.espacos (id) on delete cascade,
  cliente_stripe text unique,
  assinatura_stripe text unique,
  status text not null default 'sem',           -- status da Stripe: active, trialing, past_due, canceled...
  ciclo text check (ciclo in ('mensal', 'anual')),
  periodo_fim timestamptz,
  cancelar_no_fim boolean not null default false,
  atualizado_em timestamptz not null default now()
);
alter table public.assinaturas enable row level security;
-- só leitura para a equipe; quem grava é a função "assinatura" (service role) com os dados da Stripe
create policy "membro vê a assinatura" on public.assinaturas for select to authenticated using (espaco_id = (select public.meu_espaco()));

-- Plano de um espaço: {"tipo": "pro" | "teste" | "gratis", "ate": data, ...}
create or replace function public.plano_de(p_espaco uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  a public.assinaturas;
  criado timestamptz;
begin
  if p_espaco is null then return jsonb_build_object('tipo', 'gratis'); end if;
  select * into a from public.assinaturas where espaco_id = p_espaco;
  -- past_due: a Stripe ainda está tentando cobrar; mantém o Pro enquanto isso
  if a.status in ('active', 'trialing', 'past_due') and (a.periodo_fim is null or a.periodo_fim > now() - interval '3 days') then
    return jsonb_build_object('tipo', 'pro', 'ate', a.periodo_fim, 'status', a.status, 'ciclo', a.ciclo, 'cancelar_no_fim', a.cancelar_no_fim, 'assinante', true);
  end if;
  -- cortesia: espaço do administrador do TST na Mão
  if exists (select 1 from public.membros m join public.administradores ad on ad.user_id = m.user_id where m.espaco_id = p_espaco and m.papel = 'dono') then
    return jsonb_build_object('tipo', 'pro', 'cortesia', true);
  end if;
  select criado_em into criado from public.espacos where id = p_espaco;
  if criado + interval '14 days' > now() then
    return jsonb_build_object('tipo', 'teste', 'ate', criado + interval '14 days', 'tem_cliente', a.cliente_stripe is not null);
  end if;
  return jsonb_build_object('tipo', 'gratis', 'status', a.status, 'tem_cliente', a.cliente_stripe is not null);
end $$;

create or replace function public.plano_pago(p_espaco uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.plano_de(p_espaco)->>'tipo') <> 'gratis'
$$;

create or replace function public.meu_plano()
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.plano_de(public.meu_espaco())
$$;

revoke execute on function public.plano_de(uuid) from public, anon, authenticated;
grant execute on function public.plano_de(uuid) to service_role;
revoke execute on function public.plano_pago(uuid) from public, anon;
grant execute on function public.plano_pago(uuid) to authenticated, service_role;
revoke execute on function public.meu_plano() from public, anon;
grant execute on function public.meu_plano() to authenticated;

-- Salvar: no plano grátis não deixa PASSAR dos limites (1 empresa, 30 colaboradores).
-- Quem já tinha mais (ex.: fim do teste) continua salvando, só não aumenta.
create or replace function public.salvar_espaco(p_dados jsonb, p_versao_base bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  esp uuid := public.meu_espaco();
  antes jsonb;
  nova bigint;
  n int;
begin
  if esp is null then raise exception 'sem espaço'; end if;
  if not public.plano_pago(esp) then
    select dados into antes from public.espacos where id = esp;
    n := jsonb_array_length(coalesce(p_dados->'empresas', '[]'::jsonb));
    if n > greatest(1, jsonb_array_length(coalesce(antes->'empresas', '[]'::jsonb))) then
      raise exception 'limite do plano gratuito: 1 empresa';
    end if;
    n := jsonb_array_length(coalesce(p_dados->'colaboradores', '[]'::jsonb));
    if n > greatest(30, jsonb_array_length(coalesce(antes->'colaboradores', '[]'::jsonb))) then
      raise exception 'limite do plano gratuito: 30 colaboradores';
    end if;
  end if;
  update public.espacos set dados = p_dados, versao = versao + 1, atualizado_em = now()
   where id = esp and versao = coalesce(p_versao_base, 0)
  returning versao into nova;
  return nova;
end $$;

-- Convite de equipe é do Pro
create or replace function public.gerar_convite()
returns text language plpgsql security definer set search_path = '' as $$
declare
  codigo text := upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
begin
  if not exists (select 1 from public.membros where user_id = auth.uid() and papel = 'dono') then
    raise exception 'só o dono da equipe pode convidar';
  end if;
  if not public.plano_pago(public.meu_espaco()) then
    raise exception 'a equipe é um recurso do plano Pro';
  end if;
  update public.espacos set codigo_convite = codigo where id = public.meu_espaco();
  return codigo;
end $$;

-- Link do cliente (portal) é do Pro
drop policy "membro cria link" on public.portais;
create policy "membro cria link" on public.portais for insert to authenticated
  with check (espaco_id = (select public.meu_espaco()) and criado_por = (select auth.uid()) and public.plano_pago(espaco_id));

-- Grava (ou troca) um segredo no cofre: usado para o segredo do webhook da Stripe.
create or replace function public.gravar_segredo(p_nome text, p_valor text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sid uuid;
begin
  select id into sid from vault.secrets where name = p_nome;
  if sid is null then perform vault.create_secret(p_valor, p_nome);
  else perform vault.update_secret(sid, p_valor);
  end if;
end $$;
revoke execute on function public.gravar_segredo(text, text) from public, anon, authenticated;
grant execute on function public.gravar_segredo(text, text) to service_role;
