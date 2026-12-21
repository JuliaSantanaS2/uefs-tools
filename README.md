<div align="center">

# Ecomp Tools · UEFS

**Suíte web de produtividade acadêmica para estudantes de Engenharia de Computação da Universidade Estadual de Feira de Santana (UEFS).**

[![Acessar aplicação](https://img.shields.io/badge/Acessar%20online-ecomp--tools.vercel.app-004A8F?style=flat-square&logo=vercel&logoColor=white)](https://ecomp-tools.vercel.app/#/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=111827)](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Modules)
[![HTML5](https://img.shields.io/badge/HTML5-Sem%C3%A2ntico-E34F26?style=flat-square&logo=html5&logoColor=white)](https://developer.mozilla.org/pt-BR/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-Design%20Tokens-1572B6?style=flat-square&logo=css&logoColor=white)](https://developer.mozilla.org/pt-BR/docs/Web/CSS)
[![Node.js](https://img.shields.io/badge/Node.js-Express%205-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Zero DB](https://img.shields.io/badge/Arquitetura-Zero--DB%20%7C%20Local--First-004A8F?style=flat-square)](#arquitetura-e-decisões-técnicas)
[![Licença MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-16A34A?style=flat-square)](#licença)

[Acesse o site](https://ecomp-tools.vercel.app/#/) • [Funcionalidades](#funcionalidades) • [Arquitetura](#arquitetura-e-decisões-técnicas) • [Como executar](#como-executar-localmente) • [Autoria](#autoria)

<br />

<a href="https://ecomp-tools.vercel.app/#/">
  <img src="docs/screenshots/hub-claro.png" alt="Tela inicial do Ecomp Tools em tema claro" width="100%" />
</a>

</div>

---

## Sobre o Projeto

O **Ecomp Tools** nasceu de uma dor real vivida pelos estudantes de Engenharia de Computação da UEFS no dia a dia da graduação:

1. **Planejamento antecipado da grade semestral:** embora o sistema acadêmico oficial (SIGAA) valide pré-requisitos e impeça choques de horário durante a matrícula, essa verificação só fica disponível quando a janela de inscrição de fato abre — o que costuma demorar e deixa pouco tempo para testar combinações. Antes disso, os horários saem em PDFs extensos e difíceis de cruzar manualmente. Como a estrutura de horários da ECOMP varia pouco de um semestre para o outro (salvo ajustes pontuais), a ferramenta permite que o aluno simule e planeje tanto o semestre atual (assim que sai a oferta) quanto os próximos **antes mesmo de abrir o período de inscrição**.
2. **Visão clara da graduação inteira:** acompanhar as 58 disciplinas, pré-requisitos em cadeia, vagas de optativas e regras de percentual de carga horária da **Resolução CONSEPE 073/2023** de forma visual e interativa.
3. **Acesso rápido a provas e materiais antigos:** consultar e compartilhar provas, listas, problemas de MI, gabaritos e livros sem precisar garimpar pastas manualmente.

A aplicação foi arquitetada para rodar **100% no cliente (local-first)**, sem necessidade de cadastro ou banco de dados pago: o progresso do aluno fica salvo apenas no navegador (`localStorage`) e o acervo de materiais é servido diretamente do Google Drive por meio de um proxy serverless em **Google Apps Script**.

### Tema Claro e Tema Escuro

<p align="center">
  <table>
    <tr>
      <td align="center" width="50%">
        <img src="docs/screenshots/hub-claro.png" alt="Hub em tema claro" />
        <br />
        <sub><strong>Tema Claro</strong> — identidade visual inspirada na UEFS/ECOMP</sub>
      </td>
      <td align="center" width="50%">
        <img src="docs/screenshots/hub-escuro.png" alt="Hub em tema escuro" />
        <br />
        <sub><strong>Tema Escuro</strong> — alternância sem flicker no carregamento</sub>
      </td>
    </tr>
  </table>
</p>

---

## Funcionalidades

### 1. Organizador de Grade Semestral

Ferramenta interativa para montagem da grade semanal com a oferta atual do curso (`2026.2`), cálculo de carga horária e verificação automática de sobreposições.

<p align="center">
  <img src="docs/screenshots/grade-semestral.png" alt="Organizador de Grade Semestral no desktop" width="100%" />
</p>

- **Detecção antecipada de conflitos:** antes mesmo de expandir ou adicionar uma turma, o catálogo sinaliza disciplinas com **conflito total** ou **choque parcial** indicando exatamente com qual disciplina e em qual dia/horário ocorre a sobreposição.
- **Agenda semanal com distribuição de sobreposições:** blocos coloridos por disciplina com algoritmo de colunas lado a lado para manter conflitos legíveis.
- **Sugestões para horários vagos com disponibilidade editável:** painel interativo que permite marcar/desmarcar múltiplos dias da semana, editar início e fim de cada janela livre, aplicar atalhos combináveis (**Manhã**, **Tarde**, **Noite**, **Seg–Sex**) e filtrar por **carga horária** e **tipo de disciplina**.
- **Disciplinas de outro curso (`+ Outro curso`):** cadastro, edição e exclusão de matérias cursadas em outros colegiados/departamentos com múltiplos horários e prévia de conflito em tempo real.
- **Sincronização opcional com a Graduação:** oculta automaticamente matérias já concluídas, em curso ou categorias optativas já preenchidas (reexibindo-as na pesquisa) e destaca disciplinas com pré-requisitos pendentes.
- **Exportação:** gera **PDF pronto para impressão** (A4 paisagem) e arquivo **`.ics` (RFC 5545)** com recorrência semanal para importação direta no **Google Agenda**, Apple Calendar ou Outlook.
- **Experiência Mobile-First:** navegação inferior dedicada (`Horário`, `Disciplinas`, `Selecionadas`) e grade compacta `SEG–SEX` sem rolagem horizontal.

<p align="center">
  <table>
    <tr>
      <td align="center" width="72%">
        <img src="docs/screenshots/grade-sugestoes.png" alt="Modal de sugestões com filtro interativo de dias e horários livres" />
        <br />
        <sub><strong>Sugestões para horários vagos</strong> — edição simultânea de dias, faixas de horário, carga horária e tipo</sub>
      </td>
      <td align="center" width="28%">
        <img src="docs/screenshots/grade-mobile.png" alt="Organizador de Grade Semestral no celular em tema escuro" />
        <br />
        <sub><strong>Visão Mobile</strong> — grade compacta sem scroll horizontal</sub>
      </td>
    </tr>
  </table>
</p>

---

### 2. Organizador da Graduação

Planejador curricular completo baseado na **Resolução CONSEPE 073/2023**, mantendo duas visualizações sincronizadas em tempo real.

- **Árvore de Dependências (DAG em SVG):** diagrama interativo dos 58 componentes curriculares com rotas ortogonais de pré-requisitos, destaque da cadeia de ancestrais e dependentes no hover, controle de zoom e 4 estados visuais (*Concluída*, *Cursando*, *Pode pegar* e *Não pode pegar*).
- **Planejamento por Semestres (Drag & Drop):** colunas arrastáveis do 1º ao 10º semestre com barra de *Disciplinas Pendentes*, bloqueio automático de movimentações que violem pré-requisitos, dependentes ou exigências de **% de carga horária** (`MI+MO+DO` e total do curso).
- **Semestres extras e de férias:** criação e exclusão de semestres regulares adicionais e períodos especiais de férias no padrão UEFS (ex.: `2026.2E`), posicionáveis após qualquer semestre.
- **Catálogo pesquisável de optativas e UCE:** seleção a partir do currículo oficial com deduplicação entre vagas ou preenchimento manual.
- **Disciplinas de outro curso (`EXT`):** inclusão de matérias externas na Árvore, nas Colunas e no PDF, contabilizando na carga horária do semestre sem distorcer os percentuais oficiais da ECOMP.
- **Exportação em PDF:** permite exportar a Árvore, o Planejamento por Semestres ou ambos em A4 paisagem.

<p align="center">
  <img src="docs/screenshots/graduacao-arvore.png" alt="Árvore de Dependências da Engenharia de Computação UEFS" width="100%" />
</p>

<p align="center">
  <img src="docs/screenshots/graduacao-colunas.png" alt="Planejamento por Semestres com arrastar e soltar, férias e disciplina de outro curso" width="100%" />
</p>

---

### 3. Banco de Materiais

Repositório acadêmico de provas antigas, listas de exercícios, problemas de Módulo Integrador (MI), gabaritos e livros, alimentado ao vivo pelo Google Drive sem custo de banco de dados.

<p align="center">
  <img src="docs/screenshots/banco-materiais.png" alt="Banco de Materiais integrado ao Google Drive" width="100%" />
</p>

- **Integração Serverless com Google Drive:** script em [docs/google-apps-script-materiais.gs](docs/google-apps-script-materiais.gs) indexa recursivamente a pasta pública de materiais (`doGet`) e recebe envios de colaboradores em uma pasta privada de moderação (`doPost`).
- **Cache Stale-While-Revalidate (SWR):** após o primeiro carregamento, os dados são exibidos instantaneamente do `localStorage` enquanto revalidam em segundo plano.
- **Classificação automática e busca rápida:** identifica automaticamente semestre, disciplina, período (ex.: `2024.1`) e categoria (`Prova`, `Atividade`, `Livro`, `Problema MI`, `Gabarito`), oferecendo visualização direta em modal embutido e download.
- **Contribuição comunitária:** modal de envio com suporte a PDFs, documentos e captura direta pela câmera do celular.

---

## Arquitetura e Decisões Técnicas

O front-end foi construído em **JavaScript puro (ES Modules)**, sem frameworks ou etapa obrigatória de build, priorizando desempenho, manutenibilidade e separação rigorosa entre regras de negócio e camada de interface.

### Estrutura de Pastas

```text
uefs-tools/
├── docs/
│   ├── google-apps-script-materiais.gs   # Proxy serverless (leitura pública + upload moderado no Drive)
│   └── screenshots/                      # Capturas utilizadas na documentação
├── public/
│   ├── index.html                        # Shell da SPA + script anti-flicker de tema
│   ├── assets/                           # Capas SVG temáticas (claro/escuro) e favicon
│   ├── css/                              # Design system (tokens em base.css + módulos + print.css)
│   ├── data/                             # Datasets acadêmicos versionados em JSON
│   │   ├── disciplinas_uefs_2026_2.json  # Oferta de turmas e horários do semestre atual
│   │   ├── cargas_horarias.json          # Mapa de carga horária por código de disciplina
│   │   ├── curriculo_ecomp_073_2023.json # Grafo curricular (58 componentes e coordenadas da árvore)
│   │   └── optativas_ecomp.json          # Catálogo de optativas e UCE da ECOMP
│   └── js/
│       ├── main.js                       # Registro de rotas e inicialização da SPA
│       ├── core/                         # Roteador por hash (router.js) e registro de apps (apps.js)
│       ├── shared/                       # Utilitários compartilhados (DOM, ícones SVG, tema, modal, toast)
│       └── features/                     # Arquitetura orientada a funcionalidades (Feature-Sliced)
│           ├── hub/                      # Página inicial e cartões das aplicações
│           ├── grade/                    # data/ · domain/ · components/ · export/ (PDF & .ics)
│           ├── graduacao/                # data/ · domain/ (DAG) · components/ · export/ (PDF)
│           └── materiais/                # data/ (Drive SWR) · domain/ (classificador) · components/
├── server.js                             # Servidor Express opcional para execução local
├── vercel.json                           # Configuração de deploy estático (Vercel)
└── netlify.toml                          # Configuração de deploy estático (Netlify)
```

### Destaques de Engenharia

- **Domínio puro e testável sem DOM:** módulos como detecção de conflitos (`conflicts.js`), interseção de intervalos de disponibilidade (`suggestions.js`), validação de grafo de pré-requisitos e percentuais de CH (`graph.js`, `semestres.js`), geração de calendário `.ics` (`icsExporter.js`) e classificação de materiais (`classifier.js`) são funções puras em JavaScript, permitindo validação automatizada direta via Node.js.
- **Estado reativo com persistência versionada:** cada aplicação encapsula um store pub/sub próprio com persistência isolada no `localStorage`, sincronização entre abas via evento `storage` e compatibilidade retroativa entre versões do schema salvo.
- **Design System com CSS Custom Properties:** tokens semânticos centralizados em `public/css/base.css` garantem consistência entre tema claro, tema escuro e folhas de impressão (`public/css/print.css`).
- **Deploy estático sem lock-in:** o roteamento por hash (`#/grade`, `#/graduacao`, `#/materiais`) dispensa rewrites no servidor e permite hospedar a pasta `public/` diretamente na Vercel, Netlify ou GitHub Pages.

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Front-end** | HTML5, CSS3 (Grid, Flexbox, Custom Properties, `@media print`), JavaScript ES2022+ (ES Modules) |
| **Visualização & Interação** | SVG dinâmico com rotas ortogonais, HTML5 Drag & Drop API, `<dialog>` nativo acessível |
| **Exportação** | CSS Print (A4 paisagem) e geração client-side de iCalendar `.ics` (RFC 5545) |
| **Persistência & Acervo** | `localStorage` (local-first + SWR cache), JSON estático versionado, Google Drive + Google Apps Script |
| **Servidor Local & Deploy** | Node.js >= 18, Express 5 (`server.js`), Vercel (`vercel.json`) e Netlify (`netlify.toml`) |

---

## Como Executar Localmente

### Opção 1 — Com Node.js (recomendado)

```bash
# 1. Clone o repositório
git clone https://github.com/JuliaSantanaS2/uefs-tools.git
cd uefs-tools

# 2. Instale as dependências (apenas Express para servir os arquivos estáticos)
npm install

# 3. Inicie o servidor local
npm start
```

Acesse **http://localhost:3000** no navegador. Para recarregamento automático do servidor durante o desenvolvimento, use `npm run dev`.

### Opção 2 — Qualquer servidor estático

Como toda a aplicação está contida na pasta `public/`, ela também pode ser servida diretamente sem instalar pacotes:

```bash
npx serve public
# ou
python -m http.server 3000 --directory public
```

---

## Qualidade, Arquitetura e Fluxo de Trabalho

O projeto utiliza verificações automatizadas locais para manter a consistência dos dados e o isolamento entre camadas — inclusive em alterações assistidas por agentes de IA.

```bash
npm run verify
```

Esse comando executa duas checagens obrigatórias (com saída de erro em qualquer aviso):

- **`validate:data` (`scripts/validate-data.js`)**: verifica os arquivos JSON em `public/data/`, garantindo sintaxe válida, campos obrigatórios e ausência de códigos, IDs ou `entryId` duplicados.
- **`lint` (`eslint.config.js`)**: roda o ESLint em `public/js` com `--max-warnings 0` para proteger a arquitetura do projeto:
  - módulos em `public/js/features/*/domain/` permanecem puros (sem `document`, `window` ou `localStorage`);
  - `public/js/shared/` não importa código de `features/`;
  - uma feature em `public/js/features/<nome>/` não importa arquivos internos de outra feature.

### A pasta `.agent/`

O diretório `.agent/rules/` versiona o contrato de engenharia do repositório — garantindo que o mesmo padrão seja seguido em qualquer máquina ou sessão com agentes de IA:

- **`verificacao.md`**: exige passar no `npm run verify` antes de concluir tarefas, proíbe `eslint-disable`, mantém `domain/` puro (com testes em `tests/unit/` quando alterado) e exige `npm run validate:data` ao editar `public/data/`.
- **`git.md`**: define commits atômicos com Conventional Commits, descrição obrigatória no commit (body), separação de escopos e atualização do `CHANGELOG.md`.
- **`seguranca.md`**: estabelece limites para agentes (não sair da raiz do repositório, não executar `git push`/comandos destrutivos sem aprovação explícita, não mexer em pacotes ou configs de deploy sem confirmação e não expor credenciais).

---

## Manutenção dos Dados Acadêmicos

- **Nova oferta semestral:** atualize `public/data/disciplinas_uefs_2026_2.json` (e, se houver códigos novos, `public/data/cargas_horarias.json`). As regras de cache em `vercel.json` e `server.js` já definem `Cache-Control: no-cache` para arquivos `.json`, garantindo atualização imediata para os usuários.
- **Banco de Materiais (Google Drive):** o código-fonte do Web App que conecta o Google Drive ao front-end está documentado em [docs/google-apps-script-materiais.gs](docs/google-apps-script-materiais.gs), com suporte a listagem recursiva pública e recebimento moderado de novos arquivos.

---

## Créditos

- **Árvore de Dependências (layout e estrutura de referência):** baseada no trabalho de **Juliana Pinto** ([julipinto/ECOMP_dependecy_tree](https://github.com/julipinto/ECOMP_dependecy_tree)).
- **Currículo de referência:** Colegiado de Engenharia de Computação da UEFS (Resolução CONSEPE 073/2023).

---

## Autoria

Desenvolvido por **Julia Santana** — estudante de Engenharia de Computação na UEFS.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Julia%20Santana-0A66C2?style=flat-square&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/juliasantana-dev)
[![GitHub](https://img.shields.io/badge/GitHub-JuliaSantanaS2-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/JuliaSantanaS2)

## Licença

Este projeto está sob a licença **MIT**. Sinta-se livre para explorar, aprender e adaptar para outros cursos.
