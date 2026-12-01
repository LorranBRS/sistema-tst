-- TST na Mão – v2.0: dados por ESPAÇO (conta individual ou equipe), convites, portal do cliente,
-- lembretes por notificação, código de recuperação de senha e limite de tentativas.
-- Substitui a tabela dados_usuario da 001 (ainda sem usuários quando esta migração foi aplicada).

drop function if exists public.salvar_dados(jsonb, bigint);
drop table if exists public.dados_usuario;
drop policy if exists "fotos: dono lê" on storage.objects;
drop policy if exists "fotos: dono envia" on storage.objects;
drop policy if exists "fotos: dono substitui" on storage.objects;
drop policy if exists "fotos: dono apaga" on storage.objects;

/* ---------- espaços e membros ---------- */
create table public.espacos (
  id uuid primary key default gen_random_uuid(),
  nome text not null default 'Minha conta',
  dados jsonb not null default '{}'::jsonb,
  versao bigint not null default 0,
  atualizado_em timestamptz not null default now(),
  codigo_convite text unique,
  criado_em timestamptz not null default now()
);

create table public.membros (
  espaco_id uuid not null references public.espacos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  papel text not null check (papel in ('dono', 'tecnico')),
  nome text not null default '',
  login text not null default '',
  entrou_em timestamptz not null default now(),
  primary key (espaco_id, user_id),
  unique (user_id) -- cada pessoa está em um espaço por vez
);

alter table public.espacos enable row level security;
alter table public.membros enable row level security;

-- o espaço de quem está logado (null se ainda não tem)
create or replace function public.meu_espaco()
returns uuid language sql stable security definer set search_path = '' as $$
  select espaco_id from public.membros where user_id = (select auth.uid())
$$;

create policy "membro lê o espaço" on public.espacos for select to authenticated using (id = (select public.meu_espaco()));
create policy "membro vê a equipe" on public.membros for select to authenticated using (espaco_id = (select public.meu_espaco()));

-- Garante que a pessoa tenha um espaço (cria o individual na primeira vez). Devolve o id.
create or replace function public.garantir_espaco()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  eu uuid := auth.uid();
  esp uuid;
  meta jsonb;
begin
  if eu is null then raise exception 'sem login'; end if;
  select espaco_id into esp from public.membros where user_id = eu;
  if esp is not null then return esp; end if;
  select raw_user_meta_data into meta from auth.users where id = eu;
  insert into public.espacos (nome) values (coalesce(nullif(meta->>'nome', ''), 'Minha conta')) returning id into esp;
  insert into public.membros (espaco_id, user_id, papel, nome, login)
  values (esp, eu, 'dono', coalesce(meta->>'nome', ''), coalesce(meta->>'telefone', (select email from auth.users where id = eu)));
  return esp;
end $$;

-- Salva os dados do espaço se a versão bater; devolve a nova versão ou null (outro aparelho salvou antes).
create or replace function public.salvar_espaco(p_dados jsonb, p_versao_base bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  esp uuid := public.meu_espaco();
  nova bigint;
begin
  if esp is null then raise exception 'sem espaço'; end if;
  update public.espacos set dados = p_dados, versao = versao + 1, atualizado_em = now()
   where id = esp and versao = coalesce(p_versao_base, 0)
  returning versao into nova;
  return nova;
end $$;

/* ---------- convites ---------- */
create or replace function public.gerar_convite()
returns text language plpgsql security definer set search_path = '' as $$
declare
  codigo text := upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
begin
  if not exists (select 1 from public.membros where user_id = auth.uid() and papel = 'dono') then
    raise exception 'só o dono da equipe pode convidar';
  end if;
  update public.espacos set codigo_convite = codigo where id = public.meu_espaco();
  return codigo;
end $$;

create or replace function public.cancelar_convite()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.membros where user_id = auth.uid() and papel = 'dono') then
    raise exception 'só o dono da equipe pode cancelar o convite';
  end if;
  update public.espacos set codigo_convite = null where id = public.meu_espaco();
end $$;

-- Entra na equipe do convite. Se a pessoa era dona de um espaço só dela, ele é apagado (o app confirma antes).
create or replace function public.entrar_na_equipe(p_codigo text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  eu uuid := auth.uid();
  destino uuid;
  atual uuid;
  meta jsonb;
begin
  if eu is null then raise exception 'sem login'; end if;
  select id into destino from public.espacos where codigo_convite = upper(trim(p_codigo));
  if destino is null then raise exception 'convite inválido ou cancelado'; end if;
  select espaco_id into atual from public.membros where user_id = eu;
  if atual = destino then return destino; end if;
  if atual is not null then
    if exists (select 1 from public.membros where espaco_id = atual and user_id <> eu) then
      raise exception 'você já participa de outra equipe; saia dela antes';
    end if;
    delete from public.espacos where id = atual; -- espaço individual (cascata remove o membro)
  end if;
  select raw_user_meta_data into meta from auth.users where id = eu;
  insert into public.membros (espaco_id, user_id, papel, nome, login)
  values (destino, eu, 'tecnico', coalesce(meta->>'nome', ''), coalesce(meta->>'telefone', (select email from auth.users where id = eu)));
  return destino;
end $$;

-- Sai da equipe (técnico) ou remove alguém (dono). Quem sai ganha um espaço individual vazio no próximo login.
create or replace function public.remover_da_equipe(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  eu uuid := auth.uid();
  esp uuid := public.meu_espaco();
begin
  if p_user = eu then
    if exists (select 1 from public.membros where user_id = eu and papel = 'dono') then
      raise exception 'o dono não pode sair da própria equipe';
    end if;
  elsif not exists (select 1 from public.membros where user_id = eu and espaco_id = esp and papel = 'dono') then
    raise exception 'só o dono pode remover técnicos';
  end if;
  delete from public.membros where espaco_id = esp and user_id = p_user and papel <> 'dono';
end $$;

create or replace function public.renomear_espaco(p_nome text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.membros where user_id = auth.uid() and papel = 'dono') then
    raise exception 'só o dono pode renomear';
  end if;
  update public.espacos set nome = left(trim(p_nome), 80) where id = public.meu_espaco();
end $$;

/* ---------- portal do cliente (link só de leitura por empresa) ---------- */
create table public.portais (
  token text primary key default encode(extensions.gen_random_bytes(18), 'hex'),
  espaco_id uuid not null references public.espacos (id) on delete cascade,
  empresa_id text not null,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (espaco_id, empresa_id)
);
alter table public.portais enable row level security;
create policy "membro vê os links" on public.portais for select to authenticated using (espaco_id = (select public.meu_espaco()));
create policy "membro cria link" on public.portais for insert to authenticated with check (espaco_id = (select public.meu_espaco()) and criado_por = (select auth.uid()));
create policy "membro apaga link" on public.portais for delete to authenticated using (espaco_id = (select public.meu_espaco()));

/* ---------- notificações (lembretes) ---------- */
create table public.inscricoes_push (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  espaco_id uuid not null references public.espacos (id) on delete cascade,
  chaves jsonb not null,
  criado_em timestamptz not null default now()
);
alter table public.inscricoes_push enable row level security;
create policy "dono da inscrição lê" on public.inscricoes_push for select to authenticated using (user_id = (select auth.uid()));
create policy "dono da inscrição cria" on public.inscricoes_push for insert to authenticated with check (user_id = (select auth.uid()) and espaco_id = (select public.meu_espaco()));
create policy "dono da inscrição apaga" on public.inscricoes_push for delete to authenticated using (user_id = (select auth.uid()));

/* ---------- código de recuperação de senha ---------- */
create table public.codigos_recuperacao (
  user_id uuid primary key references auth.users (id) on delete cascade,
  hash bytea not null,
  criado_em timestamptz not null default now()
);
alter table public.codigos_recuperacao enable row level security; -- sem políticas: só o servidor acessa

create or replace function public.novo_codigo_recuperacao()
returns text language plpgsql security definer set search_path = '' as $$
declare
  bruto text := upper(encode(extensions.gen_random_bytes(8), 'hex'));
  codigo text := substr(bruto, 1, 4) || '-' || substr(bruto, 5, 4) || '-' || substr(bruto, 9, 4) || '-' || substr(bruto, 13, 4);
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  insert into public.codigos_recuperacao (user_id, hash) values (auth.uid(), extensions.digest(replace(codigo, '-', ''), 'sha256'))
  on conflict (user_id) do update set hash = excluded.hash, criado_em = now();
  return codigo;
end $$;

create or replace function public.tem_codigo_recuperacao()
returns timestamptz language sql stable security definer set search_path = '' as $$
  select criado_em from public.codigos_recuperacao where user_id = (select auth.uid())
$$;

-- Usado só pela função de recuperação (chave de serviço): confere o código do login e devolve o id do usuário.
create or replace function public.conferir_codigo_recuperacao(p_email text, p_codigo text)
returns uuid language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u join public.codigos_recuperacao c on c.user_id = u.id
   where lower(u.email) = lower(p_email)
     and c.hash = extensions.digest(upper(regexp_replace(p_codigo, '[^0-9A-Fa-f]', '', 'g')), 'sha256')
$$;

/* ---------- limite de tentativas (cadastro e recuperação) ---------- */
create table public.tentativas (
  chave text not null,
  em timestamptz not null default now()
);
create index on public.tentativas (chave, em);
alter table public.tentativas enable row level security; -- sem políticas: só o servidor acessa

-- Registra uma tentativa e diz se ainda está dentro do limite na janela.
create or replace function public.pode_tentar(p_chave text, p_limite int, p_janela interval)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.tentativas where em < now() - interval '1 day';
  select count(*) into n from public.tentativas where chave = p_chave and em > now() - p_janela;
  if n >= p_limite then return false; end if;
  insert into public.tentativas (chave) values (p_chave);
  return true;
end $$;

/* ---------- permissões das funções ---------- */
revoke execute on function public.meu_espaco(), public.garantir_espaco(), public.salvar_espaco(jsonb, bigint), public.gerar_convite(),
  public.cancelar_convite(), public.entrar_na_equipe(text), public.remover_da_equipe(uuid), public.renomear_espaco(text),
  public.novo_codigo_recuperacao(), public.tem_codigo_recuperacao(), public.conferir_codigo_recuperacao(text, text),
  public.pode_tentar(text, int, interval) from public, anon;
grant execute on function public.meu_espaco(), public.garantir_espaco(), public.salvar_espaco(jsonb, bigint), public.gerar_convite(),
  public.cancelar_convite(), public.entrar_na_equipe(text), public.remover_da_equipe(uuid), public.renomear_espaco(text),
  public.novo_codigo_recuperacao(), public.tem_codigo_recuperacao() to authenticated;
revoke execute on function public.conferir_codigo_recuperacao(text, text), public.pode_tentar(text, int, interval) from authenticated;
grant execute on function public.conferir_codigo_recuperacao(text, text), public.pode_tentar(text, int, interval) to service_role;

/* ---------- fotos: pasta = id do espaço ---------- */
create policy "fotos: equipe lê" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select public.meu_espaco())::text);
create policy "fotos: equipe envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select public.meu_espaco())::text);
create policy "fotos: equipe substitui" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select public.meu_espaco())::text);
create policy "fotos: equipe apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select public.meu_espaco())::text);
