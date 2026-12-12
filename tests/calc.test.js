const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../js/calc.js');

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

function tr(id, combustivel, data, tipo, km, km_l, extra = {}) {
  return { id, combustivel, data, tipo, km, km_l, incluir: true, excluido: false, rota: '', ...extra };
}

// Cenário: gasolina 14 estrada / 10 cidade; etanol 10 estrada / 7,5 cidade
function cenario() {
  const trechos = [];
  let i = 0;
  const add = (comb, dia, tipo, km, kmL) =>
    trechos.push(tr('T' + (++i), comb, `2026-${dia} 10:00`, tipo, km, kmL));
  add('Gasolina', '10-02', 'Estrada', 90, 14); add('Gasolina', '10-03', 'Cidade', 40, 10);
  add('Gasolina', '10-04', 'Estrada', 90, 14); add('Gasolina', '10-05', 'Cidade', 40, 10);
  add('Gasolina', '10-06', 'Estrada', 90, 14); add('Gasolina', '10-07', 'Cidade', 40, 10);
  add('Gasolina', '10-08', 'Cidade', 200, 10);
  add('Etanol', '11-02', 'Estrada', 90, 10); add('Etanol', '11-03', 'Cidade', 40, 7.5);
  add('Etanol', '11-04', 'Estrada', 90, 10); add('Etanol', '11-05', 'Cidade', 40, 7.5);
  add('Etanol', '11-06', 'Estrada', 90, 10); add('Etanol', '11-07', 'Cidade', 240, 7.5);
  return { config: { tanqueL: 50, tolerancia: 0.02, minTrechos: 3, minKm: 200 }, trechos };
}

test('média ponderada pela distância = km totais / litros', () => {
  const g = Calc.estatGrupo([{ km: 100, kmL: 10 }, { km: 300, kmL: 15 }]);
  near(g.kmL, 400 / (10 + 20));
  assert.equal(g.n, 2);
});

test('grupo vazio retorna kmL nulo', () => {
  assert.equal(Calc.estatGrupo([]).kmL, null);
});

test('trechos excluídos, fora do cálculo ou sem combustível ficam de fora', () => {
  const e = cenario();
  e.trechos[0].incluir = false;
  e.trechos[1].excluido = true;
  e.trechos.push(tr('X', '', '2026-11-08 10:00', 'Cidade', 40, 3));
  const v = Calc.trechosValidos(e.trechos);
  assert.ok(!v.find(t => ['T1', 'T2', 'X'].includes(t.id)));
  assert.equal(v.length, 11);
});

test('filtro por data', () => {
  const v = Calc.trechosValidos(cenario().trechos, { desde: Calc.parseData('2026-11-01') });
  assert.ok(v.every(t => t.combustivel === 'Etanol'));
});

test('razões por tipo de uso', () => {
  const e = cenario();
  const m = Calc.matriz(Calc.trechosValidos(e.trechos));
  const r = Calc.razoes(m, e.config);
  near(r.Estrada.R, 10 / 14);
  near(r.Cidade.R, 0.75);
  assert.equal(r.Estrada.fonte, 'dados');
  assert.equal(Calc.confianca(r), 'alta');
});

test('decisão nos três cenários', () => {
  assert.equal(Calc.decidir(6, 4, 0.72, 0.02).escolha, 'Etanol');     // 0,667
  assert.equal(Calc.decidir(6, 4.6, 0.72, 0.02).escolha, 'Gasolina'); // 0,767
  assert.equal(Calc.decidir(6, 4.32, 0.72, 0.02).escolha, 'Empate');  // 0,72
  near(Calc.decidir(6, 4, 0.72).precoLimiteEtanol, 4.32);
  assert.equal(Calc.decidir(0, 4, 0.72), null);
});

test('preço entre as razões: estrada e cidade divergem e o diagnóstico é "depende"', () => {
  const e = cenario();
  e.config.tolerancia = 0.01;
  const a = Calc.analisar(e, 5.0, 3.7); // P = 0,74; estrada 0,714, cidade 0,75
  assert.equal(a.porTipo.Estrada.escolha, 'Gasolina');
  assert.equal(a.porTipo.Cidade.escolha, 'Etanol');
  assert.equal(a.diagnostico.escolha, 'Depende');
});

test('diagnóstico: iguais, um empate, sem preços', () => {
  const e = cenario();
  assert.equal(Calc.analisar(e, 5, 3).diagnostico.escolha, 'Etanol');    // 0,60
  assert.equal(Calc.analisar(e, 5, 4.5).diagnostico.escolha, 'Gasolina'); // 0,90
  assert.deepEqual(Calc.diagnostico({ escolha: 'Empate' }, { escolha: 'Etanol' }), { escolha: 'Etanol', caso: 'soCidade' });
  assert.deepEqual(Calc.diagnostico({ escolha: 'Gasolina' }, { escolha: 'Empate' }), { escolha: 'Gasolina', caso: 'soEstrada' });
  assert.equal(Calc.analisar(e, '', 4).diagnostico, null);
});

test('fallback: sem dados usa 70% nos dois tipos e não calcula custo', () => {
  const a = Calc.analisar({ config: {}, trechos: [] }, 6, 4);
  assert.equal(a.confianca, 'sem-dados');
  near(a.porTipo.Estrada.R, 0.70); near(a.porTipo.Cidade.R, 0.70);
  assert.equal(a.diagnostico.escolha, 'Etanol');
  assert.equal(a.porTipo.Estrada.economia, null);
});

test('fallback: tipo sem dados usa a razão do outro tipo', () => {
  const e = cenario();
  e.trechos = e.trechos.filter(t => t.tipo === 'Estrada');
  const r = Calc.razoes(Calc.matriz(Calc.trechosValidos(e.trechos)), e.config);
  assert.equal(r.Cidade.fonte, 'outroTipo');
  near(r.Cidade.R, 10 / 14);
});

test('custo por km e economia a cada 100 km', () => {
  const ec = Calc.economia(6, 4, 12, 9);
  near(ec.custoKmG, 0.5); near(ec.custoKmE, 4 / 9);
  near(ec.por100, (0.5 - 4 / 9) * 100);
});

test('comparação por rota', () => {
  const e = cenario();
  e.trechos.forEach(t => { if (t.tipo === 'Estrada') t.rota = 'Trajeto 90 km'; });
  near(Calc.estatRota(Calc.trechosValidos(e.trechos), 'Trajeto 90 km').R, 10 / 14);
});
