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
  function abastecimentosOrdenados() {
    return Store.ativos('Abastecimentos').slice().sort(function (a, b) { return Calc.parseData(b.data) - Calc.parseData(a.data); });
  }
  function trechosOrdenados() {
    return Store.ativos('Trechos').slice().sort(function (a, b) { return Calc.parseData(b.data) - Calc.parseData(a.data); });
  }
  function tanqueAtual() { return Calc.abastecimentoNaData(estado().abastecimentos, Store.agora()); }
  function rotasAtivas() { return Store.ativos('Rotas'); }

  /* ---------------- navegação ---------------- */
  var TELAS = ['posto', 'trecho', 'abastecer', 'historico', 'numeros', 'config'];
  var render = {};
  var edicao = { trecho: null, abastecer: null };   // id em edição
  var preenchimento = null;                           // vindo do Posto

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
      if (b.dataset.ir === 'abastecer') edicao.abastecer = null;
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

  /* ================================================================
   * POSTO
   * ================================================================ */
  var perfilEscolhido = 'habitual';

  render.posto = function () {
    var e = estado();
    var a0 = Calc.analisar(e, NaN, NaN);
    var hab = Math.round(a0.perfilHabitual * 100);
    var tela = $('#tela-posto');
    tela.innerHTML =
      '<h1>Qual compensa hoje?</h1>' +
      '<div class="totem">' +
        '<label class="preco preco-gasolina"><span class="preco-nome">Gasolina<small>preço por litro</small></span>' +
          '<span class="preco-campo"><span>R$</span><input id="p-gasolina" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + esc(valorNum(e.ultimosPrecos.Gasolina)) + '" aria-label="Preço da gasolina em reais por litro"></span></label>' +
        '<label class="preco preco-etanol"><span class="preco-nome">Etanol<small>preço por litro</small></span>' +
          '<span class="preco-campo"><span>R$</span><input id="p-etanol" inputmode="decimal" autocomplete="off" placeholder="0,00" value="' + esc(valorNum(e.ultimosPrecos.Etanol)) + '" aria-label="Preço do etanol em reais por litro"></span></label>' +
      '</div>' +
      '<div class="segmentos" role="radiogroup" aria-label="Uso previsto para o próximo tanque">' +
        seg('perfil', 'habitual', 'Uso habitual', hab + '% estrada', perfilEscolhido) +
        seg('perfil', 'estrada', 'Mais estrada', '80% estrada', perfilEscolhido) +
        seg('perfil', 'cidade', 'Mais cidade', '20% estrada', perfilEscolhido) +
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
    $$('input[name="perfil"]', tela).forEach(function (r) {
      r.addEventListener('change', function () { perfilEscolhido = r.value; atualizar(); });
    });
    resultadoPosto(numCampo(pg), numCampo(pe), true);
  };

  function seg(nome, valor, texto, sub, atual) {
    return '<label><input type="radio" name="' + nome + '" value="' + valor + '"' + (valor === atual ? ' checked' : '') + '>' +
      '<span>' + texto + (sub ? '<small>' + sub + '</small>' : '') + '</span></label>';
  }

  var ultimaEscolha = null;
  function resultadoPosto(pG, pE, inicial) {
    var e = estado();
    var a = Calc.analisar(e, pG, pE, { perfil: perfilEscolhido });
    var box = $('#resultado');
    var conf = textoConfianca(a);

    if (!a.decisao) {
      ultimaEscolha = null;
      box.innerHTML = '<div class="espera"><p>Digite os dois preços para ver qual compensa.</p>' +
        '<p>Com o seu uso, etanol compensa se custar até <b>' + pct(a.R, 1) + '</b> do preço da gasolina.</p></div>' + conf;
      return;
    }
    var d = a.decisao;
    var palavra = d.escolha === 'Empate' ? 'Tanto faz' : d.escolha;
    var anim = !inicial && ultimaEscolha !== d.escolha ? ' veredito-anim' : '';
    ultimaEscolha = d.escolha;
    var ec = a.economia;
    var html =
      '<div class="veredito' + anim + '" data-escolha="' + d.escolha + '">' +
        '<p class="veredito-palavra">' + palavra + '</p>' +
        '<p>Etanol está a <b>' + pct(d.P, 1) + '</b> do preço da gasolina. No seu carro, compensa até <b>' + pct(d.R, 1) + '</b>.</p>' +
        '<p class="limite">Etanol compensa até ' + reais(d.precoLimiteEtanol, 2) + ' com a gasolina a ' + reais(pG, 2) + '.</p>' +
        (d.apertada ? '<p class="limite">A diferença é pequena e está dentro da variação das suas medições.</p>' : '') +
      '</div>';

    html += '<div class="bloco linhas">' +
      linhaTipo('Na estrada', a.porTipo.Estrada) +
      linhaTipo('Na cidade', a.porTipo.Cidade) +
      (ec ? '<div class="linha"><span>Custo por km com gasolina</span><b class="txt-gasolina">' + reais(ec.custoKmG, 3) + '</b></div>' +
            '<div class="linha"><span>Custo por km com etanol</span><b class="txt-etanol">' + reais(ec.custoKmE, 3) + '</b></div>' : '') +
      (ec && d.escolha !== 'Empate' && ec.porTanque !== null ? '<div class="linha"><span>Economia num tanque cheio</span><b>' + reais(ec.porTanque) + '</b></div>' : '') +
      (ec && d.escolha !== 'Empate' ? '<div class="linha"><span>Economia a cada 1.000 km</span><b>' + reais(ec.por1000) + '</b></div>' : '') +
    '</div>';

    var comb = d.escolha === 'Empate' ? null : d.escolha;
    html += conf;
    if (comb) html += '<button type="button" class="botao ' + classeComb(comb) + '" id="btn-abastecer-agora">Abastecer com ' + comb.toLowerCase() + ' agora</button>';
    else html += '<div class="botoes-linha"><button type="button" class="botao gasolina" data-agora="Gasolina">Abastecer com gasolina</button><button type="button" class="botao etanol" data-agora="Etanol">Abastecer com etanol</button></div>';
    box.innerHTML = html;

    function abastecerAgora(c) {
      preenchimento = { combustivel: c, preco: c === 'Etanol' ? pE : pG, outro: c === 'Etanol' ? pG : pE };
      edicao.abastecer = null;
      location.hash = 'abastecer';
    }
    var b = $('#btn-abastecer-agora');
    if (b) b.addEventListener('click', function () { abastecerAgora(comb); });
    $$('[data-agora]', box).forEach(function (bt) { bt.addEventListener('click', function () { abastecerAgora(bt.dataset.agora); }); });
  }

  function linhaTipo(rotulo, d) {
    if (!d) return '';
    var c = d.escolha === 'Empate' ? 'tanto faz' : d.escolha.toLowerCase();
    return '<div class="linha"><span>' + rotulo + ' <small class="nota">(compensa até ' + pct(d.R, 1) + ')</small></span>' +
      '<b class="' + (d.escolha === 'Etanol' ? 'txt-etanol' : d.escolha === 'Gasolina' ? 'txt-gasolina' : '') + '">' + c + '</b></div>';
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
      var nome = t === 'Estrada' ? 'estrada' : 'cidade';
      if (f === 'outroTipo') partes.push('na ' + nome + ' ainda faltam medições e uso o valor do outro tipo de uso');
      if (f === 'geral') partes.push('na ' + nome + ' ainda faltam medições e uso a média geral do carro');
      if (f === 'padrao') partes.push('na ' + nome + ' ainda faltam medições e uso a referência de 70%');
    });
    return '<div class="caixa-info">Estimativa parcial: ' + partes.join('; ') + '. Baseado em ' + n + ' trechos e ' + fmt(km, 0) + ' km.</div>';
  }

  /* ================================================================
   * TRECHO
   * ================================================================ */
  render.trecho = function () {
    var e = estado();
    var t = edicao.trecho ? e.trechos.find(function (x) { return x.id === edicao.trecho; }) : null;
    var tanque = t ? e.abastecimentos.find(function (a) { return a.id === t.abastecimento_id; }) : tanqueAtual();
    var ultimo = trechosOrdenados()[0];
    var tipo = t ? t.tipo : (ultimo ? (ultimo.tipo === 'Estrada' ? 'Cidade' : 'Estrada') : 'Estrada');
    var rota = t ? t.rota : e.config.rotaPadrao;
    var tela = $('#tela-trecho');

    var info = tanque
      ? '<div class="caixa-info ' + classeComb(tanque.combustivel) + '">Tanque com <b>' + tanque.combustivel.toLowerCase() + '</b>, abastecido em ' + dataCurta(tanque.data) +
        (tanque.status !== 'puro' ? '. Este tanque está fora do cálculo (' + (tanque.status === 'transicao' ? 'mistura' : 'excluído') + ').' : '.') + '</div>'
      : '<div class="caixa-info alerta">Nenhum abastecimento registrado antes desta data. Registre o abastecimento primeiro, para o app saber qual combustível está no tanque.' +
        '<button type="button" class="botao secundario" data-ir="abastecer" style="margin-top:10px">Registrar abastecimento</button></div>';

    tela.innerHTML =
      '<h1>' + (t ? 'Editar trecho' : 'Registrar trecho') + '</h1>' +
      (t ? '' : '<p class="sub">Anote o que o computador de bordo mostra antes de zerar o trip.</p>') +
      info +
      '<form id="form-trecho" novalidate>' +
        '<div class="segmentos" role="radiogroup" aria-label="Tipo de uso">' +
          seg('tipo', 'Estrada', 'Estrada', '', tipo) + seg('tipo', 'Cidade', 'Cidade', '', tipo) +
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
      if (!(km > 0)) { erro.textContent = 'Informe os km do trip (maior que zero).'; f.km.focus(); return; }
      if (!(kmL > 0)) { erro.textContent = 'Informe a média km/L do painel (maior que zero).'; f.km_l.focus(); return; }
      if ((kmL > 30 || kmL < 3) && !confirm('Média de ' + fmt(kmL, 1) + ' km/L parece fora do comum. Salvar mesmo assim?')) return;
      if (km > 1500 && !confirm(fmt(km, 0) + ' km num só trecho parece muito. Salvar mesmo assim?')) return;
      var obj = t ? Object.assign({}, t) : { incluir: true, excluido: false };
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
   * ABASTECER
   * ================================================================ */
  render.abastecer = function () {
    var e = estado();
    var a = edicao.abastecer ? e.abastecimentos.find(function (x) { return x.id === edicao.abastecer; }) : null;
    var pre = !a && preenchimento ? preenchimento : null;
    preenchimento = null;
    var atual = tanqueAtual();
    var ultimo = trechosOrdenados()[0];
    var comb = a ? a.combustivel : pre ? pre.combustivel : (atual ? atual.combustivel : 'Gasolina');
    var precoSug = a ? a.preco_litro : pre ? pre.preco : (e.ultimosPrecos[comb] || '');
    var outroSug = a ? a.preco_outro : pre ? pre.outro : (e.ultimosPrecos[comb === 'Etanol' ? 'Gasolina' : 'Etanol'] || '');
    var statusManual = !!a;
    var tela = $('#tela-abastecer');

    tela.innerHTML =
      '<h1>' + (a ? 'Editar abastecimento' : 'Registrar abastecimento') + '</h1>' +
      '<form id="form-ab" novalidate>' +
        (!a && atual ?
          '<details class="bloco" open><summary>Trecho em andamento</summary>' +
            '<p class="nota">Antes de abastecer, anote o que o trip mostra agora. Deixe em branco se você acabou de zerar.</p>' +
            '<div class="segmentos" role="radiogroup" aria-label="Tipo de uso do trecho">' +
              seg('t_tipo', 'Estrada', 'Estrada', '', ultimo ? (ultimo.tipo === 'Estrada' ? 'Cidade' : 'Estrada') : 'Cidade') +
              seg('t_tipo', 'Cidade', 'Cidade', '', ultimo ? (ultimo.tipo === 'Estrada' ? 'Cidade' : 'Estrada') : 'Cidade') +
            '</div>' +
            '<div class="duas">' +
              '<label class="campo"><span>km do trip</span><input class="grande" name="t_km" inputmode="decimal" autocomplete="off"></label>' +
              '<label class="campo"><span>Média km/L</span><input class="grande" name="t_kml" inputmode="decimal" autocomplete="off"></label>' +
            '</div>' +
          '</details>' : '') +
        '<div class="segmentos combustivel" role="radiogroup" aria-label="Combustível colocado">' +
          seg('combustivel', 'Gasolina', 'Gasolina', '', comb) + seg('combustivel', 'Etanol', 'Etanol', '', comb) +
        '</div>' +
        '<div class="duas">' +
          '<label class="campo"><span>Preço por litro</span><input class="grande" name="preco_litro" inputmode="decimal" autocomplete="off" value="' + esc(valorNum(precoSug)) + '"></label>' +
          '<label class="campo"><span>Litros</span><input class="grande" name="litros" inputmode="decimal" autocomplete="off" value="' + esc(a ? valorNum(a.litros) : '') + '"></label>' +
        '</div>' +
        '<label class="campo"><span id="rotulo-outro">Preço do outro combustível no posto <small>(opcional, para calcular a economia)</small></span><input name="preco_outro" inputmode="decimal" autocomplete="off" value="' + esc(valorNum(outroSug)) + '"></label>' +
        '<label class="check"><input type="checkbox" name="tanque_cheio"' + (!a || a.tanque_cheio ? ' checked' : '') + '><span>Enchi o tanque</span></label>' +
        '<label class="check"><input type="checkbox" name="reserva"' + (a && a.reserva ? ' checked' : '') + '><span>O tanque estava na reserva<small>Com pouco combustível antigo, a mistura é desprezível e o tanque pode entrar no cálculo.</small></span></label>' +
        '<div id="status-info"></div>' +
        '<label class="campo"><span>Entra no cálculo?</span><select name="status">' +
          '<option value="puro">Sim, tanque com um só combustível</option>' +
          '<option value="transicao">Não, tanque com mistura (troca de combustível)</option>' +
          '<option value="excluido">Não, excluir por outro motivo</option>' +
        '</select></label>' +
        '<details class="bloco"' + (a ? ' open' : '') + '><summary>Mais detalhes</summary>' +
          '<label class="campo"><span>Data e hora</span><input type="datetime-local" name="data" value="' + esc(paraInputData(a ? a.data : Store.agora())) + '"></label>' +
          '<label class="campo"><span>Observação <small>(opcional)</small></span><input type="text" name="obs" value="' + esc(a ? a.obs : '') + '"></label>' +
        '</details>' +
        '<p class="nota nota-alerta" id="erro-ab" role="alert"></p>' +
        '<button class="botao" type="submit">' + (a ? 'Salvar alterações' : 'Salvar abastecimento') + '</button>' +
        (a ? '<button class="botao perigo" type="button" id="excluir-ab">Excluir abastecimento</button><button class="botao secundario" type="button" data-ir="historico">Cancelar</button>' : '') +
      '</form>';

    var f = $('#form-ab');
    if (a) f.status.value = a.status;

    function rascunho() {
      return { id: a ? a.id : '__novo', data: deInputData(f.data.value), combustivel: f.combustivel.value, reserva: f.reserva.checked };
    }
    function atualizarStatus() {
      var r = rascunho();
      var ant = Calc.abastecimentoAnterior(e.abastecimentos, r);
      var sug = Calc.statusSugerido(e.abastecimentos, r);
      if (!statusManual) f.status.value = sug;
      var info = '';
      if (ant && ant.combustivel !== r.combustivel) {
        info = r.reserva
          ? '<div class="caixa-info">Troca de ' + ant.combustivel.toLowerCase() + ' para ' + r.combustivel.toLowerCase() + ' com o tanque na reserva: o tanque entra no cálculo.</div>'
          : '<div class="caixa-info alerta">O tanque anterior era de ' + ant.combustivel.toLowerCase() + '. Este tanque vai ter mistura e fica fora do cálculo, para não distorcer a comparação. O próximo abastecimento com ' + r.combustivel.toLowerCase() + ' já conta normalmente.</div>';
      }
      $('#status-info').innerHTML = info;
      $('#rotulo-outro').innerHTML = (r.combustivel === 'Etanol' ? 'Preço da gasolina' : 'Preço do etanol') +
        ' no posto <small>(opcional, para calcular a economia)</small>';
    }
    $$('input[name="combustivel"]', f).forEach(function (r) {
      r.addEventListener('change', function () {
        if (!a && !pre) {
          f.preco_litro.value = valorNum(e.ultimosPrecos[r.value] || '');
          f.preco_outro.value = valorNum(e.ultimosPrecos[r.value === 'Etanol' ? 'Gasolina' : 'Etanol'] || '');
        }
        atualizarStatus();
      });
    });
    f.reserva.addEventListener('change', atualizarStatus);
    f.data.addEventListener('change', atualizarStatus);
    f.status.addEventListener('change', function () { statusManual = true; });
    atualizarStatus();

    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var erro = $('#erro-ab');
      var data = deInputData(f.data.value);
      // trecho em andamento
      if (f.t_km) {
        var tk = numCampo(f.t_km), tm = numCampo(f.t_kml);
        var algum = f.t_km.value.trim() || f.t_kml.value.trim();
        if (algum) {
          if (!(tk > 0) || !(tm > 0)) { erro.textContent = 'Preencha km e média do trecho em andamento, ou deixe os dois em branco.'; return; }
          if ((tm > 30 || tm < 3) && !confirm('Média de ' + fmt(tm, 1) + ' km/L parece fora do comum. Salvar mesmo assim?')) return;
          var dt = new Date(Calc.parseData(data) - 60000);
          Store.salvarTrecho({
            tipo: f.t_tipo.value, rota: f.t_tipo.value === 'Estrada' ? (e.config.rotaPadrao || '') : '',
            km: tk, km_l: tm, data: Store.formatarData(dt), odometro: '', obs: '', incluir: true, excluido: false
          });
        }
      }
      var preco = numCampo(f.preco_litro), litros = numCampo(f.litros), outro = numCampo(f.preco_outro);
      if (f.preco_litro.value.trim() && !(preco > 0)) { erro.textContent = 'Preço por litro inválido.'; return; }
      var obj = a ? Object.assign({}, a) : { excluido: false };
      obj.data = data;
      obj.combustivel = f.combustivel.value;
      obj.preco_litro = preco > 0 ? preco : '';
      obj.litros = litros > 0 ? litros : '';
      obj.preco_outro = outro > 0 ? outro : '';
      obj.tanque_cheio = f.tanque_cheio.checked;
      obj.reserva = f.reserva.checked;
      obj.status = f.status.value;
      obj.obs = f.obs.value.trim();
      Store.salvarAbastecimento(obj);
      if (preco > 0 && !a) { e.ultimosPrecos[obj.combustivel] = preco; Store.salvar(true); }
      if (a) { aviso('Abastecimento atualizado.'); edicao.abastecer = null; location.hash = 'historico'; }
      else { aviso('Abastecimento salvo. Agora zere o trip no painel.'); location.hash = 'trecho'; }
    });

    var ex = $('#excluir-ab');
    if (ex) ex.addEventListener('click', function () {
      if (!confirm('Excluir este abastecimento? Os trechos dele passam para o tanque anterior. Na planilha ele fica marcado como excluído.')) return;
      Store.excluirRegistro('Abastecimentos', a.id);
      edicao.abastecer = null;
      aviso('Abastecimento excluído.');
      location.hash = 'historico';
    });
  };

  /* ================================================================
   * HISTÓRICO
   * ================================================================ */
  render.historico = function () {
    var abs = abastecimentosOrdenados();
    var trs = trechosOrdenados();
    var tela = $('#tela-historico');
    if (!abs.length && !trs.length) {
      tela.innerHTML = '<h1>Histórico</h1><div class="vazio-estado"><p>Nenhum registro ainda. Comece registrando o abastecimento atual do carro.</p>' +
        '<button class="botao" type="button" data-ir="abastecer">Registrar abastecimento</button></div>';
      return;
    }
    var porTanque = {};
    trs.forEach(function (t) { (porTanque[t.abastecimento_id || ''] = porTanque[t.abastecimento_id || ''] || []).push(t); });
    var html = '<h1>Histórico</h1>';
    abs.forEach(function (a) {
      var lista = porTanque[a.id] || [];
      var km = lista.reduce(function (s, t) { return s + Calc.num(t.km); }, 0);
      var det = [dataCurta(a.data)];
      if (a.preco_litro) det.push(reais(a.preco_litro) + '/L');
      if (a.litros) det.push(fmt(a.litros, 1) + ' L');
      det.push(fmt(km, 0) + ' km rodados');
      var st = a.status === 'transicao' ? '<span class="tag">mistura, fora do cálculo</span>' : a.status === 'excluido' ? '<span class="tag">fora do cálculo</span>' : '';
      html += '<article class="tanque"><button type="button" class="tanque-cab" data-comb="' + esc(a.combustivel) + '" data-editar-ab="' + esc(a.id) + '">' +
        '<div><strong>' + esc(a.combustivel) + '</strong> ' + st + '<small>' + det.join(', ') + '</small></div><span class="nota">Editar</span></button>' +
        lista.map(function (t) { return linhaTrecho(t, a.status !== 'puro'); }).join('') +
        '</article>';
    });
    if (porTanque['']) {
      html += '<article class="tanque"><div class="tanque-cab" style="cursor:default"><div><strong>Sem abastecimento</strong><small>Trechos anteriores ao primeiro abastecimento registrado (fora do cálculo).</small></div></div>' +
        porTanque[''].map(function (t) { return linhaTrecho(t, true); }).join('') + '</article>';
    }
    tela.innerHTML = html;

    $$('[data-editar-ab]', tela).forEach(function (b) {
      b.addEventListener('click', function () { edicao.abastecer = b.dataset.editarAb; location.hash = 'abastecer'; });
    });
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

  function linhaTrecho(t, tanqueFora) {
    var fora = tanqueFora || t.incluir === false;
    var desc = [dataCurta(t.data), fmt(t.km, 1) + ' km'];
    if (t.rota) desc.push(t.rota);
    return '<div class="trecho' + (fora ? ' fora' : '') + '">' +
      '<span class="forma ' + (t.tipo === 'Estrada' ? 'estrada' : 'cidade') + '" title="' + esc(t.tipo) + '"></span>' +
      '<button type="button" class="trecho-info" data-editar-tr="' + esc(t.id) + '"><span>' + esc(t.tipo) + '</span><small>' + esc(desc.join(', ')) + '</small></button>' +
      '<span class="trecho-kml">' + fmt(t.km_l, 1) + ' <small>km/L</small></span>' +
      '<input type="checkbox" aria-label="Incluir no cálculo" title="Incluir no cálculo" data-incluir="' + esc(t.id) + '"' + (t.incluir !== false ? ' checked' : '') + (tanqueFora ? ' disabled' : '') + '>' +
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
    var todos = Calc.trechosValidos(e.trechos, e.abastecimentos);
    var validos = desde ? todos.filter(function (t) { return Calc.parseData(t.data) >= desde; }) : todos;
    var m = Calc.matriz(validos);
    var r = Calc.razoes(m, e.config);
    var tcc = Calc.trechosComCombustivel(e.trechos, e.abastecimentos);
    var s = Calc.perfilEstrada(tcc);
    var k = Calc.kmLEstimados(m, r);
    var R = Calc.razaoCombinada(r, k, s);
    var tela = $('#tela-numeros');

    var html = '<h1>Números do seu carro</h1>' +
      '<div class="segmentos" role="radiogroup" aria-label="Período">' +
        seg('periodo', 'tudo', 'Tudo', '', periodo) + seg('periodo', '12', '12 meses', '', periodo) + seg('periodo', '6', '6 meses', '', periodo) +
      '</div>';

    if (!validos.length) {
      html += '<div class="vazio-estado"><p>Ainda não há trechos válidos neste período. Os números aparecem assim que você registrar trechos com tanques de um só combustível.</p>' +
        '<button class="botao" type="button" data-ir="trecho">Registrar trecho</button></div>';
      tela.innerHTML = html; ligarPeriodo(tela); return;
    }

    html += '<div class="bloco"><p class="nota" style="margin:0">Etanol compensa se custar até</p>' +
      '<p class="razao-destaque">' + pct(R, 1) + '</p>' +
      '<p class="nota">do preço da gasolina, no seu uso habitual (' + pct(s) + ' dos km em estrada).' +
      (Calc.confianca(r) !== 'alta' ? ' Ainda faltam medições para alguns grupos, veja abaixo.' : '') + '</p></div>';

    html += '<h2>Rendimento médio (km/L)</h2><div class="bloco"><table class="matriz"><thead><tr><th>Uso</th><th>Gasolina</th><th>Etanol</th><th>Etanol ÷ gasolina</th></tr></thead><tbody>' +
      ['Estrada', 'Cidade'].map(function (tp) {
        var g = m.Gasolina[tp], et = m.Etanol[tp], rr = r[tp];
        return '<tr><td>' + tp + '</td>' + celula(g, 'txt-gasolina') + celula(et, 'txt-etanol') +
          '<td><b>' + pct(rr.R, 1) + '</b><small>' + fonteTexto(rr.fonte) + '</small></td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<p class="nota" style="margin-top:10px">Médias ponderadas pela distância. Grupos com menos de ' + e.config.minTrechos + ' trechos ou ' + fmt(e.config.minKm, 0) + ' km ainda não são usados como referência.</p></div>';

    // rotas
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

    // gráfico
    html += '<h2>km/L por trecho</h2><div class="bloco">' + grafico(validos, m) +
      '<p style="margin:10px 0 0"><button type="button" class="botao secundario" id="alternar-tabela">' + (mostrarTabela ? 'Esconder tabela' : 'Ver como tabela') + '</button></p>' +
      (mostrarTabela ? tabelaTrechos(validos) : '') + '</div>';

    // gastos
    var kG = Calc.kmLCombinado(k.Gasolina.Estrada, k.Gasolina.Cidade, s);
    var kE = Calc.kmLCombinado(k.Etanol.Estrada, k.Etanol.Cidade, s);
    var absPeriodo = e.abastecimentos.filter(function (a) { return !desde || Calc.parseData(a.data) >= desde; });
    var gs = Calc.gastos(absPeriodo, { Gasolina: kG, Etanol: kE });
    var kmTot = validos.reduce(function (acc, t) { return acc + t.km; }, 0);
    html += '<h2>Uso e gastos</h2><div class="bloco linhas">' +
      '<div class="linha"><span>Km medidos</span><b>' + fmt(kmTot, 0) + ' km</b></div>' +
      '<div class="linha"><span>Uso em estrada</span><b>' + pct(s) + '</b></div>' +
      '<div class="linha"><span>Gasto registrado</span><b>' + reais(gs.total) + '</b></div>' +
      (gs.nEconomia ? '<div class="linha"><span>Economia estimada pelas escolhas<br><small class="nota">' + gs.nEconomia + ' abastecimentos com o preço do outro combustível anotado</small></span><b>' + reais(gs.economia) + '</b></div>' : '') +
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
    // linhas de média por grupo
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
        '<div class="duas">' +
          '<label class="campo"><span>Tanque (litros)</span><input name="tanqueL" inputmode="decimal" value="' + esc(valorNum(c.tanqueL)) + '"></label>' +
          '<label class="campo"><span>Margem de empate (%)</span><input name="tolerancia" inputmode="decimal" value="' + esc(valorNum(Math.round(c.tolerancia * 1000) / 10)) + '"></label>' +
        '</div>' +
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
        '<button class="botao secundario" type="button" id="exp-abast">Baixar abastecimentos (CSV)</button>' +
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
      var tanque = numCampo(f.tanqueL), tol = numCampo(f.tolerancia), mt = numCampo(f.minTrechos), mk = numCampo(f.minKm);
      Store.salvarConfig({
        veiculo: f.veiculo.value.trim() || 'Meu carro',
        tanqueL: tanque > 0 ? tanque : c.tanqueL,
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
      Store.salvar(true);
    }
    $('#sync-salvar').addEventListener('click', async function () {
      lerSync();
      if (!Sync.configurado()) { aviso('Preencha o endereço e a chave.'); return; }
      $('#cfg-sync-status').textContent = 'Testando…';
      try {
        var d = await Sync.testar();
        var n = (d.abas.Trechos || []).length + (d.abas.Abastecimentos || []).length;
        var local = e.trechos.length + e.abastecimentos.length;
        $('#cfg-sync-status').textContent = 'Conectado. A planilha tem ' + n + ' registros.';
        if (n === 0 && local > 0 && confirm('A planilha está vazia e este celular tem ' + local + ' registros. Enviar tudo para a planilha agora?')) {
          Store.enfileirarTudo(); Sync.enviar();
        } else if (n > 0 && local === 0 && confirm('A planilha tem ' + n + ' registros e este celular está vazio. Restaurar os dados da planilha agora?')) {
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
    $('#exp-abast').addEventListener('click', function () { baixar('abastecimentos-' + hoje + '.csv', Store.csv('Abastecimentos'), 'text/csv;charset=utf-8'); });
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
  if (!e0.rotas.length && !e0.trechos.length && !e0.abastecimentos.length && !e0.config.rotaPadrao) {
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
