/* Sincronização com a planilha Google (Apps Script implantado como app da Web). */
(function (root) {
  'use strict';

  var enviando = false;
  var timer = null;

  function configurado() {
    var s = Store.get().sync;
    return !!(s.url && s.chave);
  }

  function pendentes() { return Store.get().fila.length; }

  function avisar() {
    root.dispatchEvent(new CustomEvent('sync-status'));
  }

  function status() {
    var s = Store.get().sync;
    if (!configurado()) return { tipo: 'off', texto: 'Planilha não configurada' };
    if (enviando) return { tipo: 'enviando', texto: 'Enviando…' };
    var n = pendentes();
    if (n && !navigator.onLine) return { tipo: 'pendente', texto: n + (n === 1 ? ' registro aguardando' : ' registros aguardando') + ' internet' };
    if (s.ultimoErro && n) return { tipo: 'erro', texto: s.ultimoErro };
    if (n) return { tipo: 'pendente', texto: n + (n === 1 ? ' registro pendente' : ' registros pendentes') };
    return { tipo: 'ok', texto: 'Planilha em dia' + (s.ultimoOk ? ' (' + s.ultimoOk.slice(5) + ')' : '') };
  }

  async function chamar(metodo, corpo) {
    var s = Store.get().sync;
    var url = s.url;
    var opts = { method: metodo, redirect: 'follow' };
    if (metodo === 'GET') {
      url += (url.indexOf('?') >= 0 ? '&' : '?') + 'chave=' + encodeURIComponent(s.chave) + '&t=' + Date.now();
    } else {
      // text/plain evita a requisição "preflight" de CORS, que o Apps Script não atende
      opts.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
      opts.body = JSON.stringify(Object.assign({ chave: s.chave }, corpo));
    }
    var resp = await fetch(url, opts);
    var texto = await resp.text();
    var dados;
    try { dados = JSON.parse(texto); } catch (e) {
      throw new Error('A planilha não respondeu como esperado. Confira a URL e se o script está implantado com acesso "Qualquer pessoa".');
    }
    if (!dados.ok) throw new Error(dados.erro || 'Erro na planilha');
    return dados;
  }

  var VERSAO_SCRIPT = 2;
  var MSG_SCRIPT_ANTIGO = 'O script da planilha é da versão antiga. Cole o Code.gs novo, rode setup e implante uma nova versão (veja INSTALACAO.md).';

  /** GET que confere se o script da planilha já é da versão atual. */
  async function lerPlanilha() {
    var d = await chamar('GET');
    var s = Store.get().sync;
    s.versaoPlanilha = d.versao || 1;
    Store.salvar(true);
    if (s.versaoPlanilha < VERSAO_SCRIPT) throw new Error(MSG_SCRIPT_ANTIGO);
    return d;
  }

  async function enviar() {
    if (enviando || !configurado() || !pendentes() || !navigator.onLine) { avisar(); return; }
    enviando = true; avisar();
    var e = Store.get();
    var lote = e.fila.slice(0, 200);
    try {
      if ((e.sync.versaoPlanilha || 0) < VERSAO_SCRIPT) await lerPlanilha();
      await chamar('POST', { acao: 'gravar', versao: VERSAO_SCRIPT, itens: lote.map(function (it) { return { aba: it.aba, linha: it.linha }; }) });
      var seqs = lote.map(function (it) { return it.seq; });
      e.fila = e.fila.filter(function (it) { return seqs.indexOf(it.seq) < 0; });
      e.sync.ultimoOk = Store.agora();
      e.sync.ultimoErro = '';
      Store.salvar(true);
    } catch (err) {
      e.sync.ultimoErro = err.message || String(err);
      Store.salvar(true);
    } finally {
      enviando = false; avisar();
    }
    if (pendentes() && !e.sync.ultimoErro) enviar();
  }

  function agendar() {
    clearTimeout(timer);
    timer = setTimeout(enviar, 1500);
  }

  async function testar() {
    return lerPlanilha();
  }

  async function restaurar() {
    var d = await lerPlanilha();
    Store.restaurar(d.abas || {});
    Store.get().sync.ultimoOk = Store.agora();
    Store.salvar(true);
    avisar();
    return d;
  }

  function iniciar() {
    root.addEventListener('dados-salvos', agendar);
    root.addEventListener('online', function () { enviar(); });
    setInterval(function () { if (pendentes()) enviar(); }, 60000);
    enviar();
  }

  root.Sync = {
    configurado: configurado, pendentes: pendentes, status: status,
    enviar: enviar, testar: testar, restaurar: restaurar, iniciar: iniciar
  };
})(this);
