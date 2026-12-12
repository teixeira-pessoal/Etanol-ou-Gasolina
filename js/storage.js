/* Armazenamento local (localStorage) espelhando as abas da planilha + fila de envio. */
(function (root) {
  'use strict';

  var CHAVE_LS = 'etanol-ou-gasolina.v1';
  var ESQUEMA = 1;

  /* Colunas de cada aba — mantenha igual a apps-script/Code.gs */
  var COLUNAS = {
    Abastecimentos: ['id', 'data', 'combustivel', 'preco_litro', 'litros', 'preco_outro', 'tanque_cheio',
      'reserva', 'status', 'obs', 'atualizado_em', 'excluido'],
    Trechos: ['id', 'abastecimento_id', 'data', 'tipo', 'rota', 'km', 'km_l', 'odometro', 'incluir', 'obs',
      'atualizado_em', 'excluido'],
    Rotas: ['id', 'nome', 'km_aprox', 'atualizado_em', 'excluido'],
    Config: ['chave', 'valor']
  };
  var BOOLEANOS = ['tanque_cheio', 'reserva', 'incluir', 'excluido'];
  var NUMEROS = ['preco_litro', 'litros', 'preco_outro', 'km', 'km_l', 'odometro', 'km_aprox'];

  var CONFIG_PADRAO = {
    veiculo: 'Meu carro', tanqueL: 50, tolerancia: 0.02, minTrechos: 3, minKm: 300, rotaPadrao: ''
  };

  var estado = null;

  function vazio() {
    return {
      esquema: ESQUEMA,
      config: Object.assign({}, CONFIG_PADRAO),
      abastecimentos: [], trechos: [], rotas: [],
      ultimosPrecos: { Gasolina: '', Etanol: '', data: '' },
      fila: [],
      sync: { url: '', chave: '', ultimoOk: '', ultimoErro: '' }
    };
  }

  function carregar() {
    try {
      var s = localStorage.getItem(CHAVE_LS);
      estado = s ? JSON.parse(s) : vazio();
    } catch (e) { estado = vazio(); }
    var base = vazio();
    Object.keys(base).forEach(function (k) { if (estado[k] === undefined) estado[k] = base[k]; });
    estado.config = Object.assign({}, CONFIG_PADRAO, estado.config);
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
    var e = get();
    e.fila = e.fila.filter(function (it) { return !(it.aba === aba && it.linha[k] === linha[k]); });
    e.fila.push({ aba: aba, linha: linha, seq: Date.now() + Math.random() });
  }

  /* ---------- operações ---------- */
  function lista(aba) {
    var e = get();
    return aba === 'Abastecimentos' ? e.abastecimentos : aba === 'Trechos' ? e.trechos : e.rotas;
  }

  function gravar(aba, obj) {
    var l = lista(aba);
    obj.atualizado_em = agora();
    var i = l.findIndex(function (x) { return x.id === obj.id; });
    if (i >= 0) l[i] = obj; else l.push(obj);
    enfileirar(aba, obj);
  }

  function excluir(aba, id) {
    var o = lista(aba).find(function (x) { return x.id === id; });
    if (!o) return;
    o.excluido = true;
    gravar(aba, o);
  }

  /** Reatribui cada trecho ao tanque vigente na sua data (após criar/editar/excluir abastecimento). */
  function reatribuirTrechos() {
    var e = get();
    e.trechos.forEach(function (t) {
      if (t.excluido) return;
      var a = Calc.abastecimentoNaData(e.abastecimentos, t.data);
      var novo = a ? a.id : '';
      if (novo !== t.abastecimento_id) { t.abastecimento_id = novo; gravar('Trechos', t); }
    });
  }

  function salvarAbastecimento(obj) {
    if (!obj.id) obj.id = uid('A');
    gravar('Abastecimentos', obj);
    reatribuirTrechos();
    salvar();
    return obj;
  }

  function salvarTrecho(obj) {
    if (!obj.id) obj.id = uid('T');
    var a = Calc.abastecimentoNaData(get().abastecimentos, obj.data);
    obj.abastecimento_id = a ? a.id : '';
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
    excluir(aba, id);
    if (aba === 'Abastecimentos') reatribuirTrechos();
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
    e.abastecimentos.forEach(function (o) { enfileirar('Abastecimentos', o); });
    e.trechos.forEach(function (o) { enfileirar('Trechos', o); });
    e.rotas.forEach(function (o) { enfileirar('Rotas', o); });
    Object.keys(e.config).forEach(function (k) { enfileirar('Config', { chave: k, valor: e.config[k] }); });
    salvar();
  }

  /** Substitui a base local pelas abas vindas da planilha. */
  function restaurar(abas) {
    var e = get();
    e.abastecimentos = (abas.Abastecimentos || []).map(function (l) { return deLinha('Abastecimentos', l); })
      .filter(function (o) { return o.id; });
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
    var regs = aba === 'Config'
      ? Object.keys(get().config).map(function (k) { return { chave: k, valor: get().config[k] }; })
      : lista(aba);
    var esc = function (v) {
      v = v === undefined || v === null ? '' : String(v);
      return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    var linhas = [cols.join(';')];
    regs.forEach(function (o) {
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
      esquema: ESQUEMA, exportado_em: agora(), config: e.config,
      abastecimentos: e.abastecimentos, trechos: e.trechos, rotas: e.rotas
    }, null, 2);
  }

  function importarJSON(texto) {
    var d = JSON.parse(texto);
    if (!d || !Array.isArray(d.trechos) || !Array.isArray(d.abastecimentos)) throw new Error('Arquivo não é um backup desta ferramenta.');
    var e = get();
    e.config = Object.assign({}, CONFIG_PADRAO, d.config || {});
    e.abastecimentos = d.abastecimentos; e.trechos = d.trechos; e.rotas = d.rotas || [];
    salvar();
  }

  root.Store = {
    COLUNAS: COLUNAS, CONFIG_PADRAO: CONFIG_PADRAO,
    carregar: carregar, salvar: salvar, get: get, agora: agora, formatarData: formatarData, uid: uid,
    paraLinha: paraLinha, deLinha: deLinha, ativos: ativos,
    salvarAbastecimento: salvarAbastecimento, salvarTrecho: salvarTrecho, salvarRota: salvarRota,
    excluirRegistro: excluirRegistro, salvarConfig: salvarConfig, reatribuirTrechos: reatribuirTrechos,
    enfileirarTudo: enfileirarTudo, restaurar: restaurar, apagarTudo: apagarTudo,
    csv: csv, backupJSON: backupJSON, importarJSON: importarJSON
  };
})(this);
