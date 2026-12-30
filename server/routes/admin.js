// FLAVIO - 30/12/26 - início: /api/admin — números gerais e planos, só para ADMIN_EMAILS (arquivo novo)
// Não expõe nenhum dado de saúde: apenas contas, contagens e assinaturas.
const { Router } = require('express')
const { one, many } = require('../db')
const { v, erro } = require('../util')
const { PLANOS } = require('../assinatura')

const r = Router()

r.get('/', async (req, res) => {
  const n = await one(
    `select (select count(*)::int from usuarios) as usuarios,
            (select count(*)::int from usuarios where ultimo_acesso > now() - interval '7 days') as ativos_7d,
            (select count(*)::int from usuarios where ultimo_acesso > now() - interval '30 days') as ativos_30d,
            (select count(*)::int from profissionais) as profissionais,
            (select count(*)::int from pacientes where ativo and profissional_id is not null) as acompanhados,
            (select count(*)::int from pacientes where ativo and profissional_id is null) as sozinhos,
            (select coalesce(sum(tamanho), 0)::float8 from arquivos) as bytes_arquivos`)
  const pagantes = await many(
    `select plano, count(*)::int as n from assinaturas where status = 'ativa' and valida_ate >= current_date group by plano`)
  const receita = pagantes.reduce((s, p) => s + p.n * PLANOS[p.plano].valor, 0)
  const assinaturas = await many(
    `select a.usuario_id, a.plano, a.status, a.valida_ate, u.nome, u.email, u.ultimo_acesso
       from assinaturas a join usuarios u on u.id = a.usuario_id order by a.valida_ate, u.email limit 500`)
  res.json({ ...n, receita_mensal: receita, assinaturas })
})

/** Confirma um pagamento ou cancela: { status, valida_ate } */
r.put('/assinaturas/:id', async (req, res) => {
  const a = await one(
    `update assinaturas set status = $2, valida_ate = $3, updated_at = now() where usuario_id = $1
     returning usuario_id, plano, status, valida_ate`,
    [v.uuid(req.params.id, 'usuário'), v.opcao(req.body.status, 'situação', ['teste', 'ativa', 'cancelada'], 'ativa'),
      v.data(req.body.valida_ate, 'validade', { obrigatorio: true })])
  if (!a) throw erro(404, 'Assinatura não encontrada.')
  res.json(a)
})

module.exports = r
// FLAVIO - 30/12/26 - fim
