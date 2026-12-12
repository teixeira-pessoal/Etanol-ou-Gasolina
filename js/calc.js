/* Núcleo de cálculo — funções puras, sem DOM.
 * Funciona no navegador (window.Calc) e no Node (require). */
(function (root) {
  'use strict';

  var COMBUSTIVEIS = ['Gasolina', 'Etanol'];
  var TIPOS = ['Estrada', 'Cidade'];
  var RAZAO_PADRAO = 0.70;

  function num(v) {
    if (typeof v === 'number') return v;
    if (v === null || v === undefined || v === '') return NaN;
    return parseFloat(String(v).replace(',', '.'));
  }

  /** "AAAA-MM-DD HH:MM" -> ms (hora local). */
  function parseData(s) {
    if (!s) return NaN;
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if (!m) return NaN;
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime();
  }

  /** Abastecimento vigente em uma data: o mais recente com data <= data informada. */
  function abastecimentoNaData(abastecimentos, data) {
    var t = parseData(data);
    var melhor = null, tm = -Infinity;
    abastecimentos.forEach(function (a) {
      if (a.excluido) return;
      var ta = parseData(a.data);
      if (ta <= t && ta >= tm) { melhor = a; tm = ta; }
    });
    return melhor;
  }

  /** Abastecimento imediatamente anterior a um dado abastecimento. */
  function abastecimentoAnterior(abastecimentos, ref) {
    var t = parseData(ref.data);
    var melhor = null, tm = -Infinity;
    abastecimentos.forEach(function (a) {
      if (a.excluido || a.id === ref.id) return;
      var ta = parseData(a.data);
      if (ta < t && ta > tm) { melhor = a; tm = ta; }
    });
    return melhor;
  }

  /** Status sugerido para um tanque: transição se trocou de combustível e não estava na reserva. */
  function statusSugerido(abastecimentos, novo) {
    var ant = abastecimentoAnterior(abastecimentos, novo);
    if (!ant || ant.combustivel === novo.combustivel || novo.reserva) return 'puro';
    return 'transicao';
  }

  /** Trechos com o combustível do tanque anexado; filtra excluídos. */
  function trechosComCombustivel(trechos, abastecimentos) {
    var porId = {};
    abastecimentos.forEach(function (a) { porId[a.id] = a; });
    var out = [];
    trechos.forEach(function (t) {
      if (t.excluido) return;
      var a = porId[t.abastecimento_id];
      if (!a || a.excluido) return;
      var km = num(t.km), kmL = num(t.km_l);
      if (!(km > 0) || !(kmL > 0)) return;
      out.push({
        id: t.id, data: t.data, tipo: t.tipo, rota: t.rota || '', km: km, kmL: kmL,
        combustivel: a.combustivel,
        valido: t.incluir !== false && a.status === 'puro'
      });
    });
    return out;
  }

  /** Trechos que entram no cálculo, opcionalmente a partir de uma data (ms). */
  function trechosValidos(trechos, abastecimentos, opts) {
    var desde = opts && opts.desde;
    return trechosComCombustivel(trechos, abastecimentos).filter(function (t) {
      return t.valido && (!desde || parseData(t.data) >= desde);
    });
  }

  /** Estatística de um grupo de trechos: km/L ponderado pela distância e incerteza. */
  function estatGrupo(lista) {
    var km = 0, litros = 0, n = lista.length;
    lista.forEach(function (t) { km += t.km; litros += t.km / t.kmL; });
    if (!n || !(litros > 0)) return { n: 0, km: 0, litros: 0, kmL: null, dp: null, erroRel: null };
    var kmL = km / litros;
    // dispersão ponderada por km em torno da média aritmética ponderada
    var mw = 0, sw2 = 0;
    lista.forEach(function (t) { mw += t.km * t.kmL; sw2 += t.km * t.km; });
    mw /= km;
    var v = 0;
    lista.forEach(function (t) { v += t.km * Math.pow(t.kmL - mw, 2); });
    v /= km;
    var dp = Math.sqrt(v);
    var nEf = (km * km) / sw2;               // nº efetivo de amostras
    var erroRel = n > 1 ? (dp / Math.sqrt(nEf)) / kmL : null;
    return { n: n, km: km, litros: litros, kmL: kmL, dp: dp, erroRel: erroRel };
  }

  /** Matriz combustível × tipo de uso. */
  function matriz(validos) {
    var m = {};
    COMBUSTIVEIS.forEach(function (c) {
      m[c] = {};
      TIPOS.forEach(function (tp) {
        m[c][tp] = estatGrupo(validos.filter(function (t) { return t.combustivel === c && t.tipo === tp; }));
      });
      m[c].Geral = estatGrupo(validos.filter(function (t) { return t.combustivel === c; }));
    });
    return m;
  }

  function suficiente(g, cfg) {
    return g.n >= (cfg.minTrechos || 3) && g.km >= (cfg.minKm || 300);
  }

  /** Fração de km em estrada (perfil de uso). Usa todos os trechos não excluídos. */
  function perfilEstrada(trechosCC, opts) {
    opts = opts || {};
    var agora = opts.agora || Date.now();
    var dias = opts.dias || 90;
    function frac(lista) {
      var e = 0, tot = 0;
      lista.forEach(function (t) { tot += t.km; if (t.tipo === 'Estrada') e += t.km; });
      return tot > 0 ? e / tot : null;
    }
    var recentes = trechosCC.filter(function (t) { return parseData(t.data) >= agora - dias * 864e5; });
    var f = frac(recentes);
    if (f === null) f = frac(trechosCC);
    return f === null ? 0.5 : f;
  }

  /** Razões de rendimento E/G por tipo de uso, com fallback e incerteza. */
  function razoes(m, cfg) {
    cfg = cfg || {};
    var r = {};
    TIPOS.forEach(function (tp) {
      var g = m.Gasolina[tp], e = m.Etanol[tp];
      if (suficiente(g, cfg) && suficiente(e, cfg)) {
        var rel = (g.erroRel !== null && e.erroRel !== null)
          ? Math.sqrt(g.erroRel * g.erroRel + e.erroRel * e.erroRel) : null;
        r[tp] = { R: e.kmL / g.kmL, fonte: 'dados', erroRel: rel };
      }
    });
    var geralOk = suficiente(m.Gasolina.Geral, cfg) && suficiente(m.Etanol.Geral, cfg);
    TIPOS.forEach(function (tp) {
      if (r[tp]) return;
      var outro = tp === 'Estrada' ? 'Cidade' : 'Estrada';
      if (r[outro] && r[outro].fonte === 'dados') {
        r[tp] = { R: r[outro].R, fonte: 'outroTipo', erroRel: r[outro].erroRel };
      } else if (geralOk) {
        r[tp] = { R: m.Etanol.Geral.kmL / m.Gasolina.Geral.kmL, fonte: 'geral', erroRel: null };
      } else {
        r[tp] = { R: RAZAO_PADRAO, fonte: 'padrao', erroRel: null };
      }
    });
    return r;
  }

  /** km/L estimado por combustível e tipo: dado medido ou derivado pela razão. */
  function kmLEstimados(m, r) {
    var k = { Gasolina: {}, Etanol: {} };
    TIPOS.forEach(function (tp) {
      var g = m.Gasolina[tp].kmL, e = m.Etanol[tp].kmL, R = r[tp].R;
      if (g === null && e !== null) g = e / R;
      if (e === null && g !== null) e = g * R;
      k.Gasolina[tp] = g; k.Etanol[tp] = e;
    });
    // tipo sem nenhum dado: herda do outro tipo (melhor que nada para custo/km)
    COMBUSTIVEIS.forEach(function (c) {
      if (k[c].Estrada === null) k[c].Estrada = k[c].Cidade;
      if (k[c].Cidade === null) k[c].Cidade = k[c].Estrada;
    });
    return k;
  }

  /** Média harmônica pelo perfil: km/L de um tanque que roda s em estrada e (1−s) na cidade. */
  function kmLCombinado(kEstrada, kCidade, s) {
    if (!(kEstrada > 0) || !(kCidade > 0)) return null;
    return 1 / (s / kEstrada + (1 - s) / kCidade);
  }

  function razaoCombinada(r, k, s) {
    var g = kmLCombinado(k.Gasolina.Estrada, k.Gasolina.Cidade, s);
    var e = kmLCombinado(k.Etanol.Estrada, k.Etanol.Cidade, s);
    if (g && e) return e / g;
    return s * r.Estrada.R + (1 - s) * r.Cidade.R;
  }

  /** Decisão a partir de preços e razão de rendimento. */
  function decidir(precoG, precoE, R, tol, erroRel) {
    precoG = num(precoG); precoE = num(precoE);
    if (!(precoG > 0) || !(precoE > 0) || !(R > 0)) return null;
    tol = tol === undefined ? 0.02 : tol;
    var P = precoE / precoG;
    var escolha = P < R * (1 - tol) ? 'Etanol' : P > R * (1 + tol) ? 'Gasolina' : 'Empate';
    var faixa = erroRel ? Math.max(erroRel, tol) : tol;
    var apertada = escolha !== 'Empate' && Math.abs(P - R) <= R * faixa;
    return {
      escolha: escolha, P: P, R: R, apertada: apertada,
      precoLimiteEtanol: R * precoG       // etanol compensa até este preço
    };
  }

  /** Custos e economia para um par de km/L combinados. */
  function economia(precoG, precoE, kmLG, kmLE, tanqueL, escolha) {
    precoG = num(precoG); precoE = num(precoE);
    if (!(kmLG > 0) || !(kmLE > 0) || !(precoG > 0) || !(precoE > 0)) return null;
    var cG = precoG / kmLG, cE = precoE / kmLE;
    var res = { custoKmG: cG, custoKmE: cE, por1000: Math.abs(cG - cE) * 1000, porTanque: null };
    if (tanqueL > 0 && escolha !== 'Empate') {
      var autonomia = tanqueL * (escolha === 'Etanol' ? kmLE : kmLG);
      res.porTanque = autonomia * Math.abs(cG - cE);
    }
    return res;
  }

  /** Nível de confiança geral. */
  function confianca(r) {
    var fs = [r.Estrada.fonte, r.Cidade.fonte];
    if (fs[0] === 'dados' && fs[1] === 'dados') return 'alta';
    if (fs[0] === 'padrao' && fs[1] === 'padrao') return 'sem-dados';
    return 'parcial';
  }

  /** Análise completa para a tela Posto. */
  function analisar(estado, precoG, precoE, opts) {
    opts = opts || {};
    var cfg = estado.config || {};
    var tcc = trechosComCombustivel(estado.trechos, estado.abastecimentos);
    var validos = tcc.filter(function (t) { return t.valido; });
    var m = matriz(validos);
    var r = razoes(m, cfg);
    var k = kmLEstimados(m, r);
    var sHab = perfilEstrada(tcc, { agora: opts.agora });
    var s = opts.perfil === 'estrada' ? 0.8 : opts.perfil === 'cidade' ? 0.2 : sHab;
    var R = razaoCombinada(r, k, s);
    var erroRel = (r.Estrada.erroRel !== null && r.Cidade.erroRel !== null)
      ? s * r.Estrada.erroRel + (1 - s) * r.Cidade.erroRel : null;
    var tol = cfg.tolerancia !== undefined ? cfg.tolerancia : 0.02;
    var dec = decidir(precoG, precoE, R, tol, erroRel);
    var kmLG = kmLCombinado(k.Gasolina.Estrada, k.Gasolina.Cidade, s);
    var kmLE = kmLCombinado(k.Etanol.Estrada, k.Etanol.Cidade, s);
    return {
      matriz: m, razoes: r, kmL: k, perfilHabitual: sHab, perfil: s, R: R,
      confianca: confianca(r),
      decisao: dec,
      porTipo: {
        Estrada: decidir(precoG, precoE, r.Estrada.R, tol, r.Estrada.erroRel),
        Cidade: decidir(precoG, precoE, r.Cidade.R, tol, r.Cidade.erroRel)
      },
      kmLGComb: kmLG, kmLEComb: kmLE,
      economia: dec ? economia(precoG, precoE, kmLG, kmLE, num(cfg.tanqueL), dec.escolha) : null
    };
  }

  /** Comparação numa rota salva: E × G. */
  function estatRota(validos, rota) {
    var l = validos.filter(function (t) { return t.rota === rota; });
    var g = estatGrupo(l.filter(function (t) { return t.combustivel === 'Gasolina'; }));
    var e = estatGrupo(l.filter(function (t) { return t.combustivel === 'Etanol'; }));
    return { Gasolina: g, Etanol: e, R: g.kmL && e.kmL ? e.kmL / g.kmL : null };
  }

  /** Gasto registrado e economia estimada por ter escolhido o combustível de cada tanque. */
  function gastos(abastecimentos, kmLGeral) {
    var total = 0, econ = 0, nEcon = 0;
    abastecimentos.forEach(function (a) {
      if (a.excluido) return;
      var p = num(a.preco_litro), l = num(a.litros), po = num(a.preco_outro);
      if (!(p > 0) || !(l > 0)) return;
      total += p * l;
      var kG = kmLGeral.Gasolina, kE = kmLGeral.Etanol;
      if (po > 0 && kG > 0 && kE > 0) {
        var eu = a.combustivel === 'Etanol';
        var kmRodaveis = l * (eu ? kE : kG);
        var custoOutro = kmRodaveis * (po / (eu ? kG : kE));
        econ += custoOutro - p * l;
        nEcon++;
      }
    });
    return { total: total, economia: econ, nEconomia: nEcon };
  }

  var Calc = {
    COMBUSTIVEIS: COMBUSTIVEIS, TIPOS: TIPOS, RAZAO_PADRAO: RAZAO_PADRAO,
    num: num, parseData: parseData,
    abastecimentoNaData: abastecimentoNaData, abastecimentoAnterior: abastecimentoAnterior,
    statusSugerido: statusSugerido,
    trechosComCombustivel: trechosComCombustivel, trechosValidos: trechosValidos,
    estatGrupo: estatGrupo, matriz: matriz, suficiente: suficiente,
    perfilEstrada: perfilEstrada, razoes: razoes, kmLEstimados: kmLEstimados,
    kmLCombinado: kmLCombinado, razaoCombinada: razaoCombinada,
    decidir: decidir, economia: economia, confianca: confianca, analisar: analisar,
    estatRota: estatRota, gastos: gastos
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Calc;
  else root.Calc = Calc;
})(this);
