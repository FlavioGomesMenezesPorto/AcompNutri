// Cria a chave de assinatura do app (chave de upload da Play Store). Rode UMA vez só.
// Gera android/acompnutri-upload.jks e android/keystore.properties (os dois ficam fora do Git).
// GUARDE os dois arquivos e a senha em lugar seguro (ex.: Google Drive + pendrive):
// sem eles não dá para enviar atualizações do app.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const android = path.join(__dirname, '..', 'android')
const jks = path.join(android, 'acompnutri-upload.jks')
const props = path.join(android, 'keystore.properties')

if (fs.existsSync(jks) || fs.existsSync(props)) {
  console.error('\n✗ Já existe uma chave (android/acompnutri-upload.jks). Não crie outra: use a que você já tem.\n')
  process.exit(1)
}

/** Lê a senha sem mostrar o que é digitado. */
function perguntarSenha(texto) {
  return new Promise((resolve) => {
    process.stdout.write(texto)
    const stdin = process.stdin
    let senha = ''
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8')
    const ler = (c) => {
      for (const ch of c) {
        if (ch === '\u0003') process.exit(1) // Ctrl+C
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false); stdin.pause(); stdin.off('data', ler)
          process.stdout.write('\n'); resolve(senha); return
        }
        if (ch === '\u0008' || ch === '\u007f') senha = senha.slice(0, -1)
        else senha += ch
      }
    }
    stdin.on('data', ler)
  })
}

;(async () => {
  console.log('Chave de assinatura do AcompNutri para a Play Store.\n')
  const senha = await perguntarSenha('Crie uma senha (mínimo 8 caracteres, sem aspas nem barra): ')
  if (senha.length < 8 || /["'\\]/.test(senha)) { console.error('✗ Senha curta ou com aspas/barra.'); process.exit(1) }
  if ((await perguntarSenha('Repita a senha: ')) !== senha) { console.error('✗ As senhas não conferem.'); process.exit(1) }

  const keytool = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'keytool') : 'keytool'
  execFileSync(keytool, [
    '-genkeypair', '-keystore', jks, '-alias', 'upload', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
    '-storetype', 'PKCS12', '-storepass', senha, '-keypass', senha, '-dname', 'CN=AcompNutri, O=AcompNutri, C=BR',
  ], { stdio: ['ignore', 'ignore', 'inherit'] })

  fs.writeFileSync(props, [
    '# Assinatura do app para a Play Store. NÃO envie para o Git. Guarde uma cópia em lugar seguro.',
    'storeFile=acompnutri-upload.jks', `storePassword=${senha}`, 'keyAlias=upload', `keyPassword=${senha}`, '',
  ].join('\n'))

  console.log('\n✓ Chave criada: android/acompnutri-upload.jks')
  console.log('✓ Configuração: android/keystore.properties')
  console.log('\n⚠ FAÇA BACKUP desses dois arquivos e da senha AGORA. Sem eles, não dá para atualizar o app na Play Store.')
  console.log('\nPróximo passo: npm run android:release')
})()
