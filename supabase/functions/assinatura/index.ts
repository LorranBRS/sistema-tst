// Assinatura do plano Pro pela Stripe.
//  POST {acao:"checkout", ciclo:"mensal"|"anual"} (dono logado) → URL da página de pagamento da Stripe
//  POST {acao:"gerenciar"} (dono logado)                       → URL do portal da Stripe (cartão, faturas, cancelar)
//  POST {acao:"sincronizar"} (membro logado)                   → relê a assinatura na Stripe e atualiza o banco
//  POST com cabeçalho stripe-signature                          → webhook da Stripe (assinatura criada, renovada, cancelada)
// A chave secreta fica nos segredos das Edge Functions (STRIPE_SECRET_KEY). O produto, os preços,
// o webhook e o portal de cobrança são criados aqui mesmo na primeira vez (nada a configurar à mão na Stripe).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.0'
import Stripe from 'npm:stripe@17.7.0'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const PRECOS = {
  mensal: { chave: 'tst_pro_mensal', valor: 3990, intervalo: 'month' as const },
  anual: { chave: 'tst_pro_anual', valor: 39900, intervalo: 'year' as const },
}
const ORIGENS = ['https://tstnamao.com.br', 'https://www.tstnamao.com.br', 'https://lorranbrs.github.io']
const URL_FUNCAO = `${Deno.env.get('SUPABASE_URL')}/functions/v1/assinatura`
const EVENTOS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  'checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed',
]

const chave = Deno.env.get('STRIPE_SECRET_KEY') ?? ''
const stripe = chave ? new Stripe(chave, { httpClient: Stripe.createFetchHttpClient() }) : null
const cripto = Stripe.createSubtleCryptoProvider()

function origemDe(req: Request) {
  const o = req.headers.get('origin') ?? ''
  if (ORIGENS.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) return o + (o.includes('github.io') ? '/sistema-tst' : '')
  return ORIGENS[0]
}

/** Preço pela "lookup key"; cria produto e preço na primeira vez. */
async function preco(ciclo: 'mensal' | 'anual') {
  const p = PRECOS[ciclo]
  const achados = await stripe!.prices.list({ lookup_keys: [p.chave], active: true, limit: 1 })
  if (achados.data[0]) return achados.data[0].id
  const produtos = await stripe!.products.search({ query: "metadata['app']:'tst-na-mao-pro'" }).catch(() => ({ data: [] as Stripe.Product[] }))
  const produto = produtos.data[0] ?? await stripe!.products.create({
    name: 'TST na Mão Pro', description: 'Todos os módulos, sem limites, equipe, link do cliente, lembretes e PDF.', metadata: { app: 'tst-na-mao-pro' },
  })
  const novo = await stripe!.prices.create({
    product: produto.id, currency: 'brl', unit_amount: p.valor, recurring: { interval: p.intervalo }, lookup_key: p.chave, transfer_lookup_key: true,
    nickname: ciclo === 'mensal' ? 'Pro mensal' : 'Pro anual',
  })
  return novo.id
}

/** Garante o webhook apontando para esta função e guarda o segredo dele no cofre. */
async function garantirWebhook(admin: SupabaseClient) {
  const guardado = (await admin.rpc('segredo', { p_nome: 'stripe_webhook' })).data as string | null
  const lista = await stripe!.webhookEndpoints.list({ limit: 100 })
  const existente = lista.data.find((w) => w.url === URL_FUNCAO)
  if (existente && guardado) return
  if (existente) await stripe!.webhookEndpoints.del(existente.id) // sem o segredo não dá para conferir: recria
  const novo = await stripe!.webhookEndpoints.create({ url: URL_FUNCAO, enabled_events: EVENTOS, description: 'TST na Mão – assinaturas' })
  await admin.rpc('gravar_segredo', { p_nome: 'stripe_webhook', p_valor: novo.secret! })
}

/** Portal de cobrança: usa o padrão da conta ou cria um na primeira vez. */
async function configuracaoDoPortal() {
  const lista = await stripe!.billingPortal.configurations.list({ is_default: true, limit: 1 })
  if (lista.data[0]) return undefined
  const c = await stripe!.billingPortal.configurations.create({
    business_profile: { headline: 'TST na Mão – sua assinatura' },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ['email', 'name', 'tax_id'] },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
    },
  })
  return c.id
}

/** Copia a assinatura da Stripe para o banco. */
async function gravarAssinatura(admin: SupabaseClient, sub: Stripe.Subscription, espacoId?: string | null) {
  const cliente = typeof sub.customer === 'string' ? sub.customer : sub.customer.id
  let espaco = espacoId ?? sub.metadata?.espaco_id
  if (!espaco) espaco = (await admin.from('assinaturas').select('espaco_id').eq('cliente_stripe', cliente).maybeSingle()).data?.espaco_id
  if (!espaco) return
  const item = sub.items.data[0]
  // deno-lint-ignore no-explicit-any
  const fim = (sub as any).current_period_end ?? (item as any)?.current_period_end
  await admin.from('assinaturas').upsert({
    espaco_id: espaco,
    cliente_stripe: cliente,
    assinatura_stripe: sub.id,
    status: sub.status,
    ciclo: item?.price.recurring?.interval === 'year' ? 'anual' : 'mensal',
    periodo_fim: fim ? new Date(fim * 1000).toISOString() : null,
    cancelar_no_fim: sub.cancel_at_period_end,
    atualizado_em: new Date().toISOString(),
  })
}

/** Lê a assinatura mais recente do cliente na Stripe (vale mesmo se o webhook atrasar). */
async function sincronizar(admin: SupabaseClient, espacoId: string) {
  const { data: a } = await admin.from('assinaturas').select('cliente_stripe').eq('espaco_id', espacoId).maybeSingle()
  if (!a?.cliente_stripe) return
  const subs = await stripe!.subscriptions.list({ customer: a.cliente_stripe, status: 'all', limit: 5 })
  const ordem = ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'canceled', 'incomplete_expired']
  const sub = subs.data.sort((x, y) => ordem.indexOf(x.status) - ordem.indexOf(y.status) || y.created - x.created)[0]
  if (sub) await gravarAssinatura(admin, sub, espacoId)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido' })
  if (!stripe) return resposta(503, { erro: 'O pagamento ainda não está configurado. Tente mais tarde.' })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  /* ---------- webhook da Stripe ---------- */
  const assinaturaStripe = req.headers.get('stripe-signature')
  if (assinaturaStripe) {
    const segredo = (await admin.rpc('segredo', { p_nome: 'stripe_webhook' })).data as string | null
    if (!segredo) return resposta(400, { erro: 'webhook sem segredo' })
    let evento: Stripe.Event
    try {
      evento = await stripe.webhooks.constructEventAsync(await req.text(), assinaturaStripe, segredo, undefined, cripto)
    } catch {
      return resposta(400, { erro: 'assinatura inválida' })
    }
    try {
      const o = evento.data.object as unknown as Record<string, unknown>
      if (evento.type === 'checkout.session.completed') {
        const s = o as unknown as Stripe.Checkout.Session
        if (s.subscription) await gravarAssinatura(admin, await stripe.subscriptions.retrieve(String(s.subscription)), s.client_reference_id)
      } else if (evento.type.startsWith('customer.subscription.')) {
        await gravarAssinatura(admin, o as unknown as Stripe.Subscription)
      } else if (evento.type.startsWith('invoice.')) {
        const sub = (o as unknown as Stripe.Invoice).subscription
        if (sub) await gravarAssinatura(admin, await stripe.subscriptions.retrieve(typeof sub === 'string' ? sub : sub.id))
      }
    } catch (e) {
      console.error('webhook', evento.type, e)
      return resposta(500, { erro: 'falha ao processar' }) // a Stripe tenta de novo
    }
    return resposta(200, { ok: true })
  }

  /* ---------- ações do app (precisa de login) ---------- */
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: u } = await admin.auth.getUser(jwt)
  if (!u?.user) return resposta(401, { erro: 'Entre na sua conta para continuar.' })
  const { data: membro } = await admin.from('membros').select('espaco_id, papel').eq('user_id', u.user.id).maybeSingle()
  if (!membro) return resposta(400, { erro: 'Conta sem espaço de dados. Saia e entre de novo.' })
  const corpo = await req.json().catch(() => ({}))
  const origem = origemDe(req)

  try {
    if (corpo.acao === 'sincronizar') {
      await sincronizar(admin, membro.espaco_id)
      return resposta(200, { ok: true, plano: (await admin.rpc('plano_de', { p_espaco: membro.espaco_id })).data })
    }

    if (membro.papel !== 'dono') return resposta(403, { erro: 'Só o dono da equipe pode assinar ou alterar a assinatura.' })

    if (corpo.acao === 'checkout') {
      const ciclo = corpo.ciclo === 'anual' ? 'anual' : 'mensal'
      const { data: plano } = await admin.rpc('plano_de', { p_espaco: membro.espaco_id })
      if (plano?.assinante) return resposta(409, { erro: 'Esta conta já tem uma assinatura ativa. Use "Gerenciar assinatura".' })
      await garantirWebhook(admin).catch((e) => console.error('webhook', e))

      const { data: a } = await admin.from('assinaturas').select('cliente_stripe').eq('espaco_id', membro.espaco_id).maybeSingle()
      let cliente = a?.cliente_stripe as string | undefined
      if (!cliente) {
        const email = u.user.email?.endsWith('@telefone.tstnamao.com.br') ? undefined : u.user.email
        const c = await stripe.customers.create({ email, name: String(u.user.user_metadata?.nome ?? '') || undefined, metadata: { espaco_id: membro.espaco_id, user_id: u.user.id } })
        cliente = c.id
        await admin.from('assinaturas').upsert({ espaco_id: membro.espaco_id, cliente_stripe: cliente, atualizado_em: new Date().toISOString() })
      }
      // quem ainda está no teste só começa a pagar quando o teste acaba (mínimo de 2 dias pela Stripe)
      const fimTeste = plano?.tipo === 'teste' && plano.ate ? Math.floor(new Date(plano.ate).getTime() / 1000) : 0
      const sessao = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: cliente,
        client_reference_id: membro.espaco_id,
        line_items: [{ price: await preco(ciclo), quantity: 1 }],
        subscription_data: {
          metadata: { espaco_id: membro.espaco_id },
          ...(fimTeste > Date.now() / 1000 + 2 * 86400 ? { trial_end: fimTeste } : {}),
        },
        allow_promotion_codes: true,
        locale: 'pt-BR',
        success_url: `${origem}/#/app/plano/pago`,
        cancel_url: `${origem}/#/app/plano`,
      })
      return resposta(200, { url: sessao.url })
    }

    if (corpo.acao === 'gerenciar') {
      const { data: a } = await admin.from('assinaturas').select('cliente_stripe').eq('espaco_id', membro.espaco_id).maybeSingle()
      if (!a?.cliente_stripe) return resposta(400, { erro: 'Esta conta ainda não tem assinatura.' })
      const portal = await stripe.billingPortal.sessions.create({
        customer: a.cliente_stripe, return_url: `${origem}/#/app/plano/voltou`, locale: 'pt-BR', configuration: await configuracaoDoPortal(),
      })
      return resposta(200, { url: portal.url })
    }
  } catch (e) {
    console.error(corpo.acao, e)
    return resposta(502, { erro: 'A Stripe não respondeu como esperado. Tente de novo em instantes.' })
  }

  return resposta(400, { erro: 'Ação desconhecida' })
})
