// Specs con Karma y Jasmine (specs/*.spec.ts): prueban la lógica de cobros y cálculos de src/lib en un Chromium real,
// sin ventana. esbuild compila el TypeScript (con los alias @/ del tsconfig) en un solo paquete.
//   npm run specs          corre todas una vez
//   npm run specs:tipos    revisa los tipos de las specs
// Chromium: usa CHROME_BIN si está; si no, el de Playwright de la nube (/opt/pw-browsers) o el Chrome instalado.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- archivo de configuración de Karma, en CommonJS
const fs = require('node:fs')

if (!process.env.CHROME_BIN && fs.existsSync('/opt/pw-browsers/chromium')) {
  process.env.CHROME_BIN = '/opt/pw-browsers/chromium'
}

module.exports = function (config) {
  config.set({
    frameworks: ['jasmine'],
    files: [{ pattern: 'specs/**/*.spec.ts', watched: false }],
    preprocessors: { 'specs/**/*.spec.ts': ['esbuild'] },
    esbuild: { target: 'es2020', tsconfig: 'specs/tsconfig.json' },
    reporters: ['spec'],
    specReporter: { suppressSkipped: false, showSpecTiming: false },
    browsers: ['ChromeSinVentana'],
    customLaunchers: {
      ChromeSinVentana: { base: 'ChromeHeadless', flags: ['--no-sandbox', '--lang=es-CO'] },
    },
    client: { jasmine: { random: true, timeoutInterval: 20000 } },
    browserNoActivityTimeout: 120000,
    singleRun: true,
  })
}
