// Empacota dist/ + tizen/config.xml + tizen/icon.png num IPTV-JL.wgt (zip).
// O .wgt e' a entrada da Samsung USB Demo Packaging Tool, que assina e gera o
// .tmg p/ instalar via pendrive na TV. Rode `npm run build` antes (ou use
// `npm run package:wgt`, que ja builda).
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const tizenDir = join(root, 'tizen');
const out = join(root, 'IPTV-JL.wgt');

if (!existsSync(join(dist, 'index.html'))) {
  console.error('✗ dist/ ausente — rode `npm run build` antes.');
  process.exit(1);
}

// staging isolado p/ nao poluir dist/
const stage = mkdtempSync(join(tmpdir(), 'iptv-wgt-'));
try {
  cpSync(dist, stage, { recursive: true });
  cpSync(join(tizenDir, 'config.xml'), join(stage, 'config.xml'));
  cpSync(join(tizenDir, 'icon.png'), join(stage, 'icon.png'));

  // Ajustes que so valem no pacote da TV (dev/browser ficam intactos):
  //  - injeta webapis.js → habilita window.webapis.avplay (AVPlay nativo)
  //  - remove crossorigin → o atributo quebra o carregamento do modulo em file://
  const htmlPath = join(stage, 'index.html');
  let html = readFileSync(htmlPath, 'utf8');
  html = html.replace(/\s+crossorigin/g, '');
  if (!html.includes('webapis/webapis.js')) {
    html = html.replace(
      '<head>',
      '<head>\n    <script type="text/javascript" src="$WEBAPIS/webapis/webapis.js"></script>',
    );
  }
  writeFileSync(htmlPath, html);

  rmSync(out, { force: true });
  // -r recursivo, -X sem metadados extras, -q silencioso; config.xml fica na raiz do zip
  try {
    execFileSync('zip', ['-r', '-X', '-q', out, '.'], { cwd: stage });
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    // fallback portátil: o JDK já inclui o comando jar, que cria ZIPs válidos
    // mesmo em ambientes Linux sem zip/7-Zip instalado.
    try {
      execFileSync('jar', ['--create', '--file', out, '-C', stage, '.'], { stdio: 'ignore' });
    } catch (jarError) {
      if (jarError?.code !== 'ENOENT') throw jarError;
      execFileSync('C:\\Program Files\\7-Zip\\7z.exe', ['a', '-tzip', '-mx=9', out, '.\\*', '-r'], {
        cwd: stage,
        stdio: 'ignore',
      });
    }
  }

  const size = (readFileSync(out).length / 1024).toFixed(0);
  console.log(`✓ ${out} (${size} KB)`);
  console.log('  Proximo passo: Samsung USB Demo Packaging Tool → .tmg → pendrive → TV.');
} finally {
  rmSync(stage, { recursive: true, force: true });
}
