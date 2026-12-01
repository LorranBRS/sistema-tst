// Conta na nuvem: cartão em Configurações, indicador no topo e troca de senha pelo link do e-mail.
import { useState } from 'react'
import { Cloud, CloudOff, CloudUpload, LogOut, RefreshCw } from 'lucide-react'
import { criarConta, definirNovaSenha, entrar, esqueciSenha, nuvemConfigurada, sair, sincronizarAgora, useNuvem, type StatusNuvem } from '../lib/nuvem'
import { Campo, Link, Modal, toast } from './ui'
import { useConfig } from '../lib/store'

const ROTULO: Record<StatusNuvem, string> = {
  'sem-conta': 'Sem conta',
  sincronizando: 'Sincronizando...',
  'em-dia': 'Salvo na nuvem',
  pendente: 'Alterações a enviar',
  offline: 'Sem internet: envia quando voltar',
  erro: 'Erro ao sincronizar',
}

const hora = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '')

/** Ícone no topo com a situação da sincronização. */
export function IndicadorNuvem() {
  const n = useNuvem()
  if (!nuvemConfigurada || !n.sessao) return null
  const icone = n.status === 'offline' || n.status === 'erro' ? <CloudOff size={18} /> : n.status === 'em-dia' ? <Cloud size={18} /> : <CloudUpload size={18} />
  const cor = n.status === 'erro' ? 'var(--danger)' : n.status === 'offline' ? 'var(--warn)' : n.status === 'em-dia' ? 'var(--primary)' : 'var(--muted)'
  const titulo = `${ROTULO[n.status]}${n.ultima ? ` · última vez às ${hora(n.ultima)}` : ''}${n.erro ? ` · ${n.erro}` : ''}`
  return (
    <Link to="/app/configuracoes" className="btn btn-icon btn-tema">
      <span style={{ color: cor, display: 'grid' }} title={titulo} aria-label={titulo}>{icone}</span>
    </Link>
  )
}

/** Cartão "Conta e sincronização" em Configurações. */
export function CartaoConta() {
  const n = useNuvem()
  const cfg = useConfig()
  const [modo, setModo] = useState<'entrar' | 'criar' | 'esqueci'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState('')

  if (!nuvemConfigurada) return null

  async function enviarFormulario(e: React.FormEvent) {
    e.preventDefault()
    setAviso('')
    setEnviando(true)
    try {
      if (modo === 'entrar') {
        await entrar(email.trim(), senha)
        toast('Bem-vindo(a)! Sincronizando seus dados...')
      } else if (modo === 'criar') {
        const entrou = await criarConta(email.trim(), senha, cfg.tecnico)
        if (entrou) toast('Conta criada')
        else setAviso('Conta criada! Abra o link que enviamos para ' + email.trim() + ' para confirmar e depois entre aqui.')
      } else {
        await esqueciSenha(email.trim())
        setAviso('Se existir uma conta com esse e-mail, enviamos um link para criar uma nova senha.')
      }
    } catch (err) {
      setAviso((err as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  if (n.sessao) {
    return (
      <div className="card card-pad">
        <h3 style={{ fontSize: 15, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}><Cloud size={17} /> Conta e sincronização</h3>
        <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 0 }}>
          Conectado como <b>{n.sessao.user.email}</b>. Seus dados são salvos na nuvem automaticamente e aparecem em qualquer aparelho em que você entrar.
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <span className={'badge ' + (n.status === 'em-dia' ? 'ok' : n.status === 'erro' ? 'vencido' : n.status === 'offline' ? 'avencer' : 'info')}>{ROTULO[n.status]}</span>
          {n.ultima && <span className="nota" style={{ margin: 0 }}>última vez às {hora(n.ultima)}</span>}
        </div>
        {n.erro && <p className="nota" style={{ color: 'var(--danger)', marginTop: 0 }}>{n.erro}</p>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => sincronizarAgora()} disabled={n.status === 'sincronizando'}><RefreshCw size={16} /> Sincronizar agora</button>
          <button className="btn" onClick={async () => { await sair(); toast('Você saiu da conta. Os dados continuam neste aparelho.') }}><LogOut size={16} /> Sair</button>
        </div>
      </div>
    )
  }

  return (
    <div className="card card-pad">
      <h3 style={{ fontSize: 15, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}><Cloud size={17} /> Conta e sincronização</h3>
      <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 0 }}>
        {modo === 'esqueci' ? 'Informe seu e-mail para receber o link de nova senha.' : 'Entre para salvar seus dados na nuvem e usar o sistema no celular e no computador com as mesmas informações.'}
      </p>
      <form onSubmit={enviarFormulario} style={{ display: 'grid', gap: 10 }}>
        <Campo label="E-mail"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
        {modo !== 'esqueci' && (
          <Campo label="Senha" ajuda={modo === 'criar' ? 'Pelo menos 6 caracteres' : undefined}>
            <input className="input" type="password" autoComplete={modo === 'criar' ? 'new-password' : 'current-password'} required minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} />
          </Campo>
        )}
        {aviso && <p className="nota" style={{ margin: 0 }}>{aviso}</p>}
        <button className="btn btn-primary" type="submit" disabled={enviando}>
          {enviando ? 'Aguarde...' : modo === 'entrar' ? 'Entrar' : modo === 'criar' ? 'Criar conta' : 'Enviar link'}
        </button>
      </form>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 10, fontSize: 14 }}>
        {modo !== 'entrar' && <button type="button" className="link-btn" onClick={() => { setModo('entrar'); setAviso('') }}>Já tenho conta</button>}
        {modo !== 'criar' && <button type="button" className="link-btn" onClick={() => { setModo('criar'); setAviso('') }}>Criar conta</button>}
        {modo !== 'esqueci' && <button type="button" className="link-btn" onClick={() => { setModo('esqueci'); setAviso('') }}>Esqueci a senha</button>}
      </div>
    </div>
  )
}

/** Aberto quando a pessoa chega pelo link de "esqueci a senha". */
export function NovaSenha() {
  const n = useNuvem()
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  if (!n.recuperandoSenha) return null
  return (
    <Modal titulo="Criar nova senha" onClose={() => {}} rodape={
      <button className="btn btn-primary" onClick={async () => {
        try { await definirNovaSenha(senha); toast('Senha alterada') } catch (e) { setErro((e as Error).message) }
      }}>Salvar senha</button>
    }>
      <Campo label="Nova senha" ajuda="Pelo menos 6 caracteres">
        <input className="input" type="password" autoComplete="new-password" minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} />
      </Campo>
      {erro && <p className="nota" style={{ color: 'var(--danger)' }}>{erro}</p>}
    </Modal>
  )
}
