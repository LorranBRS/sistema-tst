// Conta e sincronização com a nuvem (Supabase).
// O app continua funcionando só no aparelho (sem conta e sem internet). Com a conta, cada mudança
// é enviada para a nuvem alguns segundos depois; ao abrir em outro aparelho, os dados vêm de lá.
// Os dados vão como um documento só (o mesmo formato do backup), com número de versão para
// perceber quando dois aparelhos editaram ao mesmo tempo.
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { db, ouvirMudancasLocais } from './store'
import { apagarTodasFotos, idsDasFotos, lerFoto, restaurarFotos } from './fotos'
import type { DB } from './types'

const URL_NUVEM = import.meta.env.VITE_SUPABASE_URL as string | undefined
const CHAVE_NUVEM = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const nuvemConfigurada = Boolean(URL_NUVEM && CHAVE_NUVEM)

// PKCE: os links de e-mail voltam com ?code=..., sem mexer no # que o app usa como rota.
export const sb: SupabaseClient | null = nuvemConfigurada
  ? createClient(URL_NUVEM!, CHAVE_NUVEM!, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null

export type StatusNuvem = 'sem-conta' | 'sincronizando' | 'em-dia' | 'pendente' | 'offline' | 'erro'

interface EstadoNuvem {
  /** já sabemos se há sessão guardada (evita piscar a tela de apresentação) */
  pronto: boolean
  sessao: Session | null
  status: StatusNuvem
  ultima?: string // ISO da última sincronização
  erro?: string
  recuperandoSenha?: boolean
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

/* ---------- o que este aparelho sabe da nuvem ---------- */
const CHAVE_META = 'sistema-tst:nuvem'
interface Meta { userId: string; versao: number; pendente: boolean; fotosEnviadas: string[] }
function lerMeta(): Meta | null {
  try { return JSON.parse(localStorage.getItem(CHAVE_META) || 'null') } catch { return null }
}
function gravarMeta(m: Meta | null) {
  try { m ? localStorage.setItem(CHAVE_META, JSON.stringify(m)) : localStorage.removeItem(CHAVE_META) } catch { /* sem storage */ }
}

/* ---------- conta ---------- */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DOMINIO_TELEFONE = '@telefone.tstnamao.com.br'

/** E-mail como está; celular brasileiro vira <55DDDNUMERO>@telefone... (mesma regra da função "cadastrar"). */
export function identificar(entrada: string): { email: string; telefone: string | null } | null {
  const t = entrada.trim().toLowerCase()
  if (EMAIL.test(t)) return { email: t, telefone: null }
  let d = t.replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = '55' + d
  if (d.length < 12 || d.length > 13) return null
  return { email: d + DOMINIO_TELEFONE, telefone: d }
}

/** Como mostrar o usuário: o celular formatado ou o e-mail. */
export function rotuloUsuario(sessao: Session | null) {
  const email = sessao?.user.email ?? ''
  if (!email.endsWith(DOMINIO_TELEFONE)) return email
  const d = email.replace(DOMINIO_TELEFONE, '').replace(/^55/, '')
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d
}

export const nomeDoUsuario = (sessao: Session | null) => String(sessao?.user.user_metadata?.nome ?? '')

export async function entrar(identificador: string, senha: string) {
  if (!sb) throw new Error('Nuvem não configurada')
  const id = identificar(identificador)
  if (!id) throw new Error('Informe um e-mail válido ou um celular com DDD.')
  const { error } = await sb.auth.signInWithPassword({ email: id.email, password: senha })
  if (error) throw new Error(traduzir(error.message))
}

/** Cria a conta (e-mail ou celular + senha, já liberada) e já entra. */
export async function criarConta(identificador: string, senha: string, nome: string) {
  if (!sb) throw new Error('Nuvem não configurada')
  if (!identificar(identificador)) throw new Error('Informe um e-mail válido ou um celular com DDD.')
  let resp: Response
  try {
    resp = await fetch(`${URL_NUVEM}/functions/v1/cadastrar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CHAVE_NUVEM! },
      body: JSON.stringify({ identificador, senha, nome }),
    })
  } catch {
    throw new Error('Sem conexão com a internet. Para criar a conta é preciso estar online.')
  }
  const corpo = await resp.json().catch(() => ({}))
  if (!resp.ok) throw new Error(corpo.erro || 'Não foi possível criar a conta.')
  await entrar(identificador, senha)
}

export async function definirNovaSenha(senha: string) {
  if (!sb) throw new Error('Nuvem não configurada')
  const { error } = await sb.auth.updateUser({ password: senha })
  if (error) throw new Error(traduzir(error.message))
  mudar({ recuperandoSenha: false })
}

/** Sai da conta: envia o que falta e apaga os dados deste aparelho (para a próxima pessoa não ver). */
export async function sair() {
  if (!sb) return
  if (lerMeta()?.pendente && navigator.onLine) await enviar().catch(() => {})
  if (lerMeta()?.pendente && !confirm('Há alterações que ainda não foram para a nuvem (sem internet). Se sair agora, elas se perdem. Sair mesmo assim?')) return
  await sb.auth.signOut({ scope: 'local' })
}


function traduzir(msg: string) {
  const m = msg.toLowerCase()
  if (m.includes('invalid login')) return 'E-mail/celular ou senha incorretos.'
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.'
  if (m.includes('already registered')) return 'Já existe uma conta com este e-mail. Use "Entrar".'
  if (m.includes('password should be')) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (m.includes('rate limit') || m.includes('security purposes')) return 'Muitas tentativas seguidas. Aguarde um pouco e tente de novo.'
  if (m.includes('failed to fetch') || m.includes('network')) return 'Sem conexão com a nuvem. Verifique a internet.'
  return msg
}

/* ---------- sincronização ---------- */
let temporizador: number | undefined
let ocupado = false

function dadosParaEnviar(): DB {
  // a empresa selecionada no topo é preferência do aparelho, não do usuário
  const d = db.estado
  return { ...d, config: { ...d.config, empresaAtiva: '' } }
}

/** Envia os dados deste aparelho. Em caso de conflito, pergunta o que fazer. */
async function enviar(): Promise<void> {
  const sessao = estado.sessao
  if (!sb || !sessao) return
  const meta = lerMeta()
  if (!meta || meta.userId !== sessao.user.id) return
  if (!navigator.onLine) { mudar({ status: 'offline' }); return }
  if (ocupado) { agendarEnvio(800); return }
  ocupado = true
  mudar({ status: 'sincronizando' })
  try {
    await enviarFotos(meta)
    const { data, error } = await sb.rpc('salvar_dados', { p_dados: dadosParaEnviar(), p_versao_base: meta.versao })
    if (error) throw error
    if (typeof data === 'number') {
      gravarMeta({ ...lerMeta()!, versao: data, pendente: false })
      mudar({ status: 'em-dia', ultima: new Date().toISOString(), erro: undefined })
    } else {
      await resolverConflito()
    }
  } catch (e) {
    mudar({ status: navigator.onLine ? 'erro' : 'offline', erro: traduzir((e as Error).message ?? String(e)) })
  } finally {
    ocupado = false
  }
}

function agendarEnvio(ms = 2000) {
  window.clearTimeout(temporizador)
  temporizador = window.setTimeout(() => { enviar() }, ms)
}

async function baixar(): Promise<{ dados: Partial<DB>; versao: number } | null> {
  const { data, error } = await sb!.from('dados_usuario').select('dados, versao').maybeSingle()
  if (error) throw error
  return data as { dados: Partial<DB>; versao: number } | null
}

async function usarDaNuvem(remoto: { dados: Partial<DB>; versao: number }, userId: string) {
  const empresaAtiva = db.estado.config.empresaAtiva
  db.substituirPelaNuvem({ ...remoto.dados, config: { ...(remoto.dados.config as DB['config']), empresaAtiva } })
  gravarMeta({ userId, versao: remoto.versao, pendente: false, fotosEnviadas: lerMeta()?.userId === userId ? lerMeta()!.fotosEnviadas : [] })
  mudar({ status: 'em-dia', ultima: new Date().toISOString(), erro: undefined })
  baixarFotosQueFaltam().catch(() => {})
}

async function resolverConflito() {
  const sessao = estado.sessao!
  const remoto = await baixar()
  if (!remoto) { gravarMeta({ ...lerMeta()!, versao: 0 }); ocupado = false; return enviar() }
  const manterEste = confirm(
    'Seus dados foram alterados em outro aparelho enquanto você editava neste.\n\n' +
      'OK = manter os dados DESTE aparelho (substituem os da nuvem)\n' +
      'Cancelar = usar os dados da NUVEM (as mudanças deste aparelho desde a última sincronização se perdem)',
  )
  if (manterEste) {
    gravarMeta({ ...lerMeta()!, versao: remoto.versao, pendente: true })
    ocupado = false
    return enviar()
  }
  await usarDaNuvem(remoto, sessao.user.id)
}

/** Ao entrar na conta: decide se usa os dados da nuvem ou envia os deste aparelho. */
async function aoEntrar(sessao: Session) {
  const userId = sessao.user.id
  const meta = lerMeta()
  mudar({ status: 'sincronizando' })
  try {
    const remoto = await baixar()
    if (meta?.userId === userId) {
      // aparelho já ligado a esta conta
      if (remoto && remoto.versao > meta.versao) {
        if (!meta.pendente) return usarDaNuvem(remoto, userId)
        return resolverConflito()
      }
      if (meta.pendente || !remoto) { if (!remoto) gravarMeta({ ...meta, versao: 0, pendente: true }); return enviar() }
      mudar({ status: 'em-dia', ultima: new Date().toISOString() })
      baixarFotosQueFaltam().catch(() => {})
      return
    }
    // primeira vez desta conta neste aparelho
    if (remoto) {
      const usarNuvem = db.semDadosProprios || confirm(
        'Sua conta já tem dados na nuvem.\n\nOK = usar os dados da NUVEM neste aparelho\nCancelar = enviar os dados DESTE aparelho para a nuvem (substituem os de lá)',
      )
      if (usarNuvem) return usarDaNuvem(remoto, userId)
      gravarMeta({ userId, versao: remoto.versao, pendente: true, fotosEnviadas: [] })
      return enviar()
    }
    // conta nova: começa vazia (a demonstração não vai para a conta); dados reais deste aparelho vão junto
    if (db.semDadosProprios) db.apagarTudo()
    const nome = nomeDoUsuario(sessao)
    if (nome && (!db.estado.config.tecnico || db.estado.config.tecnico.startsWith('Técnico(a) de Segurança'))) db.configurar({ tecnico: nome })
    gravarMeta({ userId, versao: 0, pendente: true, fotosEnviadas: [] })
    return enviar()
  } catch (e) {
    mudar({ status: navigator.onLine ? 'erro' : 'offline', erro: traduzir((e as Error).message ?? String(e)) })
  }
}

/** Confere se outro aparelho salvou algo (ao voltar para o app e a cada minuto). */
async function conferirNuvem() {
  const sessao = estado.sessao
  const meta = lerMeta()
  if (!sb || !sessao || !meta || meta.userId !== sessao.user.id || ocupado || !navigator.onLine) return
  const { data, error } = await sb.from('dados_usuario').select('versao').maybeSingle()
  if (error || !data) return
  if (data.versao > meta.versao) {
    if (meta.pendente) { ocupado = true; try { await resolverConflito() } finally { ocupado = false } }
    else { const r = await baixar(); if (r) await usarDaNuvem(r, sessao.user.id) }
  } else if (meta.pendente) enviar()
}

/* ---------- fotos (bucket privado "fotos", pasta = id do usuário) ---------- */
async function enviarFotos(meta: Meta) {
  const enviadas = new Set(meta.fotosEnviadas)
  const faltam = idsDasFotos(db.estado).filter((id) => !enviadas.has(id))
  for (const id of faltam) {
    const dados = await lerFoto(id).catch(() => '')
    if (!dados) continue // foto de outro aparelho ainda não baixada
    const blob = await (await fetch(dados)).blob()
    const { error } = await sb!.storage.from('fotos').upload(`${meta.userId}/${id}.jpg`, blob, { contentType: blob.type || 'image/jpeg', upsert: true })
    if (error) throw error
    enviadas.add(id)
    gravarMeta({ ...lerMeta()!, fotosEnviadas: [...enviadas] })
  }
}

async function baixarFotosQueFaltam() {
  const sessao = estado.sessao
  if (!sb || !sessao) return
  const novas: Record<string, string> = {}
  for (const id of idsDasFotos(db.estado)) {
    if (await lerFoto(id).catch(() => '')) continue
    const { data, error } = await sb.storage.from('fotos').download(`${sessao.user.id}/${id}.jpg`)
    if (error || !data) continue
    novas[id] = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(data) })
  }
  if (Object.keys(novas).length) {
    await restaurarFotos(novas)
    const meta = lerMeta()
    if (meta) gravarMeta({ ...meta, fotosEnviadas: [...new Set([...meta.fotosEnviadas, ...Object.keys(novas)])] })
  }
}

/* ---------- início ---------- */
export function iniciarNuvem() {
  if (!sb) return
  sb.auth.getSession().then(({ data }) => {
    mudar({ pronto: true, sessao: data.session, status: data.session ? 'pendente' : 'sem-conta' })
    if (data.session) aoEntrar(data.session)
  })
  sb.auth.onAuthStateChange((evento, sessao) => {
    if (evento === 'PASSWORD_RECOVERY') mudar({ recuperandoSenha: true })
    if (evento === 'SIGNED_IN' && sessao && sessao.user.id !== estado.sessao?.user.id) {
      mudar({ sessao })
      // limpa o ?code= do link de e-mail, mantendo a rota
      if (window.location.search) history.replaceState(null, '', window.location.pathname + window.location.hash)
      setTimeout(() => aoEntrar(sessao), 0)
    } else if (evento === 'SIGNED_OUT') {
      gravarMeta(null)
      db.limparAparelho()
      apagarTodasFotos().catch(() => {})
      mudar({ sessao: null, status: 'sem-conta', ultima: undefined, erro: undefined })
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
    if (document.visibilityState === 'visible') conferirNuvem()
    else if (lerMeta()?.pendente) enviar() // tenta enviar antes de o celular suspender o app
  })
  window.setInterval(conferirNuvem, 60_000)
}

export const sincronizarAgora = () => (lerMeta()?.pendente ? enviar() : conferirNuvem())
