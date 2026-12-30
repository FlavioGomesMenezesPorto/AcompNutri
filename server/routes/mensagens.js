// FLAVIO - 30/12/26 - início: /api/mensagens — conversas do profissional e contador de não lidas (arquivo novo)
const { Router } = require('express')
const { one, many } = require('../db')
const { exigirProfissional } = require('../util')

const r = Router()

/** Clientes ativos com a última mensagem e quantas faltam ler */
r.get('/', async (req, res) => {
  await exigirProfissional(req)
  res.json(await many(
    `select p.id, p.nome, u.texto as ultima, u.autor as ultima_autor, u.created_at as ultima_em,
            (select count(*)::int from mensagens m where m.paciente_id = p.id and m.autor = 'paciente' and not m.lida) as nao_lidas
       from pacientes p
       left join lateral (select texto, autor, created_at from mensagens m where m.paciente_id = p.id order by m.id desc limit 1) u on true
      where p.profissional_id = $1 and p.ativo
      order by u.created_at desc nulls last, p.nome`, [req.user.id]))
})

r.get('/nao-lidas', async (req, res) => {
  res.json(await one(
    `select count(*)::int as total from mensagens m join pacientes p on p.id = m.paciente_id
      where not m.lida and p.ativo and (
        (p.profissional_id = $1 and m.autor = 'paciente')
        or (p.user_id = $1 and m.autor = 'prof' and not ('chat' = any(p.modulos_ocultos))))`, [req.user.id]))
})

module.exports = r
// FLAVIO - 30/12/26 - fim
