// Peças do plano Pro: tela de recurso bloqueado, selo do menu, aviso do teste e cartão "só no Pro".
import type { ReactNode } from 'react'
import { Crown, Lock, Sparkles } from 'lucide-react'
import { Link } from './ui'
import { DIAS_TESTE, PRECO, reais, usePlano } from '../lib/plano'

/** Ocupa o lugar de uma tela do Pro quando a conta está no Grátis. */
export function TelaPro({ recurso }: { recurso: string }) {
  return (
    <div className="tela-pro card card-pad">
      <span className="tela-pro-icone"><Lock size={26} /></span>
      <h2>{recurso} é do plano Pro</h2>
      <p>
        No Pro você libera todos os módulos, cadastra empresas e colaboradores sem limite, gera PDF e envia pelo WhatsApp,
        trabalha em equipe e manda o link de acompanhamento para o cliente.
      </p>
      <p className="tela-pro-preco">A partir de <b>{reais(PRECO.anual / 12)}</b> por mês no plano anual, ou {reais(PRECO.mensal)} no mensal.</p>
      <Link to="/app/plano" className="btn btn-primary"><Crown size={16} /> Ver o plano Pro</Link>
      <p className="nota">Seus dados continuam guardados. Ao assinar, tudo volta a aparecer.</p>
    </div>
  )
}

/** Selo pequeno "PRO" ao lado do item do menu. */
export const SeloPro = () => <span className="selo-pro" title="Recurso do plano Pro"><Lock size={10} /> PRO</span>

/** Etiqueta no topo: dias de teste ou convite para assinar. */
export function EtiquetaPlano() {
  const p = usePlano()
  if (!p.carregado || p.cortesia || p.tipo === 'pro') return null
  if (p.tipo === 'teste')
    return (
      <Link to="/app/plano" className={'badge ' + (p.diasTeste <= 3 ? 'avencer' : 'info') + ' etiqueta-plano'}>
        <Sparkles size={13} /> <span className="esconde-mobile">Teste do Pro:</span> {p.diasTeste}d
      </Link>
    )
  return <Link to="/app/plano" className="badge etiqueta-plano"><Crown size={13} /> <span className="esconde-mobile">Assinar o</span> Pro</Link>
}

/** Cartão de recurso Pro dentro de outra tela (ex.: equipe, lembretes). */
export function SoNoPro({ titulo, icone, children }: { titulo: string; icone: ReactNode; children: ReactNode }) {
  return (
    <div className="card card-pad">
      <h3 className="titulo-cartao">{icone} {titulo} <SeloPro /></h3>
      <p className="nota" style={{ marginTop: 0 }}>{children}</p>
      <Link to="/app/plano" className="btn btn-sm btn-primary"><Crown size={15} /> Ver o plano Pro</Link>
    </div>
  )
}

export const TEXTO_TESTE = `${DIAS_TESTE} dias grátis do Pro`
