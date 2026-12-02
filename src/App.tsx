import { useEffect, useState, type ReactNode } from 'react'
import {
  AlertTriangle, Building2, Calculator, ClipboardCheck, FileWarning, GraduationCap, HardHat, LayoutDashboard, ListTodo, Menu,
  MessagesSquare, Moon, Crown, FlaskConical, BadgeCheck, UserCog, History, ShieldEllipsis, Gauge, UserMinus, Megaphone, BarChart3, Wrench, Siren, Timer, Map as MapIcon, FileSignature, CalendarDays, FireExtinguisher, ShieldAlert, UsersRound, Download, WifiOff, Palette, Check, FileBarChart, FileCheck2, Grid3x3, PackageCheck, Sun, Settings, ShieldCheck, Stethoscope, BookOpen, Users,
} from 'lucide-react'
import { Link, ToastHost, navegar, useRota } from './components/ui'
import { Pagina, PaginaDds, cfgAcoes, cfgAsos, cfgColaboradores, cfgEmpresas, cfgEntregas, cfgEpis, cfgOcorrencias, cfgTreinamentos } from './pages/cadastros'
import Painel from './pages/Painel'
import Inspecoes, { ExecutarInspecao } from './pages/Inspecoes'
import Aprs, { EditarApr } from './pages/Apr'
import Pts, { EditarPt } from './pages/Pts'
import Investigacao from './pages/Investigacao'
import Matriz, { pendenciasMatriz } from './pages/Matriz'
import Relatorio from './pages/Relatorio'
import PresencaDds from './pages/PresencaDds'
import Extintores, { inspecaoAtrasada } from './pages/Extintores'
import Riscos, { ImprimirInventario } from './pages/Riscos'
import Cipa, { ReuniaoCipaPagina } from './pages/Cipa'
import Agenda from './pages/Agenda'
import Equipamentos, { pendenciaEquip } from './pages/Equipamentos'
import { Brigada, RelatorioSimulado, Simulados } from './pages/Brigada'
import Ordens, { EditarOrdem } from './pages/OrdemServico'
import MapaRiscos from './pages/MapaRiscos'
import Terceiros, { DetalheContratada, avaliar } from './pages/Terceiros'
import Quimicos, { ImprimirQuimicos, conflitos } from './pages/Quimicos'
import Indicadores from './pages/Indicadores'
import Absenteismo from './pages/Absenteismo'
import Avaliacoes, { ImprimirAvaliacoes, avaliacoesPendentes } from './pages/Avaliacoes'
import Sipats, { DetalheSipat } from './pages/Sipat'
import { BuscaGlobal } from './components/Busca'
import { IndicadorNuvem, NovaSenha } from './components/Conta'
import FichaEpi from './pages/FichaEpi'
import Calculadoras from './pages/Calculadoras'
import Nrs from './pages/Nrs'
import Configuracoes from './pages/Configuracoes'
import Landing from './pages/Landing'
import Acesso from './pages/Acesso'
import Recuperar from './pages/Recuperar'
import Convite from './pages/Convite'
import Portal from './pages/Portal'
import ContaEquipe, { ModalCodigoRecuperacao } from './pages/ContaEquipe'
import Historico from './pages/Historico'
import Admin from './pages/Admin'
import Plano from './pages/Plano'
import { EtiquetaPlano, SeloPro, TelaPro } from './components/Pro'
import { ROTAS_PRO, usePlano } from './lib/plano'

// Com a nuvem configurada, o sistema exige conta: quem não entrou vê a apresentação, o login e o cadastro.
// Sem as chaves do Supabase (ex.: desenvolvimento), abre direto no painel com os dados do aparelho.
import { db, daEmpresaAtiva, useDB } from './lib/store'
import { nuvemConfigurada, useNuvem } from './lib/nuvem'
import { aplicarCor } from './lib/aparencia'
import { instalar, jaInstalado, useConviteInstalar, useOnline } from './lib/instalar'
import { CORES } from './lib/catalogos'
import { diasAte, situacao } from './lib/utils'
import type { DB } from './lib/types'

const Empresas = Pagina(cfgEmpresas)
const Colaboradores = Pagina(cfgColaboradores)
const Epis = Pagina(cfgEpis)
const Entregas = Pagina(cfgEntregas)
const Treinamentos = Pagina(cfgTreinamentos)
const Asos = Pagina(cfgAsos)
const Ocorrencias = Pagina(cfgOcorrencias)
const Acoes = Pagina(cfgAcoes)

interface ItemMenu {
  rota: string
  nome: string
  icone: ReactNode
  pagina: () => ReactNode
  contador?: (d: DB) => number
  /** só aparece para o administrador do TST na Mão */
  soAdmin?: boolean
}

const MENU: { grupo: string; itens: ItemMenu[] }[] = [
  {
    grupo: '',
    itens: [
      { rota: '/app', nome: 'Painel', icone: <LayoutDashboard size={18} />, pagina: () => <Painel /> },
      { rota: '/app/agenda', nome: 'Agenda', icone: <CalendarDays size={18} />, pagina: () => <Agenda /> },
    ],
  },
  {
    grupo: 'Cadastros',
    itens: [
      { rota: '/app/empresas', nome: 'Empresas', icone: <Building2 size={18} />, pagina: () => <Empresas /> },
      { rota: '/app/colaboradores', nome: 'Colaboradores', icone: <Users size={18} />, pagina: () => <Colaboradores /> },
    ],
  },
  {
    grupo: 'Controles',
    itens: [
      { rota: '/app/epis', nome: 'EPIs e estoque', icone: <HardHat size={18} />, pagina: () => <Epis />, contador: (d) => d.epis.filter((e) => situacao(e.validadeCa, d.config.alertaDias) === 'vencido').length },
      { rota: '/app/entregas', nome: 'Entregas de EPI', icone: <PackageCheck size={18} />, pagina: () => <Entregas /> },
      { rota: '/app/treinamentos', nome: 'Treinamentos', icone: <GraduationCap size={18} />, pagina: () => <Treinamentos />, contador: (d) => contarVencidosUltimos(d, 'treinamentos') },
      { rota: '/app/matriz', nome: 'Matriz de treinamentos', icone: <Grid3x3 size={18} />, pagina: () => <Matriz />, contador: (d) => pendenciasMatriz(d) },
      { rota: '/app/equipamentos', nome: 'Equipamentos', icone: <Wrench size={18} />, pagina: () => <Equipamentos />, contador: (d) => daEmpresaAtiva(d, d.equipamentos).filter((x) => pendenciaEquip(x, d.config.alertaDias) === 'vencido').length },
      { rota: '/app/quimicos', nome: 'Produtos químicos', icone: <FlaskConical size={18} />, pagina: () => <Quimicos />, contador: (d) => conflitos(daEmpresaAtiva(d, d.quimicos)).length },
      { rota: '/app/avaliacoes', nome: 'Avaliações ambientais', icone: <Gauge size={18} />, pagina: () => <Avaliacoes />, contador: (d) => avaliacoesPendentes(d) },
      { rota: '/app/asos', nome: 'ASOs e exames', icone: <Stethoscope size={18} />, pagina: () => <Asos />, contador: (d) => contarVencidosUltimos(d, 'asos') },
    ],
  },
  {
    grupo: 'Campo',
    itens: [
      { rota: '/app/inspecoes', nome: 'Inspeções', icone: <ClipboardCheck size={18} />, pagina: () => <Inspecoes /> },
      { rota: '/app/apr', nome: 'APR', icone: <FileWarning size={18} />, pagina: () => <Aprs /> },
      { rota: '/app/pt', nome: 'Permissão de trabalho', icone: <FileCheck2 size={18} />, pagina: () => <Pts /> },
      { rota: '/app/dds', nome: 'DDS', icone: <MessagesSquare size={18} />, pagina: () => <PaginaDds /> },
    ],
  },
  {
    grupo: 'Emergência',
    itens: [
      { rota: '/app/extintores', nome: 'Extintores', icone: <FireExtinguisher size={18} />, pagina: () => <Extintores />, contador: (d) => daEmpresaAtiva(d, d.extintores).filter((x) => x.status === 'Em uso' && ((x.proximaRecarga && diasAte(x.proximaRecarga) < 0) || (x.proximoTeste && diasAte(x.proximoTeste) < 0) || inspecaoAtrasada(x))).length },
      { rota: '/app/brigada', nome: 'Brigada', icone: <Siren size={18} />, pagina: () => <Brigada /> },
      { rota: '/app/simulados', nome: 'Simulados', icone: <Timer size={18} />, pagina: () => <Simulados /> },
    ],
  },
  {
    grupo: 'Gestão',
    itens: [
      { rota: '/app/ocorrencias', nome: 'Ocorrências', icone: <AlertTriangle size={18} />, pagina: () => <Ocorrencias /> },
      { rota: '/app/acoes', nome: 'Plano de ação', icone: <ListTodo size={18} />, pagina: () => <Acoes />, contador: (d) => daEmpresaAtiva(d, d.acoes).filter((a) => a.status !== 'Concluída' && diasAte(a.quando) < 0).length },
      { rota: '/app/pgr', nome: 'Inventário de riscos', icone: <ShieldAlert size={18} />, pagina: () => <Riscos /> },
      { rota: '/app/mapa', nome: 'Mapa de riscos', icone: <MapIcon size={18} />, pagina: () => <MapaRiscos /> },
      { rota: '/app/os', nome: 'Ordens de serviço', icone: <FileSignature size={18} />, pagina: () => <Ordens /> },
      { rota: '/app/terceiros', nome: 'Terceiros', icone: <BadgeCheck size={18} />, pagina: () => <Terceiros />, contador: (d) => daEmpresaAtiva(d, d.contratadas).reduce((n, c) => n + d.terceiros.filter((t) => t.contratadaId === c.id && t.ativo && !avaliar(c, t, d.config.alertaDias).liberado).length, 0) },
      { rota: '/app/cipa', nome: 'CIPA', icone: <UsersRound size={18} />, pagina: () => <Cipa /> },
      { rota: '/app/sipat', nome: 'SIPAT', icone: <Megaphone size={18} />, pagina: () => <Sipats /> },
      { rota: '/app/absenteismo', nome: 'Absenteísmo', icone: <UserMinus size={18} />, pagina: () => <Absenteismo /> },
      { rota: '/app/indicadores', nome: 'Indicadores', icone: <BarChart3 size={18} />, pagina: () => <Indicadores /> },
      { rota: '/app/relatorios', nome: 'Relatório mensal', icone: <FileBarChart size={18} />, pagina: () => <Relatorio /> },
    ],
  },
  {
    grupo: 'Ferramentas',
    itens: [
      { rota: '/app/calculadoras', nome: 'Calculadoras', icone: <Calculator size={18} />, pagina: () => <Calculadoras /> },
      { rota: '/app/nrs', nome: 'NRs', icone: <BookOpen size={18} />, pagina: () => <Nrs /> },
      ...(nuvemConfigurada ? [
        { rota: '/app/conta', nome: 'Conta e equipe', icone: <UserCog size={18} />, pagina: () => <ContaEquipe /> },
        { rota: '/app/historico', nome: 'Histórico', icone: <History size={18} />, pagina: () => <Historico /> },
        { rota: '/app/plano', nome: 'Plano e assinatura', icone: <Crown size={18} />, pagina: () => <Plano /> },
      ] : []),
      { rota: '/app/admin', nome: 'Administrador', icone: <ShieldEllipsis size={18} />, pagina: () => <Admin />, soAdmin: true },
      { rota: '/app/configuracoes', nome: 'Configurações', icone: <Settings size={18} />, pagina: () => <Configuracoes /> },
    ],
  },
]

const PAGINAS = MENU.flatMap((g) => g.itens.map((i) => ({ rota: i.rota, nome: i.nome, icone: i.icone })))

/** Conta itens vencidos considerando só o registro mais recente por colaborador (+ curso). */
function contarVencidosUltimos(d: DB, col: 'treinamentos' | 'asos') {
  const ativos = new Set(daEmpresaAtiva(d, d.colaboradores).filter((c) => c.status !== 'Desligado').map((c) => c.id))
  const m = new Map<string, { data: string; validade: string }>()
  for (const r of d[col]) {
    if (!ativos.has(r.colaboradorId)) continue
    const k = r.colaboradorId + ('curso' in r ? '|' + r.curso : '')
    const a = m.get(k)
    if (!a || r.data > a.data) m.set(k, r)
  }
  return [...m.values()].filter((r) => r.validade && diasAte(r.validade) < 0).length
}

function resolverPagina(rota: string): { ativo: string; conteudo: ReactNode } {
  const partes = rota.split('/').filter(Boolean) // ['app', 'inspecoes', 'id']
  if (partes[1] === 'plano' && partes[2]) return { ativo: '/app/plano', conteudo: <Plano retorno={partes[2]} /> }
  if (partes[1] === 'inspecoes' && partes[2]) return { ativo: '/app/inspecoes', conteudo: <ExecutarInspecao id={partes[2]} /> }
  if (partes[1] === 'apr' && partes[2]) return { ativo: '/app/apr', conteudo: <EditarApr id={partes[2]} /> }
  if (partes[1] === 'sipat' && partes[2]) return { ativo: '/app/sipat', conteudo: <DetalheSipat id={partes[2]} /> }
  if (partes[1] === 'avaliacoes' && partes[2] === 'imprimir') return { ativo: '/app/avaliacoes', conteudo: <ImprimirAvaliacoes /> }
  if (partes[1] === 'terceiros' && partes[2]) return { ativo: '/app/terceiros', conteudo: <DetalheContratada id={partes[2]} /> }
  if (partes[1] === 'quimicos' && partes[2] === 'imprimir') return { ativo: '/app/quimicos', conteudo: <ImprimirQuimicos /> }
  if (partes[1] === 'os' && partes[2]) return { ativo: '/app/os', conteudo: <EditarOrdem id={partes[2]} /> }
  if (partes[1] === 'simulados' && partes[2]) return { ativo: '/app/simulados', conteudo: <RelatorioSimulado id={partes[2]} /> }
  if (partes[1] === 'pgr' && partes[2] === 'imprimir') return { ativo: '/app/pgr', conteudo: <ImprimirInventario /> }
  if (partes[1] === 'cipa' && partes[2] === 'reuniao' && partes[3]) return { ativo: '/app/cipa', conteudo: <ReuniaoCipaPagina id={partes[3]} /> }
  if (partes[1] === 'dds' && partes[2]) return { ativo: '/app/dds', conteudo: <PresencaDds id={partes[2]} /> }
  if (partes[1] === 'pt' && partes[2]) return { ativo: '/app/pt', conteudo: <EditarPt id={partes[2]} /> }
  if (partes[1] === 'investigacao' && partes[2]) return { ativo: '/app/ocorrencias', conteudo: <Investigacao id={partes[2]} /> }
  if (partes[1] === 'ficha-epi' && partes[2]) return { ativo: '/app/colaboradores', conteudo: <FichaEpi id={partes[2]} /> }
  const base = '/' + partes.slice(0, 2).join('/')
  for (const g of MENU) for (const i of g.itens) if (i.rota === base) return { ativo: i.rota, conteudo: i.pagina() }
  return { ativo: '/app', conteudo: <Painel /> }
}

export default function App() {
  const rota = useRota()
  const d = useDB()
  const [menuAberto, setMenuAberto] = useState(false)

  // Tema claro/escuro
  useEffect(() => {
    const el = document.documentElement
    if (d.config.tema === 'claro') el.dataset.theme = 'light'
    else if (d.config.tema === 'escuro') el.dataset.theme = 'dark'
    else delete el.dataset.theme
  }, [d.config.tema])

  // Cor principal
  useEffect(() => aplicarCor(d.config.corPrimaria), [d.config.corPrimaria])

  useEffect(() => {
    window.scrollTo(0, 0)
    setMenuAberto(false)
  }, [rota])

  const nuvem = useNuvem()
  const logado = !nuvemConfigurada || Boolean(nuvem.sessao)
  const portal = rota.startsWith('/portal/') ? rota.slice(8) : ''
  const convite = rota.startsWith('/convite/') ? rota.slice(9).toUpperCase() : ''
  // convite sem login: guarda o código e leva para criar a conta
  useEffect(() => {
    if (convite && nuvem.pronto && !nuvem.sessao) {
      try { sessionStorage.setItem('tst:convite', convite) } catch { /* sem storage */ }
      navegar('/criar-conta')
    }
  }, [convite, nuvem.pronto, nuvem.sessao])
  const publica = !portal && !(convite && logado) && (rota === '/entrar' || rota === '/criar-conta' || rota === '/recuperar' || !rota.startsWith('/app'))

  // Logado em tela pública vai para o painel; sem conta numa tela do sistema volta à apresentação
  useEffect(() => {
    if (!nuvem.pronto || portal) return // o portal do cliente é aberto por qualquer pessoa, com ou sem conta
    if (logado && publica) navegar('/app')
    else if (!logado && !publica) navegar('/')
  }, [nuvem.pronto, logado, publica, portal])

  const plano = usePlano()
  const resolvida = logado && !publica ? resolverPagina(rota) : { ativo: '', conteudo: null }
  const { ativo } = resolvida
  // telas do Pro numa conta Grátis: mostra o convite para assinar no lugar
  const bloqueio = plano.pro ? undefined : rota.startsWith('/app/investigacao') ? ROTAS_PRO['/app/investigacao'] : ROTAS_PRO[ativo]
  const conteudo = bloqueio ? <TelaPro recurso={bloqueio} /> : resolvida.conteudo
  const atual = MENU.flatMap((g) => g.itens).find((i) => i.rota === ativo)
  useTitulo(portal ? 'Portal do cliente' : !logado ? (rota === '/entrar' ? 'Entrar' : rota === '/criar-conta' ? 'Criar conta' : rota === '/recuperar' ? 'Esqueci a senha' : undefined) : atual?.nome)

  if (portal) return <Portal token={portal} />
  if (!nuvem.pronto || (logado && publica) || (!logado && !publica)) return <div className="carregando-app">Carregando...</div>
  if (convite && logado) return <><Convite codigo={convite} /><ModalCodigoRecuperacao /></>
  if (!logado) return rota === '/entrar' ? <Acesso modo="entrar" /> : rota === '/criar-conta' ? <Acesso modo="criar" /> : rota === '/recuperar' ? <Recuperar /> : <Landing />

  return (
    <div className={'shell' + (menuAberto ? ' menu-aberto' : '')} onClick={(e) => menuAberto && e.target === e.currentTarget && setMenuAberto(false)}>
      <aside className="sidebar" aria-label="Menu principal">
        <Link to="/app" className="brand">
          <span className="brand-logo">
            <ShieldCheck size={20} />
          </span>
          <div>
            TST na Mão<small>Segurança do Trabalho</small>
          </div>
        </Link>
        {MENU.map((g) => (
          <nav key={g.grupo || 'inicio'}>
            {g.grupo && <div className="nav-group">{g.grupo}</div>}
            {g.itens.filter((i) => !i.soAdmin || nuvem.admin).map((i) => {
              const n = i.contador?.(d) ?? 0
              return (
                <Link key={i.rota} to={i.rota} className={'nav-link' + (ativo === i.rota ? ' ativo' : '')}>
                  {i.icone}
                  {i.nome}
                  {!plano.pro && ROTAS_PRO[i.rota] ? <SeloPro /> : n > 0 && <span className="nav-count" title="Itens vencidos ou atrasados">{n}</span>}
                </Link>
              )
            })}
          </nav>
        ))}
        <div className="sidebar-foot">{nuvemConfigurada ? 'Dados salvos na sua conta' : 'Dados salvos neste navegador'} · v2.2</div>
      </aside>
      {menuAberto && <div onClick={() => setMenuAberto(false)} style={{ position: 'fixed', inset: 0, zIndex: 55 }} />}
      <div className="main">
        <header className="topbar">
          <button className="btn btn-icon menu-btn" aria-label="Abrir menu" onClick={() => setMenuAberto(true)}>
            <Menu size={20} />
          </button>
          <select
            className="input seletor-empresa"
            style={{ width: 'auto', maxWidth: 'min(320px, 60vw)' }}
            value={d.config.empresaAtiva}
            onChange={(e) => db.configurar({ empresaAtiva: e.target.value })}
            aria-label="Empresa ativa"
          >
            <option value="">Todas as empresas</option>
            {d.empresas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
          <BuscaGlobal paginas={PAGINAS} />
          <span className="spacer" />
          <EtiquetaPlano />
          <AvisoOffline />
          <IndicadorNuvem />
          <BotaoInstalar />
          <BotaoCor />
          <BotaoTema />
          <span className="esconde-mobile" style={{ fontSize: 14, color: 'var(--muted)' }}>
            {d.config.tecnico}
          </span>
          <span
            aria-hidden="true"
            style={{ flexShrink: 0, width: 34, height: 34, borderRadius: '50%', background: 'var(--primary-soft)', color: 'var(--primary)', display: 'grid', placeItems: 'center', fontWeight: 700 }}
          >
            {d.config.tecnico.trim().charAt(0).toUpperCase() || 'T'}
          </span>
        </header>
        <main className="content">{conteudo}</main>
      </div>
      <ToastHost />
      <NovaSenha />
      <ModalCodigoRecuperacao />
    </div>
  )
}

function useTitulo(nome?: string) {
  useEffect(() => {
    document.title = nome ? `${nome} · TST na Mão` : 'TST na Mão'
  }, [nome])
}

/** Botão no topo que alterna entre tema claro e escuro (a escolha fica salva). */
function BotaoTema() {
  const d = useDB()
  const [sistemaEscuro, setSistemaEscuro] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const f = (e: MediaQueryListEvent) => setSistemaEscuro(e.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  const escuro = d.config.tema === 'escuro' || (d.config.tema === 'auto' && sistemaEscuro)
  const rotulo = escuro ? 'Mudar para tema claro' : 'Mudar para tema escuro'
  return (
    <button className="btn btn-icon btn-tema" onClick={() => db.configurar({ tema: escuro ? 'claro' : 'escuro' })} title={rotulo} aria-label={rotulo}>
      {escuro ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  )
}

/** Botão no topo para escolher a cor principal do sistema. */
function BotaoCor() {
  const d = useDB()
  const [aberto, setAberto] = useState(false)
  const atual = d.config.corPrimaria || 'verde'
  useEffect(() => {
    if (!aberto) return
    const fechar = (e: MouseEvent) => !(e.target as HTMLElement).closest('.paleta-wrap') && setAberto(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('mousedown', fechar)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fechar)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])
  return (
    <div className="paleta-wrap">
      <button className="btn btn-icon btn-tema" onClick={() => setAberto(!aberto)} title="Mudar a cor do sistema" aria-label="Mudar a cor do sistema" aria-expanded={aberto}>
        <Palette size={19} />
      </button>
      {aberto && (
        <div className="paleta" role="menu">
          <div className="titulo-paleta">Cor do sistema</div>
          <div className="swatches">
            {CORES.map((c) => (
              <button key={c.id} className={'swatch' + (atual === c.id ? ' ativo' : '')} role="menuitemradio" aria-checked={atual === c.id} onClick={() => db.configurar({ corPrimaria: c.id })}>
                <span className="bola" style={{ background: c.claro[0] }}>{atual === c.id && <Check size={15} />}</span>
                {c.nome}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Aviso discreto quando o aparelho está sem internet (o sistema continua funcionando). */
function AvisoOffline() {
  const online = useOnline()
  if (online) return null
  return (
    <span className="badge avencer" title="Sem internet: tudo continua funcionando e fica salvo neste aparelho">
      <WifiOff size={13} /> <span className="esconde-mobile">Sem internet</span>
    </span>
  )
}

/** Botão "Instalar" quando o navegador permite instalar o app (Chrome, Edge, Android). */
function BotaoInstalar() {
  const convite = useConviteInstalar()
  if (!convite || jaInstalado()) return null
  return (
    <button className="btn btn-sm btn-primary" onClick={() => instalar()} title="Instalar o TST na Mão como aplicativo">
      <Download size={15} /> <span className="esconde-mobile">Instalar app</span>
    </button>
  )
}
