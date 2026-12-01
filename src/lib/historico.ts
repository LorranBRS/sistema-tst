// Histórico de alterações: compara a última versão sincronizada com a que vai para a nuvem
// e descreve, registro a registro, o que este técnico criou, alterou ou apagou.
import type { DB } from './types'

type Reg = Record<string, unknown> & { id?: string }

export interface Mudanca {
  colecao: string
  registro_id: string | null
  acao: 'criou' | 'alterou' | 'apagou' | 'importou'
  resumo: string
  campos: string[]
}

/** Nome de cada coleção no singular, para exibir. */
export const NOME_COLECAO: Record<string, string> = {
  empresas: 'Empresa', colaboradores: 'Colaborador', epis: 'EPI', entregas: 'Entrega de EPI', treinamentos: 'Treinamento', asos: 'ASO',
  ocorrencias: 'Ocorrência', acoes: 'Ação', dds: 'DDS', inspecoes: 'Inspeção', aprs: 'APR', pts: 'Permissão de trabalho',
  requisitos: 'Requisito da matriz', modelos: 'Checklist próprio', extintores: 'Extintor', riscos: 'Risco (PGR)', cipas: 'CIPA',
  reunioes: 'Reunião da CIPA', equipamentos: 'Equipamento', brigadistas: 'Brigadista', simulados: 'Simulado', ordens: 'Ordem de serviço',
  mapas: 'Mapa de riscos', contratadas: 'Contratada', terceiros: 'Terceiro', quimicos: 'Produto químico', atestados: 'Atestado',
  avaliacoes: 'Avaliação ambiental', sipats: 'SIPAT', config: 'Configurações', dados: 'Dados',
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Um texto curto que identifica o registro (nome, título, número...). */
export function rotuloRegistro(colecao: string, r: Reg, d: Partial<DB>): string {
  const s = (v: unknown) => (v == null ? '' : String(v))
  const pessoa = (id: unknown) => (d.colaboradores ?? []).find((c) => c.id === id)?.nome ?? ''
  const curso = s(r.curso)
  if (colecao === 'treinamentos') return `${curso} – ${pessoa(r.colaboradorId)}`
  if (colecao === 'asos') return `${s(r.tipo)} – ${pessoa(r.colaboradorId)}`
  if (colecao === 'entregas') return `${(d.epis ?? []).find((e) => e.id === r.epiId)?.nome ?? 'EPI'} – ${pessoa(r.colaboradorId)}`
  if (colecao === 'atestados') return `${s(r.dias)} dia(s) – ${pessoa(r.colaboradorId)}`
  if (colecao === 'brigadistas') return pessoa(r.colaboradorId)
  if (colecao === 'ocorrencias') return `${s(r.tipo)} em ${s(r.data).split('-').reverse().join('/')}`
  if (colecao === 'extintores') return `Extintor ${s(r.numero)}`
  if (colecao === 'equipamentos') return `${s(r.tipo)} ${s(r.numeroSerie)}`
  if (colecao === 'aprs' || colecao === 'pts') return `${s(r.numero)} – ${s(r.atividade)}`
  if (colecao === 'ordens') return `OS – ${s(r.funcao)}`
  if (colecao === 'acoes') return s(r.oque)
  if (colecao === 'riscos') return `${s(r.perigo)} (${s(r.setor)})`
  if (colecao === 'avaliacoes') return `${s(r.agente)} – ${s(r.ghe)}`
  if (colecao === 'sipats') return `SIPAT ${s(r.ano)}`
  if (colecao === 'cipas') return `CIPA ${s(r.gestao)}`
  if (colecao === 'simulados') return `Simulado ${s(r.tipo)}`
  return s(r.nome) || s(r.titulo) || s(r.tema) || s(r.funcao) || s(r.setor) || s(r.id)
}

/** O que mudou entre a base (última sincronização) e os dados que vão ser enviados. */
export function diferencas(base: Partial<DB>, atual: DB): Mudanca[] {
  const temBase = Object.keys(base).length > 0
  if (!temBase) {
    const total = Object.values(atual).reduce((n, v) => n + (Array.isArray(v) ? v.length : 0), 0)
    return total ? [{ colecao: 'dados', registro_id: null, acao: 'importou', resumo: `${total} registro(s) enviados deste aparelho`, campos: [] }] : []
  }
  const out: Mudanca[] = []
  for (const [colecao, valor] of Object.entries(atual)) {
    const antes = (base as Record<string, unknown>)[colecao]
    if (colecao === 'config') {
      const a = (antes ?? {}) as Record<string, unknown>, b = valor as Record<string, unknown>
      const campos = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => k !== 'empresaAtiva' && !igual(a[k], b[k]))
      if (campos.length) out.push({ colecao, registro_id: null, acao: 'alterou', resumo: 'Configurações da equipe', campos })
      continue
    }
    if (!Array.isArray(valor)) continue
    const B = new Map(((antes as Reg[]) ?? []).map((r) => [r.id, r]))
    const A = new Map((valor as Reg[]).map((r) => [r.id, r]))
    for (const [id, r] of A) {
      const velho = B.get(id)
      if (!velho) out.push({ colecao, registro_id: id ?? null, acao: 'criou', resumo: rotuloRegistro(colecao, r, atual), campos: [] })
      else if (!igual(velho, r)) {
        const campos = [...new Set([...Object.keys(velho), ...Object.keys(r)])].filter((k) => !igual(velho[k], r[k]))
        out.push({ colecao, registro_id: id ?? null, acao: 'alterou', resumo: rotuloRegistro(colecao, r, atual), campos })
      }
    }
    for (const [id, r] of B) if (!A.has(id)) out.push({ colecao, registro_id: id ?? null, acao: 'apagou', resumo: rotuloRegistro(colecao, r, base), campos: [] })
  }
  return out
}

/** Nome legível de um campo (camelCase → palavras). */
export const nomeCampo = (k: string) => k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
