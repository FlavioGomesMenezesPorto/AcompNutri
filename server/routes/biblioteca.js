// FLAVIO - 30/12/26 - início: /api/biblioteca — receitas e materiais (arquivo novo)
// Do profissional: para todos os clientes dele ou para um só. De quem usa sozinho: só dele.
const { Router } = require('express')
const { one, many, query } = require('../db')
const { v, erro, acessoModulo } = require('../util')
const { lerCorpo, guardar, conferir, apagar, donoPaciente, donoProfissional } = require('../arquivos')

const r = Router()
const COM_ARQUIVO = `select b.*, a.tipo as arquivo_tipo, a.nome as arquivo_nome, p.nome as paciente_nome
                       from biblioteca b left join arquivos a on a.id = b.arquivo_id left join pacientes p on p.id = b.paciente_id`

/** Em nome de quem a pessoa publica: o consultório, ou o próprio cadastro de quem usa sozinho. */
async function autor(req) {
  if (await one('select 1 from profissionais where id = $1', [req.user.id])) {
    return { prof: true, coluna: 'profissional_id', id: req.user.id, dono: donoProfissional(req.user.id) }
  }
  const p = await one('select id from pacientes where user_id = $1 and profissional_id is null and ativo', [req.user.id])
  if (!p) throw erro(403, 'Apenas o profissional pode fazer isso.')
  return { prof: false, coluna: 'paciente_id', id: p.id, dono: donoPaciente(p.id) }
}

/** ?paciente=<id>: o que aquele paciente vê. Sem parâmetro: tudo o que eu publiquei. */
r.get('/', async (req, res) => {
  if (req.query.paciente) {
    const { paciente: p } = await acessoModulo(req, req.query.paciente, 'biblioteca')
    return res.json(p.profissional_id
      ? await many(`${COM_ARQUIVO} where b.profissional_id in (select profissional_id from acesso_prof where paciente_id = $1) and (b.paciente_id is null or b.paciente_id = $1) order by b.created_at desc`, [p.id])
      : await many(`${COM_ARQUIVO} where b.profissional_id is null and b.paciente_id = $1 order by b.created_at desc`, [p.id]))
  }
  const a = await autor(req)
  res.json(await many(`${COM_ARQUIVO} where b.${a.coluna} = $1 order by b.created_at desc`, [a.id]))
})

const autorAntes = async (req, res, next) => { req.autor = await autor(req); next() }
r.post('/arquivos', autorAntes, lerCorpo, async (req, res) => {
  res.status(201).json(await guardar(req, req.autor.dono))
})

r.post('/', async (req, res) => {
  const a = await autor(req)
  const b = req.body
  let paciente_id = a.prof ? null : a.id
  if (a.prof && b.paciente_id) {
    const p = await one('select paciente_id as id from acesso_prof where paciente_id = $1 and profissional_id = $2', [v.uuid(b.paciente_id, 'paciente'), a.id])
    if (!p) throw erro(400, 'Paciente não encontrado.')
    paciente_id = p.id
  }
  const link = v.texto(b.link, 'link', { max: 500 })
  if (link && !/^https?:\/\/\S+$/i.test(link)) throw erro(400, 'O link precisa começar com http:// ou https://.')
  const texto = v.texto(b.texto, 'texto', { max: 20000 })
  const arquivo = await conferir(b.arquivo_id, a.dono)
  if (!texto && !link && !arquivo) throw erro(400, 'Escreva um texto, informe um link ou envie um arquivo.')
  const x = await one(
    `insert into biblioteca (profissional_id, paciente_id, tipo, titulo, texto, link, arquivo_id)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [a.prof ? a.id : null, paciente_id, v.opcao(b.tipo, 'tipo', ['receita', 'material'], 'material'),
      v.texto(b.titulo, 'título', { obrigatorio: true, max: 120 }), texto, link, arquivo])
  res.status(201).json(await one(`${COM_ARQUIVO} where b.id = $1`, [x.id]))
})

r.delete('/:item', async (req, res) => {
  const a = await autor(req)
  const x = await one(
    `delete from biblioteca where id = $1 and ${a.coluna} = $2 ${a.prof ? '' : 'and profissional_id is null'} returning arquivo_id`,
    [v.uuid(req.params.item), a.id])
  if (!x) throw erro(404, 'Material não encontrado.')
  await apagar(x.arquivo_id)
  res.status(204).end()
})

module.exports = r
// FLAVIO - 30/12/26 - fim
