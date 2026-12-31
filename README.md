# AcompSaúde

Feito para meu dia a dia.

Controle de hábitos e acompanhamento nutricional — a versão digital da folha
"Controle de Hábitos" (Consegui / Não consegui por dia), com resumo mensal e agenda.
Site + app Android.

## Arquitetura

```
 Site (Vite/React) ─┐                       ┌─ Supabase: SÓ login com Google
 App Android ───────┼── token do login ───▶ │
 (Capacitor)        └── /api + token ─────▶ API própria (server/, Express) ──▶ PostgreSQL próprio
```

- **Supabase** faz apenas o login Google e entrega um token ao app. Nenhum dado fica lá.
- **API própria** (`server/`) confere o token (chaves públicas do Supabase), cria o usuário
  na primeira chamada e decide quem pode ver/alterar o quê.
- **PostgreSQL próprio** guarda tudo: profissionais, pacientes, hábitos, marcações, resumos, agenda.

## Como funciona

**Nutricionista** — entra com Google → "Sou nutricionista" → cria o consultório.
Cadastra pacientes com o e-mail Google deles, monta a folha de hábitos, escreve o
resumo do mês (privado até **Salvar e compartilhar**, com **Imprimir / PDF**) e usa a agenda.

**Paciente** — entra com o e-mail cadastrado e é vinculado automaticamente. Marca ✓/✗
nos hábitos do dia, escreve observações e lê o resumo compartilhado.

<!-- FLAVIO - 30/12/26 - início -->
**Áreas do cliente** — bioimpedância (medidas, foto e gráfico), dieta, treinos, exames, receitas e materiais,
chat e smartwatch. O profissional (nutricionista, personal ou médico) escolhe o que cada cliente vê, na aba **Dados**.

**Atendimento em conjunto** — o profissional principal convida outro pelo e-mail Google (aba **Dados** do paciente) e o
cliente autoriza no app. Os dois montam dieta, treinos e hábitos; cadastro, anotações privadas e avaliação do mês ficam só
com o principal, e cada um tem a própria conversa. O cliente conta só no limite do principal.
Rotas: `GET|POST /api/pacientes/:id/equipe` · `PATCH|DELETE …/equipe/:item`.

**Usar sozinho** — no primeiro acesso, a pessoa escolhe "Usar sozinho" e registra tudo por conta própria.

**Smartwatch** — o app Android lê passos, calorias, sono e batimentos do Health Connect (Conexão Saúde). Exige Android 8+.

**Planos** — cliente sozinho R$ 10; profissional R$ 300, até 50 clientes ativos; quem é acompanhado não paga.
O app **não recebe pagamentos**: a pessoa paga por fora e o dono confirma em `/admin`. Variáveis da API:

| Variável | Padrão | Para que serve |
|---|---|---|
| `ADMIN_EMAILS` | vazio | e-mails Google que abrem `/admin`, separados por vírgula |
| `COBRANCA_ATIVA` | `false` | com `true`, plano vencido só consulta e o limite de clientes passa a valer |
| `PRECO_CLIENTE`, `PRECO_PROFISSIONAL`, `LIMITE_CLIENTES`, `DIAS_TESTE` | 10, 300, 50, 30 | valores dos planos |
| `COTA_MB_PACIENTE`, `COTA_MB_PROFISSIONAL` | 20, 60 | espaço para fotos e PDFs, que ficam no banco |

> O período de teste começa no primeiro acesso, mesmo com a cobrança desligada. Antes de ligar, renove em `/admin` quem não deve ser bloqueado.
<!-- FLAVIO - 30/12/26 - fim -->

## 1. Criar o projeto Supabase novo (só login)

1. https://supabase.com → **New project** → nome `acompnutri`, região **South America (São Paulo)**.
2. **Login Google**
   - Google Cloud → crie um projeto "AcompSaúde" → **Tela de consentimento OAuth** (Externo, nome "AcompSaúde")
     → **Publicar app**.
   - **Credenciais → Criar ID do cliente OAuth → Aplicativo da Web**. Em *URIs de redirecionamento autorizados*:
     `https://SEU-PROJETO.supabase.co/auth/v1/callback`
   - Supabase → **Authentication → Sign In / Providers → Google** → ative, cole ID e chave secreta.
3. Supabase → **Authentication → URL Configuration**
   - **Site URL:** o endereço do site do AcompSaúde (ex.: `https://acompnutri.vercel.app`), ou `http://localhost:5180` por enquanto
   - **Redirect URLs:** adicione
     - `http://localhost:5180/**`
     - `com.acompnutri.app://**` ← o app Android
     - `https://acompnutri.vercel.app/**` (quando publicar)
4. **Project Settings → API**: copie **Project URL** e a chave **publishable/anon**.
   (Não precisa rodar nenhum SQL no Supabase.)

Coloque os dois valores em:
- `.env.local` → `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY`
- `server/.env` → `SUPABASE_URL` (o mesmo Project URL)

## 2. Rodar em desenvolvimento

Requer Node 20+.

```bash
npm install
cd server && npm install && cd ..
```

**Banco** — escolha um:
- Com Docker: `npm run db` (Postgres em `localhost:5434`) e depois `cd server && npm run dev`
- Sem Docker (banco embutido, dados em `server/.pgdata`):
  ```bash
  cd server
  npm run db:local     # deixe este terminal aberto
  npm run dev:local    # em outro terminal: a API
  ```

**Site:** `npm run dev` → http://localhost:5180 (o Vite repassa `/api` para a API em `localhost:3000`).

**Testes da API:** `cd server && npm test` (sobe um Postgres embutido e um Supabase falso;
testa login, cadastro, hábitos, resumo, agenda e todas as regras de acesso).

## 3. App Android

O app chama a API pela internet, então precisa do endereço completo dela:

```bash
copy .env.android.example .env.android   # e preencha VITE_API_URL=https://sua-api
npm run android:build
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

- Para testar com a API rodando no seu PC (mesma rede Wi-Fi), use `VITE_API_URL=http://IP-DO-PC:3000`
  e gere com `$env:CAP_ALLOW_HTTP="true"; npm run android:build` (nunca para publicar).
- Android Studio: `npm run android:open`. Play Store: Build → Generate Signed Bundle (AAB).
- Ícone e splash: imagens-fonte em `assets/` → `npx capacitor-assets generate --android`.

> Ajustes desta máquina: Gradle 9.1 (JDK 25), `android.overridePathCheck=true` (pasta com acentos)
> e `scripts/android-build.cjs` usa `C:\Users\Public\acompnutri-tmp` como pasta temporária do Java.

## 4. Publicar: banco no Neon + API e site no Render

O banco fica no **Neon** (Postgres grátis que não expira). O arquivo [render.yaml](render.yaml)
cria a API e o site no Render.

**Banco (Neon)**
1. https://neon.tech → entre com o GitHub/Google → **New project** → nome `acompnutri`,
   Postgres 16 ou mais novo, região **AWS US East (N. Virginia)** (a mesma do Render).
2. No painel do projeto → **Connect** → copie a **connection string**
   (`postgresql://usuario:senha@ep-....neon.tech/neondb?sslmode=require`).
   Guarde-a só no Render — não coloque no GitHub.
3. Não precisa criar tabelas: a API cria tudo sozinha ao iniciar.

**API e site (Render)**
1. https://dashboard.render.com → **New → Blueprint** → conecte o GitHub e escolha `AcompNutri`.
2. O Render pede os campos em branco. Na primeira vez você ainda não sabe os endereços; preencha assim:
   | Serviço | Campo | Valor |
   |---|---|---|
   | acompnutri-api | `DATABASE_URL` | connection string do Neon |
   | acompnutri-api | `SUPABASE_URL` | Project URL do Supabase novo |
   | acompnutri-api | `CORS_ORIGIN` | deixe vazio por enquanto |
   | acompnutri | `VITE_SUPABASE_URL` | Project URL do Supabase novo |
   | acompnutri | `VITE_SUPABASE_KEY` | chave publishable/anon |
   | acompnutri | `VITE_API_URL` | `https://acompnutri-api.onrender.com` |
3. **Apply**. Quando terminar, confira os endereços reais no painel (se o nome já existir, o Render acrescenta letras):
   - API: abra `https://acompnutri-api.onrender.com/api/health` → deve mostrar `{"status":"ok"}`
   - Site: `https://acompnutri.onrender.com`
4. Se o endereço da API saiu diferente, corrija `VITE_API_URL` no site e clique **Manual Deploy**.
5. Na API, preencha `CORS_ORIGIN` = `https://acompnutri.onrender.com,https://localhost` (o segundo é o app Android).
6. No Supabase → **Authentication → URL Configuration**:
   **Site URL** = `https://acompnutri.onrender.com` e adicione `https://acompnutri.onrender.com/**` nas Redirect URLs.
7. App Android: `.env.android` com `VITE_API_URL=https://acompnutri-api.onrender.com` → `npm run android:build`.

Cada `git push` na `main` publica de novo automaticamente.

**Limites dos planos grátis**
- Render: a API **dorme após 15 min** sem uso; a primeira abertura do dia leva ~1 min
  (o app mostra "Conectando ao servidor…").
- Neon: 0,5 GB de dados (sobra para centenas de pacientes) e o banco também "dorme" sem uso,
  acordando em poucos segundos. Os dados não expiram.
- Backup: no Neon, **Backup & Restore** permite voltar o banco a um momento recente.

## 5. Publicar em outros lugares

| Parte | Onde | Configuração |
|---|---|---|
| Banco | Neon, Render, Railway (Postgres) | copie a connection string |
| API | Render / Railway / Fly (`server/Dockerfile`) ou uma VPS com `docker compose up -d --build` | `DATABASE_URL`, `DATABASE_SSL=true`, `SUPABASE_URL`, `CORS_ORIGIN=https://seu-site,https://localhost` |
| Site | Vercel (build `npm run build`, saída `dist`) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`, `VITE_API_URL=https://sua-api` |
| App | `.env.android` com `VITE_API_URL=https://sua-api` | `npm run android:build` |

`https://localhost` no `CORS_ORIGIN` é a origem do app Android (Capacitor).
O banco é criado/atualizado sozinho quando a API inicia (`server/schema.sql`).

## API

Todas as rotas exigem `Authorization: Bearer <token do Supabase>` (exceto `/api/health`).

- `GET /api/me` · `POST|PUT /api/me/profissional`
- `GET|POST /api/pacientes` · `GET /api/pacientes/adesao` · `GET|PUT|PATCH|DELETE /api/pacientes/:id`
- `GET|POST /api/pacientes/:id/habitos?mes=AAAA-MM` · `PUT|DELETE /api/habitos/:id` · `PUT /api/habitos/:id/registros/:data`
- `GET|PUT /api/pacientes/:id/resumo?mes=` · `GET|PUT /api/pacientes/:id/observacoes?mes=`
<!-- FLAVIO - 30/12/26 - início -->
- `POST /api/me/autonomo` · `GET|POST /api/pacientes/:id/{medidas,exames,refeicoes,treinos}` · `PUT|DELETE …/:item`
- `POST /api/pacientes/:id/arquivos` (corpo = o arquivo) · `GET /api/arquivos/:id`
- `GET|PUT /api/pacientes/:id/atividade` · `GET|POST /api/pacientes/:id/mensagens` · `GET /api/mensagens` · `GET /api/mensagens/nao-lidas`
- `GET|POST /api/biblioteca` · `DELETE /api/biblioteca/:id` · `GET /api/estatisticas` · `GET /api/admin` · `PUT /api/admin/assinaturas/:id`
<!-- FLAVIO - 30/12/26 - fim -->
- `GET /api/pacientes/:id/compromissos` · `GET|POST /api/compromissos` · `PUT|DELETE /api/compromissos/:id`

## Estrutura

```
server/            API (Express + pg): auth.js (token do Supabase), routes/, schema.sql, test/
src/lib/api.ts     cliente da API (envia o token)
src/lib/auth.tsx   login (Supabase) + papel do usuário (vem de /api/me)
src/components/    GradeHabitos (a folha), ResumoMes, modais, layout
src/pages/         Login, Onboarding, prof/*, paciente/*
android/           projeto Android (Capacitor)
```
