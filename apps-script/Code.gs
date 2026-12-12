/**
 * Etanol ou Gasolina? — base de dados na planilha Google.
 * Cole este arquivo em Extensões › Apps Script da sua planilha. Veja INSTALACAO.md.
 */

// 1) TROQUE pela sua chave secreta (a mesma que você vai digitar no app).
const CHAVE = 'TROQUE-ESTA-CHAVE';

// Colunas de cada aba — mantenha igual a js/storage.js
const ABAS = {
  Abastecimentos: ['id', 'data', 'combustivel', 'preco_litro', 'litros', 'preco_outro', 'tanque_cheio',
    'reserva', 'status', 'obs', 'atualizado_em', 'excluido'],
  Trechos: ['id', 'abastecimento_id', 'data', 'tipo', 'rota', 'km', 'km_l', 'odometro', 'incluir', 'obs',
    'atualizado_em', 'excluido'],
  Rotas: ['id', 'nome', 'km_aprox', 'atualizado_em', 'excluido'],
  Config: ['chave', 'valor'],
};
const CHAVE_REGISTRO = { Abastecimentos: 'id', Trechos: 'id', Rotas: 'id', Config: 'chave' };

/* ------------------------------------------------------------------ */
/* Rode esta função uma vez pelo editor (botão Executar).               */
/* ------------------------------------------------------------------ */
function setup() {
  if (CHAVE === 'TROQUE-ESTA-CHAVE') throw new Error('Troque a CHAVE no topo do script antes de rodar o setup.');
  const ss = SpreadsheetApp.getActive();
  Object.keys(ABAS).forEach(function (nome) {
    const sh = ss.getSheetByName(nome) || ss.insertSheet(nome);
    const cols = ABAS[nome];
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  colunasAuxiliaresTrechos_(ss.getSheetByName('Trechos'));
  criarResumo_(ss);
  const padrao = ss.getSheetByName('Página1') || ss.getSheetByName('Sheet1');
  if (padrao && padrao.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(padrao);
  ss.setActiveSheet(ss.getSheetByName('Resumo'));
}

/* ---------------------------- Web app ---------------------------- */
function doGet(e) {
  try {
    autenticar_(e.parameter.chave);
    const ss = SpreadsheetApp.getActive();
    const tz = ss.getSpreadsheetTimeZone();
    const abas = {};
    Object.keys(ABAS).forEach(function (nome) { abas[nome] = lerAba_(ss.getSheetByName(nome), ABAS[nome], tz); });
    return json_({ ok: true, abas: abas });
  } catch (err) {
    return json_({ ok: false, erro: String(err.message || err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const corpo = JSON.parse(e.postData.contents);
    autenticar_(corpo.chave);
    lock.waitLock(20000);
    const ss = SpreadsheetApp.getActive();
    const porAba = {};
    (corpo.itens || []).forEach(function (it) {
      if (!ABAS[it.aba]) return;
      (porAba[it.aba] = porAba[it.aba] || []).push(it.linha);
    });
    let n = 0;
    Object.keys(porAba).forEach(function (nome) { n += gravarLinhas_(ss.getSheetByName(nome), nome, porAba[nome]); });
    return json_({ ok: true, gravados: n });
  } catch (err) {
    return json_({ ok: false, erro: String(err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

/* --------------------------- internos ---------------------------- */
function autenticar_(chave) {
  if (CHAVE === 'TROQUE-ESTA-CHAVE') throw new Error('Defina a CHAVE no script da planilha.');
  if (chave !== CHAVE) throw new Error('Chave incorreta.');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Última linha com id preenchido (as colunas automáticas não contam). */
function ultimaLinha_(sh) {
  const n = sh.getLastRow();
  if (n < 2) return 1;
  const ids = sh.getRange(2, 1, n - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] !== '') return i + 2;
  return 1;
}

function limpar_(v) {
  // impede que um texto digitado vire fórmula
  if (typeof v === 'string' && /^[=+\-@]/.test(v) && isNaN(Number(v))) return "'" + v;
  return v;
}

function gravarLinhas_(sh, nome, linhas) {
  const cols = ABAS[nome];
  const k = CHAVE_REGISTRO[nome];
  const ult = ultimaLinha_(sh);
  const idx = {};
  if (ult >= 2) {
    sh.getRange(2, 1, ult - 1, 1).getValues().forEach(function (r, i) { if (r[0] !== '') idx[String(r[0])] = i + 2; });
  }
  let proxima = ult + 1;
  linhas.forEach(function (l) {
    const id = String(l[k]);
    if (!id) return;
    const valores = [cols.map(function (c) { return limpar_(l[c] === undefined ? '' : l[c]); })];
    let r = idx[id];
    if (!r) { r = proxima++; idx[id] = r; }
    sh.getRange(r, 1, 1, cols.length).setValues(valores);
  });
  return linhas.length;
}

function lerAba_(sh, cols, tz) {
  const ult = ultimaLinha_(sh);
  if (ult < 2) return [];
  const cab = sh.getRange(1, 1, 1, cols.length).getValues()[0];
  return sh.getRange(2, 1, ult - 1, cols.length).getValues()
    .filter(function (r) { return r[0] !== ''; })
    .map(function (r) {
      const o = {};
      cab.forEach(function (c, i) {
        let v = r[i];
        if (Object.prototype.toString.call(v) === '[object Date]') v = Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm');
        o[c] = v;
      });
      return o;
    });
}

function letra_(nome, col) {
  let n = ABAS[nome].indexOf(col) + 1, s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** Colunas calculadas à direita da aba Trechos: combustível do tanque, se entra no cálculo e litros estimados. */
function colunasAuxiliaresTrechos_(sh) {
  const T = function (c) { return letra_('Trechos', c); };
  const A = function (c) { return letra_('Abastecimentos', c); };
  const base = ABAS.Trechos.length;
  const look = function (col, padrao) {
    return 'IFERROR(VLOOKUP(' + T('abastecimento_id') + '2:' + T('abastecimento_id') + ',{Abastecimentos!A2:A,Abastecimentos!' +
      A(col) + '2:' + A(col) + '},2,FALSE),"' + padrao + '")';
  };
  const id = 'A2:A';
  sh.getRange(1, base + 1).setFormula('={"combustivel (auto)";ARRAYFORMULA(IF(' + id + '="","",' + look('combustivel', '') + '))}');
  sh.getRange(1, base + 2).setFormula('={"valido (auto)";ARRAYFORMULA(IF(' + id + '="","",IF((' +
    T('incluir') + '2:' + T('incluir') + '="SIM")*(' + T('excluido') + '2:' + T('excluido') + '<>"SIM")*(' +
    look('status', '') + '="puro")*(' + look('excluido', 'SIM') + '<>"SIM"),"SIM","NAO")))}');
  sh.getRange(1, base + 3).setFormula('={"litros_est (auto)";ARRAYFORMULA(IF(' + id + '="","",IFERROR(' +
    T('km') + '2:' + T('km') + '/' + T('km_l') + '2:' + T('km_l') + ',"")))}');
  sh.getRange(1, base + 1, 1, 3).setFontWeight('bold').setFontColor('#5d6b78');
}

/** Aba Resumo: matriz combustível × tipo de uso só com fórmulas. */
function criarResumo_(ss) {
  const sh = ss.getSheetByName('Resumo') || ss.insertSheet('Resumo', 0);
  sh.clear();
  const base = ABAS.Trechos.length;
  const col = function (n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const COMB = 'Trechos!' + col(base + 1) + ':' + col(base + 1);
  const VAL = 'Trechos!' + col(base + 2) + ':' + col(base + 2);
  const LIT = 'Trechos!' + col(base + 3) + ':' + col(base + 3);
  const TIPO = 'Trechos!' + letra_('Trechos', 'tipo') + ':' + letra_('Trechos', 'tipo');
  const KM = 'Trechos!' + letra_('Trechos', 'km') + ':' + letra_('Trechos', 'km');
  const EXC = 'Trechos!' + letra_('Trechos', 'excluido') + ':' + letra_('Trechos', 'excluido');

  sh.getRange('A1').setValue('Resumo calculado automaticamente (não edite esta aba)').setFontWeight('bold');
  sh.getRange('A3:F3').setValues([['Combustível', 'Tipo de uso', 'Trechos', 'km', 'Litros estimados', 'km/L']]).setFontWeight('bold');
  const grupos = [['Gasolina', 'Estrada'], ['Gasolina', 'Cidade'], ['Etanol', 'Estrada'], ['Etanol', 'Cidade']];
  grupos.forEach(function (g, i) {
    const r = 4 + i;
    const crit = COMB + ',A' + r + ',' + TIPO + ',B' + r + ',' + VAL + ',"SIM"';
    sh.getRange(r, 1, 1, 2).setValues([g]);
    sh.getRange(r, 3).setFormula('=COUNTIFS(' + crit + ')');
    sh.getRange(r, 4).setFormula('=SUMIFS(' + KM + ',' + crit + ')');
    sh.getRange(r, 5).setFormula('=SUMIFS(' + LIT + ',' + crit + ')');
    sh.getRange(r, 6).setFormula('=IFERROR(D' + r + '/E' + r + ',"")');
  });
  sh.getRange('D4:E7').setNumberFormat('0.0');
  sh.getRange('F4:F7').setNumberFormat('0.00');

  sh.getRange('A10:C10').setValues([['Razão etanol / gasolina', 'Valor', 'Leitura']]).setFontWeight('bold');
  sh.getRange('A11').setValue('Estrada');
  sh.getRange('B11').setFormula('=IFERROR(F6/F4,"")');
  sh.getRange('A12').setValue('Cidade');
  sh.getRange('B12').setFormula('=IFERROR(F7/F5,"")');
  sh.getRange('A13').setValue('Perfil de uso (% km em estrada)');
  sh.getRange('B13').setFormula('=IFERROR(SUMIFS(' + KM + ',' + TIPO + ',"Estrada",' + EXC + ',"<>SIM")/SUMIFS(' + KM + ',' + EXC + ',"<>SIM"),"")');
  sh.getRange('A14').setValue('Combinada pelo perfil');
  sh.getRange('B14').setFormula('=IFERROR((1/(B13/F6+(1-B13)/F7))/(1/(B13/F4+(1-B13)/F5)),"")');
  sh.getRange('C11').setFormula('=IF(B11="","",TEXT(B11,"0%")&" — na estrada, etanol compensa se custar até isso da gasolina")');
  sh.getRange('C12').setFormula('=IF(B12="","",TEXT(B12,"0%")&" — na cidade")');
  sh.getRange('C14').setFormula('=IF(B14="","",TEXT(B14,"0%")&" — para o seu uso habitual")');
  sh.getRange('B11:B14').setNumberFormat('0.0%');
  sh.setColumnWidth(1, 230);
  sh.autoResizeColumns(2, 5);
}
