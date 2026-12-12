/* Interface — telas, formulários e gráfico. */
(function () {
  'use strict';

  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  /* ---------------- formatação ---------------- */
  function fmt(v, d) {
    if (v === null || v === undefined || isNaN(v)) return '–';
    return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function reais(v, d) { return 'R$ ' + fmt(v, d === undefined ? 2 : d); }
  function pct(v, d) { return fmt(v * 100, d === undefined ? 0 : d) + '%'; }
  function dataCurta(s) {
    if (!s) return '';
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    return m ? m[3] + '/' + m[2] + (m[4] ? ' ' + m[4] + ':' + m[5] : '') : s;
  }
  function paraInputData(s) { return s ? String(s).replace(' ', 'T').slice(0, 16) : ''; }
  function deInputData(s) { return s ? s.replace('T', ' ').slice(0, 16) : Store.agora(); }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function numCampo(el) { return Calc.num(el && el.value); }
  function valorNum(v) { return v === '' || v === null || v === undefined || isNaN(v) ? '' : String(v).replace('.', ','); }
  function classeComb(c) { return c === 'Etanol' ? 'etanol' : c === 'Gasolina' ? 'gasolina' : ''; }
  function nomeEscolha(e) { return e === 'Empate' ? 'Tanto faz' : e === 'Depende' ? 'Depende do uso' : e; }

  function aviso(txt) {
    var a = $('#aviso');
    a.textContent = txt;
    a.classList.add('visivel');
    clearTimeout(aviso.t);
    aviso.t = setTimeout(function () { a.classList.remove('visivel'); }, 3200);
  }

  function baixar(nome, conteudo, tipo) {
    var blob = new Blob([conteudo], { type: tipo });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ---------------- dados auxiliares ---------------- */
  function estado() { return Store.get(); }
  function trechosOrdenados() {
    return Store.ativos('Trechos').slice().sort(function (a, b) { return Calc.parseData(b.data) - Calc.parseData(a.data); });
  }
  function rotasAtivas() { return Store.ativos('Rotas'); }

  /* ---------------- navegação ---------------- */
  var TELAS = ['posto', 'trecho', 'historico', 'numeros', 'config'];
  var render = {};
  var edicao = { trecho: null };   // id do trecho em edição

  function ir(tela) {
    if (TELAS.indexOf(tela) < 0) tela = 'posto';
    if (location.hash.slice(1) !== tela) { location.hash = tela; return; }
    TELAS.forEach(function (t) { $('#tela-' + t).hidden = t !== tela; });
    $$('.navegacao button').forEach(function (b) {
      if (b.dataset.ir === tela) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    render[tela]();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () { ir(location.hash.slice(1)); });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-ir]');
    if (b) {
      if (b.dataset.ir === 'trecho') edicao.trecho = null;
      if (location.hash.slice(1) === b.dataset.ir) ir(b.dataset.ir); else location.hash = b.dataset.ir;
    }
  });

  function atualizarTopo() {
    $('#nome-veiculo').textContent = estado().config.veiculo || 'Meu carro';
    var s = Sync.status();
    var el = $('#sync-status');
    el.dataset.tipo = s.tipo;
    $('.sync-texto', el).textContent = s.tipo === 'ok' ? 'Planilha em dia' : s.tipo === 'off' ? 'Sem planilha' :
      s.tipo === 'erro' ? 'Erro ao enviar' : s.tipo === 'enviando' ? 'Enviando…' : Sync.pendentes() + ' pendente' + (Sync.pendentes() > 1 ? 's' : '');
    el.title = s.texto;
  }
  window.addEventListener('sync-status', function () {
    atualizarTopo();
    if (!$('#tela-config').hidden) { var st = $('#cfg-sync-status'); if (st) st.textContent = Sync.status().texto; }
  });

  function seg(nome, valor, texto, atual) {
    return '<label><input type="radio" name="' + nome + '" value="' + valor + '"' + (valor === atual ? ' checked' : '') + '>' +
      '<span>' + texto + '</span></label>';
  }

  /* ================================================================
   * POSTO
   * ================================================================ */
  render.posto = function () {
    var e = estado();
    var tela = $('#tela-posto');
    tela.innerHTML =
      '<h1>Qual compensa hoje?</h1>' +
      '<div class="totem">' +
        '<label class="preco preco-gasolina"><span class="preco-nome">Gasolina<small>preço por litro</small></span>' +
          '<span class="preco-campo"><span>R$</span><input id="p-gasolina" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + esc(valorNum(e.ultimosPrecos.Gasolina)) + '" aria-label="Preço da gasolina em reais por litro"></span></label>' +
        '<label class="preco preco-etanol"><span class="preco-nome">Etanol<small>preço por litro</small></span>' +
          '<span class="preco-campo"><span>R$</span><input id="p-etanol" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + esc(valorNum(e.ultimosPrecos.Etanol)) + '" aria-label="Preço do etanol em reais por litro"></span></label>' +
      '</div>' +
      '<div id="resultado"></div>';

    var pg = $('#p-gasolina'), pe = $('#p-etanol');
    function atualizar() {
      e.ultimosPrecos.Gasolina = numCampo(pg) || '';
      e.ultimosPrecos.Etanol = numCampo(pe) || '';
      e.ultimosPrecos.data = Store.agora();
      Store.salvar(true);
      resultadoPosto(numCampo(pg), numCampo(pe));
    }
    pg.addEventListener('input', atualizar);
    pe.addEventListener('input', atualizar);
    resultadoPosto(numCampo(pg), numCampo(pe), true);
  };

  var ultimaEscolha = null;
  function resultadoPosto(pG, pE, inicial) {
    var a = Calc.analisar(estado(), pG, pE);
    var box = $('#resultado');
    var r = a.razoes;
    var conf = textoConfianca(a);

    if (!a.diagnostico) {
      ultimaEscolha = null;
      box.innerHTML =
        '<div class="espera"><p>Digite os dois preços para ver qual compensa.</p>' +
          '<div class="limites">' +
            '<div><span>Na estrada, etanol compensa até</span><b>' + pct(r.Estrada.R, 1) + '</b></div>' +
            '<div><span>Na cidade, etanol compensa até</span><b>' + pct(r.Cidade.R, 1) + '</b></div>' +
          '</div><p class="nota">do preço da gasolina.</p></div>' + conf;
      return;
    }

    var d = a.diagnostico, est = a.porTipo.Estrada, cid = a.porTipo.Cidade;
    var anim = !inicial && ultimaEscolha !== d.escolha ? ' veredito-anim' : '';
    ultimaEscolha = d.escolha;
    var minus = function (x) { return nomeEscolha(x).toLowerCase(); };
    var frase = {
      iguais: d.escolha === 'Empate' ? 'A diferença é pequena tanto na estrada quanto na cidade.' : 'Compensa na estrada e na cidade.',
      soEstrada: 'Compensa na estrada. Na cidade, tanto faz.',
      soCidade: 'Compensa na cidade. Na estrada, tanto faz.',
      opostos: 'Na estrada compensa ' + minus(est.escolha) + ', na cidade compensa ' + minus(cid.escolha) + '. Escolha pelo uso que você espera para este tanque.'
    }[d.caso];

    var html =
      '<div class="veredito' + anim + '" data-escolha="' + d.escolha + '">' +
        '<p class="veredito-palavra">' + nomeEscolha(d.escolha) + '</p>' +
        '<p>' + frase + '</p>' +
        '<p class="limite">Etanol está a ' + pct(est.P, 1) + ' do preço da gasolina.</p>' +
        (est.apertada || cid.apertada ? '<p class="limite">Margem pequena: o preço está dentro da variação das suas medições.</p>' : '') +
      '</div>' +
      '<div class="diag">' + cartaoTipo('Estrada', est) + cartaoTipo('Cidade', cid) + '</div>' +
      conf;
    box.innerHTML = html;
  }

  function cartaoTipo(nome, d) {
    var ec = d.economia;
    var mais = d.escolha === 'Etanol' ? 'etanol' : 'gasolina';
    return '<section class="diag-tipo" data-escolha="' + d.escolha + '" aria-label="' + nome + '">' +
      '<h2>' + nome + '</h2>' +
      '<p class="diag-escolha">' + nomeEscolha(d.escolha) + '</p>' +
      '<p class="diag-limite">Etanol compensa até <b>' + pct(d.R, 1) + '</b><br>(' + reais(d.precoLimiteEtanol) + ')</p>' +
      (ec ? '<dl>' +
        '<dt>Custo por km</dt><dd><span class="txt-gasolina">' + reais(ec.custoKmG, 3) + '</span> gasolina<br><span class="txt-etanol">' + reais(ec.custoKmE, 3) + '</span> etanol</dd>' +
        (d.escolha !== 'Empate' ? '<dt>Economia com ' + mais + '</dt><dd>' + reais(ec.por100) + ' a cada 100 km</dd>' : '') +
      '</dl>' : '') +
    '</section>';
  }

  function textoConfianca(a) {
    var m = a.matriz;
    if (a.confianca === 'sem-dados') {
      return '<div class="caixa-info alerta">Ainda não há medições suficientes com os dois combustíveis, então o cálculo usa a referência genérica de 70%. ' +
        'Registre trechos rodando com gasolina e com etanol para o resultado refletir o seu carro.</div>';
    }
    var km = m.Gasolina.Geral.km + m.Etanol.Geral.km;
    var n = m.Gasolina.Geral.n + m.Etanol.Geral.n;
    if (a.confianca === 'alta') {
      return '<p class="nota">Baseado em ' + n + ' trechos e ' + fmt(km, 0) + ' km medidos no seu carro.</p>';
    }
    var partes = [];
    ['Estrada', 'Cidade'].forEach(function (t) {
      var f = a.razoes[t].fonte;
      var nome = t === 'Estrada' ? 'na estrada' : 'na cidade';
      if (f === 'outroTipo') partes.push(nome + ' ainda faltam medições, então uso o valor do outro tipo de uso');
      if (f === 'geral') partes.push(nome + ' ainda faltam medições, então uso a média geral do carro');
      if (f === 'padrao') partes.push(nome + ' ainda faltam medições, então uso a referência de 70%');
    });
    return '<div class="caixa-info">Estimativa parcial: ' + partes.join('; ') + '. Baseado em ' + n + ' trechos e ' + fmt(km, 0) + ' km.</div>';
  }

  /* ================================================================
   * TRECHO
   * ================================================================ */
  render.trecho = function () {
    var e = estado();
    var t = edicao.trecho ? e.trechos.find(function (x) { return x.id === edicao.trecho; }) : null;
    var ultimo = trechosOrdenados()[0];
    var comb = t ? t.combustivel : (ultimo ? ultimo.combustivel : '');
    var tipo = t ? t.tipo : (ultimo ? (ultimo.tipo === 'Estrada' ? 'Cidade' : 'Estrada') : 'Estrada');
    var rota = t ? t.rota : e.config.rotaPadrao;
    var tela = $('#tela-trecho');

    tela.innerHTML =
      '<h1>' + (t ? 'Editar trecho' : 'Registrar trecho') + '</h1>' +
      (t ? '' : '<p class="sub">Anote o que o computador de bordo mostra antes de zerar o trip.</p>') +
      '<form id="form-trecho" novalidate>' +
        '<p class="rotulo-grupo">Combustível no tanque</p>' +
        '<div class="segmentos combustivel" role="radiogroup" aria-label="Combustível no tanque">' +
          seg('combustivel', 'Gasolina', 'Gasolina', comb) + seg('combustivel', 'Etanol', 'Etanol', comb) +
        '</div>' +
        '<p class="rotulo-grupo">Tipo de uso</p>' +
        '<div class="segmentos" role="radiogroup" aria-label="Tipo de uso">' +
          seg('tipo', 'Estrada', 'Estrada', tipo) + seg('tipo', 'Cidade', 'Cidade', tipo) +
        '</div>' +
        '<label class="campo" id="campo-rota"><span>Rota</span><select name="rota">' +
          '<option value="">Sem rota definida</option>' +
          rotasAtivas().map(function (r) { return '<option' + (r.nome === rota ? ' selected' : '') + '>' + esc(r.nome) + '</option>'; }).join('') +
          (rota && !rotasAtivas().some(function (r) { return r.nome === rota; }) ? '<option selected>' + esc(rota) + '</option>' : '') +
        '</select></label>' +
        '<div class="duas">' +
          '<label class="campo"><span>km do trip</span><input class="grande" name="km" inputmode="decimal" autocomplete="off" value="' + esc(t ? valorNum(t.km) : '') + '" required></label>' +
          '<label class="campo"><span>Média km/L</span><input class="grande" name="km_l" inputmode="decimal" autocomplete="off" value="' + esc(t ? valorNum(t.km_l) : '') + '" required></label>' +
        '</div>' +
        '<details class="bloco"' + (t ? ' open' : '') + '><summary>Mais detalhes</summary>' +
          '<label class="campo"><span>Data e hora</span><input type="datetime-local" name="data" value="' + esc(paraInputData(t ? t.data : Store.agora())) + '"></label>' +
          '<label class="campo"><span>Odômetro <small>(opcional)</small></span><input name="odometro" inputmode="numeric" value="' + esc(t ? valorNum(t.odometro) : '') + '"></label>' +
          '<label class="campo"><span>Observação <small>(opcional)</small></span><input type="text" name="obs" value="' + esc(t ? t.obs : '') + '"></label>' +
          (t ? '<label class="check"><input type="checkbox" name="incluir"' + (t.incluir !== false ? ' checked' : '') + '><span>Entra no cálculo<small>Desmarque se este trecho teve algo fora do normal.</small></span></label>' : '') +
        '</details>' +
        '<p class="nota nota-alerta" id="erro-trecho" role="alert"></p>' +
        '<button class="botao" type="submit">' + (t ? 'Salvar alterações' : 'Salvar trecho') + '</button>' +
        (t ? '<button class="botao perigo" type="button" id="excluir-trecho">Excluir trecho</button><button class="botao secundario" type="button" data-ir="historico">Cancelar</button>' : '') +
      '</form>';

    var f = $('#form-trecho');
    function mostrarRota() { $('#campo-rota').hidden = f.tipo.value !== 'Estrada'; }
    $$('input[name="tipo"]', f).forEach(function (r) { r.addEventListener('change', mostrarRota); });
    mostrarRota();

    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var km = numCampo(f.km), kmL = numCampo(f.km_l);
      var erro = $('#erro-trecho');
      if (!f.combustivel.value) { erro.textContent = 'Escolha o combustível que está no tanque.'; return; }
      if (!(km > 0)) { erro.textContent = 'Informe os km do trip (maior que zero).'; f.km.focus(); return; }
      if (!(kmL > 0)) { erro.textContent = 'Informe a média km/L do painel (maior que zero).'; f.km_l.focus(); return; }
      if ((kmL > 30 || kmL < 3) && !confirm('Média de ' + fmt(kmL, 1) + ' km/L parece fora do comum. Salvar mesmo assim?')) return;
      if (km > 1500 && !confirm(fmt(km, 0) + ' km num só trecho parece muito. Salvar mesmo assim?')) return;
      var obj = t ? Object.assign({}, t) : { incluir: true, excluido: false };
      obj.combustivel = f.combustivel.value;
      obj.tipo = f.tipo.value;
      obj.rota = obj.tipo === 'Estrada' ? f.rota.value : '';
      obj.km = km; obj.km_l = kmL;
      obj.data = deInputData(f.data.value);
      var odo = numCampo(f.odometro); obj.odometro = isNaN(odo) ? '' : odo;
      obj.obs = f.obs.value.trim();
      if (f.incluir) obj.incluir = f.incluir.checked;
      Store.salvarTrecho(obj);
      if (t) { aviso('Trecho atualizado.'); edicao.trecho = null; location.hash = 'historico'; }
      else { aviso('Trecho salvo. Agora zere o trip no painel.'); render.trecho(); }
    });
    var ex = $('#excluir-trecho');
    if (ex) ex.addEventListener('click', function () {
      if (!confirm('Excluir este trecho? Na planilha ele fica marcado como excluído.')) return;
      Store.excluirRegistro('Trechos', t.id);
      edicao.trecho = null;
      aviso('Trecho excluído.');
      location.hash = 'historico';
    });
  };

  /* ================================================================
   * HISTÓRICO
   * ================================================================ */
  render.historico = function () {
    var trs = trechosOrdenados();
    var tela = $('#tela-historico');
    if (!trs.length) {
      tela.innerHTML = '<h1>Histórico</h1><div class="vazio-estado"><p>Nenhum trecho registrado ainda.</p>' +
        '<button class="botao" type="button" data-ir="trecho">Registrar trecho</button></div>';
      return;
    }
    var meses = [], porMes = {};
    trs.forEach(function (t) {
      var k = String(t.data).slice(0, 7);
      if (!porMes[k]) { porMes[k] = []; meses.push(k); }
      porMes[k].push(t);
    });
    var html = '<h1>Histórico</h1>';
    meses.forEach(function (k) {
      var d = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, 1);
      var nome = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      var km = porMes[k].reduce(function (s, t) { return s + Calc.num(t.km); }, 0);
      html += '<article class="mes"><h2 class="mes-cab">' + nome.charAt(0).toUpperCase() + nome.slice(1) +
        ' <small>' + porMes[k].length + ' trechos, ' + fmt(km, 0) + ' km</small></h2>' +
        porMes[k].map(linhaTrecho).join('') + '</article>';
    });
    tela.innerHTML = html;

    $$('[data-editar-tr]', tela).forEach(function (b) {
      b.addEventListener('click', function () { edicao.trecho = b.dataset.editarTr; location.hash = 'trecho'; });
    });
    $$('[data-incluir]', tela).forEach(function (c) {
      c.addEventListener('change', function () {
        var t = estado().trechos.find(function (x) { return x.id === c.dataset.incluir; });
        t.incluir = c.checked;
        Store.salvarTrecho(t);
        c.closest('.trecho').classList.toggle('fora', !c.checked);
        aviso(c.checked ? 'Trecho volta a entrar no cálculo.' : 'Trecho fora do cálculo.');
      });
    });
  };

  function linhaTrecho(t) {
    var desc = [t.combustivel || 'sem combustível', dataCurta(t.data), fmt(t.km, 1) + ' km'];
    if (t.rota) desc.push(t.rota);
    return '<div class="trecho' + (t.incluir === false ? ' fora' : '') + '" data-comb="' + esc(t.combustivel) + '">' +
      '<span class="forma ' + (t.tipo === 'Estrada' ? 'estrada' : 'cidade') + '" title="' + esc(t.tipo) + '"></span>' +
      '<button type="button" class="trecho-info" data-editar-tr="' + esc(t.id) + '"><span>' + esc(t.tipo) + '</span><small>' + esc(desc.join(', ')) + '</small></button>' +
      '<span class="trecho-kml">' + fmt(t.km_l, 1) + ' <small>km/L</small></span>' +
      '<input type="checkbox" aria-label="Incluir no cálculo" title="Incluir no cálculo" data-incluir="' + esc(t.id) + '"' + (t.incluir !== false ? ' checked' : '') + '>' +
    '</div>';
  }

  /* ================================================================
   * NÚMEROS
   * ================================================================ */
  var periodo = 'tudo';
  var mostrarTabela = false;

  render.numeros = function () {
    var e = estado();
    var desde = periodo === '12' ? Date.now() - 365 * 864e5 : periodo === '6' ? Date.now() - 182 * 864e5 : null;
    var validos = Calc.trechosValidos(e.trechos, { desde: desde });
    var m = Calc.matriz(validos);
    var r = Calc.razoes(m, e.config);
    var tela = $('#tela-numeros');

    var html = '<h1>Números do seu carro</h1>' +
      '<div class="segmentos" role="radiogroup" aria-label="Período">' +
        seg('periodo', 'tudo', 'Tudo', periodo) + seg('periodo', '12', '12 meses', periodo) + seg('periodo', '6', '6 meses', periodo) +
      '</div>';

    if (!validos.length) {
      html += '<div class="vazio-estado"><p>Ainda não há trechos neste período. Os números aparecem assim que você registrar trechos.</p>' +
        '<button class="botao" type="button" data-ir="trecho">Registrar trecho</button></div>';
      tela.innerHTML = html; ligarPeriodo(tela); return;
    }

    html += '<div class="bloco"><p class="nota" style="margin:0 0 6px">Etanol compensa se custar até</p>' +
      '<div class="limites grandes">' +
        '<div><span>na estrada</span><b>' + pct(r.Estrada.R, 1) + '</b></div>' +
        '<div><span>na cidade</span><b>' + pct(r.Cidade.R, 1) + '</b></div>' +
      '</div><p class="nota" style="margin:6px 0 0">do preço da gasolina.' +
      (Calc.confianca(r) !== 'alta' ? ' Ainda faltam medições para alguns grupos, veja abaixo.' : '') + '</p></div>';

    html += '<h2>Rendimento médio (km/L)</h2><div class="bloco"><table class="matriz"><thead><tr><th>Uso</th><th>Gasolina</th><th>Etanol</th><th>Etanol ÷ gasolina</th></tr></thead><tbody>' +
      ['Estrada', 'Cidade'].map(function (tp) {
        var g = m.Gasolina[tp], et = m.Etanol[tp], rr = r[tp];
        return '<tr><td>' + tp + '</td>' + celula(g, 'txt-gasolina') + celula(et, 'txt-etanol') +
          '<td><b>' + pct(rr.R, 1) + '</b><small>' + fonteTexto(rr.fonte) + '</small></td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<p class="nota" style="margin-top:10px">Médias ponderadas pela distância. Grupos com menos de ' + e.config.minTrechos + ' trechos ou ' + fmt(e.config.minKm, 0) + ' km ainda não são usados como referência.</p></div>';

    var rotas = {};
    validos.forEach(function (t) { if (t.rota) rotas[t.rota] = true; });
    var nomesRotas = Object.keys(rotas);
    if (nomesRotas.length) {
      html += '<h2>Comparação por rota</h2><div class="bloco linhas">' + nomesRotas.map(function (nome) {
        var er = Calc.estatRota(validos, nome);
        return '<div class="linha"><span>' + esc(nome) + '<br><small class="nota">' +
          '<span class="txt-gasolina">' + fmt(er.Gasolina.kmL, 1) + '</span> gasolina (' + er.Gasolina.n + 'x), ' +
          '<span class="txt-etanol">' + fmt(er.Etanol.kmL, 1) + '</span> etanol (' + er.Etanol.n + 'x)</small></span>' +
          '<b>' + (er.R ? pct(er.R, 1) : '–') + '</b></div>';
      }).join('') + '</div>';
    }

    html += '<h2>km/L por trecho</h2><div class="bloco">' + grafico(validos, m) +
      '<p style="margin:10px 0 0"><button type="button" class="botao secundario" id="alternar-tabela">' + (mostrarTabela ? 'Esconder tabela' : 'Ver como tabela') + '</button></p>' +
      (mostrarTabela ? tabelaTrechos(validos) : '') + '</div>';

    var kmTot = validos.reduce(function (acc, t) { return acc + t.km; }, 0);
    var kmEst = validos.reduce(function (acc, t) { return acc + (t.tipo === 'Estrada' ? t.km : 0); }, 0);
    html += '<h2>Uso</h2><div class="bloco linhas">' +
      '<div class="linha"><span>Km medidos</span><b>' + fmt(kmTot, 0) + ' km</b></div>' +
      '<div class="linha"><span>Em estrada</span><b>' + fmt(kmEst, 0) + ' km (' + pct(kmTot ? kmEst / kmTot : 0) + ')</b></div>' +
      '<div class="linha"><span>Na cidade</span><b>' + fmt(kmTot - kmEst, 0) + ' km (' + pct(kmTot ? 1 - kmEst / kmTot : 0) + ')</b></div>' +
      '</div>';

    tela.innerHTML = html;
    ligarPeriodo(tela);
    ligarGrafico(tela);
    $('#alternar-tabela').addEventListener('click', function () { mostrarTabela = !mostrarTabela; render.numeros(); });
  };

  function ligarPeriodo(tela) {
    $$('input[name="periodo"]', tela).forEach(function (r) { r.addEventListener('change', function () { periodo = r.value; render.numeros(); }); });
  }
  function celula(g, cls) {
    if (!g.n) return '<td><b>–</b><small>sem dados</small></td>';
    return '<td><b class="' + cls + '">' + fmt(g.kmL, 1) + '</b><small>' + g.n + ' trechos, ' + fmt(g.km, 0) + ' km</small></td>';
  }
  function fonteTexto(f) {
    return f === 'dados' ? 'medido' : f === 'outroTipo' ? 'do outro uso' : f === 'geral' ? 'média geral' : 'referência 70%';
  }
  function tabelaTrechos(lista) {
    return '<table class="tabela-simples" style="margin-top:12px"><thead><tr><th>Data</th><th>Uso</th><th>Comb.</th><th>km</th><th>km/L</th></tr></thead><tbody>' +
      lista.slice().sort(function (a, b) { return Calc.parseData(b.data) - Calc.parseData(a.data); }).map(function (t) {
        return '<tr><td>' + dataCurta(t.data).slice(0, 5) + '</td><td>' + t.tipo + '</td><td>' + t.combustivel + '</td><td>' + fmt(t.km, 1) + '</td><td>' + fmt(t.kmL, 1) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* Gráfico de dispersão no tempo: cor = combustível, forma = uso (círculo cheio estrada, quadrado vazado cidade). */
  function grafico(lista, m) {
    var W = 340, H = 210, ml = 34, mr = 10, mt = 12, mb = 26;
    var pts = lista.slice().sort(function (a, b) { return Calc.parseData(a.data) - Calc.parseData(b.data); });
    var xs = pts.map(function (t) { return Calc.parseData(t.data); });
    var ys = pts.map(function (t) { return t.kmL; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    if (x1 === x0) { x0 -= 864e5; x1 += 864e5; }
    var y0 = Math.floor(Math.min.apply(null, ys) - 0.5), y1 = Math.ceil(Math.max.apply(null, ys) + 0.5);
    var X = function (v) { return ml + (v - x0) / (x1 - x0) * (W - ml - mr); };
    var Y = function (v) { return mt + (1 - (v - y0) / (y1 - y0)) * (H - mt - mb); };
    var passo = Math.max(1, Math.ceil((y1 - y0) / 5));
    var svg = '<div class="grafico-box"><svg class="grafico" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Média km/L de cada trecho ao longo do tempo">';
    for (var v = y0; v <= y1; v += passo) {
      svg += '<line class="grade" x1="' + ml + '" x2="' + (W - mr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/>' +
        '<text x="' + (ml - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + '</text>';
    }
    svg += '<line class="eixo" x1="' + ml + '" x2="' + (W - mr) + '" y1="' + (H - mb) + '" y2="' + (H - mb) + '"/>';
    var d0 = new Date(x0), d1 = new Date(x1);
    svg += '<text x="' + ml + '" y="' + (H - 8) + '">' + d0.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) + '</text>' +
      '<text x="' + (W - mr) + '" y="' + (H - 8) + '" text-anchor="end">' + d1.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) + '</text>';
    ['Gasolina', 'Etanol'].forEach(function (c) {
      ['Estrada', 'Cidade'].forEach(function (tp) {
        var g = m[c][tp];
        if (g.kmL) svg += '<line class="media" x1="' + ml + '" x2="' + (W - mr) + '" y1="' + Y(g.kmL) + '" y2="' + Y(g.kmL) + '" stroke="var(--' + c.toLowerCase() + ')" opacity="' + (tp === 'Estrada' ? .55 : .35) + '"/>';
      });
    });
    pts.forEach(function (t, i) {
      var cx = X(xs[i]), cy = Y(t.kmL);
      var cor = 'var(--' + t.combustivel.toLowerCase() + ')';
      var dica = esc(dataCurta(t.data).slice(0, 5) + ', ' + t.combustivel + ', ' + t.tipo.toLowerCase() + ': ' + fmt(t.kmL, 1) + ' km/L em ' + fmt(t.km, 0) + ' km');
      if (t.tipo === 'Estrada') {
        svg += '<circle class="pt" cx="' + cx + '" cy="' + cy + '" r="5" fill="' + cor + '" data-dica="' + dica + '" tabindex="0"/>';
      } else {
        svg += '<rect class="pt vazio" x="' + (cx - 4.5) + '" y="' + (cy - 4.5) + '" width="9" height="9" style="stroke:' + cor + '" data-dica="' + dica + '" tabindex="0"/>';
      }
    });
    svg += '</svg><div class="dica" hidden></div></div>';
    svg += '<ul class="legenda">' +
      itemLegenda('Gasolina', 'Estrada') + itemLegenda('Gasolina', 'Cidade') + itemLegenda('Etanol', 'Estrada') + itemLegenda('Etanol', 'Cidade') +
      '</ul><p class="nota" style="margin:6px 0 0">Linhas tracejadas: média de cada grupo.</p>';
    return svg;
  }
  function itemLegenda(c, tp) {
    var cor = 'var(--' + c.toLowerCase() + ')';
    var forma = tp === 'Estrada'
      ? '<circle cx="7" cy="7" r="5.5" fill="' + cor + '"/>'
      : '<rect x="2" y="2" width="10" height="10" fill="none" stroke="' + cor + '" stroke-width="2.5"/>';
    return '<li><svg viewBox="0 0 14 14" aria-hidden="true">' + forma + '</svg>' + c + ', ' + tp.toLowerCase() + '</li>';
  }
  function ligarGrafico(tela) {
    var box = $('.grafico-box', tela);
    if (!box) return;
    var dica = $('.dica', box);
    function mostrar(pt) {
      var rb = box.getBoundingClientRect(), rp = pt.getBoundingClientRect();
      dica.textContent = pt.getAttribute('data-dica');
      dica.hidden = false;
      var x = rp.left - rb.left + rp.width / 2;
      x = Math.max(90, Math.min(rb.width - 90, x));
      dica.style.left = x + 'px';
      dica.style.top = (rp.top - rb.top) + 'px';
    }
    $$('.pt', box).forEach(function (pt) {
      pt.addEventListener('mouseenter', function () { mostrar(pt); });
      pt.addEventListener('focus', function () { mostrar(pt); });
      pt.addEventListener('click', function () { mostrar(pt); });
      pt.addEventListener('mouseleave', function () { dica.hidden = true; });
      pt.addEventListener('blur', function () { dica.hidden = true; });
    });
  }

  /* ================================================================
   * CONFIGURAÇÕES
   * ================================================================ */
  render.config = function () {
    var e = estado();
    var c = e.config;
    var tela = $('#tela-config');
    tela.innerHTML =
      '<h1>Configurações</h1>' +
      '<form id="form-cfg" class="bloco" novalidate>' +
        '<label class="campo"><span>Nome do carro</span><input type="text" name="veiculo" value="' + esc(c.veiculo) + '"></label>' +
        '<label class="campo"><span>Margem de empate (%)</span><input name="tolerancia" inputmode="decimal" value="' + esc(valorNum(Math.round(c.tolerancia * 1000) / 10)) + '"></label>' +
        '<p class="nota">Dentro da margem de empate, a recomendação é "tanto faz".</p>' +
        '<div class="duas">' +
          '<label class="campo"><span>Mínimo de trechos</span><input name="minTrechos" inputmode="numeric" value="' + esc(c.minTrechos) + '"></label>' +
          '<label class="campo"><span>Mínimo de km</span><input name="minKm" inputmode="numeric" value="' + esc(c.minKm) + '"></label>' +
        '</div>' +
        '<p class="nota">Quantos trechos e km cada combustível precisa ter em um tipo de uso para o app confiar na média.</p>' +
        '<button class="botao" type="submit">Salvar configurações</button>' +
      '</form>' +

      '<h2>Rotas</h2><div class="bloco">' +
        '<p class="nota">Rotas que você repete, como o trajeto de 90 km. Comparar a mesma rota com os dois combustíveis é a medição mais confiável.</p>' +
        (rotasAtivas().map(function (r) {
          return '<div class="rota-item"><span>' + esc(r.nome) + (r.km_aprox ? ' <small class="nota">(' + fmt(r.km_aprox, 0) + ' km)</small>' : '') + '</span>' +
            '<button type="button" data-rm-rota="' + esc(r.id) + '">Remover</button></div>';
        }).join('') || '<p class="nota">Nenhuma rota salva.</p>') +
        '<form id="form-rota" style="margin-top:12px"><div class="duas">' +
          '<label class="campo"><span>Nome da rota</span><input type="text" name="nome" placeholder="Trajeto 90 km"></label>' +
          '<label class="campo"><span>km aproximados</span><input name="km" inputmode="decimal"></label>' +
        '</div><button class="botao secundario" type="submit">Adicionar rota</button></form>' +
        '<label class="campo" style="margin-top:16px"><span>Rota padrão para trechos de estrada</span><select id="rota-padrao"><option value="">Nenhuma</option>' +
          rotasAtivas().map(function (r) { return '<option' + (r.nome === c.rotaPadrao ? ' selected' : '') + '>' + esc(r.nome) + '</option>'; }).join('') +
        '</select></label>' +
      '</div>' +

      '<h2>Planilha Google</h2><div class="bloco">' +
        '<p class="nota">Cada registro é guardado aqui no celular e enviado para a sua planilha assim que houver internet. Se trocar de celular, use "Restaurar da planilha". O passo a passo está em apps-script/INSTALACAO.md.</p>' +
        '<label class="campo"><span>Endereço do app da Web (Apps Script)</span><input type="url" id="sync-url" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(e.sync.url) + '"></label>' +
        '<label class="campo"><span>Chave secreta</span><input type="password" id="sync-chave" autocomplete="off" value="' + esc(e.sync.chave) + '"></label>' +
        '<p class="nota" id="cfg-sync-status">' + esc(Sync.status().texto) + '</p>' +
        '<button class="botao" type="button" id="sync-salvar">Salvar e testar conexão</button>' +
        '<button class="botao secundario" type="button" id="sync-agora">Enviar pendentes agora</button>' +
        '<button class="botao secundario" type="button" id="sync-tudo">Reenviar toda a base</button>' +
        '<button class="botao secundario" type="button" id="sync-restaurar">Restaurar da planilha</button>' +
      '</div>' +

      '<h2>Cópia em arquivo</h2><div class="bloco">' +
        '<button class="botao secundario" type="button" id="exp-trechos">Baixar trechos (CSV)</button>' +
        '<button class="botao secundario" type="button" id="exp-json">Baixar backup completo (JSON)</button>' +
        '<label class="botao secundario" style="margin-top:10px">Importar backup (JSON)<input type="file" id="imp-json" accept="application/json,.json" hidden></label>' +
      '</div>' +

      '<h2>Apagar dados</h2><div class="bloco">' +
        '<p class="nota">Apaga os registros deste celular. A planilha Google não é alterada.</p>' +
        '<button class="botao perigo" type="button" id="apagar">Apagar dados deste celular</button>' +
      '</div>';

    var f = $('#form-cfg');
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var tol = numCampo(f.tolerancia), mt = numCampo(f.minTrechos), mk = numCampo(f.minKm);
      Store.salvarConfig({
        veiculo: f.veiculo.value.trim() || 'Meu carro',
        tolerancia: tol >= 0 && tol < 50 ? tol / 100 : c.tolerancia,
        minTrechos: mt >= 1 ? Math.round(mt) : c.minTrechos,
        minKm: mk >= 0 ? Math.round(mk) : c.minKm
      });
      atualizarTopo();
      aviso('Configurações salvas.');
    });

    $('#form-rota').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var nome = this.nome.value.trim();
      if (!nome) { this.nome.focus(); return; }
      var km = numCampo(this.km);
      Store.salvarRota({ nome: nome, km_aprox: km > 0 ? km : '', excluido: false });
      if (!c.rotaPadrao) Store.salvarConfig({ rotaPadrao: nome });
      aviso('Rota adicionada.');
      render.config();
    });
    $$('[data-rm-rota]', tela).forEach(function (b) {
      b.addEventListener('click', function () {
        var r = e.rotas.find(function (x) { return x.id === b.dataset.rmRota; });
        if (!confirm('Remover a rota "' + r.nome + '"? Os trechos já registrados mantêm o nome.')) return;
        Store.excluirRegistro('Rotas', r.id);
        if (c.rotaPadrao === r.nome) Store.salvarConfig({ rotaPadrao: '' });
        render.config();
      });
    });
    $('#rota-padrao').addEventListener('change', function () { Store.salvarConfig({ rotaPadrao: this.value }); aviso('Rota padrão salva.'); });

    function lerSync() {
      e.sync.url = $('#sync-url').value.trim();
      e.sync.chave = $('#sync-chave').value.trim();
      e.sync.ultimoErro = '';
      e.sync.versaoPlanilha = 0;
      Store.salvar(true);
    }
    $('#sync-salvar').addEventListener('click', async function () {
      lerSync();
      if (!Sync.configurado()) { aviso('Preencha o endereço e a chave.'); return; }
      $('#cfg-sync-status').textContent = 'Testando…';
      try {
        var d = await Sync.testar();
        var n = (d.abas.Trechos || []).length;
        var local = e.trechos.length;
        $('#cfg-sync-status').textContent = 'Conectado. A planilha tem ' + n + ' trechos.';
        if (n === 0 && local > 0 && confirm('A planilha está vazia e este celular tem ' + local + ' trechos. Enviar tudo para a planilha agora?')) {
          Store.enfileirarTudo(); Sync.enviar();
        } else if (n > 0 && local === 0 && confirm('A planilha tem ' + n + ' trechos e este celular está vazio. Restaurar os dados da planilha agora?')) {
          await Sync.restaurar(); aviso('Dados restaurados da planilha.'); render.config();
        } else { Sync.enviar(); }
      } catch (err) {
        $('#cfg-sync-status').textContent = 'Não conectou: ' + (err.message || err);
      }
      atualizarTopo();
    });
    $('#sync-agora').addEventListener('click', function () { lerSync(); Sync.enviar(); });
    $('#sync-tudo').addEventListener('click', function () {
      lerSync();
      if (!confirm('Reenviar todos os registros? Linhas existentes na planilha são atualizadas, não duplicadas.')) return;
      Store.enfileirarTudo(); Sync.enviar();
    });
    $('#sync-restaurar').addEventListener('click', async function () {
      lerSync();
      var pend = Sync.pendentes();
      if (!confirm('Substituir os dados deste celular pelos da planilha?' + (pend ? ' Há ' + pend + ' registros ainda não enviados, que serão perdidos.' : ''))) return;
      $('#cfg-sync-status').textContent = 'Baixando…';
      try {
        await Sync.restaurar();
        aviso('Dados restaurados da planilha.');
        render.config(); atualizarTopo();
      } catch (err) { $('#cfg-sync-status').textContent = 'Não restaurou: ' + (err.message || err); }
    });

    var hoje = Store.agora().slice(0, 10);
    $('#exp-trechos').addEventListener('click', function () { baixar('trechos-' + hoje + '.csv', Store.csv('Trechos'), 'text/csv;charset=utf-8'); });
    $('#exp-json').addEventListener('click', function () { baixar('etanol-ou-gasolina-' + hoje + '.json', Store.backupJSON(), 'application/json'); });
    $('#imp-json').addEventListener('change', function () {
      var arq = this.files[0];
      if (!arq) return;
      if (!confirm('Substituir os dados deste celular pelo backup "' + arq.name + '"?')) return;
      arq.text().then(function (t) {
        try { Store.importarJSON(t); aviso('Backup importado.'); render.config(); atualizarTopo(); }
        catch (err) { aviso('Não importou: ' + err.message); }
      });
    });
    $('#apagar').addEventListener('click', function () {
      if (!confirm('Apagar todos os registros deste celular? A planilha Google continua intacta.')) return;
      Store.apagarTudo(); aviso('Dados deste celular apagados.'); render.config(); atualizarTopo();
    });
  };

  /* ---------------- início ---------------- */
  Store.carregar();
  var e0 = estado();
  if (!e0.rotas.length && !e0.trechos.length && !e0.config.rotaPadrao) {
    Store.salvarRota({ nome: 'Trajeto 90 km', km_aprox: 90, excluido: false });
    Store.salvarConfig({ rotaPadrao: 'Trajeto 90 km' });
    e0.fila = [];             // não envia o exemplo até haver planilha configurada
    Store.salvar(true);
  }
  atualizarTopo();
  Sync.iniciar();
  ir(location.hash.slice(1) || 'posto');

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
