// Plano e assinatura: situação do plano (Grátis, teste de 14 dias ou Pro), comparação e pagamento pela Stripe.
import { useEffect, useState } from 'react'
import { Check, CreditCard, Crown, ExternalLink, Loader2, Minus, Sparkles } from 'lucide-react'
import { PageHead, navegar, toast } from '../components/ui'
import { assinar, conferirAssinatura, gerenciarAssinatura, useNuvem } from '../lib/nuvem'
import { COMPARATIVO, DIAS_TESTE, LIMITES, PRECO, reais, usePlano } from '../lib/plano'
import { useDB } from '../lib/store'
import { fmtData } from '../lib/utils'

const dia = (s?: string | null) => fmtData(s?.slice(0, 10))

export default function Plano({ retorno }: { retorno?: string }) {
  const plano = usePlano()
  const n = useNuvem()
  const d = useDB()
  const [ocupado, setOcupado] = useState<'' | 'mensal' | 'anual' | 'gerenciar'>('')
  const [conferindo, setConferindo] = useState(false)
  const dono = n.espaco?.papel !== 'tecnico'

  // voltou da Stripe: confere a assinatura na hora (o aviso da Stripe pode levar alguns segundos)
  useEffect(() => {
    if (!retorno) return
    let vivo = true
    setConferindo(true)
    ;(async () => {
      for (let i = 0; i < 6 && vivo; i++) {
        const p = await conferirAssinatura().catch(() => undefined)
        if (p?.assinante || retorno === 'voltou') break
        await new Promise((r) => setTimeout(r, 2500))
      }
      if (!vivo) return
      setConferindo(false)
      if (retorno === 'pago') toast('Assinatura confirmada. Obrigado!')
      navegar('/app/plano')
    })()
    return () => { vivo = false }
  }, [retorno])

  async function executar(tipo: 'mensal' | 'anual' | 'gerenciar') {
    setOcupado(tipo)
    try {
      if (tipo === 'gerenciar') await gerenciarAssinatura()
      else await assinar(tipo)
    } catch (e) {
      alert((e as Error).message)
      setOcupado('')
    }
  }

  const economia = Math.round((1 - PRECO.anual / (PRECO.mensal * 12)) * 100)

  return (
    <>
      <PageHead titulo="Plano e assinatura" sub="O TST na Mão tem um plano Grátis para sempre e o Pro, com tudo liberado." />

      <div className={'card card-pad plano-situacao ' + (plano.tipo === 'gratis' ? '' : 'plano-ativo')}>
        {conferindo ? (
          <p className="plano-linha"><Loader2 size={18} className="girando" /> Confirmando o pagamento com a Stripe...</p>
        ) : plano.tipo === 'pro' && plano.cortesia ? (
          <p className="plano-linha"><Crown size={18} /> <span>Você está no <b>Pro</b> (cortesia da administração).</span></p>
        ) : plano.tipo === 'pro' ? (
          <>
            <p className="plano-linha"><Crown size={18} /> <span>Você está no <b>Pro {plano.ciclo === 'anual' ? 'anual' : 'mensal'}</b>.</span>
              {plano.status === 'past_due' && <span className="badge avencer">Pagamento pendente</span>}
            </p>
            <p className="nota" style={{ marginTop: 4 }}>
              {plano.cancelar_no_fim ? `Assinatura cancelada: o Pro continua até ${dia(plano.ate)} e depois a conta volta ao Grátis, sem perder dados.`
                : plano.status === 'trialing' ? `Teste até ${dia(plano.ate)}; a primeira cobrança é nesse dia.`
                : plano.ate ? `Próxima renovação em ${dia(plano.ate)}.` : ''}
            </p>
            {dono && (
              <button className="btn" style={{ marginTop: 10 }} disabled={!!ocupado} onClick={() => executar('gerenciar')}>
                {ocupado === 'gerenciar' ? <Loader2 size={16} className="girando" /> : <CreditCard size={16} />} Gerenciar assinatura (cartão, faturas, cancelar)
              </button>
            )}
          </>
        ) : plano.tipo === 'teste' ? (
          <>
            <p className="plano-linha"><Sparkles size={18} /> <span>Teste do Pro: <b>{plano.diasTeste} {plano.diasTeste === 1 ? 'dia restante' : 'dias restantes'}</b> (até {dia(plano.ate)}).</span></p>
            <p className="nota" style={{ marginTop: 4 }}>Depois a conta volta ao Grátis sem apagar nada. Se assinar agora, a primeira cobrança só acontece quando o teste acabar.</p>
          </>
        ) : (
          <>
            <p className="plano-linha"><span>Você está no plano <b>Grátis</b>.</span></p>
            <p className="nota" style={{ marginTop: 4 }}>
              Empresas: {d.empresas.length} de {LIMITES.empresas} · Colaboradores: {d.colaboradores.length} de {LIMITES.colaboradores}
            </p>
          </>
        )}
        {!dono && plano.tipo !== 'pro' && <p className="nota">Só o dono da equipe pode assinar. A assinatura vale para a equipe toda.</p>}
      </div>

      {!plano.assinante && !plano.cortesia && (
        <div className="grid grid-2 planos-precos">
          <div className="card card-pad preco-card">
            <div className="preco-nome">Pro mensal</div>
            <div className="preco-valor">{reais(PRECO.mensal)}<small>/mês</small></div>
            <p className="nota">Cobrança mensal no cartão. Cancele quando quiser.</p>
            <button className="btn btn-primary" disabled={!dono || !!ocupado} onClick={() => executar('mensal')}>
              {ocupado === 'mensal' ? <Loader2 size={16} className="girando" /> : <ExternalLink size={16} />} Assinar mensal
            </button>
          </div>
          <div className="card card-pad preco-card preco-destaque">
            <div className="preco-nome">Pro anual <span className="badge ok">{economia}% de desconto</span></div>
            <div className="preco-valor">{reais(PRECO.anual)}<small>/ano</small></div>
            <p className="nota">Equivale a {reais(PRECO.anual / 12)} por mês, pagos de uma vez.</p>
            <button className="btn btn-primary" disabled={!dono || !!ocupado} onClick={() => executar('anual')}>
              {ocupado === 'anual' ? <Loader2 size={16} className="girando" /> : <ExternalLink size={16} />} Assinar anual
            </button>
          </div>
        </div>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <div className="tabela-wrap">
          <table className="tabela tabela-planos">
            <thead>
              <tr><th>O que tem</th><th>Grátis</th><th>Pro</th></tr>
            </thead>
            <tbody>
              {COMPARATIVO.map((c) => (
                <tr key={c.recurso}>
                  <td>{c.recurso}</td>
                  <td>{celula(c.gratis)}</td>
                  <td>{celula(c.pro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="nota">
        Toda conta nova tem {DIAS_TESTE} dias de Pro para testar. O pagamento é feito na página segura da Stripe; o TST na Mão não vê nem guarda os dados do seu cartão.
        Ao voltar para o Grátis, nada é apagado: os módulos do Pro só ficam bloqueados até assinar de novo.
      </p>
    </>
  )
}

function celula(v: boolean | string) {
  if (v === true) return <Check size={17} className="ok-icone" aria-label="Sim" />
  if (v === false) return <Minus size={17} className="nao-icone" aria-label="Não" />
  return v
}
