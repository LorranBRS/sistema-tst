// Conta, equipe e sincronização com a nuvem (Supabase).
// Os dados ficam num ESPAÇO: o individual de cada pessoa ou o de uma equipe (vários técnicos).
// Cada mudança vai para a nuvem alguns segundos depois; se outro aparelho salvou antes,
// as duas versões são MESCLADAS (mesclar.ts) em vez de uma apagar a outra.
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { db, ouvirMudancasLocais } from './store'
import { apagarTodasFotos, idsDasFotos, lerFoto, restaurarFotos } from './fotos'
import { mesclar } from './mesclar'
import { diferencas, type Mudanca } from './historico'
import type { DB } from './types'

const URL_NUVEM = import.meta.env.VITE_SUPABASE_URL as string | undefined
const CHAVE_NUVEM = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const nuvemConfigurada = Boolean(URL_NUVEM && CHAVE_NUVEM)

export const sb: SupabaseClient | null = nuvemConfigurada
  ? createClient(URL_NUVEM!, CHAVE_NUVEM!, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null

export type StatusNuvem = 'sem-conta' | 'sincronizando' | 'em-dia' | 'pendente' | 'offline' | 'erro'

export interface Membro { user_id: string; papel: 'dono' | 'tecnico'; nome: string; login: string; entrou_em: string }
export interface Espaco { id: string; nome: string; codigo_convite: string | null; papel: 'dono' | 'tecnico'; membros: Membro[] }

interface EstadoNuvem {
  pronto: boolean
  sessao: Session | null
  status: StatusNuvem
  ultima?: string
  erro?: string
  espaco?: Espaco | null
  /** código de recuperação recém-gerado, para mostrar uma única vez */
  codigoNovo?: string
  recuperandoSenha?: boolean
  /** é administrador do TST na Mão (painel do administrador) */
  admin?: boolean
  /** plano do espaço (grátis, teste de 14 dias ou Pro) */
  plano?: PlanoNuvem
}

export interface PlanoNuvem {
  tipo: 'pro' | 'teste' | 'gratis'
  /** fim do teste ou do período pago */
  ate?: string | null
  status?: string
  ciclo?: 'mensal' | 'anual'
  cancelar_no_fim?: boolean
  assinante?: boolean
  cortesia?: boolean
  tem_cliente?: boolean
}

/* ---------- estado observável ---------- */
let estado: EstadoNuvem = { pronto: !nuvemConfigurada, sessao: null, status: 'sem-conta' }
const ouvintes = new Set<() => void>()
function mudar(p: Partial<EstadoNuvem>) {
  estado = { ...estado, ...p }
  ouvintes.forEach((f) => f())
}
export function useNuvem() {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => estado)
}
export const esquecerCodigoNovo = () => mudar({ codigoNovo: undefined })

/* ---------- o que este aparelho sabe da nuvem ---------- */
const CHAVE_META = 'sistema-tst:nuvem'
const CHAVE_BASE = 'sistema-tst:nuvem-base'
interface Meta { userId: string; espacoId: string; versao: number; pendente: boolean; fotosEnviadas: string[] }
function lerMeta(): Meta | null {
  try { return JSON.parse(localStorage.getItem(CHAVE_META) || 'null') } catch { return null }
}
function gravarMeta(m: Meta | null) {
  try { m ? localStorage.setItem(CHAVE_META, JSON.stringify(m)) : localStorage.removeItem(CHAVE_META) } catch { /* sem storage */ }
}
/** Última versão sincronizada (base da mesclagem). */
function lerBase(): Partial<DB> {
  try { return JSON.parse(localStorage.getItem(CHAVE_BASE) || '{}') } catch { return {} }
}
function gravarBase(d: Partial<DB> | null) {
  try { d ? localStorage.setItem(CHAVE_BASE, JSON.stringify(d)) : localStorage.removeItem(CHAVE_BASE) } catch { /* cota cheia: a mesclagem usa base vazia */ }
}

/* ---------- identificação (e-mail ou celular) ---------- */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DOMINIO_TELEFONE = '@telefone.tstnamao.com.br'

export function identificar(entrada: string): { email: string; telefone: string | null } | null {
  const t = entrada.trim().toLowerCase()
  if (EMAIL.test(t)) return { email: t, telefone: null }
  let d = t.replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = '55' + d
  if (d.length < 12 || d.length > 13) return null
  return { email: d + DOMINIO_TELEFONE, telefone: d }
}

export function formatarLogin(login: string) {
  const email = login.includes('@') ? login : ''
  const digitos = email ? (email.endsWith(DOMINIO_TELEFONE) ? email.replace(DOMINIO_TELEFONE, '') : '') : login.replace(/\D/g, '')
  if (!digitos) return email
  const d = digitos.replace(/^55/, '')
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d
}
export const rotuloUsuario = (sessao: Session | null) => formatarLogin(sessao?.user.email ?? '')
export const nomeDoUsuario = (sessao: Session | null) => String(sessao?.user.user_metadata?.nome ?? '')

/* ---------- conta ---------- */
async function chamarFuncao(nome: string, corpo: unknown, metodo = 'POST') {
  let resp: Response
  try {
    resp = await fetch(`${URL_NUVEM}/functions/v1/${nome}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', apikey: CHAVE_NUVEM!, ...(estado.sessao ? { Authorization: `Bearer ${estado.sessao.access_token}` } : {}) },
      body: metodo === 'GET' ? undefined : JSON.stringify(corpo),
    })
  } catch {
    throw new Error('Sem conexão com a internet.')
  }
  const r = await resp.json().catch(() => ({}))
  if (!resp.ok) throw new Error(r.erro || 'Não foi possível concluir agora. Tente de novo.')
  return r
}

export async function entrar(identificador: string, senha: string) {
  if (!sb) throw new Error('Nuvem não configurada')
  const id = identificar(identificador)
  if (!id) throw new Error('Informe um e-mail válido ou um celular com DDD.')
  const { error } = await sb.auth.signInWithPassword({ email: id.email, password: senha })
  if (error) throw new Error(traduzir(error.message))
}

/** Cria a conta (e-mail ou celular + senha), entra e gera o código de recuperação. */
export async function criarConta(identificador: string, senha: string, nome: string, extras: { site: string; tempo: number }) {
  if (!sb) throw new Error('Nuvem não configurada')
  if (!identificar(identificador)) throw new Error('Informe um e-mail válido ou um celular com DDD.')
  await chamarFuncao('cadastrar', { identificador, senha, nome, ...extras })
  await entrar(identificador, senha)
  const { data } = await sb.rpc('novo_codigo_recuperacao')
  if (typeof data === 'string') mudar({ codigoNovo: data })
}

/** Troca a senha com o código de recuperação; entra e mostra o código novo. */
export async function recuperarSenha(identificador: string, codigo: string, senha: string) {
  const r = await chamarFuncao('recuperar', { identificador, codigo, senha })
  await entrar(identificador, senha)
  if (r.novoCodigo) mudar({ codigoNovo: r.novoCodigo })
}

export async function gerarCodigoRecuperacao() {
  if (!sb) return
  const { data, error } = await sb.rpc('novo_codigo_recuperacao')
  if (error) throw new Error(traduzir(error.message))
  mudar({ codigoNovo: data as string })
}

export async function quandoGerouCodigo(): Promise<string | null> {
  if (!sb) return null
  const { data } = await sb.rpc('tem_codigo_recuperacao')
  return (data as string) ?? null
}

export async function trocarSenha(senha: string) {
  if (!sb) throw new Error('Nuvem não configurada')
  const { error } = await sb.auth.updateUser({ password: senha })
  if (error) throw new Error(traduzir(error.message))
}
export const definirNovaSenha = async (senha: string) => { await trocarSenha(senha); mudar({ recuperandoSenha: false }) }

/** Sai da conta: envia o que falta e apaga os dados deste aparelho. */
export async function sair() {
  if (!sb) return
  if (lerMeta()?.pendente && navigator.onLine) await enviar().catch(() => {})
  if (lerMeta()?.pendente && !confirm('Há alterações que ainda não foram para a nuvem (sem internet). Se sair agora, elas se perdem. Sair mesmo assim?')) return
  await desinscreverAparelho().catch(() => {})
  await sb.auth.signOut({ scope: 'local' })
}

function traduzir(msg: string) {
  const m = msg.toLowerCase()
  if (m.includes('invalid login')) return 'E-mail/celular ou senha incorretos.'
  if (m.includes('banned')) return 'Esta conta foi bloqueada. Fale com o suporte do TST na Mão.'
  if (m.includes('password should be')) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (m.includes('same password') || m.includes('different from the old')) return 'A nova senha precisa ser diferente da atual.'
  if (m.includes('rate limit') || m.includes('security purposes') || m.includes('too many')) return 'Muitas tentativas seguidas. Aguarde um pouco e tente de novo.'
  if (m.includes('limite do plano gratuito')) return 'O plano Grátis permite 1 empresa e 30 colaboradores. Assine o Pro para continuar cadastrando.'
  if (m.includes('recurso do plano pro')) return 'Este recurso é do plano Pro.'
  if (m.includes('row-level security') && m.includes('portais')) return 'O link do cliente é do plano Pro.'
  if (m.includes('failed to fetch') || m.includes('network')) return 'Sem conexão com a nuvem. Verifique a internet.'
  return msg
}

/* ---------- equipe ---------- */
export async function carregarEquipe() {
  if (!sb || !estado.sessao) return
  const espacoId = lerMeta()?.espacoId
  if (!espacoId) return
  const [{ data: esp }, { data: membros }] = await Promise.all([
    sb.from('espacos').select('id, nome, codigo_convite').eq('id', espacoId).maybeSingle(),
    sb.from('membros').select('user_id, papel, nome, login, entrou_em').eq('espaco_id', espacoId).order('entrou_em'),
  ])
  if (!esp) return
  const lista = (membros ?? []) as Membro[]
  const eu = lista.find((m) => m.user_id === estado.sessao!.user.id)
  mudar({ espaco: { ...esp, papel: eu?.papel ?? 'tecnico', membros: lista } as Espaco })
  carregarPlano().catch(() => {})
}

/* ---------- plano e assinatura (Stripe) ---------- */
export async function carregarPlano() {
  if (!sb || !estado.sessao) return
  const { data, error } = await sb.rpc('meu_plano')
  if (!error && data) mudar({ plano: data as PlanoNuvem })
}
/** Abre a página de pagamento da Stripe (assinatura mensal ou anual). */
export async function assinar(ciclo: 'mensal' | 'anual') {
  const r = await chamarFuncao('assinatura', { acao: 'checkout', ciclo })
  location.assign(r.url)
}
/** Abre o portal da Stripe (trocar cartão, ver faturas, cancelar). */
export async function gerenciarAssinatura() {
  const r = await chamarFuncao('assinatura', { acao: 'gerenciar' })
  location.assign(r.url)
}
/** Relê a assinatura na Stripe (ao voltar do pagamento) e atualiza o plano. */
export async function conferirAssinatura() {
  const r = await chamarFuncao('assinatura', { acao: 'sincronizar' })
  if (r.plano) mudar({ plano: r.plano as PlanoNuvem })
  return r.plano as PlanoNuvem | undefined
}

async function rpc(nome: string, args?: Record<string, unknown>) {
  if (!sb) throw new Error('Nuvem não configurada')
  const { data, error } = await sb.rpc(nome, args)
  if (error) throw new Error(traduzir(error.message))
  return data
}

export async function gerarConvite() { await rpc('gerar_convite'); await carregarEquipe() }
export async function cancelarConvite() { await rpc('cancelar_convite'); await carregarEquipe() }
export async function renomearEquipe(nome: string) { await rpc('renomear_espaco', { p_nome: nome }); await carregarEquipe() }
export async function removerDaEquipe(userId: string) { await rpc('remover_da_equipe', { p_user: userId }); await carregarEquipe() }
export const linkDoConvite = (codigo: string) => `${window.location.origin}${window.location.pathname}#/convite/${codigo}`

/** Entra na equipe do convite: os dados deste aparelho passam a ser os da equipe. */
export async function entrarNaEquipe(codigo: string) {
  await rpc('entrar_na_equipe', { p_codigo: codigo })
  await trocarDeEspaco()
}

/** Técnico sai da equipe: volta para uma conta individual vazia. */
export async function sairDaEquipe() {
  await rpc('remover_da_equipe', { p_user: estado.sessao!.user.id })
  await trocarDeEspaco()
}

async function trocarDeEspaco() {
  gravarMeta(null)
  gravarBase(null)
  try { localStorage.removeItem('sistema-tst:perfil-enviado') } catch { /* */ }
  const perfil = perfilLocal() // o técnico leva o próprio perfil (nome, assinatura...) para a equipe nova
  db.limparAparelho()
  db.substituirPelaNuvem({ ...db.estado, config: { ...db.estado.config, ...perfil } })
  await apagarTodasFotos().catch(() => {})
  if (estado.sessao) await aoEntrar(estado.sessao)
}

/* ---------- portal do cliente ---------- */
export interface Portal { token: string; empresa_id: string; criado_em: string }
export const linkDoPortal = (token: string) => `${window.location.origin}${window.location.pathname}#/portal/${token}`

export async function listarPortais(): Promise<Portal[]> {
  if (!sb) return []
  const { data } = await sb.from('portais').select('token, empresa_id, criado_em')
  return (data ?? []) as Portal[]
}
export async function criarPortal(empresaId: string): Promise<Portal> {
  const meta = lerMeta()
  if (!sb || !meta) throw new Error('Entre na conta para gerar o link.')
  const { data, error } = await sb.from('portais').insert({ espaco_id: meta.espacoId, empresa_id: empresaId, criado_por: meta.userId }).select('token, empresa_id, criado_em').single()
  if (error) throw new Error(traduzir(error.message))
  return data as Portal
}
export async function apagarPortal(token: string) {
  if (!sb) return
  const { error } = await sb.from('portais').delete().eq('token', token)
  if (error) throw new Error(traduzir(error.message))
}
/** Dados públicos do portal (não precisa de login). */
export const lerPortal = (token: string) => chamarFuncao(`portal?token=${encodeURIComponent(token)}`, null, 'GET')

/* ---------- lembretes (notificações) ---------- */
export const suportaLembretes = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const deB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0))

export async function aparelhoInscrito() {
  if (!suportaLembretes()) return false
  const reg = await navigator.serviceWorker.getRegistration()
  return Boolean(await reg?.pushManager.getSubscription())
}

export async function ativarLembretes() {
  const meta = lerMeta()
  if (!sb || !meta) throw new Error('Entre na conta primeiro.')
  if (!suportaLembretes()) throw new Error('Este navegador não recebe notificações. No iPhone, instale o app na tela de início primeiro.')
  const permissao = await Notification.requestPermission()
  if (permissao !== 'granted') throw new Error('As notificações foram bloqueadas. Libere nas configurações do navegador para este site.')
  const reg = await navigator.serviceWorker.ready
  const { chavePublica } = await chamarFuncao('lembretes', null, 'GET')
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64(chavePublica) }))
  const json = sub.toJSON()
  await sb.from('inscricoes_push').delete().eq('endpoint', sub.endpoint)
  const { error } = await sb.from('inscricoes_push').insert({ endpoint: sub.endpoint, user_id: meta.userId, espaco_id: meta.espacoId, chaves: json.keys })
  if (error) throw new Error(traduzir(error.message))
}

async function desinscreverAparelho() {
  if (!suportaLembretes()) return
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
  if (!sub) return
  await sb?.from('inscricoes_push').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}
export const desativarLembretes = desinscreverAparelho
export const testarLembrete = () => chamarFuncao('lembretes', { acao: 'teste' })

/* ---------- sincronização ---------- */
let temporizador: number | undefined
let ocupado = false

// Campos do perfil de cada técnico: não vão nos dados compartilhados da equipe (ficam em membros.perfil).
const CAMPOS_PESSOAIS = ['tecnico', 'registro', 'email', 'telefone', 'assinatura', 'tema', 'corPrimaria'] as const
type Perfil = Partial<Pick<DB['config'], (typeof CAMPOS_PESSOAIS)[number]>>

const perfilLocal = (): Perfil => Object.fromEntries(CAMPOS_PESSOAIS.map((k) => [k, db.estado.config[k]])) as Perfil

function dadosParaEnviar(): DB {
  const d = db.estado
  const config: Record<string, unknown> = { ...d.config, empresaAtiva: '' } // a empresa selecionada no topo é do aparelho
  for (const k of CAMPOS_PESSOAIS) delete config[k]
  return { ...d, config: config as unknown as DB['config'] }
}

/** Grava o perfil deste técnico na nuvem quando ele muda. */
async function enviarPerfil(meta: Meta) {
  const perfil = perfilLocal()
  const marca = JSON.stringify(perfil)
  if (marca === localStorage.getItem('sistema-tst:perfil-enviado')) return
  const { error } = await sb!.from('membros').update({ perfil }).eq('espaco_id', meta.espacoId).eq('user_id', meta.userId)
  if (error) throw error
  try { localStorage.setItem('sistema-tst:perfil-enviado', marca) } catch { /* sem storage */ }
}

/** Traz o perfil deste técnico da nuvem (outro aparelho). */
async function baixarPerfil(meta: Meta) {
  const { data } = await sb!.from('membros').select('perfil').eq('espaco_id', meta.espacoId).eq('user_id', meta.userId).maybeSingle()
  const perfil = (data?.perfil ?? {}) as Perfil
  if (!Object.keys(perfil).length) return
  try { localStorage.setItem('sistema-tst:perfil-enviado', JSON.stringify({ ...perfilLocal(), ...perfil })) } catch { /* */ }
  db.substituirPelaNuvem({ ...db.estado, config: { ...db.estado.config, ...perfil } })
}

async function baixar(espacoId: string): Promise<{ dados: Partial<DB>; versao: number }> {
  const { data, error } = await sb!.from('espacos').select('dados, versao').eq('id', espacoId).single()
  if (error) throw error
  return data as { dados: Partial<DB>; versao: number }
}

function aplicarDaNuvem(dados: Partial<DB>) {
  const empresaAtiva = db.estado.config.empresaAtiva
  db.substituirPelaNuvem({ ...dados, config: { ...(dados.config as DB['config']), ...perfilLocal(), empresaAtiva } })
}

async function usarDaNuvem(remoto: { dados: Partial<DB>; versao: number }) {
  aplicarDaNuvem(remoto.dados)
  gravarBase(remoto.dados)
  gravarMeta({ ...lerMeta()!, versao: remoto.versao, pendente: false })
  mudar({ status: 'em-dia', ultima: new Date().toISOString(), erro: undefined })
  baixarFotosQueFaltam().catch(() => {})
}

/** Envia os dados; se outro aparelho salvou antes, mescla e tenta de novo. */
async function enviar(tentativa = 0, mudancas?: Mudanca[]): Promise<void> {
  const sessao = estado.sessao
  const meta = lerMeta()
  if (!sb || !sessao || !meta || meta.userId !== sessao.user.id) return
  if (!navigator.onLine) { mudar({ status: 'offline' }); return }
  if (ocupado && tentativa === 0) { agendarEnvio(800); return }
  ocupado = true
  mudar({ status: 'sincronizando' })
  try {
    await enviarFotos(meta)
    await enviarPerfil(meta)
    const dados = dadosParaEnviar()
    // o que ESTE técnico mudou desde a última sincronização (calculado antes de qualquer mesclagem)
    const minhas = mudancas ?? diferencas(lerBase(), dados)
    const { data, error } = await sb.rpc('salvar_espaco', { p_dados: dados, p_versao_base: meta.versao })
    if (error) throw error
    if (typeof data === 'number') {
      gravarBase(dados)
      gravarMeta({ ...lerMeta()!, versao: data, pendente: false })
      mudar({ status: 'em-dia', ultima: new Date().toISOString(), erro: undefined })
      registrarHistorico(meta, minhas).catch(() => {})
    } else if (tentativa < 3) {
      // outro aparelho / outro técnico salvou antes: junta as duas versões
      const remoto = await baixar(meta.espacoId)
      const junto = mesclar(lerBase() as Record<string, unknown>, dadosParaEnviar() as unknown as Record<string, unknown>, remoto.dados as Record<string, unknown>) as unknown as DB
      aplicarDaNuvem(junto)
      gravarBase(remoto.dados)
      gravarMeta({ ...lerMeta()!, versao: remoto.versao, pendente: true })
      baixarFotosQueFaltam().catch(() => {})
      return enviar(tentativa + 1, minhas)
    } else {
      throw new Error('Muitas alterações ao mesmo tempo. Tente sincronizar de novo.')
    }
  } catch (e) {
    mudar({ status: navigator.onLine ? 'erro' : 'offline', erro: traduzir((e as Error).message ?? String(e)) })
  } finally {
    if (tentativa === 0) ocupado = false
  }
}

/** Grava no histórico o que este técnico fez (até 300 linhas por envio). */
async function registrarHistorico(meta: Meta, mudancas: Mudanca[]) {
  if (!sb || !mudancas.length) return
  const autor = nomeDoUsuario(estado.sessao) || db.estado.config.tecnico || rotuloUsuario(estado.sessao)
  const linhas = mudancas.slice(0, 300).map((m) => ({ ...m, espaco_id: meta.espacoId, user_id: meta.userId, autor }))
  if (mudancas.length > 300) linhas.push({ colecao: 'dados', registro_id: null, acao: 'alterou', resumo: `e mais ${mudancas.length - 300} alteração(ões)`, campos: [], espaco_id: meta.espacoId, user_id: meta.userId, autor })
  await sb.from('historico').insert(linhas)
}

export interface LinhaHistorico extends Mudanca { id: number; autor: string; user_id: string | null; em: string }

/** Últimas alterações da conta/equipe (mais recentes primeiro). */
export async function listarHistorico(opcoes: { antesDe?: number; registroId?: string; limite?: number } = {}): Promise<LinhaHistorico[]> {
  if (!sb) return []
  let q = sb.from('historico').select('id, autor, user_id, colecao, registro_id, acao, resumo, campos, em').order('id', { ascending: false }).limit(opcoes.limite ?? 200)
  if (opcoes.antesDe) q = q.lt('id', opcoes.antesDe)
  if (opcoes.registroId) q = q.eq('registro_id', opcoes.registroId)
  const { data, error } = await q
  if (error) throw new Error(traduzir(error.message))
  return (data ?? []) as LinhaHistorico[]
}

/* ---------- administrador ---------- */
export async function conferirAdmin() {
  if (!sb || !estado.sessao) return
  const { data } = await sb.rpc('sou_admin')
  mudar({ admin: data === true })
}
export const adminResumo = () => rpc('admin_resumo') as Promise<Record<string, unknown>>
export const adminUsuarios = () => rpc('admin_usuarios') as Promise<Record<string, unknown>[]>
export const adminBloquear = (userId: string, bloquear: boolean) => rpc('admin_bloquear', { p_user: userId, p_bloquear: bloquear })

function agendarEnvio(ms = 2000) {
  window.clearTimeout(temporizador)
  temporizador = window.setTimeout(() => { enviar() }, ms)
}

/** Ao entrar (ou trocar de equipe): liga o aparelho ao espaço e acerta os dados. */
async function aoEntrar(sessao: Session) {
  const userId = sessao.user.id
  mudar({ status: 'sincronizando' })
  try {
    const espacoId = (await rpc('garantir_espaco')) as string
    let meta = lerMeta()
    if (meta && (meta.userId !== userId || meta.espacoId !== espacoId)) {
      // aparelho estava ligado a outra conta/equipe (ex.: foi removido da equipe): começa limpo
      db.limparAparelho()
      await apagarTodasFotos().catch(() => {})
      gravarBase(null)
      meta = null
    }
    const remoto = await baixar(espacoId)
    if (meta) {
      await carregarEquipe()
      if (remoto.versao > meta.versao) {
        if (!meta.pendente) return usarDaNuvem(remoto)
        return enviar()
      }
      if (meta.pendente) return enviar()
      mudar({ status: 'em-dia', ultima: new Date().toISOString() })
      baixarFotosQueFaltam().catch(() => {})
      return
    }
    gravarMeta({ userId, espacoId, versao: remoto.versao, pendente: true, fotosEnviadas: [] })
    await carregarEquipe()
    // perfil deste técnico (nome nos documentos, assinatura...) salvo em outro aparelho
    await baixarPerfil(lerMeta()!).catch(() => {})
    const nomeCadastro = nomeDoUsuario(sessao)
    const semNome = !db.estado.config.tecnico || db.estado.config.tecnico.startsWith('Técnico(a) de Segurança')
    if (remoto.versao > 0) {
      // já há dados na conta/equipe: se este aparelho não tem nada próprio, só baixa; senão junta
      if (db.semDadosProprios) {
        await usarDaNuvem(remoto)
        if (semNome && nomeCadastro) db.configurar({ tecnico: nomeCadastro })
        return
      }
      gravarBase({})
      return enviar()
    }
    // conta nova: começa vazia, com o nome do cadastro
    if (db.semDadosProprios) db.apagarTudo()
    if (nomeCadastro && (!db.estado.config.tecnico || db.estado.config.tecnico.startsWith('Técnico(a) de Segurança'))) db.configurar({ tecnico: nomeCadastro })
    gravarBase({})
    return enviar()
  } catch (e) {
    mudar({ status: navigator.onLine ? 'erro' : 'offline', erro: traduzir((e as Error).message ?? String(e)) })
  }
}

/** Confere se alguém da equipe (ou outro aparelho) salvou algo. */
async function conferirNuvem() {
  const sessao = estado.sessao
  const meta = lerMeta()
  if (!sb || !sessao || !meta || meta.userId !== sessao.user.id || ocupado || !navigator.onLine) return
  const { data, error } = await sb.from('espacos').select('versao').eq('id', meta.espacoId).maybeSingle()
  if (error) return
  if (!data) return trocarDeEspaco() // não é mais membro (removido da equipe)
  if (data.versao > meta.versao) {
    if (meta.pendente) return enviar()
    await usarDaNuvem(await baixar(meta.espacoId))
  } else if (meta.pendente) enviar()
}

/* ---------- fotos (bucket "fotos", pasta = id do espaço) ---------- */
async function enviarFotos(meta: Meta) {
  const enviadas = new Set(meta.fotosEnviadas)
  for (const id of idsDasFotos(db.estado).filter((id) => !enviadas.has(id))) {
    const dados = await lerFoto(id).catch(() => '')
    if (!dados) continue
    const blob = await (await fetch(dados)).blob()
    const { error } = await sb!.storage.from('fotos').upload(`${meta.espacoId}/${id}.jpg`, blob, { contentType: blob.type || 'image/jpeg', upsert: true })
    if (error) throw error
    enviadas.add(id)
    gravarMeta({ ...lerMeta()!, fotosEnviadas: [...enviadas] })
  }
}

async function baixarFotosQueFaltam() {
  const meta = lerMeta()
  if (!sb || !meta) return
  const novas: Record<string, string> = {}
  for (const id of idsDasFotos(db.estado)) {
    if (await lerFoto(id).catch(() => '')) continue
    const { data, error } = await sb.storage.from('fotos').download(`${meta.espacoId}/${id}.jpg`)
    if (error || !data) continue
    novas[id] = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(data) })
  }
  if (Object.keys(novas).length) {
    await restaurarFotos(novas)
    const m = lerMeta()
    if (m) gravarMeta({ ...m, fotosEnviadas: [...new Set([...m.fotosEnviadas, ...Object.keys(novas)])] })
  }
}

/* ---------- início ---------- */
export function iniciarNuvem() {
  if (!sb) return
  sb.auth.getSession().then(({ data }) => {
    mudar({ pronto: true, sessao: data.session, status: data.session ? 'pendente' : 'sem-conta' })
    if (data.session) { aoEntrar(data.session); conferirAdmin().catch(() => {}) }
  })
  sb.auth.onAuthStateChange((evento, sessao) => {
    if (evento === 'PASSWORD_RECOVERY') mudar({ recuperandoSenha: true })
    if (evento === 'SIGNED_IN' && sessao && sessao.user.id !== estado.sessao?.user.id) {
      mudar({ sessao })
      if (window.location.search) history.replaceState(null, '', window.location.pathname + window.location.hash)
      setTimeout(() => { aoEntrar(sessao); conferirAdmin().catch(() => {}) }, 0)
    } else if (evento === 'SIGNED_OUT') {
      gravarMeta(null)
      gravarBase(null)
      try { localStorage.removeItem('sistema-tst:perfil-enviado') } catch { /* */ }
      db.limparAparelho()
      apagarTodasFotos().catch(() => {})
      mudar({ sessao: null, status: 'sem-conta', ultima: undefined, erro: undefined, espaco: null, admin: false, plano: undefined })
    } else if (sessao) {
      mudar({ sessao })
    }
  })
  ouvirMudancasLocais(() => {
    if (!estado.sessao) return
    const meta = lerMeta()
    if (meta && meta.userId === estado.sessao.user.id) gravarMeta({ ...meta, pendente: true })
    mudar({ status: navigator.onLine ? 'pendente' : 'offline' })
    agendarEnvio()
  })
  window.addEventListener('online', () => { if (lerMeta()?.pendente) enviar(); else conferirNuvem() })
  window.addEventListener('offline', () => estado.sessao && mudar({ status: 'offline' }))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { conferirNuvem(); carregarEquipe().catch(() => {}) }
    else if (lerMeta()?.pendente) enviar()
  })
  window.setInterval(conferirNuvem, 45_000)
}

export const sincronizarAgora = () => (lerMeta()?.pendente ? enviar() : conferirNuvem())
