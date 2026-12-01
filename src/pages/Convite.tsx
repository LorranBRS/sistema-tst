// Aceitar convite para uma equipe (link #/convite/CODIGO).
import { useState } from 'react'
import { UsersRound } from 'lucide-react'
import { Link, navegar } from '../components/ui'
import { db } from '../lib/store'
import { entrarNaEquipe, useNuvem } from '../lib/nuvem'

export default function Convite({ codigo }: { codigo: string }) {
  const n = useNuvem()
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const temDados = !db.semDadosProprios
  const naEquipe = (n.espaco?.membros.length ?? 1) > 1

  async function aceitar() {
    setErro('')
    setOcupado(true)
    try {
      await entrarNaEquipe(codigo)
      try { sessionStorage.removeItem('tst:convite') } catch { /* sem storage */ }
      navegar('/app')
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="acesso">
      <div className="acesso-caixa">
        <div className="brand acesso-marca">
          <span className="brand-logo"><img src="favicon.svg" alt="" width={36} height={36} /></span>
          <div>TST na Mão<small>Segurança do Trabalho</small></div>
        </div>
        <h1 className="acesso-titulo"><UsersRound size={20} /> Convite para equipe</h1>
        <p>Ao aceitar, você passa a trabalhar nos <b>mesmos dados da equipe</b> (empresas, colaboradores, inspeções...), com o seu próprio login.</p>
        {naEquipe ? (
          <p className="acesso-erro">Você já participa de outra equipe. Saia dela em Conta e equipe antes de aceitar este convite.</p>
        ) : temDados ? (
          <p className="acesso-aviso">Atenção: os dados que estão na sua conta individual hoje <b>serão substituídos</b> pelos da equipe. Se quiser guardá-los, baixe um backup em Configurações antes.</p>
        ) : null}
        {erro && <p className="acesso-erro" role="alert">{erro}</p>}
        <div style={{ display: 'grid', gap: 8 }}>
          <button className="btn btn-primary acesso-botao" disabled={ocupado || naEquipe} onClick={aceitar}>{ocupado ? 'Entrando na equipe...' : 'Aceitar convite'}</button>
          <Link to="/app" className="btn acesso-botao" onClick={() => { try { sessionStorage.removeItem('tst:convite') } catch { /* */ } }}>Agora não</Link>
        </div>
      </div>
    </div>
  )
}
