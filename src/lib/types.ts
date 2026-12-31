export type Profissional = {
  id: string
  nome: string
  crn: string | null
  telefone: string | null
  email: string | null
  avatar_url: string | null
  // FLAVIO - 30/12/26 - início
  tipo: TipoProfissional
  // FLAVIO - 30/12/26 - fim
}

export type Paciente = {
  id: string
  // FLAVIO - 30/12/26 - início
  profissional_id: string | null // null = usa o app sozinho
  modulos_ocultos: Modulo[]
  // FLAVIO - 30/12/26 - fim
  user_id: string | null
  nome: string
  email: string | null
  telefone: string | null
  data_nascimento: string | null
  altura_cm: number | null
  peso_inicial: number | null
  objetivo: string | null
  observacoes: string | null
  ativo: boolean
  created_at: string
  // FLAVIO - 30/12/26 - início
  profissional?: { nome: string; crn: string | null; tipo: TipoProfissional } | null // vem em /me para o paciente
  convites?: number // profissionais esperando a autorização do cliente (vem em /me)
  titular?: boolean; titular_nome?: string // titular false = atendo em conjunto com o profissional principal
  // FLAVIO - 30/12/26 - fim
}

export type Habito = {
  id: string
  paciente_id: string
  nome: string
  meta: string | null
  cor: string
  ordem: number
  inicio: string
  fim: string | null
  criado_pelo_paciente?: boolean
}

export type StatusRegistro = 'ok' | 'nao'

export type Registro = {
  habito_id: string
  data: string
  status: StatusRegistro
  nota?: string | null
}

export type ResumoMensal = {
  id?: string
  paciente_id: string
  mes: string
  peso: number | null
  cintura_cm: number | null
  quadril_cm: number | null
  gordura_pct: number | null
  pontos_positivos: string | null
  a_melhorar: string | null
  resumo: string | null
  metas_proximo_mes: string | null
  compartilhado: boolean
  updated_at?: string
}

export type Humor = 'otimo' | 'bom' | 'regular' | 'dificil'

/** Observação de um dia (diário do paciente) */
export type DiaDiario = {
  data: string
  humor: Humor | null
  texto: string
  updated_at?: string | null
}

export const HUMORES: Record<Humor, { label: string; emoji: string; cor: string }> = {
  otimo: { label: 'Ótimo', emoji: '😄', cor: '#3f8f5a' },
  bom: { label: 'Bom', emoji: '🙂', cor: '#6b8f71' },
  regular: { label: 'Regular', emoji: '😐', cor: '#c08a3e' },
  dificil: { label: 'Difícil', emoji: '😣', cor: '#c0504d' },
}

export type TipoCompromisso = 'consulta' | 'retorno' | 'online' | 'avaliacao' | 'lembrete' | 'outro'
export type StatusCompromisso = 'agendado' | 'realizado' | 'cancelado' | 'faltou'

export type Compromisso = {
  id: string
  profissional_id: string
  paciente_id: string | null
  titulo: string
  tipo: TipoCompromisso
  inicio: string
  fim: string | null
  local: string | null
  notas: string | null
  status: StatusCompromisso
  pacientes?: { nome: string } | null
}

export const TIPOS: Record<TipoCompromisso, { label: string; cor: string }> = {
  consulta: { label: 'Consulta', cor: '#5f7f64' },
  retorno: { label: 'Retorno', cor: '#3b82a6' },
  online: { label: 'Online', cor: '#8b6bb8' },
  avaliacao: { label: 'Avaliação', cor: '#c08a3e' },
  lembrete: { label: 'Lembrete', cor: '#78716c' },
  outro: { label: 'Outro', cor: '#a8a29e' },
}

export const STATUS: Record<StatusCompromisso, string> = {
  agendado: 'Agendado',
  realizado: 'Realizado',
  cancelado: 'Cancelado',
  faltou: 'Faltou',
}

// FLAVIO - 30/12/26 - início
export type TipoProfissional = 'nutricionista' | 'personal' | 'medico'
export const TIPOS_PROF: Record<TipoProfissional, { label: string; registro: string; exemplo: string }> = {
  nutricionista: { label: 'Nutricionista', registro: 'CRN', exemplo: 'CRN-9 12345' },
  personal: { label: 'Personal trainer', registro: 'CREF', exemplo: 'CREF 012345-G/MG' },
  medico: { label: 'Médico(a)', registro: 'CRM', exemplo: 'CRM-MG 12345' },
}

/** Áreas que o profissional pode mostrar ou esconder de cada cliente (iguais às da API). */
export type Modulo = 'bioimpedancia' | 'dieta' | 'treinos' | 'exames' | 'biblioteca' | 'chat' | 'atividade'
export const MODULOS: Record<Modulo, string> = {
  bioimpedancia: 'Bioimpedância', dieta: 'Dieta', treinos: 'Treinos', exames: 'Exames',
  biblioteca: 'Receitas e materiais', chat: 'Chat', atividade: 'Smartwatch',
}

export type ComArquivo = { arquivo_id: string | null; arquivo_tipo?: string | null; arquivo_nome?: string | null }

export type Medida = ComArquivo & {
  id: string; data: string; enviado_por: 'prof' | 'paciente'; observacao: string | null
  peso: number | null; gordura_pct: number | null; massa_muscular_kg: number | null; agua_pct: number | null
  gordura_visceral: number | null; tmb_kcal: number | null; cintura_cm: number | null; quadril_cm: number | null
}
export type Exame = ComArquivo & { id: string; titulo: string; data: string; notas: string | null; enviado_por: 'prof' | 'paciente' }
export type Refeicao = { id: string; nome: string; horario: string | null; itens: string; substituicoes: string | null }
export type Exercicio = { nome: string; series: string | null; repeticoes: string | null; carga: string | null; descanso: string | null; obs: string | null }
export type Treino = { id: string; nome: string; dias: string | null; observacoes: string | null; exercicios: Exercicio[] }
export type ItemBiblioteca = ComArquivo & {
  id: string; tipo: 'receita' | 'material'; titulo: string; texto: string | null; link: string | null
  profissional_id: string | null; paciente_id: string | null; paciente_nome: string | null; created_at: string
}
export type MembroEquipe = {
  id: string | null; profissional_id: string | null; nome: string | null; tipo: TipoProfissional | null; email: string | null
  titular: boolean; autorizado: boolean; nao_lidas: number
}
export type Mensagem = { id: number; autor: 'prof' | 'paciente'; texto: string; created_at: string }
export type Atividade = {
  data: string; passos: number | null; calorias: number | null; sono_min: number | null
  fc_media: number | null; fc_repouso: number | null; origem: 'relogio' | 'manual'
}
export type Assinatura = {
  plano: 'cliente' | 'profissional'; nome: string; valor: number; limite: number | null
  status: 'teste' | 'ativa' | 'cancelada'; valida_ate: string; em_dia: boolean; cobranca_ativa: boolean
}
// FLAVIO - 30/12/26 - fim
