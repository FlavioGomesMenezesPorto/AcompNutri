-- =========================================================
-- ACOMPSAÚDE — banco de dados da API própria (PostgreSQL 13+)
-- Aplicado automaticamente quando a API inicia (idempotente).
-- O Supabase só faz o login: o "id" de usuarios é o id da conta
-- no Supabase Auth (claim "sub" do token).
-- Quem pode ver/alterar o quê é decidido na API (routes/*.js).
-- =========================================================

create table if not exists usuarios (
  id            uuid primary key,
  email         text not null,
  nome          text,
  avatar_url    text,
  created_at    timestamptz not null default now(),
  ultimo_acesso timestamptz not null default now()
);
create index if not exists usuarios_email_idx on usuarios (lower(email));

create table if not exists profissionais (
  id          uuid primary key references usuarios on delete cascade,
  nome        text not null check (char_length(trim(nome)) between 2 and 120),
  crn         text,
  telefone    text,
  email       text,
  avatar_url  text,
  created_at  timestamptz not null default now()
);

create table if not exists pacientes (
  id              uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references profissionais on delete cascade,
  user_id         uuid references usuarios on delete set null,
  nome            text not null check (char_length(trim(nome)) between 2 and 120),
  email           text check (email is null or email = lower(email)),
  telefone        text,
  data_nascimento date,
  altura_cm       numeric(5,1),
  peso_inicial    numeric(5,1),
  objetivo        text,
  observacoes     text,
  ativo           boolean not null default true,
  created_at      timestamptz not null default now()
);
create index if not exists pacientes_prof_idx  on pacientes (profissional_id);
create index if not exists pacientes_user_idx  on pacientes (user_id);
create index if not exists pacientes_email_idx on pacientes (email);

create table if not exists habitos (
  id          uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references pacientes on delete cascade,
  nome        text not null check (char_length(trim(nome)) between 1 and 80),
  meta        text,
  cor         text not null default '#6b8f71',
  ordem       int  not null default 0,
  inicio      date not null default current_date,
  fim         date,
  created_at  timestamptz not null default now()
);
create index if not exists habitos_paciente_idx on habitos (paciente_id);
-- hábito criado pelo próprio paciente (ele pode editar/excluir só esses)
alter table habitos add column if not exists criado_pelo_paciente boolean not null default false;

create table if not exists registros_habito (
  habito_id  uuid not null references habitos on delete cascade,
  data       date not null,
  status     text not null check (status in ('ok', 'nao')),
  updated_at timestamptz not null default now(),
  primary key (habito_id, data)
);

create table if not exists resumos_mensais (
  id                uuid primary key default gen_random_uuid(),
  paciente_id       uuid not null references pacientes on delete cascade,
  mes               date not null check (extract(day from mes) = 1),
  peso              numeric(5,1),
  cintura_cm        numeric(5,1),
  quadril_cm        numeric(5,1),
  gordura_pct       numeric(4,1),
  pontos_positivos  text,
  a_melhorar        text,
  resumo            text,
  metas_proximo_mes text,
  compartilhado     boolean not null default false,
  updated_at        timestamptz not null default now(),
  unique (paciente_id, mes)
);

create table if not exists observacoes_mes (
  paciente_id uuid not null references pacientes on delete cascade,
  mes         date not null check (extract(day from mes) = 1),
  texto       text not null default '' check (char_length(texto) <= 4000),
  updated_at  timestamptz not null default now(),
  primary key (paciente_id, mes)
);

create table if not exists compromissos (
  id              uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references profissionais on delete cascade,
  paciente_id     uuid references pacientes on delete set null,
  titulo          text not null check (char_length(trim(titulo)) between 1 and 120),
  tipo            text not null default 'consulta'
                  check (tipo in ('consulta', 'retorno', 'online', 'avaliacao', 'lembrete', 'outro')),
  inicio          timestamptz not null,
  fim             timestamptz,
  local           text,
  notas           text,
  status          text not null default 'agendado'
                  check (status in ('agendado', 'realizado', 'cancelado', 'faltou')),
  created_at      timestamptz not null default now(),
  check (fim is null or fim >= inicio)
);
create index if not exists compromissos_prof_inicio_idx on compromissos (profissional_id, inicio);
create index if not exists compromissos_paciente_idx    on compromissos (paciente_id);

-- diário do paciente: como foi cada dia (o "resumo do dia" que entra no relatório do mês)
create table if not exists observacoes_dia (
  paciente_id uuid not null references pacientes on delete cascade,
  data        date not null,
  humor       text check (humor is null or humor in ('otimo', 'bom', 'regular', 'dificil')),
  texto       text not null default '' check (char_length(texto) <= 2000),
  updated_at  timestamptz not null default now(),
  primary key (paciente_id, data)
);

-- FLAVIO - 30/12/26 - início: bioimpedância, dieta, treinos, exames, materiais, chat, smartwatch e planos

-- tipo de profissional ("crn" passa a guardar o registro do conselho: CRN, CREF ou CRM)
alter table profissionais add column if not exists tipo text not null default 'nutricionista'
  check (tipo in ('nutricionista', 'personal', 'medico'));

-- cliente que usa o app sozinho: cadastro sem profissional
alter table pacientes alter column profissional_id drop not null;
-- áreas que o profissional escolheu NÃO mostrar para este cliente
alter table pacientes add column if not exists modulos_ocultos text[] not null default '{}';

-- fotos e PDFs (bioimpedância, exames, materiais). O dono é o paciente OU o profissional.
create table if not exists arquivos (
  id              uuid primary key default gen_random_uuid(),
  paciente_id     uuid references pacientes on delete cascade,
  profissional_id uuid references profissionais on delete cascade,
  nome            text not null,
  tipo            text not null check (tipo in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  tamanho         int  not null,
  conteudo        bytea not null,
  created_at      timestamptz not null default now(),
  check ((paciente_id is null) <> (profissional_id is null))
);
create index if not exists arquivos_paciente_idx on arquivos (paciente_id);
create index if not exists arquivos_prof_idx     on arquivos (profissional_id);

create table if not exists medidas (
  id                uuid primary key default gen_random_uuid(),
  paciente_id       uuid not null references pacientes on delete cascade,
  data              date not null,
  peso              numeric(5,1),
  gordura_pct       numeric(4,1),
  massa_muscular_kg numeric(5,1),
  agua_pct          numeric(4,1),
  gordura_visceral  numeric(4,1),
  tmb_kcal          int,
  cintura_cm        numeric(5,1),
  quadril_cm        numeric(5,1),
  observacao        text,
  arquivo_id        uuid references arquivos on delete set null,
  enviado_por       text not null check (enviado_por in ('prof', 'paciente')),
  created_at        timestamptz not null default now()
);
create index if not exists medidas_paciente_idx on medidas (paciente_id, data);

create table if not exists refeicoes (
  id            uuid primary key default gen_random_uuid(),
  paciente_id   uuid not null references pacientes on delete cascade,
  nome          text not null,
  horario       text check (horario is null or horario ~ '^[0-2][0-9]:[0-5][0-9]$'),
  itens         text not null,
  substituicoes text,
  created_at    timestamptz not null default now()
);
create index if not exists refeicoes_paciente_idx on refeicoes (paciente_id);

-- exercicios: [{ nome, series, repeticoes, carga, descanso, obs }]
create table if not exists treinos (
  id          uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references pacientes on delete cascade,
  nome        text not null,
  dias        text,
  observacoes text,
  exercicios  jsonb not null default '[]',
  created_at  timestamptz not null default now()
);
create index if not exists treinos_paciente_idx on treinos (paciente_id);

create table if not exists exames (
  id          uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references pacientes on delete cascade,
  titulo      text not null,
  data        date not null,
  notas       text,
  arquivo_id  uuid references arquivos on delete set null,
  enviado_por text not null check (enviado_por in ('prof', 'paciente')),
  created_at  timestamptz not null default now()
);
create index if not exists exames_paciente_idx on exames (paciente_id, data);

-- receitas e materiais. Do profissional: paciente_id vazio = todos os clientes dele.
-- Do cliente que usa sozinho: profissional_id vazio.
create table if not exists biblioteca (
  id              uuid primary key default gen_random_uuid(),
  profissional_id uuid references profissionais on delete cascade,
  paciente_id     uuid references pacientes on delete cascade,
  tipo            text not null check (tipo in ('receita', 'material')),
  titulo          text not null,
  texto           text,
  link            text,
  arquivo_id      uuid references arquivos on delete set null,
  created_at      timestamptz not null default now(),
  check (profissional_id is not null or paciente_id is not null)
);
create index if not exists biblioteca_prof_idx     on biblioteca (profissional_id);
create index if not exists biblioteca_paciente_idx on biblioteca (paciente_id);

-- profissionais que cuidam do mesmo cliente junto com o principal (pacientes.profissional_id).
-- Só valem depois que o cliente autoriza.
create table if not exists equipe (
  id              uuid primary key default gen_random_uuid(),
  paciente_id     uuid not null references pacientes on delete cascade,
  email           text not null check (email = lower(email)),
  profissional_id uuid references profissionais on delete cascade, -- vazio até ele criar a conta
  autorizado      boolean not null default false,
  created_at      timestamptz not null default now(),
  unique (paciente_id, email)
);
create index if not exists equipe_prof_idx on equipe (profissional_id);

-- quem pode ver cada cliente: o principal e os convidados autorizados
create or replace view acesso_prof as
  select id as paciente_id, profissional_id, true as titular from pacientes where profissional_id is not null
  union all
  select e.paciente_id, e.profissional_id, false from equipe e join pacientes p on p.id = e.paciente_id
   where e.autorizado and e.profissional_id is not null and e.profissional_id <> p.profissional_id and p.ativo;

-- cada profissional tem a própria conversa com o cliente
create table if not exists mensagens (
  id          bigint generated always as identity primary key,
  paciente_id uuid not null references pacientes on delete cascade,
  profissional_id uuid not null references profissionais on delete cascade,
  autor       text not null check (autor in ('prof', 'paciente')),
  texto       text not null check (char_length(texto) between 1 and 2000),
  lida        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists mensagens_paciente_idx on mensagens (paciente_id, id);

-- resumo de cada dia vindo do smartwatch (Health Connect) ou digitado
create table if not exists atividades (
  paciente_id uuid not null references pacientes on delete cascade,
  data        date not null,
  passos      int,
  calorias    int,
  sono_min    int,
  fc_media    int,
  fc_repouso  int,
  origem      text not null check (origem in ('relogio', 'manual')),
  updated_at  timestamptz not null default now(),
  primary key (paciente_id, data)
);

-- planos: cliente (R$ 10) e profissional (R$ 300, até 50 clientes ativos)
create table if not exists assinaturas (
  usuario_id uuid primary key references usuarios on delete cascade,
  plano      text not null check (plano in ('cliente', 'profissional')),
  status     text not null default 'teste' check (status in ('teste', 'ativa', 'cancelada')),
  valida_ate date not null,
  updated_at timestamptz not null default now()
);
-- FLAVIO - 30/12/26 - fim
