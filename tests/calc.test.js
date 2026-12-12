const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../js/calc.js');

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

function ab(id, data, combustivel, status = 'puro', extra = {}) {
  return { id, data, combustivel, status, excluido: false, ...extra };
}
function tr(id, abId, data, tipo, km, km_l, extra = {}) {
  return { id, abastecimento_id: abId, data, tipo, km, km_l, incluir: true, excluido: false, rota: '', ...extra };
}

// Cenário: gasolina 14 estrada / 10 cidade; etanol 10 estrada / 7.5 cidade
function cenario() {
  const abastecimentos = [
    ab('A1', '2026-10-01 08:00', 'Gasolina'),
    ab('A2', '2026-10-15 08:00', 'Etanol', 'transicao'),
    ab('A3', '2026-11-01 08:00', 'Etanol'),
  ];
  const trechos = [];
  let i = 0;
  const add = (abId, dia, tipo, km, kmL) =>
    trechos.push(tr('T' + (++i), abId, `2026-${dia} 10:00`, tipo, km, kmL));
  // gasolina
  add('A1', '10-02', 'Estrada', 90, 14); add('A1', '10-03', 'Cidade', 40, 10);
  add('A1', '10-04', 'Estrada', 90, 14); add('A1', '10-05', 'Cidade', 40, 10);
  add('A1', '10-06', 'Estrada', 90, 14); add('A1', '10-07', 'Cidade', 40, 10);
  add('A1', '10-08', 'Cidade', 200, 10);
  // transição — deve ser ignorada
  add('A2', '10-16', 'Estrada', 90, 3); add('A2', '10-17', 'Cidade', 40, 3);
  // etanol
  add('A3', '11-02', 'Estrada', 90, 10); add('A3', '11-03', 'Cidade', 40, 7.5);
  add('A3', '11-04', 'Estrada', 90, 10); add('A3', '11-05', 'Cidade', 40, 7.5);
  add('A3', '11-06', 'Estrada', 90, 10); add('A3', '11-07', 'Cidade', 240, 7.5);
  return {
    config: { tanqueL: 50, tolerancia: 0.02, minTrechos: 3, minKm: 200 },
    abastecimentos, trechos,
  };
}

test('média ponderada pela distância = km totais / litros', () => {
  const g = Calc.estatGrupo([{ km: 100, kmL: 10 }, { km: 300, kmL: 15 }]);
  near(g.kmL, 400 / (10 + 20));
  assert.equal(g.n, 2);
});

test('grupo vazio retorna kmL nulo', () => {
  assert.equal(Calc.estatGrupo([]).kmL, null);
});

test('tanque de transição e trechos excluídos ficam de fora', () => {
  const e = cenario();
  e.trechos[0].incluir = false;
  const v = Calc.trechosValidos(e.trechos, e.abastecimentos);
  assert.ok(v.every(t => t.kmL !== 3));
  assert.ok(!v.find(t => t.id === 'T1'));
});

test('razões por tipo de uso', () => {
  const e = cenario();
  const m = Calc.matriz(Calc.trechosValidos(e.trechos, e.abastecimentos));
  const r = Calc.razoes(m, e.config);
  near(r.Estrada.R, 10 / 14);
  near(r.Cidade.R, 0.75);
  assert.equal(r.Estrada.fonte, 'dados');
  assert.equal(Calc.confianca(r), 'alta');
});

test('combinação harmônica pelo perfil', () => {
  near(Calc.kmLCombinado(14, 10, 1), 14);
  near(Calc.kmLCombinado(14, 10, 0), 10);
  near(Calc.kmLCombinado(14, 10, 0.5), 1 / (0.5 / 14 + 0.5 / 10));
});

test('decisão nos três cenários', () => {
  assert.equal(Calc.decidir(6, 4, 0.72, 0.02).escolha, 'Etanol');     // 0,667
  assert.equal(Calc.decidir(6, 4.6, 0.72, 0.02).escolha, 'Gasolina'); // 0,767
  assert.equal(Calc.decidir(6, 4.32, 0.72, 0.02).escolha, 'Empate');  // 0,72
  near(Calc.decidir(6, 4, 0.72).precoLimiteEtanol, 4.32);
  assert.equal(Calc.decidir(0, 4, 0.72), null);
});

test('decisão difere entre estrada e cidade quando o preço fica entre as razões', () => {
  const e = cenario();
  // P = 0,74: acima de 0,714 (estrada) e abaixo de 0,75 (cidade) — fora da tolerância de 1%
  e.config.tolerancia = 0.01;
  const a = Calc.analisar(e, 5.0, 3.7, { perfil: 'habitual', agora: Calc.parseData('2026-11-10') });
  assert.equal(a.porTipo.Estrada.escolha, 'Gasolina');
  assert.equal(a.porTipo.Cidade.escolha, 'Etanol');
});

test('perfil de uso influencia a razão combinada', () => {
  const e = cenario();
  const agora = Calc.parseData('2026-11-10');
  const est = Calc.analisar(e, 5, 3.5, { perfil: 'estrada', agora });
  const cid = Calc.analisar(e, 5, 3.5, { perfil: 'cidade', agora });
  assert.ok(est.R < cid.R);
  assert.ok(est.R > 10 / 14 - 1e-9 && cid.R < 0.75 + 1e-9);
});

test('fallback: sem dados usa 70%', () => {
  const a = Calc.analisar({ config: {}, abastecimentos: [], trechos: [] }, 6, 4);
  assert.equal(a.confianca, 'sem-dados');
  near(a.R, 0.70);
  assert.equal(a.decisao.escolha, 'Etanol');
  assert.equal(a.economia, null);
});

test('fallback: tipo sem dados usa a razão do outro tipo', () => {
  const e = cenario();
  e.trechos = e.trechos.filter(t => t.tipo === 'Estrada');
  const m = Calc.matriz(Calc.trechosValidos(e.trechos, e.abastecimentos));
  const r = Calc.razoes(m, e.config);
  assert.equal(r.Cidade.fonte, 'outroTipo');
  near(r.Cidade.R, 10 / 14);
});

test('economia por 1000 km e por tanque', () => {
  const ec = Calc.economia(6, 4, 12, 9, 50, 'Etanol');
  near(ec.custoKmG, 0.5); near(ec.custoKmE, 4 / 9);
  near(ec.por1000, (0.5 - 4 / 9) * 1000);
  near(ec.porTanque, 50 * 9 * (0.5 - 4 / 9));
});

test('status sugerido: transição ao trocar de combustível, exceto na reserva', () => {
  const abs = [ab('A1', '2026-10-01 08:00', 'Gasolina')];
  assert.equal(Calc.statusSugerido(abs, ab('N', '2026-10-10 08:00', 'Etanol')), 'transicao');
  assert.equal(Calc.statusSugerido(abs, ab('N', '2026-10-10 08:00', 'Etanol', 'puro', { reserva: true })), 'puro');
  assert.equal(Calc.statusSugerido(abs, ab('N', '2026-10-10 08:00', 'Gasolina')), 'puro');
  assert.equal(Calc.statusSugerido([], ab('N', '2026-10-10 08:00', 'Etanol')), 'puro');
});

test('abastecimento vigente numa data', () => {
  const e = cenario();
  assert.equal(Calc.abastecimentoNaData(e.abastecimentos, '2026-10-20 10:00').id, 'A2');
  assert.equal(Calc.abastecimentoNaData(e.abastecimentos, '2026-09-01 10:00'), null);
});

test('comparação por rota', () => {
  const e = cenario();
  e.trechos.forEach(t => { if (t.tipo === 'Estrada') t.rota = 'Trajeto 90 km'; });
  const v = Calc.trechosValidos(e.trechos, e.abastecimentos);
  const r = Calc.estatRota(v, 'Trajeto 90 km');
  near(r.R, 10 / 14);
});

test('gastos e economia acumulada', () => {
  const abs = [ab('A1', '2026-10-01', 'Etanol', 'puro', { preco_litro: 4, litros: 10, preco_outro: 6 })];
  const g = Calc.gastos(abs, { Gasolina: 12, Etanol: 9 });
  near(g.total, 40);
  near(g.economia, 10 * 9 * (6 / 12) - 40); // 45 - 40 = 5
});
