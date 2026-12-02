// Lembretes por notificação (Web Push).
//  GET               → chave pública VAPID (cria o par na 1ª vez e guarda no cofre do banco)
//  POST {acao:"semanal"} com x-cron-token → toda segunda, resumo do que vence na semana para cada inscrição
//  POST {acao:"teste"} com o login do usuário → notificação de teste para os aparelhos dele
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.0'
import webpush from 'npm:web-push@3.6.7'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// deno-lint-ignore no-explicit-any
type R = Record<string, any>

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0))

async function chavesVapid(admin: SupabaseClient) {
  let pub = (await admin.rpc('segredo', { p_nome: 'vapid_publica' })).data as string | null
  let priv = (await admin.rpc('segredo', { p_nome: 'vapid_privada' })).data as string | null
  if (!pub || !priv) {
    const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
    const jwk = await crypto.subtle.exportKey('jwk', par.privateKey)
    priv = jwk.d!
    pub = b64url(new Uint8Array([4, ...deB64url(jwk.x!), ...deB64url(jwk.y!)]))
    await admin.rpc('guardar_segredo', { p_nome: 'vapid_privada', p_valor: priv })
    await admin.rpc('guardar_segredo', { p_nome: 'vapid_publica', p_valor: pub })
    // se outra execução gravou antes, vale a do cofre
    pub = (await admin.rpc('segredo', { p_nome: 'vapid_publica' })).data as string
    priv = (await admin.rpc('segredo', { p_nome: 'vapid_privada' })).data as string
  }
  return { pub, priv }
}

const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const addDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

function ultimos(l: R[], chave: (x: R) => string) {
  const m = new Map<string, R>()
  for (const x of l) { const a = m.get(chave(x)); if (!a || String(x.data) > String(a.data)) m.set(chave(x), x) }
  return [...m.values()]
}

/** O que está vencido ou vence nos próximos 7 dias, e as ações atrasadas. */
function resumoDaSemana(d: R) {
  const hoje = hojeBR()
  const fim = addDias(hoje, 7)
  const ativos = new Set((d.colaboradores ?? []).filter((c: R) => c.status !== 'Desligado').map((c: R) => c.id))
  const datas: string[] = []
  for (const t of ultimos((d.treinamentos ?? []).filter((t: R) => ativos.has(t.colaboradorId)), (t) => t.colaboradorId + '|' + t.curso)) if (t.validade) datas.push(t.validade)
  for (const a of ultimos((d.asos ?? []).filter((a: R) => ativos.has(a.colaboradorId) && a.validade), (a) => a.colaboradorId)) datas.push(a.validade)
  for (const e of d.epis ?? []) if (e.validadeCa) datas.push(e.validadeCa)
  for (const x of (d.extintores ?? []).filter((x: R) => x.status !== 'Baixado')) { if (x.proximaRecarga) datas.push(x.proximaRecarga); if (x.proximoTeste) datas.push(x.proximoTeste) }
  for (const q of (d.equipamentos ?? []).filter((q: R) => q.status === 'Em uso')) for (const v of [q.proximaInspecao, q.proximaCalibracao, q.fimVidaUtil]) if (v) datas.push(v)
  const vencidos = datas.filter((v) => v < hoje).length
  const naSemana = datas.filter((v) => v >= hoje && v <= fim).length
  const acoes = (d.acoes ?? []).filter((a: R) => a.status !== 'Concluída' && a.quando)
  const atrasadas = acoes.filter((a: R) => a.quando < hoje).length
  const acoesSemana = acoes.filter((a: R) => a.quando >= hoje && a.quando <= fim).length
  const partes: string[] = []
  if (vencidos) partes.push(`${vencidos} item(ns) vencido(s)`)
  if (naSemana) partes.push(`${naSemana} vence(m) até ${br(fim)}`)
  if (atrasadas) partes.push(`${atrasadas} ação(ões) atrasada(s)`)
  if (acoesSemana) partes.push(`${acoesSemana} ação(ões) com prazo na semana`)
  return partes.length ? partes.join(' · ') : null
}

async function enviar(admin: SupabaseClient, inscricoes: R[], titulo: string, corpo: string) {
  let enviadas = 0
  for (const i of inscricoes) {
    try {
      await webpush.sendNotification({ endpoint: i.endpoint, keys: i.chaves }, JSON.stringify({ titulo, corpo, url: './#/app/agenda' }), { TTL: 60 * 60 * 24 })
      enviadas++
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) await admin.from('inscricoes_push').delete().eq('endpoint', i.endpoint) // aparelho cancelou
      else console.error('push', status, (e as Error).message)
    }
  }
  return enviadas
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { pub, priv } = await chavesVapid(admin)
  if (req.method === 'GET') return resposta(200, { chavePublica: pub })
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido' })
  webpush.setVapidDetails('https://tstnamao.com.br', pub, priv)

  const corpo = await req.json().catch(() => ({}))

  if (corpo.acao === 'semanal') {
    const token = (await admin.rpc('segredo', { p_nome: 'cron_token' })).data
    if (!token || req.headers.get('x-cron-token') !== token) return resposta(401, { erro: 'não autorizado' })
    const { data: inscricoes } = await admin.from('inscricoes_push').select('endpoint, chaves, espaco_id')
    const porEspaco = new Map<string, R[]>()
    for (const i of inscricoes ?? []) porEspaco.set(i.espaco_id, [...(porEspaco.get(i.espaco_id) ?? []), i])
    let total = 0
    for (const [espacoId, lista] of porEspaco) {
      // lembretes são do plano Pro (ou do teste de 14 dias)
      if (!(await admin.rpc('plano_pago', { p_espaco: espacoId })).data) continue
      const { data: esp } = await admin.from('espacos').select('dados').eq('id', espacoId).single()
      const texto = resumoDaSemana(esp?.dados ?? {})
      if (texto) total += await enviar(admin, lista, 'TST na Mão · sua semana', texto)
    }
    return resposta(200, { ok: true, enviadas: total })
  }

  if (corpo.acao === 'teste') {
    const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: u } = await admin.auth.getUser(jwt)
    if (!u?.user) return resposta(401, { erro: 'Entre na conta para testar.' })
    const { data: inscricoes } = await admin.from('inscricoes_push').select('endpoint, chaves, espaco_id').eq('user_id', u.user.id)
    if (!inscricoes?.length) return resposta(400, { erro: 'Este aparelho ainda não ativou os lembretes.' })
    if (!(await admin.rpc('plano_pago', { p_espaco: inscricoes[0].espaco_id })).data) return resposta(402, { erro: 'Os lembretes são do plano Pro.' })
    const { data: esp } = await admin.from('espacos').select('dados').eq('id', inscricoes[0].espaco_id).single()
    const texto = resumoDaSemana(esp?.dados ?? {}) ?? 'Nada vencendo nesta semana. Tudo em dia!'
    const n = await enviar(admin, inscricoes, 'TST na Mão · teste de lembrete', texto)
    return resposta(200, { ok: true, enviadas: n })
  }

  return resposta(400, { erro: 'Ação desconhecida' })
})
