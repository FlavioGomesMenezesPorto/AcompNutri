// FLAVIO - 30/12/26 - início: testes das áreas novas (arquivo novo). Mesma montagem de api.test.js.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const { randomUUID } = require('node:crypto')

let servidorApi, servidorJwks, pgServer, db, jose, chave, base

const pessoa = (email, nome) => ({ id: randomUUID(), email, nome })
const ana = pessoa('ana@exemplo.com', 'Ana Nutri'), beto = pessoa('beto@exemplo.com', 'Beto Personal')
const maria = pessoa('maria@exemplo.com', 'Maria'), solo = pessoa('solo@exemplo.com', 'Sol Autônoma'), dono = pessoa('dono@exemplo.com', 'Dono')

function cliente(user) {
  return async (metodo, caminho, corpo) => {
    const t = await new jose.SignJWT({ email: user.email, user_metadata: { full_name: user.nome } })
      .setProtectedHeader({ alg: 'ES256', kid: 'teste' }).setSubject(user.id)
      .setIssuer(`${process.env.SUPABASE_URL}/auth/v1`).setAudience('authenticated').setIssuedAt().setExpirationTime('1h').sign(chave.privateKey)
    const bin = Buffer.isBuffer(corpo)
    const r = await fetch(base + caminho, {
      method: metodo, headers: { 'content-type': bin ? 'image/png' : 'application/json', authorization: `Bearer ${t}` },
      body: corpo === undefined ? undefined : bin ? corpo : JSON.stringify(corpo),
    })
    const b = Buffer.from(await r.arrayBuffer())
    const json = (r.headers.get('content-type') || '').includes('json')
    return { status: r.status, body: b.length ? (json ? JSON.parse(b) : b) : null, tipo: r.headers.get('content-type') }
  }
}

before(async () => {
  jose = await import('jose')
  chave = await jose.generateKeyPair('ES256')
  const jwk = { ...(await jose.exportJWK(chave.publicKey)), kid: 'teste', alg: 'ES256', use: 'sig' }
  servidorJwks = http.createServer((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ keys: [jwk] })) })
  await new Promise((r) => servidorJwks.listen(0, '127.0.0.1', r))
  const { PGlite } = await import('@electric-sql/pglite')
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket')
  db = await PGlite.create()
  pgServer = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' })
  await pgServer.start()
  Object.assign(process.env, {
    DATABASE_URL: `postgres://postgres@127.0.0.1:${pgServer.server?.address?.().port ?? pgServer.port}/postgres`,
    DATABASE_POOL_MAX: '1', SUPABASE_URL: `http://127.0.0.1:${servidorJwks.address().port}`, PORT: '0',
    ADMIN_EMAILS: 'dono@exemplo.com', LIMITE_CLIENTES: '2', COBRANCA_ATIVA: 'false',
  })
  servidorApi = await require('../index.js').start()
  await new Promise((r) => (servidorApi.listening ? r() : servidorApi.once('listening', r)))
  base = `http://127.0.0.1:${servidorApi.address().port}`
})
after(async () => {
  servidorApi?.close(); servidorJwks?.close()
  await require('../db').pool.end().catch(() => {})
  await pgServer?.stop(); await db?.close()
})

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 7)])
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
let pid, A, B, M, S, D

test('o esquema do banco pode rodar de novo sem erro', async () => { await require('../db').migrate() })

test('profissional, tipo e paciente; anotações privadas não vão para o paciente', async () => {
  A = cliente(ana); B = cliente(beto); M = cliente(maria); S = cliente(solo); D = cliente(dono)
  assert.equal((await A('POST', '/api/me/profissional', { nome: 'Ana Nutri' })).body.tipo, 'nutricionista')
  assert.equal((await B('POST', '/api/me/profissional', { nome: 'Beto', tipo: 'personal', crn: 'CREF 1' })).body.tipo, 'personal')
  assert.equal((await B('PUT', '/api/me/profissional', { nome: 'Beto', tipo: 'pedreiro' })).status, 400)
  pid = (await A('POST', '/api/pacientes', { nome: 'Maria', email: maria.email, observacoes: 'segredo' })).body.id
  const me = (await M('GET', '/api/me')).body
  assert.equal(me.papel, 'paciente'); assert.equal(me.pacientes[0].observacoes, null)
  assert.equal(me.assinatura, null) // quem tem profissional não paga
  assert.equal((await A('GET', '/api/me')).body.assinatura.valor, 300)
})

test('bioimpedância com foto: envio, leitura, permissões e exclusão', async () => {
  assert.equal((await M('POST', `/api/pacientes/${pid}/arquivos`, Buffer.from('<html>oi</html>'))).status, 400)
  assert.equal((await B('POST', `/api/pacientes/${pid}/arquivos`, PNG)).status, 404)
  const foto = (await M('POST', `/api/pacientes/${pid}/arquivos?nome=bio.png`, PNG)).body
  assert.equal(foto.tipo, 'image/png')
  let r = await M('POST', `/api/pacientes/${pid}/medidas`, { data: hoje(), peso: '70,4', gordura_pct: 25, arquivo_id: foto.id })
  assert.equal(r.status, 201); assert.equal(r.body.peso, 70.4); assert.equal(r.body.enviado_por, 'paciente')
  assert.equal((await M('POST', `/api/pacientes/${pid}/medidas`, {})).status, 400)
  assert.equal((await M('POST', `/api/pacientes/${pid}/medidas`, { peso: 70, data: '2099-01-01' })).status, 400)
  assert.equal((await A('GET', `/api/pacientes/${pid}/medidas`)).body.length, 1)
  assert.equal((await B('GET', `/api/pacientes/${pid}/medidas`)).status, 404)
  const baixado = await A('GET', `/api/arquivos/${foto.id}`)
  assert.equal(baixado.tipo, 'image/png'); assert.ok(baixado.body.equals(PNG))
  assert.equal((await B('GET', `/api/arquivos/${foto.id}`)).status, 404)
  // o que o profissional lança o paciente não apaga
  const doProf = (await A('POST', `/api/pacientes/${pid}/medidas`, { peso: 69 })).body.id
  assert.equal((await M('DELETE', `/api/pacientes/${pid}/medidas/${doProf}`)).status, 403)
  assert.equal((await M('DELETE', `/api/pacientes/${pid}/medidas/${r.body.id}`)).status, 204)
  assert.equal((await A('GET', `/api/arquivos/${foto.id}`)).status, 404)
  assert.equal((await M('POST', `/api/pacientes/${pid}/arquivos`, Buffer.concat([PNG, Buffer.alloc(7e6)]))).status, 413)
})

test('dieta e treinos: o profissional monta, o paciente só lê', async () => {
  const ref = { nome: 'Almoço', horario: '12:30', itens: 'Arroz, feijão' }
  assert.equal((await M('POST', `/api/pacientes/${pid}/refeicoes`, ref)).status, 403)
  const id = (await A('POST', `/api/pacientes/${pid}/refeicoes`, ref)).body.id
  assert.equal((await A('POST', `/api/pacientes/${pid}/refeicoes`, { ...ref, horario: '29:00' })).status, 400)
  assert.equal((await A('PUT', `/api/pacientes/${pid}/refeicoes/${id}`, { ...ref, nome: 'Jantar' })).body.nome, 'Jantar')
  assert.equal((await M('GET', `/api/pacientes/${pid}/refeicoes`)).body.length, 1)
  const t = await A('POST', `/api/pacientes/${pid}/treinos`, { nome: 'A', exercicios: [{ nome: 'Supino', series: '4' }] })
  assert.equal(t.status, 201); assert.equal(t.body.exercicios[0].nome, 'Supino')
  assert.equal((await A('POST', `/api/pacientes/${pid}/treinos`, { nome: 'B', exercicios: [] })).status, 400)
  assert.equal((await M('DELETE', `/api/pacientes/${pid}/treinos/${t.body.id}`)).status, 403)
})

test('exames, atividade e áreas escondidas', async () => {
  assert.equal((await M('POST', `/api/pacientes/${pid}/exames`, { titulo: 'Hemograma', notas: 'ok' })).status, 201)
  assert.equal((await A('GET', `/api/pacientes/${pid}/exames`)).body.length, 1)
  assert.equal((await M('PUT', `/api/pacientes/${pid}/atividade`, { origem: 'relogio', dias: [{ data: hoje(), passos: 8000, fc_media: 70 }] })).status, 200)
  await M('PUT', `/api/pacientes/${pid}/atividade`, { origem: 'manual', dias: [{ data: hoje(), sono_min: 420 }] })
  const at = (await A('GET', `/api/pacientes/${pid}/atividade`)).body[0]
  assert.equal(at.passos, 8000); assert.equal(at.sono_min, 420)
  assert.equal((await A('PUT', `/api/pacientes/${pid}/atividade`, { dias: [{ data: hoje(), passos: 1 }] })).status, 403)
  assert.deepEqual((await A('PATCH', `/api/pacientes/${pid}`, { modulos_ocultos: ['exames', 'xx'] })).body.modulos_ocultos, ['exames'])
  assert.equal((await M('GET', `/api/pacientes/${pid}/exames`)).status, 403)
  assert.equal((await A('GET', `/api/pacientes/${pid}/exames`)).status, 200)
  assert.equal((await M('PATCH', `/api/pacientes/${pid}`, { modulos_ocultos: [] })).status, 403)
  await A('PATCH', `/api/pacientes/${pid}`, { modulos_ocultos: [] })
})

test('chat: troca de mensagens, não lidas e privacidade', async () => {
  assert.equal((await M('POST', `/api/pacientes/${pid}/mensagens`, { texto: 'Oi!' })).body.autor, 'paciente')
  assert.equal((await M('POST', `/api/pacientes/${pid}/mensagens`, { texto: '  ' })).status, 400)
  assert.equal((await A('GET', '/api/mensagens/nao-lidas')).body.total, 1)
  assert.equal((await A('GET', '/api/mensagens')).body[0].ultima, 'Oi!')
  const l = (await A('GET', `/api/pacientes/${pid}/mensagens`)).body
  assert.equal(l.length, 1); assert.equal((await A('GET', '/api/mensagens/nao-lidas')).body.total, 0)
  await A('POST', `/api/pacientes/${pid}/mensagens`, { texto: 'Olá, Maria' })
  assert.equal((await M('GET', '/api/mensagens/nao-lidas')).body.total, 1)
  assert.equal((await M('GET', `/api/pacientes/${pid}/mensagens?depois=${l[0].id}`)).body.length, 1)
  assert.equal((await B('GET', `/api/pacientes/${pid}/mensagens`)).status, 404)
})

test('atendimento em conjunto: só com autorização do cliente, e com limites', async () => {
  const eq = `/api/pacientes/${pid}/equipe`
  assert.equal((await B('POST', eq, { email: beto.email })).status, 404)
  assert.equal((await A('POST', eq, { email: maria.email })).status, 400)
  const conv = (await A('POST', eq, { email: beto.email })).body
  assert.equal(conv.autorizado, false); assert.equal((await A('POST', eq, { email: beto.email })).status, 409)
  // convidado ainda não vê nada, e o principal não autoriza no lugar do cliente
  assert.equal((await B('GET', `/api/pacientes/${pid}`)).status, 404)
  assert.equal((await B('GET', '/api/pacientes')).body.length, 0)
  assert.equal((await A('PATCH', `${eq}/${conv.id}`)).status, 403)
  assert.equal((await M('GET', '/api/me')).body.pacientes[0].convites, 1)
  assert.equal((await M('PATCH', `${eq}/${conv.id}`)).status, 200)
  // agora vê, sem as anotações privadas; monta treino, mas não mexe no cadastro
  const p = (await B('GET', `/api/pacientes/${pid}`)).body
  assert.equal(p.titular, false); assert.equal(p.observacoes, null)
  const l = (await B('GET', '/api/pacientes')).body
  assert.equal(l[0].observacoes, null); assert.equal(l[0].titular_nome, 'Ana Nutri')
  const antes = (await A('GET', `/api/pacientes/${pid}/treinos`)).body.length
  assert.equal((await B('POST', `/api/pacientes/${pid}/treinos`, { nome: 'Do Beto', exercicios: [{ nome: 'Remada' }] })).status, 201)
  assert.equal((await A('GET', `/api/pacientes/${pid}/treinos`)).body.length, antes + 1)
  assert.equal((await B('PUT', `/api/pacientes/${pid}`, { nome: 'X Y' })).status, 403)
  assert.equal((await B('PATCH', `/api/pacientes/${pid}`, { ativo: false })).status, 403)
  assert.equal((await B('DELETE', `/api/pacientes/${pid}`)).status, 403)
  assert.equal((await B('PUT', `/api/pacientes/${pid}/resumo?mes=2026-12`, {})).status, 403)
  assert.equal((await B('POST', eq, { email: 'outro@exemplo.com' })).status, 403)
  // avaliação não compartilhada e anotações das consultas ficam com quem escreveu
  await A('PUT', `/api/pacientes/${pid}/resumo?mes=2026-01`, { resumo: 'rascunho', compartilhado: false })
  assert.equal((await B('GET', `/api/pacientes/${pid}/resumo?mes=2026-01`)).body.resumo, null)
  const c = (await A('POST', '/api/compromissos', { titulo: 'Retorno', inicio: '2026-01-10T12:00:00Z', paciente_id: pid, notas: 'só da Ana' })).body
  const visto = (await B('GET', `/api/pacientes/${pid}/compromissos`)).body.find((x) => x.id === c.id)
  assert.equal(visto.notas, null); assert.equal((await B('GET', `/api/pacientes/${pid}/resumo?mes=2026-01`)).body.consultas[0].notas, null)
  // conversas separadas
  assert.equal((await B('GET', `/api/pacientes/${pid}/mensagens`)).body.length, 0)
  await M('POST', `/api/pacientes/${pid}/mensagens?prof=${beto.id}`, { texto: 'Oi, Beto' })
  assert.equal((await B('GET', '/api/mensagens/nao-lidas')).body.total, 1); assert.equal((await A('GET', '/api/mensagens/nao-lidas')).body.total, 0)
  assert.ok(!(await A('GET', `/api/pacientes/${pid}/mensagens`)).body.some((m) => m.texto === 'Oi, Beto'))
  assert.equal((await M('GET', `/api/pacientes/${pid}/mensagens?prof=${dono.id}`)).status, 404)
  // materiais dos dois aparecem para o cliente
  await B('POST', '/api/biblioteca', { tipo: 'material', titulo: 'Guia do Beto', texto: 'x' })
  assert.ok((await M('GET', `/api/biblioteca?paciente=${pid}`)).body.some((x) => x.titulo === 'Guia do Beto'))
  assert.equal((await B('GET', '/api/estatisticas')).body.clientes.length, 1)
  // o cliente remove e o acesso acaba na hora
  assert.equal((await M('DELETE', `${eq}/${conv.id}`)).status, 204)
  assert.equal((await B('GET', `/api/pacientes/${pid}`)).status, 404)
  assert.equal((await B('GET', '/api/mensagens/nao-lidas')).body.total, 0)
  assert.ok(!(await M('GET', `/api/biblioteca?paciente=${pid}`)).body.some((x) => x.titulo === 'Guia do Beto'))
  // convite antes de o profissional ter conta é ligado no primeiro acesso dele
  const N = cliente(pessoa('nova@exemplo.com', 'Nova'))
  const c2 = (await M('POST', eq, { email: 'Nova@exemplo.com' })).body
  assert.equal(c2.autorizado, true)
  await N('POST', '/api/me/profissional', { nome: 'Nova', tipo: 'medico' }); await N('GET', '/api/me')
  assert.equal((await N('GET', `/api/pacientes/${pid}`)).status, 200)
  assert.equal((await N('DELETE', `${eq}/${c2.id}`)).status, 204) // o convidado pode sair
  assert.equal((await N('GET', `/api/pacientes/${pid}`)).status, 404)
})

test('receitas e materiais: para todos ou para um cliente; arquivo só para quem pode ver', async () => {
  const outro = (await A('POST', '/api/pacientes', { nome: 'Outro' })).body.id
  const arq = (await A('POST', '/api/biblioteca/arquivos', PNG)).body.id
  const m = await A('POST', '/api/biblioteca', { tipo: 'material', titulo: 'Só do outro', arquivo_id: arq, paciente_id: outro })
  assert.equal(m.status, 201)
  await A('POST', '/api/biblioteca', { tipo: 'receita', titulo: 'Panqueca', texto: 'Ovo e banana' })
  assert.equal((await A('POST', '/api/biblioteca', { titulo: 'x', link: 'javascript:alert(1)' })).status, 400)
  assert.equal((await B('POST', '/api/biblioteca', { titulo: 'x', arquivo_id: arq })).status, 400)
  const visto = (await M('GET', `/api/biblioteca?paciente=${pid}`)).body
  assert.deepEqual(visto.map((x) => x.titulo), ['Panqueca'])
  assert.equal((await M('GET', `/api/arquivos/${arq}`)).status, 404)
  assert.equal((await M('POST', '/api/biblioteca', { titulo: 'x', texto: 'y' })).status, 403)
  assert.equal((await B('DELETE', `/api/biblioteca/${m.body.id}`)).status, 404)
  const todos = await A('POST', '/api/biblioteca/arquivos', PNG)
  await A('POST', '/api/biblioteca', { titulo: 'Guia', arquivo_id: todos.body.id })
  assert.equal((await M('GET', `/api/arquivos/${todos.body.id}`)).status, 200)
})

test('cliente que usa sozinho monta tudo; plano de R$ 10', async () => {
  assert.equal((await S('GET', '/api/me')).body.papel, 'novo')
  const p = (await S('POST', '/api/me/autonomo', { nome: 'Sol' })).body
  assert.equal(p.profissional_id, null)
  assert.equal((await S('POST', '/api/me/autonomo', { nome: 'Sol' })).status, 409)
  const me = (await S('GET', '/api/me')).body
  assert.equal(me.papel, 'paciente'); assert.equal(me.pacientes[0].profissional, null)
  assert.equal(me.assinatura.valor, 10); assert.equal(me.assinatura.status, 'teste')
  assert.equal((await S('POST', `/api/pacientes/${p.id}/refeicoes`, { nome: 'Café', itens: 'Pão' })).status, 201)
  assert.equal((await S('POST', '/api/biblioteca', { tipo: 'receita', titulo: 'Bolo', texto: 'x' })).status, 201)
  assert.equal((await S('GET', `/api/biblioteca?paciente=${p.id}`)).body.length, 1)
  assert.equal((await S('POST', `/api/pacientes/${p.id}/mensagens`, { texto: 'oi' })).status, 400)
  const ed = await S('PUT', `/api/pacientes/${p.id}`, { nome: 'Sol Nova', email: 'outra@exemplo.com', altura_cm: 160 })
  assert.equal(ed.body.email, solo.email); assert.equal(ed.body.user_id, solo.id)
  assert.equal((await A('GET', `/api/pacientes/${p.id}`)).status, 404)
})

test('estatísticas do profissional e painel do administrador', async () => {
  const e = (await A('GET', '/api/estatisticas')).body
  assert.equal(e.por_dia.length, 30); assert.equal(e.por_dia[29].clientes, 1)
  const m = e.clientes.find((c) => c.id === pid)
  assert.equal(m.dias_com_uso, 1); assert.equal(m.ultimo_registro, hoje())
  assert.equal((await M('GET', '/api/estatisticas')).status, 403)
  assert.equal((await A('GET', '/api/admin')).status, 404)
  const adm = (await D('GET', '/api/admin')).body
  assert.equal(adm.profissionais, 3); assert.equal(adm.sozinhos, 1)
})

test('cobrança ligada: vencido só lê, administrador reativa, limite de clientes', async () => {
  process.env.COBRANCA_ATIVA = 'true'
  const p = (await S('GET', '/api/me')).body.pacientes[0].id
  await D('PUT', `/api/admin/assinaturas/${solo.id}`, { status: 'teste', valida_ate: '2020-01-01' })
  assert.equal((await S('POST', `/api/pacientes/${p}/medidas`, { peso: 60 })).status, 402)
  assert.equal((await S('GET', `/api/pacientes/${p}/medidas`)).status, 200)
  assert.equal((await S('PUT', `/api/admin/assinaturas/${solo.id}`, { status: 'ativa', valida_ate: '2099-01-01' })).status, 404)
  await D('PUT', `/api/admin/assinaturas/${solo.id}`, { status: 'ativa', valida_ate: '2099-01-01' })
  assert.equal((await S('POST', `/api/pacientes/${p}/medidas`, { peso: 60 })).status, 201)
  assert.equal((await D('GET', '/api/admin')).body.receita_mensal, 10)
  assert.equal((await A('POST', '/api/pacientes', { nome: 'Terceiro' })).status, 402) // já tem 2
  assert.equal((await S('DELETE', `/api/pacientes/${p}`)).status, 204)
  process.env.COBRANCA_ATIVA = 'false'
})
// FLAVIO - 30/12/26 - fim
