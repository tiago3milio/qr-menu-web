# QR Menu Web

Aplicação web frontend da plataforma SaaS **QR Menu** — interface editorial e responsiva que reúne a landing page institucional, a ementa pública interativa para clientes, o terminal de cozinha (KDS) em tempo real e os painéis de gestão e administração.

O backend vive no repositório [`qr-menu-api`](https://github.com/tiagoemiliodsantos/qr-menu-api). O browser comunica com rotas internas do Next.js (`/api/backend/*` e `/api/health`) que encaminham os pedidos para a API com sessão em cookie, enquanto os eventos em tempo real ligam via WebSocket.

## Interfaces e Funcionalidades

### 1. Ementa Pública & Pedidos na Mesa (`/m/[slug]`)
- **Acesso Instantâneo:** Consulta da ementa por QR code geral do restaurante ou QR code associado a uma mesa específica, sem necessidade de instalar aplicações.
- **Experiência do Cliente:**
  - Pesquisa instantânea e filtros por restrições alimentares (*Vegetariano*, *Sem glúten*).
  - Carrinho partilhado na mesa e sugestões de acompanhamento (*Combina com* e *Extras*).
  - Acompanhamento em direto do estado do pedido.
  - Alternância entre **Modo Claro** e **Modo Escuro**.
  - Personalização visual dinâmica com o logótipo, cor principal e cor de destaque de cada estabelecimento.

### 2. Terminal de Cozinha — KDS (`/kds`)
- **Quadro Kanban em Tempo Real:** Três colunas operacionais (*Em espera*, *Em preparação*, *Pronto a servir*) sincronizadas via WebSockets, com talões em creme de alto contraste e alertas sonoros configuráveis com autorização inicial de áudio.
- **Controlo Rápido de Stock:** Separador dedicado com pesquisa rápida, filtro *Todos / Esgotados* e interruptores claros para ativar ou ocultar categorias e pratos durante o serviço.
- **Acesso para Gestores:** Link rápido de regresso ao painel de gestão quando aberto por uma conta `Gestor`.

### 3. Painel do Gestor (`/admin`)
- **Pedidos:** Acompanhamento ao vivo dos pedidos do dia por estado.
- **Ementa:** Gestão agrupada por categorias (com suporte a horários de disponibilidade), pratos, preços, fotografias e stock.
- **QR Codes:** Fluxo de preparação de salão com QR geral de entrada/balcão, criação rápida de mesas, impressão individual ou em lote e ativação/desativação em massa.
- **Equipa:** Convites por e-mail e atribuição de funções (*Gestor* e *Cozinha*).
- **Analytics:** Indicadores diários de vendas, ticket médio, pedidos em curso e pratos mais vendidos.
- **Estabelecimento & Faturação:** Personalização da marca, horário de funcionamento, pré-visualização ao vivo e gestão de subscrição via Stripe.

### 4. Painel Super-Admin (`/super-admin`)
- Consola unificada com o mesmo design system editorial para gestão global de restaurantes, utilizadores, ligações WebSocket ativas, auditoria, sessões de apoio e definições globais da plataforma.

### 5. Perfil & Notificações Globais
- **O meu perfil:** Drawer acessível a partir do menu de conta em qualquer função (*Gestor*, *Cozinha*, *Super-Admin*) para editar o nome e alterar a palavra-passe com validação em tempo real.
- **Notificações (`Toast`):** Feedback visual consistente em toda a aplicação com `Sonner` estilizado na paleta editorial da marca.

## Stack Tecnológica

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Estilização:** Tailwind CSS 4 (Design System editorial em verde-floresta `#1f3d32` / `#122b22` e creme/papel `#f5f0e6` / `#faf7f2`)
- **Dados & Tempo Real:** TanStack Query + `fetch` + WebSockets nativos
- **UI & Notificações:** Radix UI, Lucide Icons, `qrcode.react` e `Sonner`

## Pré-requisitos

- Node.js `>= 22`
- Instância da [`qr-menu-api`](https://github.com/tiagoemiliodsantos/qr-menu-api) em execução

## Instalação e Configuração

1. **Clonar o repositório e instalar dependências:**

```bash
git clone https://github.com/tiagoemiliodsantos/qr-menu-web.git
cd qr-menu-web
npm install
```

2. **Configurar variáveis de ambiente:**

Cria um ficheiro `.env.local` na raiz do projeto com base no `.env.example`:

```env
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
NEXT_PUBLIC_API_URL="http://localhost:3333"
API_URL="http://localhost:3333"
```

| Variável | Onde é lida | Função |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Servidor / Build | URL público do site para OpenGraph, `robots.txt` e `sitemap.xml` (no Netlify também é inferido automaticamente de `URL`). |
| `API_URL` | Servidor Next | Base usada pelos proxies `/api/backend/*` e `/api/health` para comunicar com a API. |
| `NEXT_PUBLIC_API_URL` | Browser | Base usada para abrir os WebSockets da cozinha e da ementa pública (converte `http(s)` em `ws(s)`). |

3. **Iniciar o servidor de desenvolvimento:**

```bash
npm run dev
```

A aplicação ficará disponível em `http://localhost:3000` (escutando em `0.0.0.0:3000` para testes em telemóveis na mesma rede).

## Scripts Disponíveis

| Script | O que faz |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento Next.js em todas as interfaces. |
| `npm run build` | Gera a build otimizada para produção. |
| `npm start` | Executa a build de produção. |
| `npm run lint` | Executa a verificação de linting com ESLint. |

## Produção

```bash
npm ci
npm run build
npm start
```

Define `API_URL`, `NEXT_PUBLIC_API_URL` e `NEXT_PUBLIC_SITE_URL` com os endereços HTTPS de produção antes do build (em produção os fallbacks para `localhost` são desativados).
