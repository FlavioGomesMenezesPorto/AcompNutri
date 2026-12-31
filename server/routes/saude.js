// FLAVIO - 30/12/26 - início: rotas novas de cada paciente (arquivo novo)
// /api/pacientes/:id/… medidas (bioimpedância), refeicoes (dieta), treinos, exames, atividade (smartwatch), mensagens
const { Router } = require('express')
const { one, many, query } = require('../db')
const { v, erro, hoje, somarDias, acessoPaciente, acessoModulo, exigirGestor } = require('../util')
const { lerCorpo, guardar, conferir, apagar, donoPaciente } = require('../arquivos')

const r = Router()

function dataPassada(x, campo) {
  const d = v.data(x, campo) || hoje()
  if (d > somarDias(hoje(), 1)) throw erro(400, `"${campo}" não pode ser no futuro.`)
  return d
}
const inteiro = (x, campo, opcoes) => { const n = v.numero(x, campo, opcoes); return n === null ? null : Math.round(n) }

/** Apaga um registro (e o arquivo dele). O paciente só apaga o que ele mesmo enviou. */
async function excluirComArquivo(tabela, req, modulo) {
  const { papel, paciente } = await acessoModulo(req, req.params.id, modulo)
  const x = await one(`select id, arquivo_id, enviado_por from ${tabela} where id = $1 and paciente_id = $2`, [v.uuid(req.params.item), paciente.id])
  if (!x) throw erro(404, 'Registro não encontrado.')
  if (papel === 'paciente' && x.enviado_por !== 'paciente') throw erro(403, 'Este registro foi feito pelo profissional.')
  await query(`delete from ${tabela} where id = $1`, [x.id])
  await apagar(x.arquivo_id)
}

/* ================= envio de foto/PDF (corpo = o próprio arquivo) ================= */

const acessoAntes = async (req, res, next) => { req.acesso = await acessoPaciente(req, req.params.id); next() }
r.post('/:id/arquivos', acessoAntes, lerCorpo, async (req, res) => {
  res.status(201).json(await guardar(req, donoPaciente(req.acesso.paciente.id)))
})

/* ================= bioimpedância ================= */

r.get('/:id/medidas', async (req, res) => {
  const { paciente } = await acessoModulo(req, req.params.id, 'bioimpedancia')
  res.json(await many(
    `select m.*, a.tipo as arquivo_tipo, a.nome as arquivo_nome from medidas m left join arquivos a on a.id = m.arquivo_id
      where m.paciente_id = $1 order by m.data desc, m.created_at desc limit 300`, [paciente.id]))
})

r.post('/:id/medidas', async (req, res) => {
  const { papel, paciente } = await acessoModulo(req, req.params.id, 'bioimpedancia')
  const b = req.body
  const valores = [
    v.numero(b.peso, 'peso', { min: 1, max: 500 }), v.numero(b.gordura_pct, '% de gordura', { min: 1, max: 80 }),
    v.numero(b.massa_muscular_kg, 'massa muscular', { min: 1, max: 300 }), v.numero(b.agua_pct, '% de água', { min: 1, max: 90 }),
    v.numero(b.gordura_visceral, 'gordura visceral', { min: 0, max: 60 }), inteiro(b.tmb_kcal, 'metabolismo basal', { min: 300, max: 10000 }),
    v.numero(b.cintura_cm, 'cintura', { min: 10, max: 300 }), v.numero(b.quadril_cm, 'quadril', { min: 10, max: 300 }),
  ]
  const arquivo = await conferir(b.arquivo_id, donoPaciente(paciente.id))
  if (!arquivo && valores.every((x) => x === null)) throw erro(400, 'Preencha pelo menos uma medida ou envie a foto.')
  res.status(201).json(await one(
    `insert into medidas (paciente_id, data, enviado_por, observacao, arquivo_id, peso, gordura_pct, massa_muscular_kg,
            agua_pct, gordura_visceral, tmb_kcal, cintura_cm, quadril_cm)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) returning *`,
    [paciente.id, dataPassada(b.data, 'data'), papel, v.texto(b.observacao, 'observação', { max: 1000 }), arquivo, ...valores],
  ))
})

r.delete('/:id/medidas/:item', async (req, res) => {
  await excluirComArquivo('medidas', req, 'bioimpedancia')
  res.status(204).end()
})

/* ================= exames ================= */

r.get('/:id/exames', async (req, res) => {
  const { paciente } = await acessoModulo(req, req.params.id, 'exames')
  res.json(await many(
    `select e.*, a.tipo as arquivo_tipo, a.nome as arquivo_nome from exames e left join arquivos a on a.id = e.arquivo_id
      where e.paciente_id = $1 order by e.data desc, e.created_at desc limit 300`, [paciente.id]))
})

r.post('/:id/exames', async (req, res) => {
  const { papel, paciente } = await acessoModulo(req, req.params.id, 'exames')
  const b = req.body
  const notas = v.texto(b.notas, 'resultado', { max: 4000 })
  const arquivo = await conferir(b.arquivo_id, donoPaciente(paciente.id))
  if (!arquivo && !notas) throw erro(400, 'Envie o arquivo ou escreva o resultado.')
  res.status(201).json(await one(
    `insert into exames (paciente_id, titulo, data, notas, arquivo_id, enviado_por) values ($1, $2, $3, $4, $5, $6) returning *`,
    [paciente.id, v.texto(b.titulo, 'nome do exame', { obrigatorio: true, max: 120 }), dataPassada(b.data, 'data'), notas, arquivo, papel],
  ))
})

r.delete('/:id/exames/:item', async (req, res) => {
  await excluirComArquivo('exames', req, 'exames')
  res.status(204).end()
})

/* ================= dieta (refeições) e treinos: o profissional monta, o paciente lê ================= */

function dadosRefeicao(b) {
  const horario = v.texto(b.horario, 'horário', { max: 5 })
  if (horario && !/^([01]\d|2[0-3]):[0-5]\d$/.test(horario)) throw erro(400, '"horário" inválido.')
  return {
    nome: v.texto(b.nome, 'refeição', { obrigatorio: true, max: 80 }), horario,
    itens: v.texto(b.itens, 'alimentos', { obrigatorio: true, max: 4000 }),
    substituicoes: v.texto(b.substituicoes, 'substituições', { max: 4000 }),
  }
}

function dadosTreino(b) {
  if (!Array.isArray(b.exercicios) || !b.exercicios.length) throw erro(400, 'Adicione pelo menos um exercício.')
  if (b.exercicios.length > 40) throw erro(400, 'Máximo de 40 exercícios por treino.')
  const exercicios = b.exercicios.map((e) => ({
    nome: v.texto(e?.nome, 'exercício', { obrigatorio: true, max: 120 }),
    series: v.texto(e.series, 'séries', { max: 20 }), repeticoes: v.texto(e.repeticoes, 'repetições', { max: 30 }),
    carga: v.texto(e.carga, 'carga', { max: 30 }), descanso: v.texto(e.descanso, 'descanso', { max: 30 }),
    obs: v.texto(e.obs, 'observação', { max: 300 }),
  }))
  return {
    nome: v.texto(b.nome, 'treino', { obrigatorio: true, max: 80 }), dias: v.texto(b.dias, 'dias', { max: 80 }),
    observacoes: v.texto(b.observacoes, 'observações', { max: 2000 }), exercicios: JSON.stringify(exercicios),
  }
}

/** Listar / criar / alterar / excluir. "tabela" e as colunas vêm só daqui, nunca do usuário. */
function rotasDoPlano({ tabela, modulo, ler, ordem, maximo }) {
  r.get(`/:id/${tabela}`, async (req, res) => {
    const { paciente } = await acessoModulo(req, req.params.id, modulo)
    res.json(await many(`select * from ${tabela} where paciente_id = $1 order by ${ordem}`, [paciente.id]))
  })
  r.post(`/:id/${tabela}`, async (req, res) => {
    const paciente = exigirGestor(await acessoModulo(req, req.params.id, modulo))
    const d = ler(req.body), cols = Object.keys(d)
    const { n } = await one(`select count(*)::int as n from ${tabela} where paciente_id = $1`, [paciente.id])
    if (n >= maximo) throw erro(400, `Limite de ${maximo} itens atingido.`)
    res.status(201).json(await one(
      `insert into ${tabela} (paciente_id, ${cols.join(', ')}) values ($1, ${cols.map((_, i) => `$${i + 2}`).join(', ')}) returning *`,
      [paciente.id, ...Object.values(d)]))
  })
  r.put(`/:id/${tabela}/:item`, async (req, res) => {
    const paciente = exigirGestor(await acessoModulo(req, req.params.id, modulo))
    const d = ler(req.body)
    const x = await one(
      `update ${tabela} set ${Object.keys(d).map((c, i) => `${c} = $${i + 3}`).join(', ')} where id = $1 and paciente_id = $2 returning *`,
      [v.uuid(req.params.item), paciente.id, ...Object.values(d)])
    if (!x) throw erro(404, 'Registro não encontrado.')
    res.json(x)
  })
  r.delete(`/:id/${tabela}/:item`, async (req, res) => {
    const paciente = exigirGestor(await acessoModulo(req, req.params.id, modulo))
    const { rowCount } = await query(`delete from ${tabela} where id = $1 and paciente_id = $2`, [v.uuid(req.params.item), paciente.id])
    if (!rowCount) throw erro(404, 'Registro não encontrado.')
    res.status(204).end()
  })
}
rotasDoPlano({ tabela: 'refeicoes', modulo: 'dieta', ler: dadosRefeicao, ordem: 'horario nulls last, created_at', maximo: 30 })
rotasDoPlano({ tabela: 'treinos', modulo: 'treinos', ler: dadosTreino, ordem: 'created_at', maximo: 30 })

/* ================= atividade (smartwatch ou digitada) ================= */

r.get('/:id/atividade', async (req, res) => {
  const { paciente } = await acessoModulo(req, req.params.id, 'atividade')
  res.json(await many(
    'select * from atividades where paciente_id = $1 and data > $2 order by data desc', [paciente.id, somarDias(hoje(), -30)]))
})

/** Grava até 31 dias: { origem: 'relogio'|'manual', dias: [{ data, passos, calorias, sono_min, fc_media, fc_repouso }] } */
r.put('/:id/atividade', async (req, res) => {
  const { papel, paciente } = await acessoModulo(req, req.params.id, 'atividade')
  if (papel !== 'paciente') throw erro(403, 'A atividade é enviada pelo próprio paciente.')
  const dias = req.body.dias
  if (!Array.isArray(dias) || !dias.length || dias.length > 31) throw erro(400, 'Envie de 1 a 31 dias.')
  const origem = v.opcao(req.body.origem, 'origem', ['relogio', 'manual'], 'manual')
  const linhas = dias.map((d) => [
    dataPassada(d?.data, 'data'), inteiro(d.passos, 'passos', { max: 200000 }), inteiro(d.calorias, 'calorias', { max: 20000 }),
    inteiro(d.sono_min, 'sono', { max: 1440 }), inteiro(d.fc_media, 'batimentos', { min: 20, max: 250 }),
    inteiro(d.fc_repouso, 'batimentos em repouso', { min: 20, max: 250 }),
  ])
  // o que não veio desta vez não apaga o que já estava gravado
  for (const l of linhas) {
    await query(
      `insert into atividades (paciente_id, origem, data, passos, calorias, sono_min, fc_media, fc_repouso)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (paciente_id, data) do update set origem = excluded.origem, updated_at = now(),
         passos = coalesce(excluded.passos, atividades.passos), calorias = coalesce(excluded.calorias, atividades.calorias),
         sono_min = coalesce(excluded.sono_min, atividades.sono_min), fc_media = coalesce(excluded.fc_media, atividades.fc_media),
         fc_repouso = coalesce(excluded.fc_repouso, atividades.fc_repouso)`,
      [paciente.id, origem, ...l])
  }
  res.json({ gravados: linhas.length })
})

/* ================= chat ================= */

async function acessoChat(req) {
  const a = await acessoModulo(req, req.params.id, 'chat')
  if (!a.paciente.profissional_id) throw erro(400, 'O chat precisa de um profissional.')
  // cada profissional tem a própria conversa; o cliente escolhe com ?prof=<id> (padrão: o principal)
  let prof = req.user.id
  if (a.papel === 'paciente') {
    prof = req.query.prof ? v.uuid(req.query.prof, 'profissional') : a.paciente.profissional_id
    if (!await one('select 1 from acesso_prof where paciente_id = $1 and profissional_id = $2', [a.paciente.id, prof])) throw erro(404, 'Profissional não encontrado.')
  }
  return { ...a, prof }
}

/** Últimas 200 mensagens, ou só as novas com ?depois=<id>. Abrir a conversa marca como lida. */
r.get('/:id/mensagens', async (req, res) => {
  const { papel, paciente, prof } = await acessoChat(req)
  const depois = Number.isSafeInteger(Number(req.query.depois)) ? Number(req.query.depois) : 0
  const lista = await many(
    `select id::int as id, autor, texto, created_at from mensagens where paciente_id = $1 and id > $2 and profissional_id = $3 order by mensagens.id desc limit 200`,
    [paciente.id, depois, prof])
  await query('update mensagens set lida = true where paciente_id = $1 and autor <> $2 and profissional_id = $3 and not lida', [paciente.id, papel, prof])
  res.json(lista.reverse())
})

r.post('/:id/mensagens', async (req, res) => {
  const { papel, paciente, prof } = await acessoChat(req)
  res.status(201).json(await one(
    `insert into mensagens (paciente_id, autor, texto, profissional_id) values ($1, $2, $3, $4) returning id::int as id, autor, texto, created_at`,
    [paciente.id, papel, v.texto(req.body.texto, 'mensagem', { obrigatorio: true, max: 2000 }), prof]))
})

module.exports = r
// FLAVIO - 30/12/26 - fim
