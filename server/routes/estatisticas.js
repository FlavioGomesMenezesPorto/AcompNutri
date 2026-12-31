// FLAVIO - 30/12/26 - início: /api/estatisticas — uso do app pelos clientes do profissional (arquivo novo)
const { Router } = require('express')
const { many } = require('../db')
const { exigirProfissional, hoje, somarDias } = require('../util')

const r = Router()
const TZ = process.env.APP_TIMEZONE || 'America/Sao_Paulo'

// um dia "com uso" = o cliente registrou algo sobre aquele dia ou mandou mensagem
const USO = `
  select h.paciente_id, g.data from registros_habito g join habitos h on h.id = g.habito_id
  union select paciente_id, data from observacoes_dia
  union select paciente_id, data from medidas where enviado_por = 'paciente'
  union select paciente_id, data from exames where enviado_por = 'paciente'
  union select paciente_id, data from atividades
  union select paciente_id, (created_at at time zone '${TZ.replace(/[^A-Za-z_/+-]/g, '')}')::date from mensagens where autor = 'paciente'`

r.get('/', async (req, res) => {
  await exigirProfissional(req)
  const ate = hoje(), de = somarDias(ate, -29)
  const clientes = await many(
    `with uso as (${USO})
     select p.id, p.nome, p.user_id is not null as no_app, u.ultimo_acesso, max(uso.data) as ultimo_registro,
            count(uso.data) filter (where uso.data between $2 and $3)::int as dias_com_uso
       from acesso_prof ac join pacientes p on p.id = ac.paciente_id left join usuarios u on u.id = p.user_id left join uso on uso.paciente_id = p.id
      where ac.profissional_id = $1 and p.ativo
      group by p.id, u.ultimo_acesso order by dias_com_uso desc, p.nome`, [req.user.id, de, ate])
  const porDia = await many(
    `with uso as (${USO})
     select d::date as data, count(p.id)::int as clientes
       from generate_series($2::date, $3::date, interval '1 day') d
       left join uso on uso.data = d::date
       left join pacientes p on p.id = uso.paciente_id and p.ativo
            and exists (select 1 from acesso_prof ac where ac.paciente_id = p.id and ac.profissional_id = $1)
      group by d order by d`, [req.user.id, de, ate])
  res.json({ clientes, por_dia: porDia })
})

module.exports = r
// FLAVIO - 30/12/26 - fim
