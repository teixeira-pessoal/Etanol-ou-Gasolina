/* Armazenamento local (localStorage) espelhando as abas da planilha + fila de envio. */
(function (root) {
  'use strict';

  var CHAVE_LS = 'etanol-ou-gasolina.v1';
  var ESQUEMA = 2;   // 2: combustível no próprio trecho, sem abastecimentos

  /* Colunas de cada aba — mantenha igual a apps-script/Code.gs */
  var COLUNAS = {
    Trechos: ['id', 'data', 'combustivel', 'tipo', 'rota', 'km', 'km_l', 'odometro', 'incluir', 'obs',
      'atualizado_em', 'excluido'],
    Rotas: ['id', 'nome', 'km_aprox', 'atualizado_em', 'excluido'],
    Config: ['chave', 'valor']
  };
  var BOOLEANOS = ['incluir', 'excluido'];
  var NUMEROS = ['km', 'km_l', 'odometro', 'km_aprox'];

  var CONFIG_PADRAO = {
    veiculo: 'Meu carro', tanqueL: 50, tolerancia: 0.02, minTrechos: 3, minKm: 300, rotaPadrao: ''
  };

  var estado = null;

  function vazio() {
    return {
      esquema: ESQUEMA,
      config: Object.assign({}, CONFIG_PADRAO),
      trechos: [], rotas: [],
      ultimosPrecos: { Gasolina: '', Etanol: '', data: '' },
      fila: [],
      sync: { url: '', chave: '', ultimoOk: '', ultimoErro: '', versaoPlanilha: 0 }
    };
  }

  /**
   * Formato antigo (esquema 1): cada trecho apontava para um abastecimento, que tinha o combustível.
   * Copia o combustível para o trecho; trechos de tanque com mistura ou excluído ficam fora do cálculo.
   */
  function migrarTrechosV1(trechos, abastecimentos) {
    var porId = {};
    (abastecimentos || []).forEach(function (a) { porId[a.id] = a; });
    return trechos.map(function (t) {
      if (t.combustivel) return t;
      var a = porId[t.abastecimento_id];
      var n = Object.assign({}, t, { combustivel: a ? a.combustivel : '' });
      if (!a || a.excluido || (a.status && a.status !== 'puro')) n.incluir = false;
      delete n.abastecimento_id;
      return n;
    });
  }

  function carregar() {
    try {
      var s = localStorage.getItem(CHAVE_LS);
      estado = s ? JSON.parse(s) : vazio();
    } catch (e) { estado = vazio(); }
    var base = vazio();
    Object.keys(base).forEach(function (k) { if (estado[k] === undefined) estado[k] = base[k]; });
    estado.config = Object.assign({}, CONFIG_PADRAO, estado.config);
    if (!estado.esquema || estado.esquema < 2) {
      estado.trechos = migrarTrechosV1(estado.trechos, estado.abastecimentos);
      delete estado.abastecimentos;
      estado.fila = [];
      estado.esquema = ESQUEMA;
      estado.trechos.forEach(function (t) { enfileirar('Trechos', t); });  // colunas mudaram: reenviar
      estado.rotas.forEach(function (r) { enfileirar('Rotas', r); });
      localStorage.setItem(CHAVE_LS, JSON.stringify(estado));
    }
    return estado;
  }

  /** silencioso = true: grava sem disparar novo envio (usado pela própria sincronização). */
  function salvar(silencioso) {
    localStorage.setItem(CHAVE_LS, JSON.stringify(estado));
    if (!silencioso && root.dispatchEvent) root.dispatchEvent(new CustomEvent('dados-salvos'));
  }

  function get() { return estado || carregar(); }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function formatarData(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function agora() { return formatarData(new Date()); }

  function uid(prefixo) {
    var d = new Date();
    return prefixo + '-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' +
      pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + '-' +
      Math.random().toString(36).slice(2, 6);
  }

  /* ---------- conversão objeto <-> linha de planilha ---------- */
  function paraLinha(aba, obj) {
    var linha = {};
    COLUNAS[aba].forEach(function (c) {
      var v = obj[c];
      if (BOOLEANOS.indexOf(c) >= 0) v = v ? 'SIM' : 'NAO';
      else if (NUMEROS.indexOf(c) >= 0) { v = Calc.num(v); v = isNaN(v) ? '' : v; }
      else if (v === undefined || v === null) v = '';
      linha[c] = v;
    });
    return linha;
  }

  function deLinha(aba, linha) {
    var obj = {};
    COLUNAS[aba].forEach(function (c) {
      var v = linha[c];
      if (BOOLEANOS.indexOf(c) >= 0) obj[c] = String(v).toUpperCase() === 'SIM' || v === true;
      else if (NUMEROS.indexOf(c) >= 0) { v = Calc.num(v); obj[c] = isNaN(v) ? '' : v; }
      else obj[c] = v === undefined || v === null ? '' : String(v);
    });
    // datas que voltem como ISO com fuso (ex.: 2026-10-02T13:00:00.000Z) viram hora local "AAAA-MM-DD HH:MM"
    ['data', 'atualizado_em'].forEach(function (c) {
      if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(obj[c] || '')) {
        var d = new Date(obj[c]);
        if (!isNaN(d)) obj[c] = formatarData(d);
      }
    });
    return obj;
  }

  /* ---------- fila de envio ---------- */
  function chaveRegistro(aba) { return aba === 'Config' ? 'chave' : 'id'; }

  function enfileirar(aba, obj) {
    var linha = paraLinha(aba, obj);
    var k = chaveRegistro(aba);
    var e = estado;
    e.fila = e.fila.filter(function (it) { return !(it.aba === aba && it.linha[k] === linha[k]); });
    e.fila.push({ aba: aba, linha: linha, seq: Date.now() + Math.random() });
  }

  /* ---------- operações ---------- */
  function lista(aba) { return aba === 'Trechos' ? get().trechos : get().rotas; }

  function gravar(aba, obj) {
    var l = lista(aba);
    obj.atualizado_em = agora();
    var i = l.findIndex(function (x) { return x.id === obj.id; });
    if (i >= 0) l[i] = obj; else l.push(obj);
    enfileirar(aba, obj);
  }

  function salvarTrecho(obj) {
    if (!obj.id) obj.id = uid('T');
    gravar('Trechos', obj);
    salvar();
    return obj;
  }

  function salvarRota(obj) {
    if (!obj.id) obj.id = uid('R');
    gravar('Rotas', obj);
    salvar();
    return obj;
  }

  function excluirRegistro(aba, id) {
    var o = lista(aba).find(function (x) { return x.id === id; });
    if (!o) return;
    o.excluido = true;
    gravar(aba, o);
    salvar();
  }

  function salvarConfig(cfg) {
    var e = get();
    e.config = Object.assign({}, e.config, cfg);
    Object.keys(e.config).forEach(function (k) { enfileirar('Config', { chave: k, valor: e.config[k] }); });
    salvar();
  }

  function ativos(aba) { return lista(aba).filter(function (x) { return !x.excluido; }); }

  /** Coloca toda a base na fila (primeira configuração da planilha). */
  function enfileirarTudo() {
    var e = get();
    e.trechos.forEach(function (o) { enfileirar('Trechos', o); });
    e.rotas.forEach(function (o) { enfileirar('Rotas', o); });
    Object.keys(e.config).forEach(function (k) { enfileirar('Config', { chave: k, valor: e.config[k] }); });
    salvar();
  }

  /** Substitui a base local pelas abas vindas da planilha. */
  function restaurar(abas) {
    var e = get();
    e.trechos = (abas.Trechos || []).map(function (l) { return deLinha('Trechos', l); })
      .filter(function (o) { return o.id; });
    e.rotas = (abas.Rotas || []).map(function (l) { return deLinha('Rotas', l); })
      .filter(function (o) { return o.id; });
    var cfg = Object.assign({}, CONFIG_PADRAO);
    (abas.Config || []).forEach(function (l) {
      if (!l.chave) return;
      var v = l.valor;
      cfg[l.chave] = typeof CONFIG_PADRAO[l.chave] === 'number' ? Calc.num(v) : String(v);
    });
    e.config = cfg;
    e.fila = [];
    salvar();
  }

  function apagarTudo() {
    var sync = get().sync;
    estado = vazio();
    estado.sync = sync;
    salvar();
  }

  /* ---------- exportação ---------- */
  function csv(aba) {
    var cols = COLUNAS[aba];
    var esc = function (v) {
      v = v === undefined || v === null ? '' : String(v);
      return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    var linhas = [cols.join(';')];
    lista(aba).forEach(function (o) {
      var l = paraLinha(aba, o);
      linhas.push(cols.map(function (c) {
        var v = l[c];
        return esc(typeof v === 'number' ? String(v).replace('.', ',') : v);
      }).join(';'));
    });
    return '﻿' + linhas.join('\r\n');
  }

  function backupJSON() {
    var e = get();
    return JSON.stringify({
      esquema: ESQUEMA, exportado_em: agora(), config: e.config, trechos: e.trechos, rotas: e.rotas
    }, null, 2);
  }

  function importarJSON(texto) {
    var d = JSON.parse(texto);
    if (!d || !Array.isArray(d.trechos)) throw new Error('Arquivo não é um backup desta ferramenta.');
    var e = get();
    e.config = Object.assign({}, CONFIG_PADRAO, d.config || {});
    e.trechos = migrarTrechosV1(d.trechos, d.abastecimentos);
    e.rotas = d.rotas || [];
    salvar();
  }

  root.Store = {
    COLUNAS: COLUNAS, CONFIG_PADRAO: CONFIG_PADRAO,
    carregar: carregar, salvar: salvar, get: get, agora: agora, formatarData: formatarData, uid: uid,
    paraLinha: paraLinha, deLinha: deLinha, ativos: ativos,
    salvarTrecho: salvarTrecho, salvarRota: salvarRota, excluirRegistro: excluirRegistro,
    salvarConfig: salvarConfig, enfileirarTudo: enfileirarTudo, restaurar: restaurar, apagarTudo: apagarTudo,
    csv: csv, backupJSON: backupJSON, importarJSON: importarJSON
  };
})(this);
