// Portal do cliente: com o link (token) gerado pelo técnico, devolve um resumo SÓ DE LEITURA de uma empresa:
// pendências de treinamentos e ASOs, extintores, equipamentos, plano de ação e últimas inspeções.
// Nada de dados pessoais além do nome e da função dos colaboradores. O responsável técnico é o dono da equipe.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}
const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

// deno-lint-ignore no-explicit-any
type R = Record<string, any>

const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const addDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }

function ultimos(l: R[], chave: (x: R) => string) {
  const m = new Map<string, R>()
  for (const x of l) { const a = m.get(chave(x)); if (!a || String(x.data) > String(a.data)) m.set(chave(x), x) }
  return [...m.values()]
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const token = new URL(req.url).searchParams.get('token') ?? ''
  if (!/^[0-9a-f]{36}$/.test(token)) return resposta(404, { erro: 'Link inválido.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: portal } = await admin.from('portais').select('espaco_id, empresa_id').eq('token', token).maybeSingle()
  if (!portal) return resposta(404, { erro: 'Este link foi desativado ou não existe.' })
  if (!(await admin.rpc('plano_pago', { p_espaco: portal.espaco_id })).data) return resposta(404, { erro: 'Este link está pausado. Peça ao seu técnico de segurança para reativá-lo.' })
  const { data: esp } = await admin.from('espacos').select('dados, atualizado_em').eq('id', portal.espaco_id).single()
  const { data: dono } = await admin.from('membros').select('nome, perfil').eq('espaco_id', portal.espaco_id).eq('papel', 'dono').maybeSingle()
  const d: R = esp?.dados ?? {}
  const empresa = (d.empresas ?? []).find((e: R) => e.id === portal.empresa_id)
  if (!empresa) return resposta(404, { erro: 'Empresa não encontrada.' })

  const hoje = hojeBR()
  const alerta = Number(d.config?.alertaDias) || 30
  const limite = addDias(hoje, alerta)
  const situacao = (v?: string) => (!v ? null : v < hoje ? 'vencido' : v <= limite ? 'avencer' : 'ok')
  const colabs: R[] = (d.colaboradores ?? []).filter((c: R) => c.empresaId === empresa.id && c.status !== 'Desligado')
  const ids = new Set(colabs.map((c) => c.id))
  const pessoa = (id: string) => colabs.find((c) => c.id === id)

  const pendencias: R[] = []
  for (const t of ultimos((d.treinamentos ?? []).filter((t: R) => ids.has(t.colaboradorId)), (t) => t.colaboradorId + '|' + t.curso)) {
    const s = situacao(t.validade)
    if (s && s !== 'ok') pendencias.push({ tipo: 'Treinamento', titulo: t.curso, pessoa: pessoa(t.colaboradorId)?.nome, funcao: pessoa(t.colaboradorId)?.funcao, data: t.validade, situacao: s })
  }
  for (const a of ultimos((d.asos ?? []).filter((a: R) => ids.has(a.colaboradorId) && a.validade), (a) => a.colaboradorId)) {
    const s = situacao(a.validade)
    if (s && s !== 'ok') pendencias.push({ tipo: 'ASO', titulo: 'Exame periódico', pessoa: pessoa(a.colaboradorId)?.nome, funcao: pessoa(a.colaboradorId)?.funcao, data: a.validade, situacao: s })
  }
  const extintores = (d.extintores ?? []).filter((x: R) => x.empresaId === empresa.id && x.status !== 'Baixado').map((x: R) => ({
    numero: x.numero, tipo: x.tipo, local: x.local, recarga: x.proximaRecarga, teste: x.proximoTeste,
    situacao: [situacao(x.proximaRecarga), situacao(x.proximoTeste)].includes('vencido') ? 'vencido' : [situacao(x.proximaRecarga), situacao(x.proximoTeste)].includes('avencer') ? 'avencer' : 'ok',
  }))
  const equipamentos = (d.equipamentos ?? []).filter((q: R) => q.empresaId === empresa.id && q.status !== 'Descartado').map((q: R) => {
    const ss = [situacao(q.proximaInspecao), situacao(q.proximaCalibracao), situacao(q.fimVidaUtil)]
    return { nome: `${q.tipo} ${q.numeroSerie}`, local: q.local, status: q.status, situacao: q.status === 'Bloqueado' || ss.includes('vencido') ? 'vencido' : ss.includes('avencer') ? 'avencer' : 'ok' }
  })
  const acoes = (d.acoes ?? []).filter((a: R) => a.empresaId === empresa.id && a.status !== 'Concluída')
    .map((a: R) => ({ oque: a.oque, quem: a.quem, quando: a.quando, status: a.status, prioridade: a.prioridade, atrasada: a.quando && a.quando < hoje }))
    .sort((a: R, b: R) => String(a.quando).localeCompare(String(b.quando)))
  const inspecoes = (d.inspecoes ?? []).filter((i: R) => i.empresaId === empresa.id && i.status === 'Concluída')
    .sort((a: R, b: R) => String(b.data).localeCompare(String(a.data))).slice(0, 6)
    .map((i: R) => { const c = i.itens.filter((x: R) => x.resposta === 'C').length; const nc = i.itens.filter((x: R) => x.resposta === 'NC').length; return { titulo: i.titulo, local: i.local, data: i.data, conformidade: c + nc ? Math.round((c / (c + nc)) * 100) : null, naoConformes: nc } })
  const acidentes = (d.ocorrencias ?? []).filter((o: R) => o.empresaId === empresa.id && /acidente/i.test(o.tipo)).map((o: R) => o.data).sort()
  const ultimoAcidente = acidentes[acidentes.length - 1] ?? null

  return resposta(200, {
    empresa: { nome: empresa.nome, cnpj: empresa.cnpj, logo: empresa.logo ?? null },
    tecnico: { nome: dono?.perfil?.tecnico || dono?.nome || '', registro: dono?.perfil?.registro ?? '', logo: d.config?.logo ?? null },
    hoje, atualizadoEm: esp?.atualizado_em, alertaDias: alerta,
    colaboradoresAtivos: colabs.length,
    diasSemAcidente: ultimoAcidente ? Math.round((Date.parse(hoje) - Date.parse(ultimoAcidente)) / 86400000) : null,
    pendencias: pendencias.sort((a, b) => String(a.data).localeCompare(String(b.data))),
    extintores, equipamentos, acoes, inspecoes,
  })
})
