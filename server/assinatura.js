// FLAVIO - 30/12/26 - início: planos e assinaturas (arquivo novo)
// Enquanto COBRANCA_ATIVA não for "true", nada é bloqueado: os planos só aparecem na tela.
// O app ainda não recebe pagamentos; quem confirma é o administrador (ADMIN_EMAILS), em /admin.
const { one } = require('./db')
const { erro, hoje, somarDias } = require('./util')

const PLANOS = {
  cliente: { nome: 'Cliente', valor: Number(process.env.PRECO_CLIENTE || 10), limite: null },
  profissional: {
    nome: 'Profissional',
    valor: Number(process.env.PRECO_PROFISSIONAL || 300),
    limite: Number(process.env.LIMITE_CLIENTES || 50),
  },
}
const DIAS_TESTE = Number(process.env.DIAS_TESTE || 30)
const cobrancaAtiva = () => process.env.COBRANCA_ATIVA === 'true'

const ADMINS = (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
const ehAdmin = (user) => ADMINS.includes(user.email)
function exigirAdmin(req, res, next) {
  if (!ehAdmin(req.user)) throw erro(404, 'Rota não encontrada')
  next()
}

/** Plano que a pessoa precisa ter. Quem é acompanhado por um profissional não paga: null. */
async function planoDe(userId) {
  if (await one('select 1 from profissionais where id = $1', [userId])) return 'profissional'
  const p = await one(
    `select bool_or(profissional_id is not null) as acompanhado, bool_or(profissional_id is null) as sozinho
       from pacientes where user_id = $1 and ativo`, [userId])
  return !p.acompanhado && p.sozinho ? 'cliente' : null
}

/** Assinatura atual (cria o período de teste na primeira vez). null = não precisa de plano. */
async function assinaturaDe(userId) {
  const plano = await planoDe(userId)
  if (!plano) return null
  const a = await one(
    `insert into assinaturas (usuario_id, plano, valida_ate) values ($1, $2, $3)
     on conflict (usuario_id) do update set plano = excluded.plano
     returning *`,
    [userId, plano, somarDias(hoje(), DIAS_TESTE)],
  )
  const p = PLANOS[plano]
  return {
    plano, nome: p.nome, valor: p.valor, limite: p.limite, status: a.status, valida_ate: a.valida_ate,
    em_dia: a.status !== 'cancelada' && a.valida_ate >= hoje(), cobranca_ativa: cobrancaAtiva(),
  }
}

/** Com a cobrança ligada, quem está vencido continua lendo e apagando, mas não grava nada novo. */
async function exigirAssinatura(req, res, next) {
  if (!cobrancaAtiva() || req.method === 'GET' || req.method === 'DELETE') return next()
  const a = await assinaturaDe(req.user.id)
  if (a && !a.em_dia) throw erro(402, 'Seu plano venceu. Renove para continuar registrando.')
  next()
}

/** Limite de clientes ativos do plano profissional. */
async function exigirVaga(userId) {
  if (!cobrancaAtiva()) return
  const { n } = await one('select count(*)::int as n from pacientes where profissional_id = $1 and ativo', [userId])
  if (n >= PLANOS.profissional.limite) throw erro(402, `Seu plano permite até ${PLANOS.profissional.limite} clientes ativos. Arquive algum para continuar.`)
}

module.exports = { PLANOS, assinaturaDe, exigirAssinatura, exigirVaga, ehAdmin, exigirAdmin }
// FLAVIO - 30/12/26 - fim
