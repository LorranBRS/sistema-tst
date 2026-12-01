// Entrar e criar conta: e-mail OU celular + senha (sem Google nem outros provedores).
import { useRef, useState } from 'react'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { Campo, Link, navegar } from '../components/ui'
import { criarConta, entrar, identificar } from '../lib/nuvem'

export default function Acesso({ modo }: { modo: 'entrar' | 'criar' }) {
  const criando = modo === 'criar'
  const [nome, setNome] = useState('')
  const [login, setLogin] = useState('')
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [ver, setVer] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [site, setSite] = useState('') // campo escondido: só robôs preenchem
  const abertoEm = useRef(Date.now())
  const convite = (() => { try { return sessionStorage.getItem('tst:convite') } catch { return null } })()

  const tipo = identificar(login)?.telefone ? 'celular' : login.includes('@') ? 'e-mail' : ''

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    if (!identificar(login)) return setErro('Informe um e-mail válido ou um celular com DDD, por exemplo (11) 98888-7777.')
    if (criando) {
      if (!nome.trim()) return setErro('Informe seu nome.')
      if (senha.length < 6) return setErro('A senha precisa ter pelo menos 6 caracteres.')
      if (senha !== confirma) return setErro('As senhas não são iguais.')
    }
    setEnviando(true)
    try {
      if (criando) await criarConta(login, senha, nome.trim(), { site, tempo: Date.now() - abertoEm.current })
      else await entrar(login, senha)
      navegar(convite ? '/convite/' + convite : '/app')
    } catch (err) {
      setErro((err as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="acesso">
      <div className="acesso-caixa">
        <Link to="/" className="acesso-voltar"><ArrowLeft size={15} /> Voltar</Link>
        <div className="brand acesso-marca">
          <span className="brand-logo"><img src="favicon.svg" alt="" width={36} height={36} /></span>
          <div>TST na Mão<small>Segurança do Trabalho</small></div>
        </div>
        <div className="abas acesso-abas" role="tablist">
          <Link to="/entrar" className={'aba' + (!criando ? ' ativa' : '')}>Entrar</Link>
          <Link to="/criar-conta" className={'aba' + (criando ? ' ativa' : '')}>Criar conta</Link>
        </div>
        {convite && <p className="acesso-aviso">Você recebeu um convite para entrar numa equipe. {criando ? 'Crie sua conta' : 'Entre'} para aceitar.</p>}
        <form onSubmit={enviar} className="acesso-form" noValidate>
          <input className="campo-armadilha" tabIndex={-1} autoComplete="off" aria-hidden="true" name="site" value={site} onChange={(e) => setSite(e.target.value)} />
          {criando && (
            <Campo label="Seu nome">
              <input className="input" autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Como aparece nos documentos" />
            </Campo>
          )}
          <Campo label="E-mail ou celular" ajuda={tipo ? `Usando ${tipo}` : 'Celular com DDD, só números ou com traço'}>
            <input className="input" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} value={login} onChange={(e) => setLogin(e.target.value)} placeholder="voce@email.com ou (11) 98888-7777" />
          </Campo>
          <Campo label="Senha" ajuda={criando ? 'Pelo menos 6 caracteres' : undefined}>
            <div className="campo-senha">
              <input className="input" type={ver ? 'text' : 'password'} autoComplete={criando ? 'new-password' : 'current-password'} value={senha} onChange={(e) => setSenha(e.target.value)} />
              <button type="button" className="btn btn-icon" onClick={() => setVer(!ver)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'}>{ver ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </div>
          </Campo>
          {criando && (
            <Campo label="Confirme a senha">
              <input className="input" type={ver ? 'text' : 'password'} autoComplete="new-password" value={confirma} onChange={(e) => setConfirma(e.target.value)} />
            </Campo>
          )}
          {erro && <p className="acesso-erro" role="alert">{erro}</p>}
          <button className="btn btn-primary acesso-botao" type="submit" disabled={enviando}>
            {enviando ? 'Aguarde...' : criando ? 'Criar conta' : 'Entrar'}
          </button>
        </form>
        <p className="nota acesso-rodape">
          {criando ? <>Já tem conta? <Link to="/entrar">Entrar</Link></> : <>Ainda não tem conta? <Link to="/criar-conta">Criar conta</Link> · <Link to="/recuperar">Esqueci a senha</Link></>}
        </p>
      </div>
    </div>
  )
}
