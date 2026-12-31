import type { CapacitorConfig } from '@capacitor/cli'

// Só para testar com a API em http:// na rede local (nunca em produção).
const permitirHttp = process.env.CAP_ALLOW_HTTP === 'true'

const config: CapacitorConfig = {
  appId: 'com.acompnutri.app',
  // FLAVIO - 30/12/26 - início
  appName: 'AcompSaúde',
  // FLAVIO - 30/12/26 - fim
  webDir: 'dist',
  ...(permitirHttp ? { server: { cleartext: true }, android: { allowMixedContent: true } } : {}),
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: false, // o app esconde quando terminar de carregar a sessão
      backgroundColor: '#5f7f64',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_lembrete', // android/app/src/main/res/drawable/ic_stat_lembrete.xml
      iconColor: '#5f7f64',
    },
    StatusBar: {
      backgroundColor: '#ffffff',
      style: 'LIGHT',
      overlaysWebView: false,
    },
  },
}

export default config
