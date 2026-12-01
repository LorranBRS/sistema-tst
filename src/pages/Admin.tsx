// Painel do administrador do TST na Mão: contas, equipes, uso e bloqueio de contas abusivas.
import { useEffect, useState } from 'react'
import { Ban, RefreshCw, Search, ShieldCheck, Unlock } from 'lucide-react'
import { BarrasVerticais } from '../components/Graficos'
import { PageHead, Vazio, toast } from '../components/ui'
import { adminBloquear, adminResumo, adminUsuarios, formatarLogin, useNuvem } from '../lib/nuvem'
import { addDias, fmtData, hoje, normalizar } from '../lib/utils'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = Record<string, any>

const quando = (iso?: string | null) => {
  if (!iso) return 'nunca'
  const dias = Math.floor((Date.now() - Date.parse(iso)) / 86400000)
  return dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`
}

/** Série dos últimos 30 dias (dias sem registro = 0). */
function serie30(pontos: { dia: string; n: number }[]) {
  const m = new Map(pontos.map((p) => [p.dia, p.n]))
  const dias = Array.from({ length: 30 }, (_, i) => addDias(hoje(), i - 29))
  return { rotulos: dias.map((d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`), valores: dias.map((d) => [m.get(d) ?? 0]) }
}

export default function Admin() {
  const n = useNuvem()
  const [resumo, setResumo] = useState<R | null>(null)
  const [usuarios, setUsuarios] = useState<R[] | null>(null)
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')

  async function carregar() {
    setErro('')
    try {
      const [r, u] = await Promise.all([adminResumo(), adminUsuarios()])
      setResumo(r)
      setUsuarios(u)
    } catch (e) {
      setErro((e as Error).message)
    }
  }
  useEffect(() => { if (n.admin) carregar() }, [n.admin])

  if (!n.admin) return <Vazio texto="Área restrita ao administrador do TST na Mão." />

  const cad = serie30(resumo?.cadastrosPorDia ?? [])
  const edi = serie30(resumo?.edicoesPorDia ?? [])
  const lista = (usuarios ?? []).filter((u) => !busca.trim() || normalizar(`${u.nome} ${u.login} ${u.equipe}`).includes(normalizar(busca.trim())))

  async function bloquear(u: R, sim: boolean) {
    if (!confirm(sim ? `Bloquear ${u.nome || formatarLogin(u.login)}? A pessoa sai na hora e não consegue mais entrar.` : `Desbloquear ${u.nome || formatarLogin(u.login)}?`)) return
    try { await adminBloquear(u.user_id, sim); toast(sim ? 'Conta bloqueada' : 'Conta desbloqueada'); carregar() } catch (e) { alert((e as Error).message) }
  }

  return (
    <>
      <PageHead titulo="Painel do administrador" sub="Visão geral do TST na Mão: contas, equipes, uso e bloqueio de contas.">
        <button className="btn" onClick={carregar}><RefreshCw size={16} /> Atualizar</button>
      </PageHead>
      {erro && <p className="acesso-erro">{erro}</p>}
      {!resumo ? <p className="nota">Carregando...</p> : (
        <>
          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <div className="card stat"><div className="rotulo">Contas</div><div className="valor">{resumo.usuarios}</div><div className="detalhe">{resumo.novos30} nova(s) em 30 dias</div></div>
            <div className="card stat"><div className="rotulo">Ativas</div><div className="valor">{resumo.ativos7}</div><div className="detalhe">entraram nos últimos 7 dias · {resumo.ativos30} em 30</div></div>
            <div className="card stat"><div className="rotulo">Equipes</div><div className="valor">{resumo.equipes}</div><div className="detalhe">{resumo.espacos} conta(s)/espaço(s) no total</div></div>
            <div className="card stat"><div className="rotulo">Uso</div><div className="valor">{resumo.edicoes7}</div><div className="detalhe">alterações em 7 dias · {resumo.portais} link(s) de cliente · {resumo.lembretes} aparelho(s) com lembrete</div></div>
          </div>
          <div className="grid grid-2" style={{ marginBottom: 16 }}>
            <div className="card card-pad"><h3 className="titulo-graf">Cadastros por dia (30 dias)</h3><BarrasVerticais rotulos={cad.rotulos} valores={cad.valores} series={[{ nome: 'Cadastros', cor: 'var(--s1)' }]} /></div>
            <div className="card card-pad"><h3 className="titulo-graf">Alterações por dia (30 dias)</h3><BarrasVerticais rotulos={edi.rotulos} valores={edi.valores} series={[{ nome: 'Alterações', cor: 'var(--s1)' }]} /></div>
          </div>
        </>
      )}
      <div className="card">
        <div className="card-head">
          <h3>Contas {usuarios && <span className="badge">{usuarios.length}</span>} {(resumo?.bloqueados ?? 0) > 0 &&<span className="badge vencido">{resumo?.bloqueados} bloqueada(s)</span>}</h3>
          <div className="campo-busca" style={{ maxWidth: 280 }}><Search size={16} /><input className="input" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, login ou equipe" /></div>
        </div>
        {!usuarios ? <p className="nota" style={{ padding: 16 }}>Carregando...</p> : (
          <div className="tabela-wrap">
            <table className="tabela">
              <thead><tr><th>Pessoa</th><th>Equipe</th><th>Dados</th><th>Criou a conta</th><th>Último acesso</th><th /></tr></thead>
              <tbody>
                {lista.map((u) => (
                  <tr key={u.user_id} style={u.bloqueado ? { opacity: 0.6 } : undefined}>
                    <td><strong>{u.nome || '—'}</strong>{u.user_id === n.sessao?.user.id && <span className="badge info" style={{ marginLeft: 6 }}><ShieldCheck size={11} /> você</span>}<span className="sub">{formatarLogin(u.login)}</span></td>
                    <td>{u.equipe ?? '—'}<span className="sub">{u.papel === 'dono' ? 'dono' : u.papel === 'tecnico' ? 'técnico' : ''}{u.membros > 1 ? ` · ${u.membros} pessoas` : ''}</span></td>
                    <td>{u.empresas} empresa(s) · {u.colaboradores} colab.<span className="sub">{u.tamanho_kb} KB{u.dados_em ? ` · salvo ${quando(u.dados_em)}` : ''}</span></td>
                    <td>{fmtData(String(u.criado_em).slice(0, 10))}</td>
                    <td>{quando(u.ultimo_acesso)}</td>
                    <td>
                      {u.user_id !== n.sessao?.user.id && (u.bloqueado
                        ? <button className="btn btn-sm" onClick={() => bloquear(u, false)}><Unlock size={14} /> Desbloquear</button>
                        : <button className="btn btn-sm btn-danger" onClick={() => bloquear(u, true)}><Ban size={14} /> Bloquear</button>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="nota">Os dados de cada conta são privados: aqui aparecem só números e datas, nunca o conteúdo (colaboradores, documentos, fotos).</p>
    </>
  )
}
