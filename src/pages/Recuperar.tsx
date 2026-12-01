// Esqueci a senha: com o código de recuperação, cria uma senha nova (sem e-mail e sem SMS).
import { useState } from 'react'
import { ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react'
import { Campo, Link, navegar } from '../components/ui'
import { identificar, recuperarSenha } from '../lib/nuvem'

export default function Recuperar() {
  const [login, setLogin] = useState('')
  const [codigo, setCodigo] = useState('')
  const [senha, setSenha] = useState('')
  const [ver, setVer] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    if (!identificar(login)) return setErro('Informe o e-mail ou o celular (com DDD) da sua conta.')
    if (codigo.replace(/[^0-9a-f]/gi, '').length !== 16) return setErro('O código tem 16 letras e números, por exemplo A1B2-C3D4-E5F6-7890.')
    if (senha.length < 6) return setErro('A nova senha precisa ter pelo menos 6 caracteres.')
    setEnviando(true)
    try {
      await recuperarSenha(login, codigo, senha)
      navegar('/app')
    } catch (err) {
      setErro((err as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="acesso">
      <div className="acesso-caixa">
        <Link to="/entrar" className="acesso-voltar"><ArrowLeft size={15} /> Voltar para entrar</Link>
        <div className="brand acesso-marca">
          <span className="brand-logo"><img src="favicon.svg" alt="" width={36} height={36} /></span>
          <div>TST na Mão<small>Segurança do Trabalho</small></div>
        </div>
        <h1 className="acesso-titulo"><KeyRound size={20} /> Criar uma senha nova</h1>
        <p className="nota" style={{ marginTop: 0 }}>Use o <b>código de recuperação</b> que apareceu quando você criou a conta (ou que você gerou em Conta e equipe).</p>
        <form onSubmit={enviar} className="acesso-form" noValidate>
          <Campo label="E-mail ou celular da conta">
            <input className="input" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} value={login} onChange={(e) => setLogin(e.target.value)} />
          </Campo>
          <Campo label="Código de recuperação">
            <input className="input codigo-input" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="A1B2-C3D4-E5F6-7890" />
          </Campo>
          <Campo label="Nova senha" ajuda="Pelo menos 6 caracteres">
            <div className="campo-senha">
              <input className="input" type={ver ? 'text' : 'password'} autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
              <button type="button" className="btn btn-icon" onClick={() => setVer(!ver)} aria-label={ver ? 'Esconder senha' : 'Mostrar senha'}>{ver ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </div>
          </Campo>
          {erro && <p className="acesso-erro" role="alert">{erro}</p>}
          <button className="btn btn-primary acesso-botao" type="submit" disabled={enviando}>{enviando ? 'Aguarde...' : 'Trocar a senha e entrar'}</button>
        </form>
        <p className="nota acesso-rodape">Perdeu também o código? Peça ajuda a quem administra a sua equipe ou ao suporte do TST na Mão.</p>
      </div>
    </div>
  )
}
