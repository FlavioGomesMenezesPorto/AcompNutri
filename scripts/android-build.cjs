// Gera o APK de debug (ou, com --release, o AAB assinado para a Play Store). Contorna dois problemas do Java no Windows quando o
// caminho do usuário tem acento ("Flávio"): a pasta temporária vai para C:\Users\Public.
const { execSync } = require('node:child_process')
const { mkdirSync } = require('node:fs')
const path = require('node:path')

const tmp = 'C:/Users/Public/acompnutri-tmp'
mkdirSync(tmp, { recursive: true })

const env = {
  ...process.env,
  JAVA_TOOL_OPTIONS: `-Djdk.net.unixdomain.tmpdir=${tmp} -Djava.io.tmpdir=${tmp}`,
}

// caminho completo: alguns terminais não procuram programas na pasta atual
const android = path.join(__dirname, '..', 'android')
const release = process.argv.includes('--release')
if (release && !require('node:fs').existsSync(path.join(android, 'keystore.properties'))) {
  console.error('\n✗ Falta a chave de assinatura. Rode primeiro: npm run android:chave\n')
  process.exit(1)
}
execSync(`"${path.join(android, 'gradlew.bat')}" ${release ? 'bundleRelease' : 'assembleDebug'}`, { cwd: android, env, stdio: 'inherit' })
console.log(release
  ? '\nAAB para a Play Store: android/app/build/outputs/bundle/release/app-release.aab'
  : '\nAPK: android/app/build/outputs/apk/debug/app-debug.apk')
