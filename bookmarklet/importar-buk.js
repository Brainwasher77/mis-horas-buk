/*
 * Marcador "Importar desde Buk" — Mis Horas · Buk
 *
 * Se ejecuta DENTRO de Buk (https://<empresa>.buk.co), con la sesión que el usuario
 * ya tiene abierta. NO pide ni lee contraseñas. Lee solo lo que el usuario ya ve:
 *   - sus últimos comprobantes de nómina (texto, sin cédula),
 *   - sus horas extras y recargos por quincena.
 * Luego copia un JSON al portapapeles para pegarlo en Mis Horas.
 * Nada se envía a ningún servidor.
 *
 * La versión minificada que se instala como marcador se genera desde este archivo
 * (ver scripts/build-bookmarklet.js) y va incrustada en src/Index.html.
 */
(async () => {
  const N = 6; // cuántas quincenas importar
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;z-index:2147483647;top:16px;right:16px;width:340px;background:#171a21;color:#e8eaf0;font:14px system-ui,sans-serif;border:2px solid #f5a524;border-radius:12px;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.5)';
  const say = (h) => { box.innerHTML = '<b style="color:#f5a524">Mis Horas · Buk</b><div style="margin-top:8px">' + h + '</div>'; };
  document.body.appendChild(box);
  try {
    if (!/\.buk\.(co|cl|pe|mx)$/.test(location.hostname)) throw new Error('Abre este marcador estando dentro de Buk.');
    say('Buscando tu ficha…');
    const ms = await (await fetch('/my_space', { credentials: 'same-origin' })).text();
    const emp = (ms.match(/\/employees\/(\d+)/) || [])[1];
    if (!emp) throw new Error('No encontré tu ficha. ¿Iniciaste sesión en Buk?');

    const lhtml = await (await fetch('/profile/employees/' + emp + '/liquidaciones', { credentials: 'same-origin' })).text();
    const liqs = [...lhtml.matchAll(/liquidacions\/(\d+)[^>]*>\s*([12])°\s*(\d\d)-(\d{4})/g)]
      .map(m => ({ id: m[1], q: m[4] + '-' + m[3] + '-' + m[2] }))
      .filter((x, i, a) => a.findIndex(y => y.q === x.q) === i)
      .slice(0, N);

    // también la quincena en curso (aún sin comprobante) para traer sus registros
    const hoy = new Date(); const qAct = hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0') + '-' + (hoy.getDate() <= 15 ? 1 : 2);
    const qs = [...new Set([qAct, ...liqs.map(l => l.q)])];

    const limpiar = (t) => t.replace(/\s+/g, ' ')
      .replace(/(C[ée]dula de (Ciudadan[ií]a|Extranjer[ií]a)|Pasaporte|NIT|RUT|C\.C\.)\s*[\d.\-kK]+/g, '')
      .replace(/\{"cluster".*$/, '');

    const out = { v: 1, origen: location.hostname, generado: new Date().toISOString(), quincenas: {} };
    for (const q of qs) {
      say('Leyendo quincena ' + q + '…');
      const [y, m, n] = q.split('-');
      const rec = (n === '1' ? '01' : '16') + '-' + m + '-' + y;
      const sobre = [];
      for (const cat of ['hora_extra', 'recargo']) {
        const r = await fetch('/sobretiempos/update_sobretiempos_by_period?category=' + cat + '&employee_id=' + emp +
          '&period_type=semi_monthly&ic-request=true&sobretiempo%5Brecord_date%5D=' + rec + '&_method=GET',
          { credentials: 'same-origin', headers: { 'X-IC-Request': 'true', 'X-Requested-With': 'XMLHttpRequest' } });
        const d = new DOMParser().parseFromString(await r.text(), 'text/html');
        d.querySelectorAll('tbody tr').forEach(tr => {
          const c = [...tr.querySelectorAll('td')].map(td => td.textContent.trim());
          if (c.length > 3 && /\d/.test(c[2])) sobre.push([c[0], c[1], c[2], c[5] || '']);
        });
      }
      const item = { sobre };
      const l = liqs.find(x => x.q === q);
      if (l) {
        const d = new DOMParser().parseFromString(await (await fetch('/co/liquidacions/' + l.id, { credentials: 'same-origin' })).text(), 'text/html');
        const t = limpiar(d.body.textContent);
        const i = t.indexOf('Comprobante');
        item.texto = t.slice(i >= 0 ? i : 0, (t.indexOf('Feed Mi espacio') > 0 ? t.indexOf('Feed Mi espacio') : undefined));
      }
      out.quincenas[q] = item;
    }

    const json = JSON.stringify(out);
    let copiado = false;
    try { await navigator.clipboard.writeText(json); copiado = true; } catch (e) {}
    say((copiado ? '✅ Listo: copié tus datos de <b>' + qs.length + ' quincenas</b> al portapapeles.' : 'Copia este texto:') +
      '<br>Ahora ve a <b>Mis Horas › Buk › Pegar datos</b> y pégalo.' +
      '<textarea style="width:100%;height:70px;margin-top:8px;background:#0f1115;color:#8b93a7;border:1px solid #2a2f3a;border-radius:6px" readonly>' +
      json.replace(/</g, '&lt;') + '</textarea>' +
      '<button style="margin-top:8px;background:#f5a524;border:0;border-radius:6px;padding:6px 12px;font-weight:600;cursor:pointer" onclick="this.parentNode.parentNode.remove()">Cerrar</button>');
    const ta = box.querySelector('textarea'); ta.focus(); ta.select();
  } catch (e) {
    say('⚠️ ' + e.message + '<br><button style="margin-top:8px" onclick="this.parentNode.parentNode.remove()">Cerrar</button>');
  }
})();
