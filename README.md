# TST na Mão

SaaS web para o dia a dia do **Técnico de Segurança do Trabalho**: EPIs, treinamentos, ASOs, inspeções, APR, acidentes, DDS e plano de ação em um só lugar, com alertas de vencimento e documentos prontos para imprimir.

**Acesse online:** https://tstnamao.com.br

> Versão de demonstração: não precisa de cadastro, já vem com dados de exemplo e salva tudo no navegador (localStorage). Use *Configurações → Baixar backup* para guardar ou levar os dados para outro computador.

## Módulos

| Módulo | O que faz |
|---|---|
| **Painel** | Dias sem acidentes (e recorde), vencimentos de treinamentos/ASOs/CAs/trocas de EPI, ações atrasadas, ocorrências dos últimos 12 meses e conformidade das inspeções |
| **Empresas** | Clientes/unidades com CNPJ, CNAE e grau de risco. Seletor no topo filtra o sistema inteiro por empresa |
| **Colaboradores** | Cadastro com pendências, atalho para a ficha de EPI e importação de planilha (CSV do Excel/Google) |
| **EPIs e estoque** | Catálogo com nº e validade do CA (botão que abre a consulta oficial), estoque mínimo e vida útil |
| **Entregas de EPI** | Registro de fornecimento (NR-6) com baixa automática de estoque e data da próxima troca |
| **Ficha de EPI** | Ficha de controle pronta para imprimir/assinar, com termo de responsabilidade |
| **Treinamentos** | Cursos por NR com cálculo automático da reciclagem (prazos sugeridos e editáveis) |
| **ASOs** | Admissional, periódico, retorno, mudança de risco e demissional (NR-7) |
| **Inspeções** | 9 checklists (NR-10, 11, 12, 13, 17, 18, 23, 35 e geral) e checklists próprios; C/NC/NA, % de conformidade e geração de ações das não conformidades |
| **APR** | Análise Preliminar de Risco por etapas com matriz 5×5, duplicação e impressão com lista de assinaturas |
| **DDS** | Registro dos diálogos e banco com 16 temas prontos (sugestão do dia) |
| **Ocorrências** | Acidentes, incidentes e quase acidentes, dias perdidos, controle de CAT e investigação |
| **Plano de ação** | 5W2H com prioridade, prazo e status |
| **Calculadoras** | TF/TG (NBR 14280), dose de ruído (NR-15 q=5 e NHO-01 q=3), IBUTG e adicionais de insalubridade/periculosidade |
| **NRs** | Lista das NRs com atalho para o texto oficial |
| **Permissão de Trabalho** | PT de altura, trabalho a quente, espaço confinado (com medição de gases), eletricidade e escavação, vinculada à APR |
| **Investigação** | 5 porquês, causas 6M (Ishikawa), causa raiz e geração de ações a partir da ocorrência |
| **Matriz de treinamentos** | Cursos obrigatórios por função e situação de cada colaborador (em dia, a vencer, vencido, falta) |
| **Agenda** | Calendário com vencimentos, prazos, inspeções, DDS, PTs e reuniões da CIPA; exporta para Google Agenda/Outlook (.ics) |
| **Extintores** | Recarga (anual), teste hidrostático (5 anos) e inspeção mensal com geração de ações |
| **Inventário de riscos (PGR)** | Perigos por setor/função (NR-1), matriz 5×5, medidas, geração de ações e impressão do inventário |
| **CIPA** | Gestão e mandato, membros, calendário de reuniões mensais e atas com assinatura |
| **Equipamentos** | Cintos, talabartes, escadas, detectores e instrumentos: inspeção periódica, calibração, vida útil, laudo e bloqueio quando reprovado |
| **Brigada e simulados** | Brigadistas por setor/turno com situação do treinamento; simulados com tempo de abandono x meta, pontos de melhoria e relatório |
| **Ordens de serviço** | OS por função (NR-1) montada com os riscos do inventário, EPIs e treinamentos da matriz; ciência assinada na tela |
| **Mapa de riscos** | Planta/croqui do setor com círculos por tipo (cor) e grau (tamanho), gerados do inventário, para imprimir e afixar |
| **Indicadores** | Gráficos do ano: ocorrências por mês, TF/TG mês a mês, conformidade das inspeções, tipos de ocorrência, partes do corpo, ações, horas de treinamento e comparativo entre empresas |
| **Terceiros** | Contratadas e seus trabalhadores com documentos exigidos e validade; mostra quem está liberado ou bloqueado e imprime a lista para a portaria |
| **Produtos químicos** | Inventário com FDS, pictogramas GHS, EPIs e armazenamento; alerta de produtos incompatíveis no mesmo local |
| **Fotos** | Fotos pelo celular nas não conformidades das inspeções e nas ocorrências, guardadas no aparelho (IndexedDB) e incluídas no backup |
| **Avaliações ambientais** | Medições de ruído, calor, vibração, poeiras e químicos por GHE, comparadas com o limite e o nível de ação (NR-9/NR-15), geração de ações e quadro para imprimir |
| **Absenteísmo** | Atestados com taxa de absenteísmo por mês, motivo, setor e pessoa; alertas de encaminhamento ao INSS e de ASO de retorno |
| **SIPAT** | Programação sugerida por dia, palestrantes e locais, lista de presença assinada na tela e relatório final |
| **Apresentação e conta** | Página inicial com o que é o TST na Mão; cadastro e login com e-mail **ou** celular e senha (sem Google ou outros provedores). Os dados e as fotos ficam no Supabase e aparecem em qualquer aparelho; ao sair, são apagados do aparelho |
| **Conta e equipe** | Código de recuperação de senha (sem e-mail nem SMS), troca de senha, equipe com convite por link (vários técnicos nos mesmos dados, cada um com seu login e seu perfil; edições simultâneas são mescladas) |
| **Lembretes** | Notificação no celular toda segunda às 8h com o que vence na semana (Web Push enviado pelo Supabase com pg_cron) |
| **Link do cliente** | Em Empresas: link só de leitura (portal) para o cliente ver pendências de treinamentos e ASOs, plano de ação, extintores, equipamentos e inspeções |
| **Proteção do cadastro** | Campo-armadilha contra robôs, tempo mínimo de preenchimento e limite de cadastros e de recuperações por IP |
| **Histórico de alterações** | Quem criou, alterou ou apagou cada registro e quando (campos alterados), com filtro por pessoa e tipo; não pode ser editado nem apagado |
| **PDF e compartilhar** | Botão em todos os documentos (ficha de EPI, APR, PT, OS, relatórios, inspeções...): gera PDF A4 no aparelho e, no celular, abre o compartilhar (WhatsApp, e-mail) |
| **Painel do administrador** | Só para administradores: contas, contas ativas, equipes, uso, gráficos de cadastros e alterações, e bloqueio de contas (sem ver o conteúdo dos dados) |
| **Plano Grátis e Pro** | Grátis para sempre (módulos do dia a dia, 1 empresa, até 30 colaboradores) e Pro por R$ 39,90/mês ou R$ 399/ano (tudo liberado, sem limites, equipe, link do cliente, lembretes e PDF). Conta nova tem 14 dias de Pro. Pagamento pela Stripe (checkout e portal de cobrança); o banco também confere os limites |
| **Busca global** | Botão Buscar (ou Ctrl+K) que procura em todos os cadastros e abre o registro |
| **Relatório mensal** | Indicadores, TF/TG do mês e do ano, ocorrências, inspeções, treinamentos, DDS, plano de ação e pendências |
| **Configurações** | Perfil do técnico, seu logo, cor do sistema, antecedência dos alertas, tema claro/escuro, backup/importação |

**Assinatura na tela** (dedo no celular ou mouse): recebimento de EPI na ficha, equipe da APR, executantes da PT, lista de presença do DDS e assinatura do técnico nos documentos.

**App instalável e offline:** o site pode ser instalado no celular ou no computador (PWA) e abre sem internet; os dados ficam no aparelho.

Todas as listas têm busca, filtros e **exportação CSV** (abre direto no Excel). Botões no topo trocam o tema (claro/escuro) e a cor do sistema; os documentos impressos levam o logo da empresa e o do técnico.

## Apresentação, conta e nuvem

Quem não está logado vê a apresentação (`src/pages/Landing.tsx`), o login e o cadastro. A nuvem é o Supabase (projeto `tst-na-mao`): migrações em `supabase/migrations/` e funções em `supabase/functions/` (`cadastrar`, `recuperar`, `portal`, `lembretes`, `assinatura`). A assinatura precisa do segredo `STRIPE_SECRET_KEY` nas Edge Functions; produto, preços, webhook e portal de cobrança são criados pela função na primeira assinatura. Sem as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` o app abre direto no painel, com os dados só no navegador.

## Tecnologia

- React 19 + TypeScript + Vite
- Sem backend nesta versão: a camada de dados fica em [`src/lib/store.ts`](src/lib/store.ts) — trocar por uma API (ex.: Supabase) exige mexer só nesse arquivo
- Roteamento por hash (funciona no GitHub Pages sem configuração extra)
- Publicação automática no GitHub Pages a cada push na `main` ([workflow](.github/workflows/deploy.yml))

## Rodar localmente

```bash
npm install
npm run dev
```

Build de produção: `npm run build` (gera a pasta `dist/`).

## Estrutura

```
src/
  lib/          tipos, armazenamento, catálogos (cursos, checklists, DDS, NRs), dados demo, utilidades
  components/   UI base e a página genérica de cadastro (CrudPage)
  pages/        painel, inspeções, APR, ficha de EPI, calculadoras, NRs, configurações, landing
```

## Roadmap

- Login e sincronização na nuvem (multiusuário)
- Assinatura digital do colaborador na entrega de EPI
- Portal do cliente para consultorias
- Relatórios em PDF com a marca da empresa
- Upload de fotos nas inspeções e ocorrências

## Aviso

Prazos de reciclagem, periodicidade de exames e cálculos são **de apoio**. Confira sempre o texto vigente das NRs, o PGR e o PCMSO de cada empresa. Os dados de demonstração são fictícios.
