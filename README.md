# BigaSup — Chamados e Campanhas Educacionais

Sistema de chamados (tickets) com **PostgreSQL**, notificações **push** para o dispositivo do dono do chamado e **campanhas educacionais** enviadas por e-mail/push com links rastreáveis.

> **Sem Docker.** O app (backend/frontend) roda localmente com Node.js. As dependências de infraestrutura são serviços instalados no Windows (PostgreSQL e um SMTP de desenvolvimento). A fila de notificações usa **pg-boss** sobre o próprio PostgreSQL (sem Redis).

## Visão geral do fluxo

```
Cliente abre chamado
        │
        ▼
   API NestJS ──► PostgreSQL (ticket + relacionamentos)
        │
        ▼
 Fila pg-boss (PostgreSQL) ──► ① E-mail (SMTP)
                               ② Web Push (PWA, VAPID)
                               ③ FCM (app/navegador)
        │
        ▼
 Atendente atualiza status / responde ──► dono do chamado é notificado

Campanha criada pelo atendente ──► destinatários ──► e-mail/push com link
                                        │
                                        ▼
                      /api/campaigns/click/:id registra clique e redireciona
```

## Estrutura de pastas

```
bigaSup/
├── README.md
├── .env.example              # variáveis de ambiente (copie para .env)
├── .gitignore
├── backend/                  # API NestJS + Prisma
│   ├── prisma/
│   │   ├── schema.prisma     # modelos do banco
│   │   ├── migrations/       # migração SQL inicial
│   │   └── seed.ts           # usuários de demonstração
│   └── src/
│       ├── main.ts           # bootstrap, prefixo /api, CORS, validação
│       ├── app.module.ts     # módulos + guards globais (JWT/roles)
│       ├── common/           # JwtAuthGuard, RolesGuard, decorators
│       ├── prisma/           # PrismaService (conexão)
│       ├── auth/             # registro, login, JWT
│       ├── users/            # cadastro de clientes
│       ├── tickets/          # chamados e mensagens
│       ├── campaigns/        # campanhas + rastreamento de clique
│       └── notifications/    # fila, e-mail, Web Push, FCM, devices, logs
└── frontend/                 # PWA React + Vite
    ├── public/
    │   ├── sw.js             # service worker: recebe push e abre o link
    │   ├── manifest.webmanifest
    │   └── icon.svg
    └── src/
        ├── App.tsx
        ├── pages/            # Login, Tickets, Campaigns, Notifications, Settings
        └── lib/              # api.ts, notifications.ts (VAPID/FCM)
```

## Pré-requisitos (Windows)

- **Node.js** 20+ (com npm)
- **PostgreSQL 18** já instalado (este projeto usa o que já está na máquina)
- **Um servidor SMTP** para desenvolvimento (recomendado: [Mailpit](https://mailpit.axllent.org/), executável único para Windows)

## Instalação local (Windows / PowerShell)

### 1. PostgreSQL 18 (já instalado)

Crie o banco e o usuário da aplicação (ajuste a senha). No PowerShell:

```powershell
# abra o psql (ajuste o caminho se necessário)
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres
```

No prompt do `psql`:

```sql
CREATE USER bigasup WITH PASSWORD 'sua-senha-aqui';
CREATE DATABASE bigasup OWNER bigasup;
\q
```

> Alternativa: use o **pgAdmin 4** para criar o role `bigasup` e o banco `bigasup`.

### 2. Fila de notificações (sem Redis)

A fila usa **pg-boss**, que armazena os jobs no próprio PostgreSQL (schema `pgboss`, criado automaticamente na primeira subida da API). Não é necessário instalar Redis.

### 3. SMTP de desenvolvimento (Mailpit)

Instale com `winget` (recomendado):

```powershell
winget install --id axllent.mailpit -e --accept-source-agreements --accept-package-agreements
```

O instalador cria o alias `mailpit` no PATH. Em um terminal, suba o serviço:

```powershell
mailpit --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025
```

> Se o alias não aparecer, reinicie o terminal ou use o caminho completo:
> `%LOCALAPPDATA%\Microsoft\WinGet\Packages\axllent.mailpit_Microsoft.Winget.Source_8wekyb3d8bbwe\mailpit.exe`

- SMTP: `localhost:1025` (onde a API envia)
- Interface web: http://localhost:8025 (onde você lê os e-mails)
- API de inspeção: http://localhost:8025/api/v1/messages (útil para validar entregas por script)

> Em produção, aponte `SMTP_*` para o seu provedor real (SES, Resend, SendGrid, etc.).

### 4. Configurar variáveis de ambiente

Na raiz do projeto:

```powershell
Copy-Item .env.example .env
```

Edite `.env` e ajuste pelo menos:

- `POSTGRES_PASSWORD` / `DATABASE_URL` → usuário e senha que você criou no passo 1 (e a **porta** do seu Postgres; neste ambiente é `5566`)
- `JWT_SECRET` → um segredo longo e aleatório

Exemplo de `DATABASE_URL` para o Postgres 18 local:

```env
DATABASE_URL="postgresql://bigasup:sua-senha-aqui@localhost:5566/bigasup?schema=public"
```

### 5. Backend

```powershell
cd backend
npm install
npx prisma generate          # gera o client (necessário se scripts de install estiverem bloqueados)
npx prisma migrate deploy    # cria as tabelas no banco
npm run prisma:seed          # cria usuários de exemplo
npm run dev                  # http://localhost:3000/api
```

Usuários do seed (senha `Senha@123`):

| E-mail | Perfil |
|---|---|
| `admin@bigasup.local` | ADMIN |
| `atendente@bigasup.local` | AGENT |
| `cliente@bigasup.local` | CUSTOMER |

### 6. Frontend

Em outro terminal:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev                  # http://localhost:5173
```

Abra http://localhost:5173 e faça login.

## Notificações push

- **Web Push (PWA, VAPID):** gere as chaves e coloque no `.env` da raiz:
  ```powershell
  cd backend
  npm run keys:vapid
  ```
  Preencha `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`, reinicie a API e, no app, vá em **Dispositivos → Ativar Web Push**. (Push exige HTTPS em produção; em `localhost` funciona para testes.)
- **FCM (Firebase):** coloque o JSON da conta de serviço e aponte `FIREBASE_SERVICE_ACCOUNT_PATH` no `.env`, além das chaves públicas `FIREBASE_*`. Para push web em segundo plano, preencha `frontend/public/firebase-messaging-sw.js`. Apps nativos registram o token via `POST /api/devices/fcm`.

Sem VAPID/Firebase configurados, os envios de push ficam como `SKIPPED` (o e-mail segue funcionando).

## Endpoints principais

Base: `http://localhost:3000/api` (exigem `Authorization: Bearer <token>`, exceto os marcados como públicos).

| Método | Rota | Descrição |
|---|---|---|
| POST | `/auth/register` | Cadastro de cliente (público) |
| POST | `/auth/login` | Login (público) |
| GET | `/auth/me` | Usuário logado |
| GET | `/users` | Listar clientes: `?search=&active=true\|false&page=1&limit=20` (staff) |
| POST | `/users` | Criar cliente (staff) |
| GET | `/users/:id` | Detalhe do cliente (staff) |
| PATCH | `/users/:id` | Editar cliente; `active:true` reativa (staff) |
| DELETE | `/users/:id` | Desativar cliente — soft delete (staff) |
| PATCH | `/users/me` | Atualizar próprio perfil |
| PATCH | `/users/me/password` | Trocar própria senha |
| GET | `/config` | Chaves públicas VAPID/Firebase (público) |
| POST | `/tickets` | Abrir chamado → notifica dono e atendentes |
| GET | `/tickets` | Listar (cliente vê só os seus) |
| GET | `/tickets/:id` | Detalhe com mensagens |
| PATCH | `/tickets/:id` | Atualizar status/prioridade (staff) |
| POST | `/tickets/:id/messages` | Responder chamado → notifica a outra parte |
| POST | `/devices/fcm` | Registrar token FCM |
| POST | `/devices/web-push` | Registrar assinatura Web Push |
| GET | `/notifications` | Histórico de entregas |
| POST | `/campaigns` | Criar campanha (staff) |
| POST | `/campaigns/:id/send` | Enfileirar envio (staff) |
| GET | `/campaigns/click/:recipientId` | Registra clique e redireciona (público) |

## Cadastro de clientes

- **Cadastro público** (`POST /auth/register`) cria sempre um `CUSTOMER`; e-mail é normalizado (minúsculas/sem espaços) e a senha exige no mínimo 8 caracteres com letras e números. Login também normaliza o e-mail.
- **Gestão** (`GET/POST/PATCH/DELETE /users`) é exclusiva de `ADMIN`/`AGENT`. A listagem é paginada (`page`/`limit`), aceita `search` (nome, e-mail ou empresa) e `active`.
- `DELETE /users/:id` é **soft delete** (`active = false`): o cliente deixa de logar, mas chamados e histórico são preservados. Reative com `PATCH /users/:id` enviando `{ "active": true }`.
- E-mail duplicado retorna `409`; IDs inválidos retornam `400`; cliente nunca pode consultar ou alterar outros cadastros.

## Detalhes importantes

- **Credenciais só no `.env`** (nunca no código). O `.env` é ignorado pelo git.
- O envio é **assíncrono** (fila `bigasup-notifications` via **pg-boss** no PostgreSQL), com 3 tentativas e backoff exponencial.
- Assinaturas Web Push inválidas (410/404) e tokens FCM inválidos são removidos automaticamente.
- O link das campanhas passa por `/api/campaigns/click/:recipientId` para marcar o clique antes de redirecionar ao conteúdo.
- O PostgreSQL precisa estar rodando antes da API; o Mailpit é necessário para ver e-mails em desenvolvimento.

## Scripts úteis

```powershell
# backend
npm run dev            # API em modo watch
npm run build          # compila
npm run prisma:migrate # cria/aplica migrações (desenvolvimento)
npm run prisma:seed    # recria/atualiza usuários de exemplo
npm run keys:vapid     # gera par de chaves VAPID

# frontend
npm run dev            # Vite em modo dev
npm run build          # build de produção

# validação dos endpoints de clientes (DB + API devem estar rodando)
powershell -File scripts\test-customers.ps1
```
