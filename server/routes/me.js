// /api/me — quem sou eu, qual o meu papel, e cadastro do profissional
const { Router } = require('express')
const { one, many, query } = require('../db')
const { v, erro } = require('../util')
// FLAVIO - 30/12/26 - início
const { assinaturaDe, ehAdmin } = require('../assinatura')
// FLAVIO - 30/12/26 - fim

const r = Router()

r.get('/', async (req, res) => {
  // liga esta conta Google aos cadastros de paciente feitos com o mesmo e-mail
  await query('update pacientes set user_id = $1 where user_id is null and email = $2', [req.user.id, req.user.email])

  // FLAVIO - 30/12/26 - início: liga os convites de atendimento em conjunto feitos para este e-mail
  await query(
    `update equipe set profissional_id = $1 where profissional_id is null and email = $2
        and exists (select 1 from profissionais where id = $1)`, [req.user.id, req.user.email])
  // FLAVIO - 30/12/26 - fim

  const profissional = await one('select * from profissionais where id = $1', [req.user.id])
  const pacientes = await many(
    // FLAVIO - 30/12/26 - início: aceita cliente sem profissional e informa o tipo do profissional
    `select p.*, case when pr.id is null then null
              else json_build_object('nome', pr.nome, 'crn', pr.crn, 'tipo', pr.tipo) end as profissional,
            (select count(*)::int from equipe e where e.paciente_id = p.id and not e.autorizado) as convites
       from pacientes p left join profissionais pr on pr.id = p.profissional_id
    -- FLAVIO - 30/12/26 - fim
      where p.user_id = $1 and p.ativo
      order by p.created_at`,
    [req.user.id],
  )
  const papel = profissional ? 'profissional' : pacientes.length ? 'paciente' : 'novo'
  // FLAVIO - 30/12/26 - início
  // as anotações do profissional são privadas ("só você vê"): não vão para o paciente
  for (const p of pacientes) if (p.profissional_id) p.observacoes = null
  res.json({
    usuario: req.user, papel, profissional, pacientes,
    assinatura: await assinaturaDe(req.user.id), admin: ehAdmin(req.user),
  })
  // FLAVIO - 30/12/26 - fim
})

function dadosProf(body) {
  return {
    nome: v.texto(body.nome, 'nome', { obrigatorio: true, min: 2, max: 120 }),
    // FLAVIO - 30/12/26 - início
    crn: v.texto(body.crn, 'registro profissional', { max: 40 }),
    tipo: v.opcao(body.tipo, 'tipo', ['nutricionista', 'personal', 'medico'], null),
    // FLAVIO - 30/12/26 - fim
    telefone: v.texto(body.telefone, 'telefone', { max: 40 }),
  }
}

r.post('/profissional', async (req, res) => {
  const d = dadosProf(req.body)
  const existe = await one('select 1 from profissionais where id = $1', [req.user.id])
  if (existe) throw erro(409, 'Você já tem um consultório cadastrado.')
  const p = await one(
    // FLAVIO - 30/12/26 - início
    `insert into profissionais (id, nome, crn, telefone, email, avatar_url, tipo)
     values ($1, $2, $3, $4, $5, $6, coalesce($7, 'nutricionista')) returning *`,
    [req.user.id, d.nome, d.crn, d.telefone, req.user.email, req.user.avatar_url, d.tipo],
    // FLAVIO - 30/12/26 - fim
  )
  res.status(201).json(p)
})

r.put('/profissional', async (req, res) => {
  const d = dadosProf(req.body)
  const p = await one(
    // FLAVIO - 30/12/26 - início
    `update profissionais set nome = $2, crn = $3, telefone = $4, tipo = coalesce($5, tipo) where id = $1 returning *`,
    [req.user.id, d.nome, d.crn, d.telefone, d.tipo],
    // FLAVIO - 30/12/26 - fim
  )
  if (!p) throw erro(404, 'Consultório não encontrado.')
  res.json(p)
})

// FLAVIO - 30/12/26 - início
/** Cliente que vai usar o app sozinho, sem profissional */
r.post('/autonomo', async (req, res) => {
  const nome = v.texto(req.body.nome, 'nome', { obrigatorio: true, min: 2, max: 120 })
  const p = await one(
    `insert into pacientes (user_id, nome, email)
     select $1::uuid, $2::text, $3::text
      where not exists (select 1 from pacientes where user_id = $1 and profissional_id is null)
     returning *`,
    [req.user.id, nome, req.user.email],
  )
  if (!p) throw erro(409, 'Você já tem um cadastro.')
  res.status(201).json(p)
})

module.exports = r
// FLAVIO - 30/12/26 - fim
