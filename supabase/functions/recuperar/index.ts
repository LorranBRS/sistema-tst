// Recuperar o acesso com o CÓDIGO DE RECUPERAÇÃO (mostrado ao criar a conta ou gerado em Configurações).
// Troca a senha e devolve um código novo (o antigo deixa de valer). Limite de tentativas por login e por IP.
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
function identificar(entrada: string): string | null {
  const t = entrada.trim().toLowerCase()
  if (EMAIL.test(t)) return t
  let d = t.replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = '55' + d
  if (d.length < 12 || d.length > 13) return null
  return `${d}@telefone.tstnamao.com.br`
}
const ipDe = (req: Request) => (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'sem-ip'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido' })
  let corpo: { identificador?: string; codigo?: string; senha?: string }
  try {
    corpo = await req.json()
  } catch {
    return resposta(400, { erro: 'Pedido inválido' })
  }
  const email = identificar(String(corpo.identificador ?? ''))
  const codigo = String(corpo.codigo ?? '')
  const senha = String(corpo.senha ?? '')
  if (!email) return resposta(400, { erro: 'Informe o e-mail ou celular da conta.' })
  if (codigo.replace(/[^0-9a-f]/gi, '').length !== 16) return resposta(400, { erro: 'O código tem 16 letras e números (ex.: A1B2-C3D4-E5F6-7890).' })
  if (senha.length < 6 || senha.length > 72) return resposta(400, { erro: 'A nova senha precisa ter de 6 a 72 caracteres.' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const porLogin = await admin.rpc('pode_tentar', { p_chave: 'recuperar:' + email, p_limite: 5, p_janela: '1 hour' })
  const porIp = await admin.rpc('pode_tentar', { p_chave: 'recuperar-ip:' + ipDe(req), p_limite: 15, p_janela: '1 hour' })
  if (porLogin.data === false || porIp.data === false) return resposta(429, { erro: 'Muitas tentativas. Aguarde uma hora e tente de novo.' })

  const { data: userId } = await admin.rpc('conferir_codigo_recuperacao', { p_email: email, p_codigo: codigo })
  if (!userId) return resposta(400, { erro: 'Login ou código de recuperação incorretos.' })

  const { error } = await admin.auth.admin.updateUserById(userId as string, { password: senha })
  if (error) return resposta(400, { erro: 'Não foi possível trocar a senha. Use uma senha diferente e mais forte.' })
  const { data: novo } = await admin.rpc('trocar_codigo_recuperacao', { p_user: userId })
  return resposta(200, { ok: true, novoCodigo: novo })
})
