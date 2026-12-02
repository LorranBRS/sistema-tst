// Plano Grátis x Pro.
// Grátis: módulos do dia a dia, 1 empresa e até 30 colaboradores.
// Pro (R$ 39,90/mês ou R$ 399/ano): tudo liberado e sem limites, mais equipe, link do cliente, lembretes e PDF.
// Conta nova tem 14 dias de Pro para testar. O banco também confere os limites (salvar_espaco),
// então isto aqui é a parte "de tela": esconder, avisar e oferecer a assinatura.
import { nuvemConfigurada, useNuvem, type PlanoNuvem } from './nuvem'
import type { DB } from './types'

export const PRECO = { mensal: 39.9, anual: 399 }
export const LIMITES = { empresas: 1, colaboradores: 30 }
export const DIAS_TESTE = 14

/** Telas que só o Pro abre (rota do menu). */
export const ROTAS_PRO: Record<string, string> = {
  '/app/matriz': 'Matriz de treinamentos',
  '/app/equipamentos': 'Equipamentos',
  '/app/quimicos': 'Produtos químicos',
  '/app/avaliacoes': 'Avaliações ambientais',
  '/app/pt': 'Permissão de trabalho',
  '/app/brigada': 'Brigada',
  '/app/simulados': 'Simulados',
  '/app/pgr': 'Inventário de riscos (PGR)',
  '/app/mapa': 'Mapa de riscos',
  '/app/os': 'Ordens de serviço',
  '/app/terceiros': 'Terceiros',
  '/app/cipa': 'CIPA',
  '/app/sipat': 'SIPAT',
  '/app/absenteismo': 'Absenteísmo',
  '/app/indicadores': 'Indicadores',
  '/app/relatorios': 'Relatório mensal',
  '/app/investigacao': 'Investigação de acidentes',
}

/** O que cada plano tem (usado na tela de assinatura e na apresentação). */
export const COMPARATIVO: { recurso: string; gratis: boolean | string; pro: boolean | string }[] = [
  { recurso: 'Painel, agenda e alertas de vencimento', gratis: true, pro: true },
  { recurso: 'EPIs, entregas e ficha de EPI com assinatura', gratis: true, pro: true },
  { recurso: 'Treinamentos, ASOs, inspeções, APR, DDS', gratis: true, pro: true },
  { recurso: 'Ocorrências, plano de ação e extintores', gratis: true, pro: true },
  { recurso: 'Calculadoras e NRs', gratis: true, pro: true },
  { recurso: 'Empresas', gratis: '1', pro: 'Ilimitadas' },
  { recurso: 'Colaboradores', gratis: 'Até 30', pro: 'Ilimitados' },
  { recurso: 'PGR, mapa de riscos, PT e ordens de serviço', gratis: false, pro: true },
  { recurso: 'Matriz, equipamentos, químicos, avaliações ambientais', gratis: false, pro: true },
  { recurso: 'CIPA, SIPAT, brigada, simulados, terceiros', gratis: false, pro: true },
  { recurso: 'Indicadores, relatório mensal, absenteísmo, investigação', gratis: false, pro: true },
  { recurso: 'PDF e envio pelo WhatsApp', gratis: false, pro: true },
  { recurso: 'Equipe (vários técnicos nos mesmos dados)', gratis: false, pro: true },
  { recurso: 'Link do cliente e lembretes no celular', gratis: false, pro: true },
]

export interface Plano extends PlanoNuvem {
  /** pode usar tudo (Pro, teste ou sem nuvem) */
  pro: boolean
  /** dias que faltam do teste */
  diasTeste: number
  carregado: boolean
}

export function usePlano(): Plano {
  const n = useNuvem()
  // sem nuvem (versão local de desenvolvimento) tudo fica liberado
  if (!nuvemConfigurada) return { tipo: 'pro', pro: true, diasTeste: 0, carregado: true, cortesia: true }
  const p = n.plano
  // enquanto o plano não chega, não bloqueia nada (evita piscar a tela de assinatura)
  if (!p) return { tipo: 'teste', pro: true, diasTeste: 0, carregado: false }
  const dias = p.tipo === 'teste' && p.ate ? Math.max(0, Math.ceil((Date.parse(p.ate) - Date.now()) / 86400000)) : 0
  return { ...p, pro: p.tipo !== 'gratis', diasTeste: dias, carregado: true }
}

/** Mensagem quando o plano grátis não deixa adicionar mais; null se pode. */
export function limiteAtingido(plano: Plano, d: DB, colecao: string, quantos = 1): string | null {
  if (plano.pro) return null
  if (colecao === 'empresas' && d.empresas.length + quantos > LIMITES.empresas)
    return `O plano Grátis permite ${LIMITES.empresas} empresa. Assine o Pro para cadastrar empresas ilimitadas.`
  if (colecao === 'colaboradores' && d.colaboradores.length + quantos > LIMITES.colaboradores)
    return `O plano Grátis permite até ${LIMITES.colaboradores} colaboradores (você tem ${d.colaboradores.length}). Assine o Pro para cadastrar sem limite.`
  return null
}

export const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
