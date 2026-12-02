// Tela de apresentação do TST na Mão (aberta para quem ainda não entrou na conta).
import {
  AlertTriangle, ArrowRight, Check, Crown, BarChart3, ClipboardCheck, FileText, FireExtinguisher, FlaskConical, GraduationCap, HardHat, PenLine, ShieldAlert, Smartphone, Stethoscope, UsersRound, WifiOff,
} from 'lucide-react'
import { Link } from '../components/ui'
import { DIAS_TESTE, LIMITES, PRECO, reais } from '../lib/plano'

const RECURSOS = [
  { ico: <AlertTriangle size={20} />, t: 'Painel de vencimentos', p: 'Treinamentos, ASOs, CAs de EPI, extintores e equipamentos vencidos ou perto de vencer, numa tela só.' },
  { ico: <GraduationCap size={20} />, t: 'Matriz de treinamentos', p: 'Cursos exigidos por função e quem precisa de reciclagem ou ainda não fez o curso.' },
  { ico: <ClipboardCheck size={20} />, t: 'Inspeções por NR', p: 'Checklists de campo pelo celular, com foto da não conformidade e plano de ação gerado na hora.' },
  { ico: <HardHat size={20} />, t: 'EPIs e ficha NR-6', p: 'Estoque, validade do CA, entregas com baixa automática e ficha de EPI assinada na tela.' },
  { ico: <ShieldAlert size={20} />, t: 'PGR e avaliações', p: 'Inventário de riscos com matriz 5×5, mapa de riscos e avaliações ambientais com limites da NR-15.' },
  { ico: <Stethoscope size={20} />, t: 'ASOs e absenteísmo', p: 'Periódicos com alerta antes de vencer, atestados, taxa de absenteísmo e aviso de ASO de retorno.' },
  { ico: <FireExtinguisher size={20} />, t: 'Emergência', p: 'Extintores (recarga, teste e inspeção mensal), brigada e relatórios de simulado.' },
  { ico: <UsersRound size={20} />, t: 'CIPA e SIPAT', p: 'Mandato, reuniões com ata assinada, programação da SIPAT e lista de presença.' },
  { ico: <FlaskConical size={20} />, t: 'Químicos e terceiros', p: 'Inventário com FDS e pictogramas GHS, alerta de incompatibilidade e documentos das contratadas.' },
  { ico: <FileText size={20} />, t: 'Documentos prontos', p: 'APR, PT, ordem de serviço, investigação de acidente e relatório mensal para imprimir ou salvar em PDF.' },
  { ico: <BarChart3 size={20} />, t: 'Indicadores', p: 'Taxas de frequência e gravidade, conformidade das inspeções e gráficos do ano por empresa.' },
  { ico: <WifiOff size={20} />, t: 'Funciona sem internet', p: 'Instale no celular e use em obra ou área sem sinal; tudo sincroniza quando a conexão volta.' },
]

const DESTAQUES = [
  {
    img: 'apresentacao/matriz.webp',
    alt: 'Matriz de treinamentos do TST na Mão',
    titulo: 'Saiba quem vence e quem falta',
    texto: 'A matriz cruza os cursos exigidos para cada função com os treinamentos feitos. Em um olhar você vê quem está em dia, quem está para vencer e quem ainda não fez o curso.',
  },
  {
    img: 'apresentacao/relatorio.webp',
    alt: 'Relatório mensal de segurança e saúde no trabalho',
    titulo: 'Relatório pronto para a auditoria',
    texto: 'Indicadores, ocorrências, inspeções, treinamentos e pendências do mês num documento com o logo da empresa e a sua assinatura.',
  },
]

export default function Landing() {
  return (
    <div className="landing">
      <header className="land-nav">
        <div className="brand">
          <span className="brand-logo"><img src="favicon.svg" alt="" width={36} height={36} /></span>
          <div>TST na Mão<small>Segurança do Trabalho</small></div>
        </div>
        <span className="spacer" />
        <Link to="/entrar" className="btn">Entrar</Link>
        <Link to="/criar-conta" className="btn btn-primary esconde-mobile">Criar conta</Link>
      </header>

      <section className="hero">
        <div>
          <span className="selo"><HardHat size={14} /> Para técnicos e engenheiros de segurança do trabalho</span>
          <h1>A segurança do trabalho <span>na palma da mão</span></h1>
          <p className="lead">
            EPIs, treinamentos, ASOs, inspeções, APR, PGR, CIPA e muito mais num lugar só. O sistema avisa o que está vencendo e deixa os documentos prontos para a auditoria.
          </p>
          <div className="ctas">
            <Link to="/criar-conta" className="btn btn-primary">Criar minha conta <ArrowRight size={16} /></Link>
            <Link to="/entrar" className="btn">Já tenho conta</Link>
          </div>
          <p className="nota" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Smartphone size={15} /> No celular e no computador, até sem internet.</p>
        </div>
        <div className="vitrine" aria-hidden="true">
          <img className="vitrine-tela" src="apresentacao/painel.webp" alt="" width={1600} height={1250} />
          <img className="vitrine-celular" src="apresentacao/m-inspecao.webp" alt="" width={600} height={1298} />
        </div>
      </section>

      <section className="secao dor">
        <h2>Véspera de auditoria. Está tudo em dia?</h2>
        <p>
          Planilha de treinamento, pasta de ASO, ficha de EPI no papel, extintor anotado no caderno… e ninguém sabe ao certo o que já venceu. O TST na Mão junta tudo isso e mostra o que precisa da sua atenção hoje.
        </p>
      </section>

      <section className="secao" id="recursos">
        <h2>Tudo o que a rotina do TST pede</h2>
        <p>Módulos pensados a partir das NRs e do trabalho de campo, do almoxarifado de EPI à investigação de acidentes.</p>
        <div className="grid grid-4">
          {RECURSOS.map((r) => (
            <div className="card recurso" key={r.t}>
              <div className="ico">{r.ico}</div>
              <h3>{r.t}</h3>
              <p>{r.p}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="secao campo">
        <div className="campo-texto">
          <h2>No campo, pelo celular</h2>
          <p>Faça a inspeção andando pela obra, fotografe a não conformidade e colha a assinatura do trabalhador direto na tela. Sem papel, sem digitar tudo de novo no escritório.</p>
          <ul>
            <li><ClipboardCheck size={18} /> Checklists por NR e checklists próprios</li>
            <li><PenLine size={18} /> Assinatura na tela em fichas, DDS, APR e PT</li>
            <li><WifiOff size={18} /> Funciona sem sinal e envia quando a internet volta</li>
          </ul>
        </div>
        <div className="campo-celulares" aria-hidden="true">
          <img src="apresentacao/m-inspecao.webp" alt="" width={600} height={1298} />
          <img src="apresentacao/m-assinatura.webp" alt="" width={600} height={1298} />
        </div>
      </section>

      {DESTAQUES.map((d, i) => (
        <section className={'secao destaque' + (i % 2 ? ' invertido' : '')} key={d.titulo}>
          <img src={d.img} alt={d.alt} width={1600} height={1250} loading="lazy" />
          <div>
            <h2>{d.titulo}</h2>
            <p>{d.texto}</p>
          </div>
        </section>
      ))}

      <section className="secao" id="planos">
        <h2>Planos</h2>
        <p>Comece de graça. Toda conta nova tem {DIAS_TESTE} dias do Pro para testar tudo, sem cartão.</p>
        <div className="grid grid-2 planos-lp">
          <div className="card card-pad plano-lp">
            <div className="preco-nome">Grátis</div>
            <div className="preco-valor">R$ 0<small>para sempre</small></div>
            <ul>
              <li><Check size={16} /> Painel e alertas de vencimento</li>
              <li><Check size={16} /> EPIs, ficha de EPI, treinamentos e ASOs</li>
              <li><Check size={16} /> Inspeções, APR, DDS, ocorrências e plano de ação</li>
              <li><Check size={16} /> {LIMITES.empresas} empresa e até {LIMITES.colaboradores} colaboradores</li>
            </ul>
            <Link to="/criar-conta" className="btn">Criar conta grátis</Link>
          </div>
          <div className="card card-pad plano-lp preco-destaque">
            <div className="preco-nome"><Crown size={16} /> Pro</div>
            <div className="preco-valor">{reais(PRECO.mensal)}<small>/mês</small></div>
            <p className="nota" style={{ margin: 0 }}>ou {reais(PRECO.anual)} por ano ({reais(PRECO.anual / 12)}/mês)</p>
            <ul>
              <li><Check size={16} /> Tudo do Grátis, sem limite de empresas e colaboradores</li>
              <li><Check size={16} /> PGR, mapa de riscos, PT, OS, CIPA, SIPAT, brigada e terceiros</li>
              <li><Check size={16} /> Indicadores, relatório mensal e absenteísmo</li>
              <li><Check size={16} /> PDF e envio pelo WhatsApp</li>
              <li><Check size={16} /> Equipe, link do cliente e lembretes no celular</li>
            </ul>
            <Link to="/criar-conta" className="btn btn-primary">Testar {DIAS_TESTE} dias grátis <ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>

      <section className="secao chamada">
        <h2>Comece agora</h2>
        <p>Crie sua conta com e-mail ou celular e senha. Seus dados ficam salvos na nuvem e aparecem em qualquer aparelho em que você entrar.</p>
        <div className="ctas">
          <Link to="/criar-conta" className="btn btn-primary">Criar minha conta <ArrowRight size={16} /></Link>
          <Link to="/entrar" className="btn">Entrar</Link>
        </div>
      </section>

      <footer className="land-foot">
        TST na Mão · Os prazos e cálculos são de apoio e não substituem a análise do profissional habilitado.
      </footer>
    </div>
  )
}
