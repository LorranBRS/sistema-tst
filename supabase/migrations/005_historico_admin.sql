-- Histórico de alterações (quem criou/alterou/apagou o quê) e painel do administrador do TST na Mão.

/* ---------- histórico: só se lê e se acrescenta (nunca se altera ou apaga) ---------- */
create table public.historico (
  id bigint generated always as identity primary key,
  espaco_id uuid not null references public.espacos (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  autor text not null default '',
  colecao text not null,
  registro_id text,
  acao text not null check (acao in ('criou', 'alterou', 'apagou', 'importou')),
  resumo text not null default '',
  campos text[] not null default '{}',
  em timestamptz not null default now()
);
create index historico_espaco_em on public.historico (espaco_id, em desc);
create index historico_registro on public.historico (espaco_id, registro_id);
alter table public.historico enable row level security;
create policy "equipe lê o histórico" on public.historico for select to authenticated using (espaco_id = (select public.meu_espaco()));
create policy "membro registra o que fez" on public.historico for insert to authenticated
  with check (espaco_id = (select public.meu_espaco()) and user_id = (select auth.uid()));

/* ---------- administradores ---------- */
create table public.administradores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  desde timestamptz not null default now()
);
alter table public.administradores enable row level security; -- sem políticas: só funções

create or replace function public.sou_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.administradores where user_id = (select auth.uid()))
$$;

create or replace function public.admin_resumo()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.sou_admin() then raise exception 'acesso negado'; end if;
  return jsonb_build_object(
    'usuarios', (select count(*) from auth.users),
    'ativos7', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'ativos30', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'novos30', (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'bloqueados', (select count(*) from auth.users where banned_until > now()),
    'espacos', (select count(*) from public.espacos),
    'equipes', (select count(*) from public.espacos e where (select count(*) from public.membros m where m.espaco_id = e.id) > 1),
    'portais', (select count(*) from public.portais),
    'lembretes', (select count(*) from public.inscricoes_push),
    'edicoes7', (select count(*) from public.historico where em > now() - interval '7 days'),
    'cadastrosPorDia', coalesce((
      select jsonb_agg(jsonb_build_object('dia', dia, 'n', n) order by dia)
      from (select (created_at at time zone 'America/Sao_Paulo')::date dia, count(*) n from auth.users
            where created_at > now() - interval '30 days' group by 1) x), '[]'::jsonb),
    'edicoesPorDia', coalesce((
      select jsonb_agg(jsonb_build_object('dia', dia, 'n', n) order by dia)
      from (select (em at time zone 'America/Sao_Paulo')::date dia, count(*) n from public.historico
            where em > now() - interval '30 days' group by 1) x), '[]'::jsonb)
  );
end $$;

create or replace function public.admin_usuarios()
returns table (
  user_id uuid, nome text, login text, criado_em timestamptz, ultimo_acesso timestamptz, bloqueado boolean,
  equipe text, papel text, membros int, empresas int, colaboradores int, tamanho_kb int, dados_em timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.sou_admin() then raise exception 'acesso negado'; end if;
  return query
  select u.id, coalesce(m.nome, u.raw_user_meta_data->>'nome', ''), coalesce(u.raw_user_meta_data->>'telefone', u.email)::text,
         u.created_at, u.last_sign_in_at, coalesce(u.banned_until > now(), false),
         e.nome, m.papel, (select count(*)::int from public.membros x where x.espaco_id = e.id),
         coalesce(jsonb_array_length(e.dados->'empresas'), 0), coalesce(jsonb_array_length(e.dados->'colaboradores'), 0),
         (pg_column_size(e.dados) / 1024)::int, e.atualizado_em
    from auth.users u
    left join public.membros m on m.user_id = u.id
    left join public.espacos e on e.id = m.espaco_id
   order by u.created_at desc;
end $$;

create or replace function public.admin_bloquear(p_user uuid, p_bloquear boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.sou_admin() then raise exception 'acesso negado'; end if;
  if p_user = auth.uid() then raise exception 'você não pode bloquear a própria conta'; end if;
  -- data bem no futuro (o serviço de login não aceita "infinity")
  update auth.users set banned_until = case when p_bloquear then now() + interval '100 years' else null end where id = p_user;
  if p_bloquear then delete from auth.sessions where user_id = p_user; end if; -- derruba os logins ativos
end $$;

revoke execute on function public.sou_admin(), public.admin_resumo(), public.admin_usuarios(), public.admin_bloquear(uuid, boolean) from public, anon;
grant execute on function public.sou_admin(), public.admin_resumo(), public.admin_usuarios(), public.admin_bloquear(uuid, boolean) to authenticated;
