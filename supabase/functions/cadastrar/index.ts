// Cadastro do TST na Mão: cria a conta com e-mail OU celular + senha, já liberada (sem e-mail
// de confirmação e sem SMS). Celular vira um identificador interno <numero>@telefone.tstnamao.com.br,
// o mesmo que o app usa para entrar. Usa a chave de serviço só aqui, no servidor.
// Proteção contra robôs: campo escondido ("site"), tempo mínimo de preenchimento e limite por IP.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.119.0'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** E-mail como está (minúsculo); celular brasileiro com DDI 55. Mesma regra do app. */
function identificar(entrada: string): { email: string; telefone: string | null } | null {
  const t = entrada.trim().toLowerCase()
  if (EMAIL.test(t)) return { email: t, telefone: null }
  let d = t.replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = '55' + d
  if (d.length < 12 || d.length > 13) return null
  return { email: `${d}@telefone.tstnamao.com.br`, telefone: d }
}

const ipDe = (req: Request) => (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'sem-ip'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido' })

  let corpo: { identificador?: string; senha?: string; nome?: string; site?: string; tempo?: number }
  try {
    corpo = await req.json()
  } catch {
    return resposta(400, { erro: 'Pedido inválido' })
  }
  // robôs costumam preencher tudo, inclusive o campo escondido, e enviar na hora
  if (corpo.site) return resposta(200, { ok: true })
  if (typeof corpo.tempo === 'number' && corpo.tempo < 2500) return resposta(400, { erro: 'Preencha o formulário com calma e tente de novo.' })

  const id = identificar(String(corpo.identificador ?? ''))
  const senha = String(corpo.senha ?? '')
  const nome = String(corpo.nome ?? '').trim().slice(0, 120)
  if (!id) return resposta(400, { erro: 'Informe um e-mail válido ou um celular com DDD.' })
  if (senha.length < 6 || senha.length > 72) return resposta(400, { erro: 'A senha precisa ter de 6 a 72 caracteres.' })
  if (!nome) return resposta(400, { erro: 'Informe seu nome.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: pode } = await admin.rpc('pode_tentar', { p_chave: 'cadastro:' + ipDe(req), p_limite: 5, p_janela: '1 hour' })
  if (pode === false) return resposta(429, { erro: 'Muitos cadastros feitos desta rede. Tente de novo daqui a uma hora.' })

  const { error } = await admin.auth.admin.createUser({
    email: id.email,
    password: senha,
    email_confirm: true,
    user_metadata: { nome, telefone: id.telefone, login: id.telefone ? 'telefone' : 'email' },
  })
  if (error) {
    const m = error.message.toLowerCase()
    if (m.includes('already') || m.includes('registered') || m.includes('exists'))
      return resposta(409, { erro: id.telefone ? 'Já existe uma conta com este celular. Use "Entrar".' : 'Já existe uma conta com este e-mail. Use "Entrar".' })
    if (m.includes('password')) return resposta(400, { erro: 'Senha fraca demais. Use pelo menos 6 caracteres, misturando letras e números.' })
    console.error('cadastrar', error.message)
    return resposta(500, { erro: 'Não foi possível criar a conta agora. Tente de novo em instantes.' })
  }
  return resposta(200, { ok: true })
})
