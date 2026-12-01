// Histórico de alterações: quem criou, alterou ou apagou cada registro, e quando.
import { useEffect, useMemo, useState } from 'react'
import { History, RefreshCw, Search } from 'lucide-react'
import { Campo, PageHead, Vazio } from '../components/ui'
import { NOME_COLECAO, nomeCampo } from '../lib/historico'
import { listarHistorico, useNuvem, type LinhaHistorico } from '../lib/nuvem'
import { normalizar } from '../lib/utils'

const COR = { criou: 'ok', alterou: 'info', apagou: 'vencido', importou: 'avencer' } as const
const VERBO = { criou: 'criou', alterou: 'alterou', apagou: 'apagou', importou: 'enviou' } as const

const dia = (iso: string) => {
  const t = new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export default function Historico() {
  const n = useNuvem()
  const [linhas, setLinhas] = useState<LinhaHistorico[] | null>(null)
  const [acabou, setAcabou] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [pessoa, setPessoa] = useState('')
  const [colecao, setColecao] = useState('')

  async function carregar(mais = false) {
    setCarregando(true)
    setErro('')
    try {
      const novas = await listarHistorico({ antesDe: mais && linhas?.length ? linhas[linhas.length - 1].id : undefined })
      setLinhas(mais ? [...(linhas ?? []), ...novas] : novas)
      setAcabou(novas.length < 200)
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setCarregando(false)
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { carregar() }, [n.ultima])

  const pessoas = useMemo(() => [...new Set((linhas ?? []).map((l) => l.autor))].sort(), [linhas])
  const colecoes = useMemo(() => [...new Set((linhas ?? []).map((l) => l.colecao))].sort((a, b) => (NOME_COLECAO[a] ?? a).localeCompare(NOME_COLECAO[b] ?? b)), [linhas])
  const filtradas = (linhas ?? []).filter((l) =>
    (!pessoa || l.autor === pessoa) && (!colecao || l.colecao === colecao) &&
    (!busca.trim() || normalizar(`${l.resumo} ${l.autor} ${NOME_COLECAO[l.colecao] ?? l.colecao} ${l.campos.join(' ')}`).includes(normalizar(busca.trim()))))

  const grupos: { dia: string; itens: LinhaHistorico[] }[] = []
  for (const l of filtradas) {
    const d = dia(l.em)
    const g = grupos[grupos.length - 1]
    if (g && g.dia === d) g.itens.push(l)
    else grupos.push({ dia: d, itens: [l] })
  }

  return (
    <>
      <PageHead titulo="Histórico de alterações" sub="Quem criou, alterou ou apagou cada registro, e quando. Serve de comprovação em auditoria e para acompanhar o trabalho da equipe.">
        <button className="btn" onClick={() => carregar()} disabled={carregando}><RefreshCw size={16} /> Atualizar</button>
      </PageHead>
      <div className="card card-pad filtros-historico">
        <Campo label="Buscar"><div className="campo-busca"><Search size={16} /><input className="input" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, colaborador, extintor..." /></div></Campo>
        <Campo label="Quem"><select className="input" value={pessoa} onChange={(e) => setPessoa(e.target.value)}><option value="">Todos</option>{pessoas.map((p) => <option key={p}>{p}</option>)}</select></Campo>
        <Campo label="O quê"><select className="input" value={colecao} onChange={(e) => setColecao(e.target.value)}><option value="">Tudo</option>{colecoes.map((c) => <option key={c} value={c}>{NOME_COLECAO[c] ?? c}</option>)}</select></Campo>
      </div>
      {erro && <p className="acesso-erro">{erro}</p>}
      {linhas === null ? <p className="nota">Carregando...</p> : filtradas.length === 0 ? (
        <Vazio texto={linhas.length ? 'Nada encontrado com esses filtros.' : 'Ainda não há alterações registradas. Tudo o que for criado, alterado ou apagado a partir de agora aparece aqui.'} />
      ) : (
        <div className="historico">
          {grupos.map((g) => (
            <section key={g.dia}>
              <h3 className="historico-dia">{g.dia}</h3>
              <ul className="card">
                {g.itens.map((l) => (
                  <li key={l.id}>
                    <span className="hora">{hora(l.em)}</span>
                    <div>
                      <div><b>{l.autor || 'Alguém'}</b> {VERBO[l.acao]} <span className={'badge ' + COR[l.acao]}>{NOME_COLECAO[l.colecao] ?? l.colecao}</span> {l.resumo && <span className="resumo">{l.resumo}</span>}</div>
                      {l.campos.length > 0 && <div className="sub">Campos: {l.campos.slice(0, 8).map(nomeCampo).join(', ')}{l.campos.length > 8 ? '…' : ''}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!acabou && <button className="btn" onClick={() => carregar(true)} disabled={carregando}><History size={16} /> Carregar mais antigas</button>}
        </div>
      )}
    </>
  )
}
