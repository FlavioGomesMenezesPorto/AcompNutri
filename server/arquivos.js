// FLAVIO - 30/12/26 - início: fotos e PDFs guardados no banco (arquivo novo)
const express = require('express')
const { one, query } = require('./db')
const { v, erro } = require('./util')

const LIMITE_MB = 6
const COTA_PACIENTE = Number(process.env.COTA_MB_PACIENTE || 20) * 1024 * 1024
const COTA_PROFISSIONAL = Number(process.env.COTA_MB_PROFISSIONAL || 60) * 1024 * 1024

/** Tipo real do arquivo pelos primeiros bytes (não confia no que o navegador informou). */
function tipoReal(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf'
  return null
}

const lerCorpo = express.raw({ type: () => true, limit: `${LIMITE_MB}mb` })

/** Colunas do dono: { coluna, id } — só estes dois nomes entram no SQL. */
const donoPaciente = (id) => ({ coluna: 'paciente_id', id, cota: COTA_PACIENTE })
const donoProfissional = (id) => ({ coluna: 'profissional_id', id, cota: COTA_PROFISSIONAL })

async function guardar(req, dono) {
  const corpo = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
  const tipo = tipoReal(corpo)
  if (!tipo) throw erro(400, 'Envie uma foto (JPG, PNG, WebP) ou um PDF.')
  const nome = v.texto(req.query.nome, 'nome do arquivo', { max: 200 }) || 'arquivo'

  // limpa envios antigos que não foram usados em nada
  await query(
    `delete from arquivos a where a.${dono.coluna} = $1 and a.created_at < now() - interval '1 day'
        and not exists (select 1 from medidas where arquivo_id = a.id)
        and not exists (select 1 from exames where arquivo_id = a.id)
        and not exists (select 1 from biblioteca where arquivo_id = a.id)`, [dono.id])
  const { usado } = await one(`select coalesce(sum(tamanho), 0)::int as usado from arquivos where ${dono.coluna} = $1`, [dono.id])
  if (usado + corpo.length > dono.cota) throw erro(413, 'Espaço para arquivos esgotado. Exclua algum arquivo antigo.')

  return one(
    `insert into arquivos (${dono.coluna}, nome, tipo, tamanho, conteudo) values ($1, $2, $3, $4, $5)
     returning id, nome, tipo, tamanho`,
    [dono.id, nome, tipo, corpo.length, corpo],
  )
}

/** Confere que o arquivo informado é mesmo daquele dono. */
async function conferir(id, dono) {
  if (!id) return null
  const a = await one(`select id from arquivos where id = $1 and ${dono.coluna} = $2`, [v.uuid(id, 'arquivo'), dono.id])
  if (!a) throw erro(400, 'Arquivo não encontrado.')
  return a.id
}

const apagar = (id) => (id ? query('delete from arquivos where id = $1', [id]) : null)

module.exports = { lerCorpo, guardar, conferir, apagar, donoPaciente, donoProfissional }
// FLAVIO - 30/12/26 - fim
