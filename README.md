# QR Menu Web

Interface do QR Menu. Inclui o site público, a ementa que o cliente abre pelo QR, o painel do restaurante, o ecrã da cozinha e a consola da plataforma.

A API é outro repositório, `qr-menu-api`. Este site não fala com a base de dados. O browser chama rotas internas do Next.js; o servidor Next encaminha esses pedidos para a API.

Stack: Next.js 16, React 19, TypeScript, Tailwind CSS 4.

## Requisitos

- Node.js 22
- npm
- A API a correr e acessível a partir desta máquina

## Arranque local

```bash
cp .env.example .env.local
npm install
npm run dev
```

O servidor de desenvolvimento escuta em `0.0.0.0:3000`, para um telemóvel na mesma rede conseguir abrir a ementa. Abre `http://localhost:3000`.

Se fores testar o QR noutro dispositivo, `NEXT_PUBLIC_API_URL` tem de ser um endereço que esse dispositivo alcance. `localhost` no telemóvel é o próprio telemóvel, não o computador onde a API está a correr.

## Variáveis de ambiente

| Variável | Onde é lida | Função |
| --- | --- | --- |
| `API_URL` | Servidor Next | Base usada pelo proxy `/api/backend` para chegar à API. Omissão: `NEXT_PUBLIC_API_URL`, depois `http://localhost:3333`. |
| `NEXT_PUBLIC_API_URL` | Browser | Base dos WebSockets da cozinha e da mesa. Omissão: `http://localhost:3333`. |

`.env.local` não entra no git. `.env.example` entra.

Em desenvolvimento local, com a API na porta 3333, os valores de `.env.example` chegam.

## Rotas

| Rota | Quem a usa |
| --- | --- |
| `/` | Site público. |
| `/registar`, `/login`, `/login/repor` | Criação de conta, entrada e reposição de password. |
| `/termos`, `/privacidade` | Texto legal. |
| `/m/[slug]` | Ementa da mesa. Não pede conta. |
| `/admin` | Gestor do restaurante: ementa, mesas, equipa, pedidos, faturação. |
| `/kds` | Cozinha. |
| `/super-admin` | Operação da plataforma. |

`/admin`, `/kds` e `/super-admin` exigem sessão. O proxy lê o papel no token e manda cada um para a área que lhe corresponde.

O pedido HTTP autenticado passa por `/api/backend/*`, que acrescenta o token guardado no cookie e chama a API. Os WebSockets ligam directamente a `NEXT_PUBLIC_API_URL`.

## Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` | Next.js em desenvolvimento, em todas as interfaces. |
| `npm run build` | Build de produção. |
| `npm start` | Serve o build, em todas as interfaces. |
| `npm run lint` | ESLint. |

## Produção

```bash
npm ci
npm run build
npm start
```

Define `API_URL` com o endereço interno da API e `NEXT_PUBLIC_API_URL` com o endereço que o browser consegue usar. O segundo fica embutido no bundle no momento do build. Se o mudares, volta a correr `npm run build`.
