// FLAVIO - 30/12/26 - início: /api/arquivos/:id — baixar foto ou PDF (arquivo novo)
const { Router } = require('express')
const { one } = require('../db')
const { v, erro, acessoPaciente } = require('../util')

const r = Router()

r.get('/:id', async (req, res) => {
  const id = v.uuid(req.params.id, 'arquivo')
  const dono = await one('select paciente_id, profissional_id from arquivos where id = $1', [id])
  if (!dono) throw erro(404, 'Arquivo não encontrado.')

  if (dono.paciente_id) await acessoPaciente(req, dono.paciente_id)
  else if (dono.profissional_id !== req.user.id) {
    // material do profissional: só para os clientes que podem vê-lo e a equipe deles
    const pode = await one(
      `select 1 from biblioteca b join acesso_prof ac on ac.profissional_id = b.profissional_id join pacientes p on p.id = ac.paciente_id
        where b.arquivo_id = $1 and p.ativo
          and ((p.user_id = $2 and not ('biblioteca' = any(p.modulos_ocultos)))
            or exists (select 1 from acesso_prof x where x.paciente_id = p.id and x.profissional_id = $2))
          and (b.paciente_id is null or b.paciente_id = p.id) limit 1`,
      [id, req.user.id],
    )
    if (!pode) throw erro(404, 'Arquivo não encontrado.')
  }

  const a = await one('select nome, tipo, conteudo from arquivos where id = $1', [id])
  res.set({
    'content-type': a.tipo,
    'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
    'cache-control': 'private, no-store',
  })
  res.end(a.conteudo)
})

module.exports = r
// FLAVIO - 30/12/26 - fim
