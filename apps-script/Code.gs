/**
 * Etanol ou Gasolina? — base de dados na planilha Google (versão 2).
 * Cole este arquivo em Extensões › Apps Script da sua planilha. Veja INSTALACAO.md.
 */

// 1) TROQUE pela sua chave secreta (a mesma que você vai digitar no app).
const CHAVE = 'TROQUE-ESTA-CHAVE';

const VERSAO = 2;

// Colunas de cada aba — mantenha igual a js/storage.js
const ABAS = {
  Trechos: ['id', 'data', 'combustivel', 'tipo', 'rota', 'km', 'km_l', 'odometro', 'incluir', 'obs',
    'atualizado_em', 'excluido'],
  Rotas: ['id', 'nome', 'km_aprox', 'atualizado_em', 'excluido'],
  Config: ['chave', 'valor'],
};
const CHAVE_REGISTRO = { Trechos: 'id', Rotas: 'id', Config: 'chave' };

/* ------------------------------------------------------------------ */
/* Rode esta função pelo editor (botão Executar) ao instalar e sempre  */
/* que colar uma versão nova deste script. Ela não apaga seus dados.   */
/* ------------------------------------------------------------------ */
function setup() {
  if (CHAVE === 'TROQUE-ESTA-CHAVE') throw new Error('Troque a CHAVE no topo do script antes de rodar o setup.');
  const ss = SpreadsheetApp.getActive();
  migrarV1_(ss);
  Object.keys(ABAS).forEach(function (nome) {
    const sh = ss.getSheetByName(nome) || ss.insertSheet(nome);
    const cols = ABAS[nome];
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  colunaLitros_(ss.getSheetByName('Trechos'));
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
    Object.keys(ABAS).forEach(function (nome) {
      const sh = ss.getSheetByName(nome);
      abas[nome] = sh ? lerAba_(sh, ABAS[nome].length, tz) : [];
    });
    return json_({ ok: true, versao: VERSAO, abas: abas });
  } catch (err) {
    return json_({ ok: false, erro: String(err.message || err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const corpo = JSON.parse(e.postData.contents);
    autenticar_(corpo.chave);
    if (corpo.versao !== VERSAO) throw new Error('O app está desatualizado. Feche e abra o app de novo para carregar a versão nova.');
    lock.waitLock(20000);
    const ss = SpreadsheetApp.getActive();
    const porAba = {};
    (corpo.itens || []).forEach(function (it) {
      if (!ABAS[it.aba]) return;
      (porAba[it.aba] = porAba[it.aba] || []).push(it.linha);
    });
    let n = 0;
    Object.keys(porAba).forEach(function (nome) { n += gravarLinhas_(ss.getSheetByName(nome), nome, porAba[nome]); });
    return json_({ ok: true, versao: VERSAO, gravados: n });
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

function ehData_(v) { return Object.prototype.toString.call(v) === '[object Date]'; }

/** Última linha com id preenchido (a coluna automática não conta). */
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

/** Lê a aba como objetos, usando o cabeçalho da própria aba. */
function lerAba_(sh, nCols, tz) {
  const ult = ultimaLinha_(sh);
  if (ult < 2) return [];
  const cab = sh.getRange(1, 1, 1, nCols).getValues()[0];
  return sh.getRange(2, 1, ult - 1, nCols).getValues()
    .filter(function (r) { return r[0] !== ''; })
    .map(function (r) {
      const o = {};
      cab.forEach(function (c, i) {
        let v = r[i];
        if (tz && ehData_(v)) v = Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm');
        o[c] = v;
      });
      return o;
    });
}

function letra_(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function col_(nome, c) { return letra_(ABAS[nome].indexOf(c) + 1); }

/**
 * Versão 1 tinha a aba Abastecimentos e, em Trechos, a coluna abastecimento_id.
 * Reescreve Trechos no formato novo (combustível no próprio trecho) e guarda a aba antiga renomeada.
 */
function migrarV1_(ss) {
  const sh = ss.getSheetByName('Trechos');
  if (!sh || sh.getLastRow() < 1) return;
  const cabAntigo = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  if (cabAntigo.indexOf('abastecimento_id') < 0) return;

  const abSh = ss.getSheetByName('Abastecimentos');
  const tanques = {};
  if (abSh) {
    const cabA = abSh.getRange(1, 1, 1, abSh.getLastColumn()).getValues()[0];
    lerAba_(abSh, cabA.length, null).forEach(function (a) { tanques[String(a.id)] = a; });
  }
  const antigos = lerAba_(sh, cabAntigo.length, null);
  const novos = antigos.map(function (t) {
    const a = tanques[String(t.abastecimento_id)];
    const foraDoCalculo = !a || a.excluido === 'SIM' || (a.status && a.status !== 'puro');
    const n = {};
    ABAS.Trechos.forEach(function (c) { n[c] = t[c] === undefined ? '' : t[c]; });
    n.combustivel = a ? a.combustivel : '';
    if (foraDoCalculo) n.incluir = 'NAO';
    return ABAS.Trechos.map(function (c) { return n[c]; });
  });

  sh.clear();
  sh.getRange(1, 1, 1, ABAS.Trechos.length).setValues([ABAS.Trechos]);
  if (novos.length) sh.getRange(2, 1, novos.length, ABAS.Trechos.length).setValues(novos);
  if (abSh) abSh.setName('Abastecimentos (antigo)');
}

/** Coluna calculada à direita de Trechos: litros estimados (km ÷ km/L). */
function colunaLitros_(sh) {
  const base = ABAS.Trechos.length;
  const km = col_('Trechos', 'km'), kml = col_('Trechos', 'km_l');
  sh.getRange(1, base + 1, 1, 3).clearContent();   // limpa colunas automáticas da versão 1
  sh.getRange(1, base + 1).setFormula('={"litros_est (auto)";ARRAYFORMULA(IF(A2:A="","",IFERROR(' +
    km + '2:' + km + '/' + kml + '2:' + kml + ',"")))}');
  sh.getRange(1, base + 1).setFontWeight('bold').setFontColor('#5d6b78');
}

/** Aba Resumo: matriz combustível × tipo de uso só com fórmulas. */
function criarResumo_(ss) {
  const sh = ss.getSheetByName('Resumo') || ss.insertSheet('Resumo', 0);
  sh.clear();
  const T = function (c) { const l = col_('Trechos', c); return 'Trechos!' + l + ':' + l; };
  const LIT = 'Trechos!' + letra_(ABAS.Trechos.length + 1) + ':' + letra_(ABAS.Trechos.length + 1);
  const VALIDO = T('incluir') + ',"SIM",' + T('excluido') + ',"<>SIM"';

  sh.getRange('A1').setValue('Resumo calculado automaticamente (não edite esta aba)').setFontWeight('bold');
  sh.getRange('A3:F3').setValues([['Combustível', 'Tipo de uso', 'Trechos', 'km', 'Litros estimados', 'km/L']]).setFontWeight('bold');
  const grupos = [['Gasolina', 'Estrada'], ['Gasolina', 'Cidade'], ['Etanol', 'Estrada'], ['Etanol', 'Cidade']];
  grupos.forEach(function (g, i) {
    const r = 4 + i;
    const crit = T('combustivel') + ',A' + r + ',' + T('tipo') + ',B' + r + ',' + VALIDO;
    sh.getRange(r, 1, 1, 2).setValues([g]);
    sh.getRange(r, 3).setFormula('=COUNTIFS(' + crit + ')');
    sh.getRange(r, 4).setFormula('=SUMIFS(' + T('km') + ',' + crit + ')');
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
  sh.getRange('C11').setFormula('=IF(B11="","","Na estrada, etanol compensa se custar até "&TEXT(B11,"0.0%")&" da gasolina")');
  sh.getRange('C12').setFormula('=IF(B12="","","Na cidade, etanol compensa se custar até "&TEXT(B12,"0.0%")&" da gasolina")');
  sh.getRange('B11:B12').setNumberFormat('0.0%');
  sh.setColumnWidth(1, 230);
  sh.autoResizeColumns(2, 5);
}
