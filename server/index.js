require('./env')
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const { rateLimit, ipKeyGenerator } = require('express-rate-limit')
const { pool, migrate, waitForDatabase } = require('./db')
const { requireAuth } = require('./auth')
const { HttpError } = require('./util')
// FLAVIO - 30/12/26 - início
const { exigirAssinatura, exigirAdmin } = require('./assinatura')
// FLAVIO - 30/12/26 - fim

const app = express()
const port = Number(process.env.PORT || 3000)

const producao = process.env.NODE_ENV === 'production'

app.disable('x-powered-by')
app.set('trust proxy', 1)

// Cabeçalhos de segurança. A API só devolve JSON, então a CSP pode ser a mais fechada possível.
app.use(helmet({
  contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  crossOriginResourcePolicy: { policy: 'cross-origin' }, // o site e o app ficam em outra origem
}))

// CORS_ORIGIN: origens separadas por vírgula. O app Android (Capacitor) usa https://localhost.
// Vazio = qualquer origem, mas só em desenvolvimento; em produção, vazio = nenhuma origem
// (um esquecimento na configuração não pode abrir a API para qualquer site).
const origens = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean)
if (producao && !origens.length) console.warn('AVISO: CORS_ORIGIN vazio em produção — nenhum site poderá chamar a API.')
app.use(cors(origens.length ? { origin: origens } : producao ? { origin: false } : undefined))

// Para o monitor (UptimeRobot etc.) manter a API acordada: não toca no banco,
// assim o Neon continua desligando sozinho quando ninguém usa o app.
// Fica antes do limite de requisições para o monitor nunca ser bloqueado.
app.get('/api/ping', (req, res) => res.json({ status: 'ok' }))

// Limite de requisições por IP. No Render o tráfego passa pela Cloudflare, que grava o IP real
// do visitante em cf-connecting-ip (e sobrescreve qualquer valor enviado pelo cliente).
const ipDoCliente = (req) => ipKeyGenerator(req.get('cf-connecting-ip') || req.ip || '')
const limite = (minutos, max) => rateLimit({
  windowMs: minutos * 60_000, limit: max,
  standardHeaders: 'draft-8', legacyHeaders: false,
  keyGenerator: ipDoCliente,
  message: { error: 'Muitas requisições. Aguarde um pouco e tente de novo.' },
})
app.use('/api', limite(1, Number(process.env.RATE_LIMIT_POR_MINUTO || 300)))
// criar coisas é mais raro que ler/marcar: um teto menor contra abuso (ex.: criar milhares de pacientes)
app.post(['/api/pacientes', '/api/pacientes/:id/habitos', '/api/compromissos', '/api/me/profissional'], limite(15, 100))
// FLAVIO - 30/12/26 - início
app.post(['/api/pacientes/:id/arquivos', '/api/biblioteca/arquivos', '/api/biblioteca', '/api/me/autonomo'], limite(15, 60))
app.post('/api/pacientes/:id/mensagens', limite(1, 40))
// FLAVIO - 30/12/26 - fim

app.use(express.json({ limit: '200kb' }))

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('select 1')
    res.json({ status: 'ok' })
  } catch {
    res.status(503).json({ status: 'erro', error: 'Banco de dados indisponível' })
  }
})

app.use('/api/me', requireAuth, require('./routes/me'))
// FLAVIO - 30/12/26 - início
app.use('/api/admin', requireAuth, exigirAdmin, require('./routes/admin'))
app.use('/api/pacientes', requireAuth, exigirAssinatura, require('./routes/pacientes'), require('./routes/saude'), require('./routes/equipe'))
app.use('/api/habitos', requireAuth, exigirAssinatura, require('./routes/habitos'))
app.use('/api/compromissos', requireAuth, exigirAssinatura, require('./routes/compromissos'))
app.use('/api/biblioteca', requireAuth, exigirAssinatura, require('./routes/biblioteca'))
app.use('/api/arquivos', requireAuth, require('./routes/arquivos'))
app.use('/api/mensagens', requireAuth, require('./routes/mensagens'))
app.use('/api/estatisticas', requireAuth, require('./routes/estatisticas'))
// FLAVIO - 30/12/26 - fim

app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada' }))

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message })
  // FLAVIO - 30/12/26 - início
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Arquivo grande demais (máximo 6 MB).' })
  // FLAVIO - 30/12/26 - fim
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido' })
  if (err.code === '22P02' || err.code === '22007' || err.code === '22008') return res.status(400).json({ error: 'Valor inválido' })
  if (err.code === '23514') return res.status(400).json({ error: 'Dados fora do permitido' })
  console.error(err)
  res.status(500).json({ error: 'Erro interno do servidor' })
})

async function start() {
  await waitForDatabase()
  await migrate()
  // FLAVIO - 30/12/26 - início
  return app.listen(port, () => console.log(`API do AcompSaúde em http://localhost:${port}`))
  // FLAVIO - 30/12/26 - fim
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Falha ao iniciar a API:', err)
    process.exit(1)
  })
}

module.exports = { app, start }
