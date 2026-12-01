// Portal do cliente (link #/portal/TOKEN): página pública, só de leitura, com as pendências de SST de uma empresa.
import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ClipboardCheck, FireExtinguisher, ListTodo, Printer, Wrench } from 'lucide-react'
import { lerPortal } from '../lib/nuvem'
import { fmtData } from '../lib/utils'
import { BotaoPdf } from '../components/BotaoPdf'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dados = Record<string, any>

const Sit = ({ s }: { s: string }) => (
  <span className={'badge ' + (s === 'vencido' ? 'vencido' : s === 'avencer' ? 'avencer' : 'ok')}>{s === 'vencido' ? 'Vencido' : s === 'avencer' ? 'A vencer' : 'Em dia'}</span>
)

export default function Portal({ token }: { token: string }) {
  const [d, setD] = useState<Dados | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    document.title = 'Portal do cliente · TST na Mão'
    lerPortal(token).then(setD).catch((e) => setErro(e.message))
  }, [token])

  if (erro) return <div className="acesso"><div className="acesso-caixa"><h1 className="acesso-titulo">Link indisponível</h1><p>{erro}</p><p className="nota">Peça um novo link ao técnico de segurança responsável.</p></div></div>
  if (!d) return <div className="carregando-app">Carregando...</div>

  const vencidos = d.pendencias.filter((p: Dados) => p.situacao === 'vencido').length
  const extProblema = d.extintores.filter((x: Dados) => x.situacao !== 'ok').length
  const atrasadas = d.acoes.filter((a: Dados) => a.atrasada).length

  return (
    <div className="portal">
      <header className="portal-topo">
        {d.empresa.logo && <img src={d.empresa.logo} alt="" className="portal-logo" />}
        <div style={{ flex: 1 }}>
          <div className="nota" style={{ margin: 0 }}>Portal de Segurança do Trabalho</div>
          <h1>{d.empresa.nome}</h1>
          <div className="sub">{d.empresa.cnpj && `CNPJ ${d.empresa.cnpj} · `}Situação em {fmtData(d.hoje)} · responsável técnico: {d.tecnico.nome}{d.tecnico.registro ? ` (${d.tecnico.registro})` : ''}</div>
        </div>
        <button className="btn nao-imprimir" onClick={() => window.print()}><Printer size={16} /> Imprimir</button>
          <BotaoPdf alvo=".portal" />
      </header>

      <div className="grid grid-4 portal-numeros">
        <div className="card stat"><div className="rotulo">Colaboradores ativos</div><div className="valor">{d.colaboradoresAtivos}</div></div>
        <div className="card stat"><div className="rotulo">Dias sem acidentes</div><div className="valor">{d.diasSemAcidente ?? '—'}</div></div>
        <div className="card stat"><div className="rotulo">Treinamentos/ASOs vencidos</div><div className="valor" style={vencidos ? { color: 'var(--danger)' } : undefined}>{vencidos}</div></div>
        <div className="card stat"><div className="rotulo">Ações atrasadas</div><div className="valor" style={atrasadas ? { color: 'var(--danger)' } : undefined}>{atrasadas}</div></div>
      </div>

      <section className="card">
        <div className="card-head"><h3><AlertTriangle size={17} /> Treinamentos e ASOs vencidos ou a vencer</h3></div>
        {d.pendencias.length === 0 ? <p className="portal-vazio"><CheckCircle2 size={18} /> Nenhuma pendência nos próximos {d.alertaDias} dias.</p> : (
          <div className="tabela-wrap"><table className="tabela">
            <thead><tr><th>Colaborador</th><th>Item</th><th>Vence em</th><th>Situação</th></tr></thead>
            <tbody>{d.pendencias.map((p: Dados, i: number) => <tr key={i}><td><strong>{p.pessoa}</strong><span className="sub">{p.funcao}</span></td><td>{p.tipo}: {p.titulo}</td><td>{fmtData(p.data)}</td><td><Sit s={p.situacao} /></td></tr>)}</tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <div className="card-head"><h3><ListTodo size={17} /> Plano de ação em aberto</h3></div>
        {d.acoes.length === 0 ? <p className="portal-vazio"><CheckCircle2 size={18} /> Nenhuma ação em aberto.</p> : (
          <div className="tabela-wrap"><table className="tabela">
            <thead><tr><th>O que fazer</th><th>Responsável</th><th>Prazo</th><th>Situação</th></tr></thead>
            <tbody>{d.acoes.map((a: Dados, i: number) => <tr key={i}><td>{a.oque}</td><td>{a.quem || '—'}</td><td>{fmtData(a.quando)}</td><td>{a.atrasada ? <span className="badge vencido">Atrasada</span> : <span className="badge info">{a.status}</span>}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-head"><h3><FireExtinguisher size={17} /> Extintores {extProblema > 0 && <span className="badge vencido">{extProblema} com pendência</span>}</h3></div>
          {d.extintores.length === 0 ? <p className="portal-vazio">Nenhum extintor cadastrado.</p> : (
            <ul className="lista">{d.extintores.map((x: Dados) => <li key={x.numero}><div><div className="titulo">{x.numero} · {x.tipo}</div><div className="sub">{x.local} · recarga {fmtData(x.recarga)}</div></div><div className="dir"><Sit s={x.situacao} /></div></li>)}</ul>
          )}
        </section>
        <section className="card">
          <div className="card-head"><h3><Wrench size={17} /> Equipamentos de segurança</h3></div>
          {d.equipamentos.length === 0 ? <p className="portal-vazio">Nenhum equipamento cadastrado.</p> : (
            <ul className="lista">{d.equipamentos.map((q: Dados, i: number) => <li key={i}><div><div className="titulo">{q.nome}</div><div className="sub">{q.local} · {q.status}</div></div><div className="dir"><Sit s={q.situacao} /></div></li>)}</ul>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head"><h3><ClipboardCheck size={17} /> Últimas inspeções</h3></div>
        {d.inspecoes.length === 0 ? <p className="portal-vazio">Nenhuma inspeção concluída.</p> : (
          <ul className="lista">{d.inspecoes.map((i: Dados, k: number) => <li key={k}><div><div className="titulo">{i.titulo}</div><div className="sub">{i.local} · {fmtData(i.data)} · {i.naoConformes} não conformidade(s)</div></div><div className="dir">{i.conformidade !== null && <span className={'badge ' + (i.conformidade >= 90 ? 'ok' : i.conformidade >= 70 ? 'avencer' : 'vencido')}>{i.conformidade}%</span>}</div></li>)}</ul>
        )}
      </section>

      <footer className="land-foot">Informações atualizadas pelo técnico de segurança no TST na Mão · tstnamao.com.br</footer>
    </div>
  )
}
