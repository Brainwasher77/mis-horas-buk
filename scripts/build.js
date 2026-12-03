// Genera la versión minificada del marcador y la incrusta en src/Index.html
// Uso: npm run build
const fs = require('fs');
const path = require('path');
const { minify } = require('terser');

(async () => {
  const src = fs.readFileSync(path.join(__dirname, '../bookmarklet/importar-buk.js'), 'utf8');
  const out = await minify(src, { compress: true, mangle: true, format: { comments: false } });
  const code = encodeURIComponent(out.code);
  const file = path.join(__dirname, '../src/Index.html');
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/var BOOKMARKLET = ".*?";/, 'var BOOKMARKLET = "' + code + '";');
  fs.writeFileSync(file, html);
  fs.writeFileSync(path.join(__dirname, '../bookmarklet/importar-buk.min.txt'), 'javascript:' + code + '\n');
  console.log('Marcador: ' + code.length + ' caracteres');
})();
