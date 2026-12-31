// FLAVIO - 30/12/26 - início: /api/pacientes/:id/equipe — profissionais que cuidam juntos do mesmo cliente (arquivo novo)
// O profissional principal (ou o próprio cliente) convida por e-mail. O convidado só vê o cliente
// depois que o CLIENTE autoriza no app; o cliente pode remover quem quiser, a qualquer momento.
const { Router } = require('express')
const { one, many, query } = require('../db')
const { v, erro, acessoPaciente } = require('../util')

const r = Router()

async function acessoEquipe(req) {
  const a = await acessoPaciente(req, req.params.id)
  if (!a.paciente.profissional_id) throw erro(400, 'Disponível para quem tem um profissional.')
  return a
}

/** Principal primeiro, depois os convidados. nao_lidas = mensagens daquele profissional que o cliente não leu. */
r.get('/:id/equipe', async (req, res) => {
  const { paciente, papel } = await acessoEquipe(req)
  const lista = await many(
    `select null::uuid as id, pr.id as profissional_id, pr.nome, pr.tipo, null as email, true as titular, true as autorizado, 0 as ordem
       from profissionais pr where pr.id = $1
     union all
     select e.id, e.profissional_id, pr.nome, pr.tipo, e.email, false, e.autorizado, 1
       from equipe e left join profissionais pr on pr.id = e.profissional_id where e.paciente_id = $2
     order by ordem, email`, [paciente.profissional_id, paciente.id])
  const naoLidas = papel === 'paciente'
    ? await many(`select profissional_id, count(*)::int as n from mensagens where paciente_id = $1 and autor = 'prof' and not lida group by 1`, [paciente.id])
    : []
  res.json(lista.map(({ ordem, ...x }) => ({ ...x, nao_lidas: naoLidas.find((n) => n.profissional_id === x.profissional_id)?.n ?? 0 })))
})

r.post('/:id/equipe', async (req, res) => {
  const { paciente, papel, titular } = await acessoEquipe(req)
  if (papel === 'prof' && !titular) throw erro(403, 'Apenas o profissional principal ou o cliente pode convidar.')
  const email = v.email(req.body.email)
  if (!email) throw erro(400, 'Informe o e-mail Google do profissional.')
  const principal = await one('select email from usuarios where id = $1', [paciente.profissional_id])
  if (email === paciente.email || email === principal.email.toLowerCase()) throw erro(400, 'Informe o e-mail de outro profissional.')
  const { n } = await one('select count(*)::int as n from equipe where paciente_id = $1', [paciente.id])
  if (n >= 5) throw erro(400, 'Limite de 5 convidados por cliente.')
  const e = await one(
    `insert into equipe (paciente_id, email, profissional_id, autorizado)
     values ($1, $2, (select pr.id from profissionais pr join usuarios u on u.id = pr.id where lower(u.email) = $2 limit 1), $3)
     on conflict (paciente_id, email) do nothing returning id, email, autorizado`,
    [paciente.id, email, papel === 'paciente'])
  if (!e) throw erro(409, 'Este profissional já foi convidado.')
  res.status(201).json(e)
})

/** Só o cliente autoriza: são os dados de saúde dele. */
r.patch('/:id/equipe/:item', async (req, res) => {
  const { paciente, papel } = await acessoEquipe(req)
  if (papel !== 'paciente') throw erro(403, 'Só o próprio cliente pode autorizar.')
  const e = await one('update equipe set autorizado = true where id = $1 and paciente_id = $2 returning id, email, autorizado',
    [v.uuid(req.params.item, 'convite'), paciente.id])
  if (!e) throw erro(404, 'Convite não encontrado.')
  res.json(e)
})

/** O cliente e o principal removem qualquer convidado; o convidado pode sair. */
r.delete('/:id/equipe/:item', async (req, res) => {
  const { paciente, papel, titular } = await acessoEquipe(req)
  const { rowCount } = await query(
    'delete from equipe where id = $1 and paciente_id = $2 and ($3 or profissional_id = $4)',
    [v.uuid(req.params.item, 'convite'), paciente.id, papel === 'paciente' || titular === true, req.user.id])
  if (!rowCount) throw erro(404, 'Convite não encontrado.')
  res.status(204).end()
})

module.exports = r
// FLAVIO - 30/12/26 - fim
