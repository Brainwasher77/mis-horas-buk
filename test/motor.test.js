// Pruebas del motor de cálculo (node test/motor.test.js)
// Los datos reales van en test/privado/fixture.json (no se suben a git).
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, '../src/Index.html'), 'utf8');
const src = html.split('// <motor>')[1].split('// </motor>')[0].replace(/^ =+/, '');
const M = new Function('module', src + '\nreturn MOTOR;')({});
let ok = 0;
const t = (nombre, fn) => { try { fn(); ok++; console.log('✓', nombre); } catch (e) { console.log('✗', nombre, '\n   ', e.message); process.exitCode = 1; } };

// ---------- pruebas sin datos personales ----------
t('festivos de Colombia 2026', () => {
  const esperados = ['2026-01-01','2026-01-12','2026-03-23','2026-04-02','2026-04-03','2026-05-01','2026-05-18','2026-06-08','2026-06-15','2026-06-29','2026-07-20','2026-08-07','2026-08-17','2026-10-12','2026-11-02','2026-11-16','2026-12-08','2026-12-25'];
  assert.deepStrictEqual(Object.keys(M.festivos(2026)).sort(), esperados);
});
t('festivos de Colombia 2027', () => {
  const f = M.festivos(2027);
  ['2027-01-11','2027-03-22','2027-03-25','2027-03-26','2027-05-10','2027-05-31','2027-06-07','2027-07-05','2027-08-16','2027-10-18','2027-11-01','2027-11-15'].forEach(k => assert(f[k], k));
});
t('quincenas y fechas de pago', () => {
  assert.strictEqual(M.quincenaDe('2026-11-15'), '2026-11-1');
  assert.strictEqual(M.quincenaDe('2026-11-16'), '2026-11-2');
  assert.strictEqual(M.pagoQ('2026-11-1'), '2026-11-20');
  assert.strictEqual(M.pagoQ('2026-11-2'), '2026-12-05');
  assert.strictEqual(M.pagoQ('2026-12-2'), '2027-01-05');
  assert.deepStrictEqual(M.rangoQ('2026-02-2'), ['2026-02-16', '2026-02-28']);
  const p = M.proximoPago(Date.UTC(2026, 11, 3, 18)); // 3 dic 2026
  assert.deepStrictEqual(p, { pago: '2026-12-05', q: '2026-11-2' });
  assert.deepStrictEqual(M.proximoPago(Date.UTC(2026, 11, 10, 18)), { pago: '2026-12-20', q: '2026-12-1' });
  assert.deepStrictEqual(M.proximoPago(Date.UTC(2026, 11, 25, 18)), { pago: '2027-01-05', q: '2026-12-2' });
});
t('turno que cruza a domingo (regla Buk)', () => {
  // sáb 14 nov 2026: 15:58–18:22 y 19:35–03:19 → RN 4,42 · RNF 0,18 · ENF 3,13
  const js = M.jornadas([{f:'2026-11-14',h:'15:58',s:'I'},{f:'2026-11-14',h:'18:22',s:'S'},{f:'2026-11-14',h:'19:35',s:'I'},{f:'2026-11-15',h:'03:19',s:'S'}], M.DEF);
  assert.strictEqual(js.length, 1);
  assert.deepStrictEqual(js[0].cats, { RN: 4.42, RNF: 0.18, ENF: 3.13 });
  assert.strictEqual(js[0].ord, 7);
});
t('código de concepto Buk', () => {
  assert.strictEqual(M.codigoBuk('Hora Recargo Nocturno Dominical Y Festivos Habitual (2.25) 3 horas 22 min.'), 'RNF');
  assert.strictEqual(M.codigoBuk('Hora Extra Diurna Ordinaria (1.25)'), 'ED');
  assert.strictEqual(M.codigoBuk('Salario Por Horas (0)'), null);
});

// ---------- pruebas con datos reales (opcionales) ----------
const fx = path.join(__dirname, 'privado/fixture.json');
if (fs.existsSync(fx)) {
  const F = JSON.parse(fs.readFileSync(fx, 'utf8')), E = F.esperado;
  const js = M.jornadas(F.marcas, M.DEF);
  const S = M.agruparSobre(F.sobre);
  t('jornadas reales', () => assert.strictEqual(js.filter(j => j.fecha <= E.hasta).length, E.jornadas));
  t('recargos/extras = Buk en los días con marcas completas (salvo diferencias ya revisadas)', () => {
    const malos = [];
    js.filter(j => j.mk.length % 2 === 0 && j.fecha <= E.hasta).forEach(j => {
      const b = S[j.fecha] || {};
      if (M.CODS.some(c => Math.abs((j.cats[c] || 0) - (b[c] || 0)) > 0.05)) malos.push(j.fecha);
    });
    assert.deepStrictEqual(malos.sort(), E.diasDistintos);
  });
  t('lector de comprobante (una línea)', () => {
    const c = M.parsearComprobante(F.texto_11_2);
    assert.strictEqual(c.q, E.q); assert.strictEqual(c.salarioBase, E.salario); assert.strictEqual(c.neto, E.neto);
    assert.strictEqual(c.totDev, E.totDev); assert.strictEqual(c.totDesc, E.totDesc); assert.strictEqual(c.ordH, E.ordH);
    assert.strictEqual(c.ordinarias[E.ordDia[0]], E.ordDia[1]);
    const it = (cod) => c.items.find(i => i.cod === cod);
    assert.strictEqual(it('EN').horas, E.EN[0]); assert.strictEqual(it('EN').valor, E.EN[1]);
    assert.strictEqual(it('RNF').horas, E.RNFh); assert.strictEqual(it('ORD').valor, E.ORDv);
    assert.strictEqual(c.items.filter(i => /DESCUENTOS/.test(i.sec)).reduce((a, i) => a + i.valor, 0), E.totDesc);
  });
  t('lector de comprobante (texto con saltos de línea, celular)', () => {
    const c = M.parsearComprobante(F.texto_11_2_lineas);
    assert.deepStrictEqual(c, M.parsearComprobante(F.texto_11_2)); assert.strictEqual(c.items.length, E.items);
  });
  t('liquidación estimada = comprobante (±$100 por concepto)', () => {
    const cfg = Object.assign({}, M.DEF, { salario: E.salario, auxMovHora: E.auxMovHora });
    const L = M.liquidar(js.filter(j => M.quincenaDe(j.fecha) === E.q), cfg);
    const c = M.parsearComprobante(F.texto_11_2);
    assert.strictEqual(L.ordH, E.ordH);
    const real = (cod) => c.items.filter(i => i.cod === cod).reduce((a, i) => a + i.valor, 0);
    M.CODS.concat(['ORD']).forEach(cod => assert(Math.abs(real(cod) - (L.v[cod] || 0)) <= 100, cod));
    assert(Math.abs(L.v.AUXMOV - E.auxMov) <= 100, 'aux mov');
  });
} else console.log('(sin test/privado/fixture.json: se omiten pruebas con datos reales)');

console.log('\n' + ok + ' pruebas OK');
