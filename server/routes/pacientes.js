// /api/pacientes — cadastro (só o nutricionista) e dados do paciente
// (hábitos, resumo do mês, observações, consultas: nutricionista e o próprio paciente)
const { Router } = require('express')
const { one, many, query } = require('../db')
const { v, erro, hoje, mesParam, somarDias, exigirProfissional, acessoPaciente, exigirProfDoPaciente } = require('../util')
// FLAVIO - 30/12/26 - início
const { MODULOS, exigirGestor, exigirTitular } = require('../util')
const { exigirVaga } = require('../assinatura')
// FLAVIO - 30/12/26 - fim

const r = Router()

/* ================= cadastro (nutricionista) ================= */

function dadosPaciente(b) {
  return {
    nome: v.texto(b.nome, 'nome', { obrigatorio: true, min: 2, max: 120 }),
    email: v.email(b.email),
    telefone: v.texto(b.telefone, 'telefone', { max: 40 }),
    data_nascimento: v.data(b.data_nascimento, 'data de nascimento'),
    altura_cm: v.numero(b.altura_cm, 'altura', { min: 30, max: 260 }),
    peso_inicial: v.numero(b.peso_inicial, 'peso inicial', { min: 1, max: 500 }),
    objetivo: v.texto(b.objetivo, 'objetivo', { max: 300 }),
    observacoes: v.texto(b.observacoes, 'anotações', { max: 4000 }),
  }
}

r.get('/', async (req, res) => {
  await exigirProfissional(req)
  const soAtivos = req.query.ativos === '1'
  // FLAVIO - 30/12/26 - início: inclui os clientes atendidos em conjunto (sem as anotações do principal)
  const lista = await many(
    `select p.*, a.titular, pr.nome as titular_nome from acesso_prof a
       join pacientes p on p.id = a.paciente_id join profissionais pr on pr.id = p.profissional_id
      where a.profissional_id = $1 ${soAtivos ? 'and p.ativo' : ''} order by p.nome`,
    [req.user.id],
  )
  for (const p of lista) if (!p.titular) p.observacoes = null
  res.json(lista)
  // FLAVIO - 30/12/26 - fim
})

/** Adesão aos hábitos no mês atual, por paciente ativo: { [id]: % | null } */
r.get('/adesao', async (req, res) => {
  await exigirProfissional(req)
  const hj = hoje()
  const ini = hj.slice(0, 8) + '01'
  const linhas = await many(
    `with dias as (select generate_series($2::date, $3::date, interval '1 day')::date as d)
     select h.paciente_id,
            count(*) filter (where r.status = 'ok')::int as ok,
            count(*)::int as total
       -- FLAVIO - 30/12/26: clientes próprios e em conjunto
       from acesso_prof a join pacientes p on p.id = a.paciente_id
       join habitos h on h.paciente_id = p.id
       join dias on dias.d >= h.inicio and (h.fim is null or dias.d <= h.fim)
       left join registros_habito r on r.habito_id = h.id and r.data = dias.d
      where a.profissional_id = $1 and p.ativo
      group by h.paciente_id`,
    [req.user.id, ini, hj],
  )
  const out = {}
  for (const l of linhas) out[l.paciente_id] = l.total ? Math.round((l.ok / l.total) * 100) : null
  res.json(out)
})

r.post('/', async (req, res) => {
  await exigirProfissional(req)
  // FLAVIO - 30/12/26 - início
  await exigirVaga(req.user.id)
  // FLAVIO - 30/12/26 - fim
  const d = dadosPaciente(req.body)
  const p = await one(
    `insert into pacientes (profissional_id, nome, email, telefone, data_nascimento, altura_cm, peso_inicial, objetivo, observacoes)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`,
    [req.user.id, d.nome, d.email, d.telefone, d.data_nascimento, d.altura_cm, d.peso_inicial, d.objetivo, d.observacoes],
  )
  res.status(201).json(p)
})

r.get('/:id', async (req, res) => {
  // FLAVIO - 30/12/26 - início
  const a = await acessoPaciente(req, req.params.id)
  res.json({ ...exigirGestor(a), titular: a.titular })
  // FLAVIO - 30/12/26 - fim
})

r.put('/:id', async (req, res) => {
  // FLAVIO - 30/12/26 - início
  const atual = exigirTitular(await acessoPaciente(req, req.params.id))
  const d = dadosPaciente(req.body)
  // quem usa sozinho fica sempre ligado ao próprio e-mail de login
  if (!atual.profissional_id) d.email = atual.email
  // FLAVIO - 30/12/26 - fim
  // se o e-mail mudou, desfaz o vínculo antigo (o novo e-mail será vinculado no próximo login)
  const desvincular = (atual.email || null) !== d.email
  const p = await one(
    `update pacientes set nome = $2, email = $3, telefone = $4, data_nascimento = $5, altura_cm = $6,
            peso_inicial = $7, objetivo = $8, observacoes = $9 ${desvincular ? ', user_id = null' : ''}
      where id = $1 returning *`,
    [atual.id, d.nome, d.email, d.telefone, d.data_nascimento, d.altura_cm, d.peso_inicial, d.objetivo, d.observacoes],
  )
  // FLAVIO - 30/12/26 - início: outra pessoa passa a ser o cliente, então as autorizações voltam a pedir confirmação
  if (desvincular) await query('update equipe set autorizado = false where paciente_id = $1', [atual.id])
  // FLAVIO - 30/12/26 - fim
  res.json(p)
})

/** Arquivar / reativar */
r.patch('/:id', async (req, res) => {
  const atual = await exigirProfDoPaciente(req, req.params.id)
  // FLAVIO - 30/12/26 - início
  // áreas que o cliente vê: { modulos_ocultos: ['chat', …] }
  if (Array.isArray(req.body.modulos_ocultos)) {
    const ocultos = MODULOS.filter((m) => req.body.modulos_ocultos.includes(m))
    return res.json(await one('update pacientes set modulos_ocultos = $2 where id = $1 returning *', [atual.id, ocultos]))
  }
  if (req.body.ativo === true && !atual.ativo) await exigirVaga(req.user.id)
  // FLAVIO - 30/12/26 - fim
  if (typeof req.body.ativo !== 'boolean') throw erro(400, 'Envie { ativo: true|false }.')
  res.json(await one('update pacientes set ativo = $2 where id = $1 returning *', [atual.id, req.body.ativo]))
})

r.delete('/:id', async (req, res) => {
  // FLAVIO - 30/12/26 - início
  const atual = exigirTitular(await acessoPaciente(req, req.params.id))
  // FLAVIO - 30/12/26 - fim
  await query('delete from pacientes where id = $1', [atual.id])
  res.status(204).end()
})

/* ================= hábitos do mês ================= */

r.get('/:id/habitos', async (req, res) => {
  const { paciente } = await acessoPaciente(req, req.params.id)
  const { inicio, fim } = mesParam(req.query.mes)
  const habitos = await many(
    `select * from habitos where paciente_id = $1 and inicio <= $3 and (fim is null or fim >= $2)
      order by ordem, created_at`,
    [paciente.id, inicio, fim],
  )
  const registros = habitos.length
    ? await many(
      `select habito_id, data, status from registros_habito
        where habito_id = any($1::uuid[]) and data between $2 and $3`,
      [habitos.map((h) => h.id), inicio, fim],
    )
    : []
  res.json({ habitos, registros })
})

r.post('/:id/habitos', async (req, res) => {
  // o nutricionista e o próprio paciente podem criar hábitos
  const { paciente, papel } = await acessoPaciente(req, req.params.id)
  const b = req.body
  const { ordem, total } = await one(
    'select coalesce(max(ordem) + 1, 0)::int as ordem, count(*)::int as total from habitos where paciente_id = $1', [paciente.id])
  if (total >= 50) throw erro(400, 'Limite de 50 hábitos atingido. Encerre ou exclua algum antes.')
  const h = await one(
    `insert into habitos (paciente_id, nome, meta, cor, inicio, ordem, criado_pelo_paciente)
     values ($1, $2, $3, $4, $5, $6, $7) returning *`,
    [paciente.id, v.texto(b.nome, 'hábito', { obrigatorio: true, max: 80 }), v.texto(b.meta, 'meta', { max: 80 }),
      v.cor(b.cor), v.data(b.inicio, 'início') || hoje(), ordem, papel === 'paciente'],
  )
  res.status(201).json(h)
})

// FLAVIO - 30/12/26 - início
/** Um profissional vê as consultas do outro, mas não as anotações delas. */
function esconderNotas(req, papel, consultas) {
  if (papel === 'prof') for (const c of consultas) if (c.profissional_id !== req.user.id) c.notas = null
  return consultas
}
// FLAVIO - 30/12/26 - fim

/* ================= resumo do mês ================= */

r.get('/:id/resumo', async (req, res) => {
  // FLAVIO - 30/12/26 - início: o profissional convidado, como o paciente, só vê a avaliação já compartilhada
  const { papel, titular, paciente } = await acessoPaciente(req, req.params.id)
  const soCompartilhado = papel === 'paciente' || !titular
  // FLAVIO - 30/12/26 - fim
  const { inicio, fim } = mesParam(req.query.mes)
  const anterior = new Date(inicio + 'T00:00:00Z'); anterior.setUTCMonth(anterior.getUTCMonth() - 1)

  let resumo = await one('select * from resumos_mensais where paciente_id = $1 and mes = $2', [paciente.id, inicio])
  // o paciente só vê o resumo do profissional depois de compartilhado
  if (soCompartilhado && resumo && !resumo.compartilhado) resumo = null

  const ant = await one(
    `select peso from resumos_mensais where paciente_id = $1 and mes = $2 ${soCompartilhado ? 'and compartilhado' : ''}`,
    [paciente.id, anterior.toISOString().slice(0, 10)],
  )
  const obs = await one('select texto from observacoes_mes where paciente_id = $1 and mes = $2', [paciente.id, inicio])
  const consultas = await many(
    `select * from compromissos where paciente_id = $1
        and inicio >= ($2::date::timestamp at time zone $4)
        and inicio <  (($3::date + 1)::timestamp at time zone $4)
      order by inicio`,
    [paciente.id, inicio, fim, process.env.APP_TIMEZONE || 'America/Sao_Paulo'],
  )
  esconderNotas(req, papel, consultas) // FLAVIO - 30/12/26 
  res.json({ resumo, peso_anterior: ant?.peso ?? null, observacoes: obs?.texto ?? '', consultas })
})

r.put('/:id/resumo', async (req, res) => {
  // FLAVIO - 30/12/26 - início
  const paciente = exigirTitular(await acessoPaciente(req, req.params.id))
  // FLAVIO - 30/12/26 - fim
  const { inicio } = mesParam(req.query.mes)
  const b = req.body
  const t = (campo, nome) => v.texto(b[campo], nome, { max: 20000 })
  const resumo = await one(
    `insert into resumos_mensais (paciente_id, mes, peso, cintura_cm, quadril_cm, gordura_pct,
            pontos_positivos, a_melhorar, resumo, metas_proximo_mes, compartilhado, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
     on conflict (paciente_id, mes) do update set
       peso = excluded.peso, cintura_cm = excluded.cintura_cm, quadril_cm = excluded.quadril_cm,
       gordura_pct = excluded.gordura_pct, pontos_positivos = excluded.pontos_positivos,
       a_melhorar = excluded.a_melhorar, resumo = excluded.resumo, metas_proximo_mes = excluded.metas_proximo_mes,
       compartilhado = excluded.compartilhado, updated_at = now()
     returning *`,
    [paciente.id, inicio,
      v.numero(b.peso, 'peso', { min: 1, max: 500 }), v.numero(b.cintura_cm, 'cintura', { min: 10, max: 300 }),
      v.numero(b.quadril_cm, 'quadril', { min: 10, max: 300 }), v.numero(b.gordura_pct, '% gordura', { min: 1, max: 80 }),
      t('pontos_positivos', 'pontos positivos'), t('a_melhorar', 'a melhorar'), t('resumo', 'resumo'),
      t('metas_proximo_mes', 'metas'), b.compartilhado === true],
  )
  res.json(resumo)
})

/* ================= observações do paciente ================= */

r.get('/:id/observacoes', async (req, res) => {
  const { paciente } = await acessoPaciente(req, req.params.id)
  const { inicio } = mesParam(req.query.mes)
  const o = await one('select texto, updated_at from observacoes_mes where paciente_id = $1 and mes = $2', [paciente.id, inicio])
  res.json({ texto: o?.texto ?? '', updated_at: o?.updated_at ?? null })
})

r.put('/:id/observacoes', async (req, res) => {
  const { paciente } = await acessoPaciente(req, req.params.id)
  const { inicio } = mesParam(req.query.mes)
  const texto = typeof req.body.texto === 'string' ? req.body.texto.slice(0, 4000) : ''
  const o = await one(
    `insert into observacoes_mes (paciente_id, mes, texto, updated_at) values ($1, $2, $3, now())
     on conflict (paciente_id, mes) do update set texto = excluded.texto, updated_at = now()
     returning texto, updated_at`,
    [paciente.id, inicio, texto],
  )
  res.json(o)
})

/* ================= diário (observação de cada dia) ================= */

const HUMORES = ['otimo', 'bom', 'regular', 'dificil']

/** Todas as observações diárias do mês: [{ data, humor, texto, updated_at }] */
r.get('/:id/diario', async (req, res) => {
  const { paciente } = await acessoPaciente(req, req.params.id)
  const { inicio, fim } = mesParam(req.query.mes)
  res.json(await many(
    `select data, humor, texto, updated_at from observacoes_dia
      where paciente_id = $1 and data between $2 and $3 order by data`,
    [paciente.id, inicio, fim],
  ))
})

/** Grava (ou apaga, se vier vazio) a observação de um dia: { humor, texto } */
r.put('/:id/diario/:data', async (req, res) => {
  const { paciente, papel } = await acessoPaciente(req, req.params.id)
  if (papel !== 'paciente') throw erro(403, 'O diário é escrito pelo próprio paciente.')
  const data = v.data(req.params.data, 'data', { obrigatorio: true })
  if (data > somarDias(hoje(), 1)) throw erro(400, 'Não é possível escrever sobre dias futuros.')
  const humor = v.opcao(req.body.humor, 'humor', HUMORES, null)
  const texto = typeof req.body.texto === 'string' ? req.body.texto.trim() : ''
  if (texto.length > 2000) throw erro(400, 'A observação do dia passou de 2000 caracteres.')

  if (!humor && !texto) {
    await query('delete from observacoes_dia where paciente_id = $1 and data = $2', [paciente.id, data])
    return res.json({ data, humor: null, texto: '', updated_at: null })
  }
  res.json(await one(
    `insert into observacoes_dia (paciente_id, data, humor, texto, updated_at) values ($1, $2, $3, $4, now())
     on conflict (paciente_id, data) do update set humor = excluded.humor, texto = excluded.texto, updated_at = now()
     returning data, humor, texto, updated_at`,
    [paciente.id, data, humor, texto],
  ))
})

/* ================= consultas do paciente ================= */

r.get('/:id/compromissos', async (req, res) => {
  const { paciente, papel } = await acessoPaciente(req, req.params.id) // FLAVIO - 30/12/26 
  const futuros = req.query.futuros === '1'
  const limite = Math.min(Number(req.query.limite) || 200, 500)
  // FLAVIO - 30/12/26 - início
  res.json(esconderNotas(req, papel, await many(
  // FLAVIO - 30/12/26 - fim
    `select * from compromissos where paciente_id = $1
       ${futuros ? "and inicio >= now() and status <> 'cancelado'" : ''}
      order by inicio ${futuros ? 'asc' : 'desc'} limit $2`,
    [paciente.id, limite],
  )))
})

module.exports = r
