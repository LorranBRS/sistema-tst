-- Segredos no cofre (vault), agendamento semanal dos lembretes e troca do código de recuperação.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.segredo(p_nome text)
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = p_nome limit 1
$$;

create or replace function public.guardar_segredo(p_nome text, p_valor text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from vault.secrets where name = p_nome) then return; end if;
  perform vault.create_secret(p_valor, p_nome);
end $$;

create or replace function public.trocar_codigo_recuperacao(p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  bruto text := upper(encode(extensions.gen_random_bytes(8), 'hex'));
  codigo text := substr(bruto, 1, 4) || '-' || substr(bruto, 5, 4) || '-' || substr(bruto, 9, 4) || '-' || substr(bruto, 13, 4);
begin
  insert into public.codigos_recuperacao (user_id, hash) values (p_user, extensions.digest(replace(codigo, '-', ''), 'sha256'))
  on conflict (user_id) do update set hash = excluded.hash, criado_em = now();
  return codigo;
end $$;

revoke execute on function public.segredo(text), public.guardar_segredo(text, text), public.trocar_codigo_recuperacao(uuid) from public, anon, authenticated;
grant execute on function public.segredo(text), public.guardar_segredo(text, text), public.trocar_codigo_recuperacao(uuid) to service_role;

-- token que o agendador usa para chamar a função de lembretes (gerado no banco, nunca sai dele)
select public.guardar_segredo('cron_token', encode(extensions.gen_random_bytes(32), 'hex'));

-- toda segunda-feira às 08:00 de Brasília (11:00 UTC)
select cron.schedule(
  'lembretes-semanais',
  '0 11 * * 1',
  $$
  select net.http_post(
    url := 'https://ruxawyfsyguqcstblpno.supabase.co/functions/v1/lembretes',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_token')),
    body := '{"acao":"semanal"}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
