// Conta e equipe: situação da sincronização, código de recuperação, senha, equipe (convites) e lembretes.
import { useEffect, useState } from 'react'
import { Bell, BellOff, Copy, Crown, KeyRound, Link2, LogOut, RefreshCw, Send, Trash2, UserMinus, UsersRound } from 'lucide-react'
import { CartaoConta } from '../components/Conta'
import { Campo, PageHead, toast } from '../components/ui'
import {
  aparelhoInscrito, ativarLembretes, cancelarConvite, carregarEquipe, desativarLembretes, esquecerCodigoNovo, formatarLogin, gerarCodigoRecuperacao, gerarConvite,
  linkDoConvite, quandoGerouCodigo, removerDaEquipe, renomearEquipe, sairDaEquipe, suportaLembretes, testarLembrete, trocarSenha, useNuvem,
} from '../lib/nuvem'
import { fmtData } from '../lib/utils'
import { usePlano } from '../lib/plano'
import { SoNoPro } from '../components/Pro'

async function copiar(texto: string, aviso: string) {
  try { await navigator.clipboard.writeText(texto); toast(aviso) } catch { prompt('Copie:', texto) }
}

export default function ContaEquipe() {
  const plano = usePlano()
  const n = useNuvem()
  const temEquipe = (n.espaco?.membros.length ?? 0) > 1
  return (
    <>
      <PageHead titulo="Conta e equipe" sub="Sua conta, a recuperação de acesso, a equipe que trabalha nos mesmos dados e os lembretes no celular." />
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 16 }}>
          <CartaoConta />
          {plano.pro || temEquipe ? <CartaoEquipe /> : (
            <SoNoPro titulo="Equipe" icone={<UsersRound size={17} />}>
              Convide outros técnicos para trabalhar nos mesmos dados, cada um com seu login. As edições feitas ao mesmo tempo são juntadas automaticamente.
            </SoNoPro>
          )}
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          {plano.pro ? <CartaoLembretes /> : (
            <SoNoPro titulo="Lembretes no celular" icone={<Bell size={17} />}>
              Toda segunda às 8h, uma notificação no celular com os treinamentos, ASOs, CAs e ações que vencem na semana.
            </SoNoPro>
          )}
          <CartaoRecuperacao />
          <CartaoSenha />
        </div>
      </div>
    </>
  )
}

function CartaoEquipe() {
  const n = useNuvem()
  const esp = n.espaco
  const [nome, setNome] = useState(esp?.nome ?? '')
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => { carregarEquipe().catch(() => {}) }, [])
  useEffect(() => setNome(esp?.nome ?? ''), [esp?.nome])
  if (!esp) return <div className="card card-pad"><h3 className="titulo-cartao"><UsersRound size={17} /> Equipe</h3><p className="nota">Carregando...</p></div>
  const dono = esp.papel === 'dono'
  const executar = async (f: () => Promise<unknown>, ok?: string) => {
    setOcupado(true)
    try { await f(); if (ok) toast(ok) } catch (e) { alert((e as Error).message) } finally { setOcupado(false) }
  }
  return (
    <div className="card card-pad">
      <h3 className="titulo-cartao"><UsersRound size={17} /> Equipe</h3>
      <p className="nota" style={{ marginTop: 0 }}>
        {esp.membros.length > 1 ? 'Todos da equipe veem e editam os mesmos dados. Edições ao mesmo tempo são juntadas automaticamente.' : 'Convide outros técnicos para trabalharem nos mesmos dados que você, cada um com o próprio login.'}
      </p>
      {dono ? (
        <form className="linha-form" onSubmit={(e) => { e.preventDefault(); executar(() => renomearEquipe(nome), 'Nome da equipe salvo') }}>
          <Campo label="Nome da equipe ou consultoria"><input className="input" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} /></Campo>
          <button className="btn" type="submit" disabled={ocupado || !nome.trim() || nome === esp.nome}>Salvar</button>
        </form>
      ) : <p style={{ margin: '0 0 10px' }}>Equipe: <b>{esp.nome}</b></p>}

      <ul className="lista-membros">
        {esp.membros.map((m) => (
          <li key={m.user_id}>
            <div>
              <strong>{m.nome || 'Sem nome'}</strong> {m.papel === 'dono' && <span className="badge ok"><Crown size={11} /> Dono</span>}
              {m.user_id === n.sessao?.user.id && <span className="badge info">Você</span>}
              <span className="sub">{formatarLogin(m.login)} · desde {fmtData(m.entrou_em.slice(0, 10))}</span>
            </div>
            {dono && m.papel !== 'dono' && (
              <button className="btn btn-icon btn-danger" aria-label={`Remover ${m.nome}`} disabled={ocupado}
                onClick={() => confirm(`Remover ${m.nome || 'este técnico'} da equipe? Ele perde o acesso aos dados da equipe.`) && executar(() => removerDaEquipe(m.user_id), 'Técnico removido')}>
                <UserMinus size={15} />
              </button>
            )}
          </li>
        ))}
      </ul>

      {dono && (
        <div className="convite">
          {esp.codigo_convite ? (
            <>
              <div className="convite-codigo"><span>Código do convite</span><b>{esp.codigo_convite}</b></div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-primary" onClick={() => copiar(linkDoConvite(esp.codigo_convite!), 'Link do convite copiado')}><Link2 size={16} /> Copiar link do convite</button>
                <button className="btn" disabled={ocupado} onClick={() => executar(gerarConvite, 'Novo código gerado; o anterior deixou de valer')}><RefreshCw size={16} /> Trocar código</button>
                <button className="btn btn-danger" disabled={ocupado} onClick={() => executar(cancelarConvite, 'Convite cancelado')}><Trash2 size={16} /> Cancelar convite</button>
              </div>
              <p className="nota">Mande o link para o técnico (WhatsApp, e-mail). Ele cria a conta ou entra e já cai na equipe. Cancele o convite quando todos tiverem entrado.</p>
            </>
          ) : (
            <button className="btn btn-primary" disabled={ocupado} onClick={() => executar(gerarConvite)}><UsersRound size={16} /> Convidar técnico</button>
          )}
        </div>
      )}
      {!dono && (
        <button className="btn" style={{ marginTop: 10 }} disabled={ocupado}
          onClick={() => confirm('Sair da equipe? Os dados da equipe somem deste aparelho e você volta para uma conta individual vazia.') && executar(sairDaEquipe, 'Você saiu da equipe')}>
          <LogOut size={16} /> Sair da equipe
        </button>
      )}
    </div>
  )
}

function CartaoLembretes() {
  const [ativo, setAtivo] = useState<boolean | null>(null)
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => { aparelhoInscrito().then(setAtivo).catch(() => setAtivo(false)) }, [])
  const suporta = suportaLembretes()
  const executar = async (f: () => Promise<unknown>, ok: string) => {
    setOcupado(true)
    try { await f(); toast(ok); setAtivo(await aparelhoInscrito()) } catch (e) { alert((e as Error).message) } finally { setOcupado(false) }
  }
  return (
    <div className="card card-pad">
      <h3 className="titulo-cartao"><Bell size={17} /> Lembretes no celular</h3>
      <p className="nota" style={{ marginTop: 0 }}>Toda <b>segunda-feira às 8h</b> chega uma notificação com o que vence na semana: treinamentos, ASOs, CAs, extintores, equipamentos e ações atrasadas.</p>
      {!suporta ? (
        <p className="nota">Este navegador não recebe notificações. No <b>iPhone</b>, primeiro instale o app (Safari → Compartilhar → Adicionar à Tela de Início) e abra por ele.</p>
      ) : ativo ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge ok" style={{ alignSelf: 'center' }}>Ativo neste aparelho</span>
          <button className="btn" disabled={ocupado} onClick={() => executar(testarLembrete, 'Notificação de teste enviada')}><Send size={16} /> Enviar teste</button>
          <button className="btn" disabled={ocupado} onClick={() => executar(desativarLembretes, 'Lembretes desligados neste aparelho')}><BellOff size={16} /> Desligar</button>
        </div>
      ) : (
        <button className="btn btn-primary" disabled={ocupado || ativo === null} onClick={() => executar(ativarLembretes, 'Lembretes ativados neste aparelho')}><Bell size={16} /> Ativar neste aparelho</button>
      )}
      <p className="nota">Ative em cada aparelho em que quiser receber (celular, computador).</p>
    </div>
  )
}

function CartaoRecuperacao() {
  const n = useNuvem()
  const [quando, setQuando] = useState<string | null | undefined>(undefined)
  useEffect(() => { quandoGerouCodigo().then(setQuando).catch(() => setQuando(null)) }, [n.codigoNovo])
  return (
    <div className="card card-pad">
      <h3 className="titulo-cartao"><KeyRound size={17} /> Código de recuperação</h3>
      <p className="nota" style={{ marginTop: 0 }}>Se esquecer a senha, use este código em "Esqueci a senha" para criar uma nova. Guarde num lugar seguro (foto, caderno, gerenciador de senhas).</p>
      <p style={{ margin: '0 0 10px', fontSize: 14 }}>
        {quando === undefined ? 'Verificando...' : quando ? <>Código atual gerado em <b>{fmtData(quando.slice(0, 10))}</b>.</> : <span style={{ color: 'var(--danger)' }}>Você ainda não tem código de recuperação.</span>}
      </p>
      <button className="btn" onClick={() => (!quando || confirm('Gerar um novo código? O anterior deixa de valer.')) && gerarCodigoRecuperacao().catch((e) => alert(e.message))}>
        <KeyRound size={16} /> {quando ? 'Gerar novo código' : 'Gerar código'}
      </button>
    </div>
  )
}

function CartaoSenha() {
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)
  return (
    <form className="card card-pad" onSubmit={async (e) => {
      e.preventDefault()
      if (senha.length < 6) return alert('A senha precisa ter pelo menos 6 caracteres.')
      setOcupado(true)
      try { await trocarSenha(senha); setSenha(''); toast('Senha alterada') } catch (err) { alert((err as Error).message) } finally { setOcupado(false) }
    }}>
      <h3 className="titulo-cartao"><KeyRound size={17} /> Trocar senha</h3>
      <div className="linha-form">
        <Campo label="Nova senha" ajuda="Pelo menos 6 caracteres"><input className="input" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        <button className="btn" type="submit" disabled={ocupado || !senha}>Salvar</button>
      </div>
    </form>
  )
}

/** Mostra o código de recuperação recém-gerado (uma única vez). */
export function ModalCodigoRecuperacao() {
  const n = useNuvem()
  const [conferido, setConferido] = useState(false)
  if (!n.codigoNovo) return null
  return (
    <div className="modal-fundo">
      <div className="modal codigo-modal" role="dialog" aria-modal="true" aria-label="Código de recuperação">
        <h3 className="titulo-cartao"><KeyRound size={18} /> Guarde seu código de recuperação</h3>
        <p className="nota" style={{ marginTop: 0 }}>Se você esquecer a senha, é com este código que cria uma nova. Ele <b>não aparece de novo</b>.</p>
        <div className="codigo-grande">{n.codigoNovo}</div>
        <button className="btn" onClick={() => copiar(n.codigoNovo!, 'Código copiado')}><Copy size={16} /> Copiar</button>
        <label className="conferido"><input type="checkbox" checked={conferido} onChange={(e) => setConferido(e.target.checked)} /> Anotei o código num lugar seguro</label>
        <button className="btn btn-primary" disabled={!conferido} onClick={() => { esquecerCodigoNovo(); setConferido(false) }}>Continuar</button>
      </div>
    </div>
  )
}
