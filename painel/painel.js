(() => {
  "use strict";

  /* ============================================================
     MONTAGEM DO COPO
     Sempre 5 camadas, de baixo para cima:
       1 Recheio (fundo) → 2 Açaí → 3 Recheio (meio) → 4 Açaí → 5 Recheio (topo)
     O açaí nunca vai no fundo (derrete).
     Abaixo: em quais camadas de recheio cada item vai.
       Fundo: caldas + pós (ex.: leite condensado + Ninho)
       Meio:  frutas picadas + caldas
       Topo:  pós de novo + balas, confete e crocantes
     Fruta não vai no fundo nem em cima (só se o copo não tiver outra coisa).
     Fruta nova que não estiver aqui vai no "meio"; complemento novo vai no "topo".
     ============================================================ */
  const CAMADAS_DO_ITEM = {
    // caldas (na bisnaga): no fundo e junto com as frutas
    "leite-condensado": ["fundo", "meio"],
    nutella: ["fundo", "meio"],
    // frutas picadas: só no meio
    morango: ["meio"],
    kiwi: ["meio"],
    banana: ["meio"],
    uva: ["meio"],
    // pós: no fundo e de novo em cima
    "leite-ninho": ["fundo", "topo"],
    pacoca: ["fundo", "topo"],
    // crocantes e balas: só em cima, para não murchar
    granola: ["topo"],
    sucrilhos: ["topo"],
    confete: ["topo"],
    "bala-de-goma": ["topo"],
  };
  // Crocantes murcham no fundo: só vão lá se não houver outra opção.
  const CROCANTES = new Set(["granola", "sucrilhos", "confete"]);

  /* ---------- utilidades ---------- */
  const L = window.LOJA || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const dinheiro = (v) => brl.format(Number(v) || 0);
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ler = (chave, padrao) => {
    try {
      const v = JSON.parse(localStorage.getItem(chave));
      return v ?? padrao;
    } catch {
      return padrao;
    }
  };
  const guardar = (chave, valor) => {
    try {
      localStorage.setItem(chave, JSON.stringify(valor));
    } catch {
      /* sem armazenamento */
    }
  };
  const vibrar = (p) => {
    try {
      navigator.vibrate?.(p);
    } catch {
      /* sem vibração */
    }
  };
  const numero = (texto) => {
    const t = String(texto ?? "").trim().replace(/[^\d,.]/g, "");
    if (!t) return NaN;
    return Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  };

  const ITENS = [...(L.frutas || []), ...(L.acompanhamentos || [])];
  const ITEM = Object.fromEntries(ITENS.map((i) => [i.id, i]));
  const ORDEM_ITEM = Object.fromEntries(ITENS.map((i, n) => [i.id, n]));
  const TAMANHO = Object.fromEntries((L.tamanhos || []).map((t) => [t.id, t]));
  const FRUTAS = new Set((L.frutas || []).map((i) => i.id));
  const ehFruta = (id) => FRUTAS.has(id);
  // produtos vendidos à parte do copo (pão de mel…), de "extras" no js/config.js
  const EXTRAS = (Array.isArray(L.extras) ? L.extras : []).filter((e) => e && e.id);
  const EXTRA = Object.fromEntries(EXTRAS.map((e) => [e.id, e]));
  const nomeItem = (id) => ITEM[id]?.nome || EXTRA[id]?.nome || id;
  const extrasDe = (p) => (Array.isArray(p.extras) ? p.extras : []);
  const qtdExtra = (x) => Math.max(1, Number(x?.qtd) || 1);
  // "3 pães de mel" (nome do cardápio; se o produto saiu do cardápio, o nome que veio no pedido)
  function textoExtra(x) {
    const e = EXTRA[x?.id];
    const n = qtdExtra(x);
    const nome = e ? (n === 1 ? e.nome : e.plural || e.nome) : String(x?.nome || x?.id || "item");
    return `${n} ${nome.charAt(0).toLowerCase()}${nome.slice(1)}`;
  }
  // "2 copos + 3 pães de mel"
  function resumoItens(p) {
    const copos = (Array.isArray(p.copos) ? p.copos : []).reduce((s, c) => s + Math.max(1, Number(c?.qtd) || 1), 0);
    const partes = copos ? [`${copos} ${copos === 1 ? "copo" : "copos"}`] : [];
    return [...partes, ...extrasDe(p).map(textoExtra)].join(" + ");
  }
  const nomeTamanho = (id) => TAMANHO[id]?.nome || `${id} ml`;
  const porOrdemDoCardapio = (a, b) => (ORDEM_ITEM[a] ?? 99) - (ORDEM_ITEM[b] ?? 99);

  // Data (aaaa-mm-dd) e hora no horário de São Paulo
  const fmtData = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
  const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const dataSP = (d) => fmtData.format(d);
  const horaSP = (iso) => fmtHora.format(new Date(iso));
  const minutosDesde = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  function tempoTexto(min) {
    if (min < 1) return "agora";
    if (min < 60) return `há ${min} min`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return `há ${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
  }

  /* ---------- montagem: distribui os itens nas 3 camadas de recheio ---------- */
  function montarCamadas(ids) {
    const camadas = { fundo: [], meio: [], topo: [] };
    const itens = [...new Set(ids)].sort(porOrdemDoCardapio);
    for (const id of itens) {
      const lugares = CAMADAS_DO_ITEM[id] || (ehFruta(id) ? ["meio"] : ["topo"]);
      for (const c of lugares) camadas[c].push(id);
    }
    // Nenhuma camada de recheio fica vazia (senão o açaí encostaria no fundo ou em outro açaí).
    // Para completar, escolhe o item que "menos destoa" naquela camada.
    const custo = (alvo, id) => {
      if (alvo === "fundo") return CROCANTES.has(id) ? 3 : ehFruta(id) ? 2 : 1;
      if (alvo === "topo") return ehFruta(id) ? 2 : 1;
      return CROCANTES.has(id) ? 2 : 1;
    };
    for (const alvo of ["fundo", "meio", "topo"]) {
      if (camadas[alvo].length || !itens.length) continue;
      const melhor = itens.slice().sort((a, b) => custo(alvo, a) - custo(alvo, b))[0];
      camadas[alvo].push(melhor);
    }
    for (const c of Object.keys(camadas)) camadas[c].sort(porOrdemDoCardapio);
    return camadas;
  }

  /* ---------- telas ---------- */
  let carregandoDesde = Date.now();
  function mostrarTela(nome) {
    $$("[data-tela]").forEach((t) => (t.hidden = t.dataset.tela !== nome));
    carregandoDesde = nome === "carregando" ? Date.now() : 0;
  }
  // Rede de segurança: nunca fica preso em "Carregando…" para sempre.
  setInterval(() => {
    if (carregandoDesde && Date.now() - carregandoDesde > 15000) {
      carregandoDesde = 0;
      erroFatal("Está demorando para abrir. Confira a internet e toque em Recarregar.");
    }
  }, 3000);
  function erroFatal(texto) {
    $("[data-erro-texto]").textContent = texto;
    mostrarTela("erro");
  }

  let timerSumir;
  let timerEsconder;
  function toast(texto) {
    const el = $("[data-toast]");
    el.textContent = texto;
    el.hidden = false;
    el.classList.remove("some");
    clearTimeout(timerSumir);
    clearTimeout(timerEsconder);
    timerSumir = setTimeout(() => el.classList.add("some"), 4200);
    timerEsconder = setTimeout(() => (el.hidden = true), 4600);
  }

  if (!L.painel?.url || !L.painel?.chave) {
    erroFatal("O painel não está configurado no js/config.js (bloco “painel”).");
    return;
  }
  if (!window.supabase?.createClient) {
    erroFatal("Não carregou a conexão com o banco. Confira a internet e recarregue a página.");
    return;
  }

  const sb = window.supabase.createClient(L.painel.url, L.painel.chave, {
    auth: { storageKey: "ganath-painel", persistSession: true, autoRefreshToken: true },
  });

  /* ---------- login (senha + código do app autenticador) ----------
     A página só mostra as telas certas. Quem barra de verdade é o banco:
     sem o código do autenticador AUTORIZADO, ele não entrega nem altera nada. */
  let estadoAtual = null; // "usuário:nível" já tratado (evita refazer a cada renovação do acesso)
  let geracao = 0; // descarta respostas antigas se a sessão mudar no meio do caminho

  sb.auth.onAuthStateChange((_evento, sessao) => {
    // Não chamar o banco direto aqui dentro (recomendação do Supabase).
    setTimeout(() => aoMudarSessao(sessao), 0);
  });

  async function aoMudarSessao(sessao) {
    const minha = ++geracao;
    if (!sessao) {
      estadoAtual = null;
      pararPainel();
      mostrarTela("login");
      return;
    }
    const { data: nivel, error: erroNivel } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (minha !== geracao) return;
    if (erroNivel || !nivel) {
      erroFatal("Não deu para conferir o login. Recarregue a página.");
      return;
    }
    const chave = `${sessao.user.id}:${nivel.currentLevel}`;
    if (chave === estadoAtual) return; // já foi tratado até o fim (só renovou o acesso)

    if (nivel.currentLevel !== "aal2") {
      estadoAtual = chave;
      pararPainel();
      if (nivel.nextLevel === "aal2") mostrarCodigo();
      else iniciarCadastro2fa();
      return;
    }

    if (!rodando) mostrarTela("carregando");
    // Primeira vez depois de ativar: autoriza este autenticador (só se for o único da conta).
    await sb.rpc("fixar_meu_fator");
    const { data: ok, error } = await sb.rpc("sou_da_equipe");
    // Chegou um aviso mais novo no meio do caminho? Ele refaz tudo (por isso
    // "estadoAtual" só é marcado no fim; antes ficava preso em "Carregando…").
    if (minha !== geracao) return;
    if (error) {
      estadoAtual = null;
      erroFatal("Não deu para conferir o acesso. Confira a internet e recarregue a página.");
      return;
    }
    estadoAtual = chave;
    if (!ok) {
      pararPainel();
      $("[data-email-sem-acesso]").textContent = sessao.user.email || "";
      mostrarTela("sem-acesso");
      return;
    }
    iniciarPainel();
  }

  const somenteNumeros = (texto) => String(texto || "").replace(/\D/g, "");
  function mensagemErroCodigo(error) {
    const m = `${error?.message || ""} ${error?.code || ""} ${error?.status || ""}`;
    if (/429|rate|too many|muitas/i.test(m)) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
    if (/fetch|network/i.test(m)) return "Sem conexão. Confira a internet.";
    return "Código errado ou vencido. Espere o próximo código no app e tente de novo.";
  }

  /* ---------- 2ª etapa: digitar o código ---------- */
  function mostrarCodigo() {
    const form = $("[data-form-codigo]");
    form.reset();
    $("[data-erro-codigo]").textContent = "";
    mostrarTela("codigo");
    setTimeout(() => form.elements.codigo.focus(), 60);
  }

  $("[data-form-codigo]").addEventListener("submit", async (e) => {
    e.preventDefault();
    prepararSom();
    const form = e.currentTarget;
    const erro = $("[data-erro-codigo]");
    const codigo = somenteNumeros(form.elements.codigo.value);
    if (codigo.length !== 6) {
      erro.textContent = "Digite os 6 números do app.";
      return;
    }
    const botao = $("button[type=submit]", form);
    botao.disabled = true;
    erro.textContent = "";
    try {
      const { data: fatores, error: erroFatores } = await sb.auth.mfa.listFactors();
      if (erroFatores) throw erroFatores;
      const totp = (fatores?.totp || []).filter((f) => f.status === "verified");
      if (!totp.length) throw new Error("sem fator");
      let falha = null;
      for (const fator of totp) {
        const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
        if (!error) {
          falha = null;
          break;
        }
        falha = error;
      }
      if (falha) throw falha;
      // deu certo: a sessão vira "duas etapas" e aoMudarSessao abre o painel
    } catch (err) {
      erro.textContent = mensagemErroCodigo(err);
      form.elements.codigo.select();
    } finally {
      botao.disabled = false;
    }
  });

  /* ---------- primeira vez: ativar a verificação em duas etapas ---------- */
  let cadastro = null; // { factorId }
  let cadastrando = false;

  async function iniciarCadastro2fa() {
    mostrarTela("cadastro-2fa");
    const form = $("[data-form-cadastro]");
    const erro = $("[data-erro-cadastro]");
    const qr = $("[data-qr]");
    form.reset();
    erro.textContent = "";
    qr.hidden = true;
    qr.removeAttribute("src");
    $("[data-qr-carregando]").hidden = false;
    $("[data-chave-secreta]").textContent = "…";
    if (cadastrando) return;
    cadastrando = true;
    cadastro = null;
    try {
      // limpa tentativas antigas que não foram concluídas
      const { data: fatores } = await sb.auth.mfa.listFactors();
      for (const f of fatores?.all || []) {
        if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id }).catch(() => {});
      }
      const { data, error } = await sb.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Painel Ganath ${Date.now()}`,
        issuer: "Ganath Painel",
      });
      if (error) throw error;
      cadastro = { factorId: data.id };
      qr.src = data.totp.qr_code;
      qr.hidden = false;
      $("[data-qr-carregando]").hidden = true;
      $("[data-chave-secreta]").textContent = String(data.totp.secret || "").replace(/(.{4})/g, "$1 ").trim();
    } catch (err) {
      $("[data-qr-carregando]").textContent = "Não deu para gerar o QR code.";
      erro.textContent = `Recarregue a página e tente de novo. (${err?.message || "erro"})`;
    } finally {
      cadastrando = false;
    }
  }

  $("[data-form-cadastro]").addEventListener("submit", async (e) => {
    e.preventDefault();
    prepararSom();
    const form = e.currentTarget;
    const erro = $("[data-erro-cadastro]");
    const codigo = somenteNumeros(form.elements.codigo.value);
    if (!cadastro) {
      erro.textContent = "Espere o QR code aparecer.";
      return;
    }
    if (codigo.length !== 6) {
      erro.textContent = "Digite os 6 números que aparecem no app.";
      return;
    }
    const botao = $("button[type=submit]", form);
    botao.disabled = true;
    erro.textContent = "";
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: cadastro.factorId, code: codigo });
    botao.disabled = false;
    if (error) {
      erro.textContent = mensagemErroCodigo(error);
      form.elements.codigo.select();
      return;
    }
    cadastro = null;
    toast("Verificação em duas etapas ativada!");
    // a sessão vira "duas etapas" e aoMudarSessao autoriza este autenticador e abre o painel
  });

  $("[data-form-login]").addEventListener("submit", async (e) => {
    e.preventDefault();
    prepararSom();
    const form = e.currentTarget;
    const f = form.elements;
    const erro = $("[data-erro-login]");
    const email = f.email.value.trim();
    if (!email || !f.senha.value) {
      erro.textContent = "Preencha o e-mail e a senha.";
      return;
    }
    const botao = $("button[type=submit]", form);
    botao.disabled = true;
    erro.textContent = "";
    const { error } = await sb.auth.signInWithPassword({ email, password: f.senha.value });
    botao.disabled = false;
    if (error) {
      erro.textContent = /invalid/i.test(error.message)
        ? "E-mail ou senha incorretos."
        : /fetch|network/i.test(error.message)
          ? "Sem conexão. Confira a internet."
          : `Não deu para entrar: ${error.message}`;
    } else f.senha.value = "";
  });

  $$("[data-sair]").forEach((b) =>
    b.addEventListener("click", async () => {
      // "local": sai só deste aparelho (o outro continua logado).
      await sb.auth.signOut({ scope: "local" });
    }),
  );

  // Emergência: encerra o login em TODOS os aparelhos na hora
  // (o banco confere se a sessão ainda existe a cada pedido).
  $("[data-sair-todos]").addEventListener("click", async () => {
    if (!confirm("Desconectar TODOS os aparelhos, inclusive este?\n\nDepois vocês entram de novo com a senha e o código do app.")) return;
    const { error } = await sb.auth.signOut({ scope: "global" });
    if (error) {
      toast("Não deu para desconectar. Confira a internet e tente de novo.");
      await sb.auth.signOut({ scope: "local" });
    }
  });

  /* ============================================================
     PEDIDOS
     ============================================================ */
  const ATIVOS = ["novo", "montando", "pronto"];
  const PROXIMO = { novo: "montando", montando: "pronto", pronto: "entregue" };
  const ANTERIOR = { montando: "novo", pronto: "montando", entregue: "pronto", cancelado: "novo" };
  const ACAO = { novo: "Começar", montando: "Pronto", pronto: "Entregue" };
  const NOME_STATUS = { novo: "Novo", montando: "Montando", pronto: "Pronto", entregue: "Entregue", cancelado: "Cancelado" };
  const VAZIO = {
    novo: "Nenhum pedido esperando.",
    montando: "Nada sendo montado agora.",
    pronto: "Nada esperando entrega.",
  };

  let pedidos = [];
  let conhecidos = null; // ids já vistos (null = ainda não carregou)
  const destaque = new Map(); // id → quando chegou (para piscar o cartão)
  let canal = null;
  let tempoReal = false;
  let falhou = false;
  let ultimaCarga = 0;
  let timerVigia = null;
  let timerRelogio = null;
  let rodando = false;

  function iniciarPainel() {
    if (rodando) return;
    rodando = true;
    mostrarTela("painel");
    abrirAba(ler("ganath-painel:aba", "fila"));
    conhecidos = null;
    recarregar();
    carregarCupons();
    carregarLoja();
    canal = sb
      .channel("painel-pedidos")
      .on("postgres_changes", { event: "*", schema: "public", table: "pedidos" }, agendarRecarga)
      // se o outro aparelho abrir/fechar a loja, este atualiza na hora
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "loja" }, () => carregarLoja())
      // gasto cadastrado ou caixa acertado no outro aparelho
      .on("postgres_changes", { event: "*", schema: "public", table: "gastos" }, () => abaAtual === "caixa" && agendarCaixa())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "caixa_acertos" }, () => abaAtual === "caixa" && agendarCaixa())
      .subscribe((status) => {
        tempoReal = status === "SUBSCRIBED";
        atualizarConexao();
        if (tempoReal) agendarRecarga();
      });
    // Rede de segurança: se o tempo real cair, confere sozinho de tempos em tempos.
    timerVigia = setInterval(() => {
      const limite = tempoReal ? 90000 : 20000;
      if (Date.now() - ultimaCarga > limite) recarregar();
    }, 10000);
    timerRelogio = setInterval(() => {
      renderFila();
      carregarLoja();
    }, 30000);
    aplicarTelaAcesa();
  }

  function pararPainel() {
    rodando = false;
    if (canal) sb.removeChannel(canal);
    canal = null;
    tempoReal = false;
    clearInterval(timerVigia);
    clearInterval(timerRelogio);
    soltarTelaAcesa();
    pedidos = [];
    conhecidos = null;
    historico = [];
    historicoAbertos.clear();
    loja = null;
    pendentes.clear();
    caixaDados = null;
    $$("dialog[open]").forEach((d) => d.close());
  }

  let timerRecarga;
  function agendarRecarga() {
    clearTimeout(timerRecarga);
    timerRecarga = setTimeout(recarregar, 250);
  }

  let carregando = false;
  let deNovo = false;
  async function recarregar() {
    if (!rodando) return;
    if (carregando) {
      deNovo = true;
      return;
    }
    carregando = true;
    try {
      const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { data, error } = await sb
        .from("pedidos")
        .select("*")
        .or(`status.in.(novo,montando,pronto),criado_em.gte."${desde}"`)
        .order("criado_em", { ascending: true })
        .limit(500);
      if (error) throw error;
      const primeiraVez = !conhecidos;
      if (primeiraVez) conhecidos = new Set();
      const chegaram = primeiraVez ? [] : data.filter((p) => !conhecidos.has(p.id) && p.status === "novo");
      data.forEach((p) => conhecidos.add(p.id));
      pedidos = data;
      ultimaCarga = Date.now();
      falhou = false;
      renderFila();
      if (chegaram.length) alertarNovos(chegaram);
      if (abaAtual === "historico") carregarHistorico();
      if (abaAtual === "caixa") agendarCaixa();
    } catch {
      falhou = true;
    } finally {
      carregando = false;
      atualizarConexao();
      if (deNovo) {
        deNovo = false;
        recarregar();
      }
    }
  }

  function alertarNovos(lista) {
    const agora = Date.now();
    lista.forEach((p) => destaque.set(p.id, agora));
    tocarSom();
    vibrar([220, 120, 220]);
    const p = lista[0];
    toast(lista.length === 1 ? `Novo pedido #${p.codigo || p.id} de ${p.nome}` : `${lista.length} pedidos novos chegaram`);
    renderFila();
  }

  async function mudarStatus(id, status) {
    const p = pedidos.find((x) => x.id === id);
    if (!p) return;
    const antes = p.status;
    p.status = status;
    p.atualizado_em = new Date().toISOString();
    renderFila();
    const { error } = await sb.from("pedidos").update({ status }).eq("id", id);
    if (error) {
      p.status = antes;
      renderFila();
      toast("Não salvou. Confira a internet e tente de novo.");
    }
  }

  async function apagarPedido(id) {
    const i = pedidos.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [p] = pedidos.splice(i, 1);
    abertos.delete(id);
    renderFila();
    const { error } = await sb.from("pedidos").delete().eq("id", id);
    if (error) {
      pedidos.splice(i, 0, p);
      renderFila();
      toast("Não deu para apagar. Confira a internet e tente de novo.");
    } else toast(`Pedido #${p.codigo || p.id} apagado.`);
  }

  // Linhas expandidas (tamanho, frutas, complementos), com a montagem aberta e o menu "⋯" aberto.
  // Continuam assim quando a lista atualiza.
  const expandidos = new Set();
  const abertos = new Set();
  let menuAberto = null;

  function fecharMenus(excetoId = null) {
    menuAberto = excetoId;
    $$("[data-menu][open]").forEach((m) => {
      if (Number(m.closest("[data-pedido]")?.dataset.pedido) !== excetoId) m.open = false;
    });
  }

  document.addEventListener(
    "toggle",
    (e) => {
      const menu = e.target.closest?.("[data-menu]");
      if (!menu) return;
      const id = Number(menu.closest("[data-pedido]").dataset.pedido);
      if (menu.open) fecharMenus(id);
      else if (menuAberto === id) menuAberto = null;
    },
    true,
  );

  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-menu]")) fecharMenus();
    const linha = e.target.closest("[data-pedido]");
    if (!linha) return;
    const id = Number(linha.dataset.pedido);
    const p = pedidos.find((x) => x.id === id);
    if (!p) return;
    const nome = `#${p.codigo || p.id} de ${p.nome}`;
    if (e.target.closest("[data-montagem]")) {
      if (abertos.has(id)) abertos.delete(id);
      else abertos.add(id);
      renderFila();
      return;
    }
    if (e.target.closest("[data-expandir]")) {
      if (expandidos.has(id)) expandidos.delete(id);
      else expandidos.add(id);
      renderFila();
      $(`[data-pedido="${id}"] [data-expandir]`)?.focus({ preventScroll: true });
      return;
    }
    const mudar = e.target.closest("[data-mudar]");
    if (mudar) {
      fecharMenus();
      vibrar(15);
      mudarStatus(id, mudar.dataset.mudar);
    } else if (e.target.closest("[data-cancelar]")) {
      fecharMenus();
      if (confirm(`Cancelar o pedido ${nome}?`)) mudarStatus(id, "cancelado");
    } else if (e.target.closest("[data-apagar]")) {
      fecharMenus();
      if (confirm(`Apagar o pedido ${nome}?\n\nEle some do painel e do banco, sem volta.`)) apagarPedido(id);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menuAberto !== null) fecharMenus();
  });

  /* ---------- desenho da fila (sempre por ordem de chegada) ---------- */

  function renderFila() {
    if (!rodando) return;
    const ativos = pedidos.filter((p) => ATIVOS.includes(p.status));
    const fila = ativos.filter((p) => p.status === "novo");
    const posicao = new Map(fila.map((p, i) => [p.id, i + 1]));

    for (const st of ATIVOS) {
      const lista = ativos.filter((p) => p.status === st);
      const alvo = $(`[data-lista="${st}"]`);
      alvo.innerHTML = lista.map((p) => htmlLinha(p, posicao.get(p.id))).join("") || `<p class="p-vazio">${VAZIO[st]}</p>`;
      $(`[data-coluna="${st}"] [data-n]`).textContent = lista.length || "";
    }

    const finalizados = pedidos
      .filter((p) => !ATIVOS.includes(p.status))
      .sort((a, b) => (a.atualizado_em < b.atualizado_em ? 1 : -1));
    $("[data-lista=finalizados]").innerHTML = finalizados.length
      ? finalizados.map((p) => htmlLinha(p)).join("")
      : `<p class="p-vazio">Nada nas últimas 24 horas.</p>`;
    $("[data-n-finalizados]").textContent = finalizados.length || "";

    // esquece linhas abertas de pedidos que sumiram
    for (const conjunto of [abertos, expandidos]) {
      for (const id of conjunto) if (!pedidos.some((p) => p.id === id)) conjunto.delete(id);
    }

    renderResumo();

    const n = fila.length;
    const contagem = $("[data-contagem-fila]");
    contagem.textContent = n;
    contagem.hidden = !n;
    document.title = n ? `(${n}) Ganath | Painel` : "Ganath | Painel";

    // tira o destaque depois de 1 minuto
    const agora = Date.now();
    for (const [id, quando] of destaque) if (agora - quando > 60000) destaque.delete(id);
  }

  function etiquetas(p) {
    const e = [];
    if (p.loja_fechada) e.push(`<span class="p-etiqueta">Enviado com a loja fechada</span>`);
    if (p.cupom_ok === false)
      e.push(`<span class="p-etiqueta p-alerta" title="O desconto não bate com o cupom, ou este apartamento já tinha usado esse cupom. Confira com o cliente.">Conferir cupom</span>`);
    const esperado = valorNaoConfere(p);
    if (esperado !== null)
      e.push(`<span class="p-etiqueta p-alerta">Conferir valor: pelo cardápio daria ${dinheiro(esperado)}</span>`);
    return e.length ? `<p class="p-etiquetas">${e.join("")}</p>` : "";
  }

  // O total vem do celular do cliente. Recalcula pelo cardápio atual (js/config.js)
  // para pegar valor adulterado. Devolve null quando não dá para conferir (item que saiu do cardápio).
  // "antigos": preços de um cardápio anterior (só os que mudaram), ex.: { "500": 19.9, nutella: 4.5 }.
  function totalPeloCardapio(p, antigos = {}) {
    const valor = (id, atual) => Number(antigos[id] ?? atual) || 0;
    let subtotal = 0;
    for (const c of Array.isArray(p.copos) ? p.copos : []) {
      const tamanho = TAMANHO[c?.tamanho];
      if (!tamanho) return null;
      let preco = valor(tamanho.id, tamanho.preco);
      for (const id of new Set(Array.isArray(c?.itens) ? c.itens : [])) {
        if (!ITEM[id]) return null;
        preco += valor(id, ITEM[id].preco);
      }
      subtotal += preco * Math.max(1, Number(c?.qtd) || 1);
    }
    for (const x of extrasDe(p)) {
      const e = EXTRA[x?.id];
      if (!e) return null;
      subtotal += valor(e.id, e.preco) * qtdExtra(x);
    }
    return Math.round((subtotal + (Number(L.taxaEntrega) || 0) - (Number(p.desconto) || 0)) * 100) / 100;
  }

  // Cardápios que já valeram (só os preços que mudaram depois). Um pedido feito com
  // o preço antigo não é marcado como "Conferir valor".
  // Ao mudar um preço no js/config.js, acrescente aqui uma linha com o preço que saiu.
  const PRECOS_ANTERIORES = [
    { "300": 14.9, "500": 19.9, nutella: 4.5, "leite-condensado": 2.0 }, // até 14/11/2026
  ];
  function valorNaoConfere(p) {
    const esperado = totalPeloCardapio(p);
    if (esperado === null) return null;
    const bate = (v) => v !== null && Math.abs(v - Number(p.total)) <= 0.05;
    if (bate(esperado) || PRECOS_ANTERIORES.some((antigos) => bate(totalPeloCardapio(p, antigos)))) return null;
    return esperado;
  }
  function sinalValor(p, classe) {
    const esperado = valorNaoConfere(p);
    return esperado === null
      ? ""
      : `<span class="${classe} p-alerta" title="Pelo cardápio atual daria ${dinheiro(esperado)}. Confira com o cliente.">Conferir valor</span>`;
  }

  // Taxa da maquininha (js/config.js → taxas). Ex.: Cartão 3,09% de R$ 30,40 = R$ 0,94.
  const TAXAS = L.taxas || {};
  const taxaDe = (p) => (p.status === "cancelado" ? 0 : Math.round(Number(p.total || 0) * (Number(TAXAS[p.pagamento]) || 0)) / 100);

  // Repasse dos produtos de fora (js/config.js → extras, campo "caixa"): do pão de mel de R$ 6,50,
  // R$ 2,00 fica para a Ganath e R$ 4,50 é de quem faz. Pedido cancelado não tem repasse.
  const repasseUnidade = (e) => (e && e.caixa != null && Number.isFinite(Number(e.caixa)) ? Math.max(0, Number(e.preco || 0) - Number(e.caixa)) : 0);
  const COM_REPASSE = EXTRAS.filter((e) => repasseUnidade(e) > 0);
  const NOME_REPASSE = COM_REPASSE.map((e) => e.nome.charAt(0).toLowerCase() + e.nome.slice(1)).join(", "); // "pão de mel"
  const repasseDe = (p) =>
    p.status === "cancelado" ? 0 : Math.round(extrasDe(p).reduce((s, x) => s + repasseUnidade(EXTRA[x?.id]) * qtdExtra(x), 0) * 100) / 100;
  // O que fica para a Ganath: total − taxa da maquininha − repasse
  const liquidoPedido = (p) => Number(p.total || 0) - taxaDe(p) - repasseDe(p);

  function textoPagamento(p) {
    if (!p.pagamento) return "Combinar no WhatsApp";
    if (p.troco) {
      const levar = Number(p.troco) - Number(p.total);
      return `${p.pagamento} · troco p/ ${dinheiro(p.troco)}${levar > 0 ? ` (levar ${dinheiro(levar)})` : ""}`;
    }
    return p.pagamento;
  }

  function htmlCopo(c) {
    const itens = (Array.isArray(c?.itens) ? c.itens : []).map(String);
    const qtd = Math.max(1, Number(c?.qtd) || 1);
    const titulo = `${qtd > 1 ? `${qtd}× ` : ""}Açaí ${nomeTamanho(c?.tamanho)}`;
    if (!itens.length) {
      return `
        <div class="p-copo">
          <p class="p-copo-titulo">${esc(titulo)}</p>
          <div class="p-camadas"><div class="p-camada acai"><span class="p-camada-itens">Só açaí, sem recheio</span></div></div>
        </div>`;
    }
    const camadas = montarCamadas(itens);
    const recheio = (chave, rotulo, n) => `
      <div class="p-camada recheio">
        <span class="p-camada-n">${n}</span>
        <span class="p-camada-rotulo">${rotulo}</span>
        <span class="p-camada-itens">${camadas[chave].map((id) => esc(nomeItem(id))).join(" + ")}</span>
      </div>`;
    const acai = (n) => `
      <div class="p-camada acai">
        <span class="p-camada-n">${n}</span>
        <span class="p-camada-rotulo">Açaí</span>
      </div>`;
    return `
      <div class="p-copo">
        <p class="p-copo-titulo">${esc(titulo)}</p>
        <div class="p-camadas" role="img" aria-label="Montagem de baixo para cima: ${esc(
          ["fundo", "meio", "topo"].map((k, i) => `${i * 2 + 1}, ${camadas[k].map(nomeItem).join(", ")}`).join("; "),
        )}">
          ${recheio("topo", "Topo", 5)}${acai(4)}${recheio("meio", "Meio", 3)}${acai(2)}${recheio("fundo", "Fundo", 1)}
        </div>
      </div>`;
  }

  // Uma linha da lista: nº, horário, quem, copos, botão "Montagem", próxima etapa e menu "⋯".
  function htmlLinha(p, pos) {
    const ativo = ATIVOS.includes(p.status);
    const min = minutosDesde(p.criado_em);
    const atraso = !ativo || p.status === "pronto" ? "" : min >= 30 ? "ruim" : min >= 15 ? "atencao" : "";
    const copos = Array.isArray(p.copos) ? p.copos : [];
    const aberta = abertos.has(p.id);
    const expandida = expandidos.has(p.id);
    const codigo = esc(p.codigo || p.id);
    const voltar = ANTERIOR[p.status];
    const sinais = [
      p.observacoes ? `<span class="p-sinal" title="${esc(p.observacoes)}">Obs.</span>` : "",
      p.cupom_ok === false ? `<span class="p-sinal p-alerta" title="O desconto não bate com o cupom, ou este apartamento já tinha usado esse cupom. Confira com o cliente.">Conferir cupom</span>` : "",
      sinalValor(p, "p-sinal"),
    ].join("");
    const etapa = ativo
      ? `<button type="button" class="p-mini p-etapa p-etapa-${esc(p.status)}" data-mudar="${PROXIMO[p.status]}">${ACAO[p.status]}</button>`
      : `<span class="p-status-chip" data-status="${esc(p.status)}">${esc(NOME_STATUS[p.status] || p.status)} ${horaSP(p.atualizado_em)}</span>`;
    return `
      <div class="p-linha${destaque.has(p.id) ? " chegou" : ""}${aberta || expandida ? " aberta" : ""}" data-pedido="${p.id}" data-status="${esc(p.status)}">
        <div class="p-linha-principal">
          <button type="button" class="p-abrir" data-expandir aria-expanded="${expandida}" title="${expandida ? "Recolher" : "Ver tamanho, frutas e complementos"}">
            <span class="p-pos">${pos ? `${pos}º Pedido` : ""}</span>
            <span class="p-codigo">#${codigo}</span>
            <span class="p-hora"><b>${horaSP(p.criado_em)}</b>${ativo ? ` <span class="p-tempo ${atraso}">${tempoTexto(min)}</span>` : ""}</span>
            <span class="p-quem"><strong>${esc(p.nome)}</strong> <span>Torre ${esc(p.predio)} · Apto ${esc(p.apartamento)}</span>${sinais}</span>
            <span class="p-qtd">${esc(resumoItens(p))}<i class="p-seta" aria-hidden="true"></i></span>
          </button>
          <button type="button" class="p-mini p-ver" data-montagem aria-expanded="${aberta}">Montagem</button>
          ${etapa}
          <details class="p-menu" data-menu ${menuAberto === p.id ? "open" : ""}>
            <summary aria-label="Mais opções do pedido #${codigo}" title="Mais opções">⋯</summary>
            <div class="p-menu-lista">
              ${voltar ? `<button type="button" data-mudar="${voltar}">${p.status === "cancelado" ? "Reabrir pedido" : `Voltar para “${NOME_STATUS[voltar]}”`}</button>` : ""}
              ${ativo ? `<button type="button" data-cancelar>Cancelar pedido</button>` : ""}
              <button type="button" class="p-perigo" data-apagar>Apagar pedido</button>
            </div>
          </details>
        </div>
        ${expandida ? `<div class="p-escolhas">${copos.map(htmlEscolha).join("")}${htmlExtras(p)}${htmlPagamento(p)}</div>` : ""}
        ${aberta ? htmlDetalhe(p) : ""}
      </div>`;
  }

  // pão de mel e outros produtos à parte do copo
  function htmlExtras(p) {
    const lista = extrasDe(p);
    if (!lista.length) return "";
    return `
      <dl class="p-escolha p-escolha-extra">
        <div><dt>Para acompanhar</dt><dd>${esc(lista.map(textoExtra).join(", "))}</dd></div>
      </dl>`;
  }

  // Aparece ao abrir a linha, ao lado do que o cliente escolheu: como vai pagar e quanto.
  function htmlPagamento(p) {
    const esperado = valorNaoConfere(p);
    return `
      <dl class="p-escolha p-pagar">
        <div><dt>Pagamento</dt><dd>${esc(textoPagamento(p))}</dd></div>
        ${Number(p.desconto) > 0 ? `<div><dt>Cupom</dt><dd>${esc(p.cupom || "")} · − ${dinheiro(p.desconto)}</dd></div>` : ""}
        <div class="p-pagar-total"><dt>Total</dt><dd>${dinheiro(p.total)}</dd></div>
        ${esperado !== null ? `<div><dt>Conferir</dt><dd class="p-alerta-texto">pelo cardápio daria ${dinheiro(esperado)}</dd></div>` : ""}
      </dl>`;
  }

  // O que o cliente escolheu em cada copo: tamanho, frutas e complementos.
  function htmlEscolha(c) {
    const itens = (Array.isArray(c?.itens) ? c.itens : []).map(String).sort(porOrdemDoCardapio);
    const frutas = itens.filter(ehFruta).map(nomeItem);
    const complementos = itens.filter((id) => !ehFruta(id)).map(nomeItem);
    const qtd = Math.max(1, Number(c?.qtd) || 1);
    const lista = (nomes, vazio) => (nomes.length ? esc(nomes.join(", ")) : `<span class="p-nada">${vazio}</span>`);
    return `
      <dl class="p-escolha">
        <div><dt>Tamanho</dt><dd>${qtd > 1 ? `<b class="p-vezes">${qtd}×</b> ` : ""}${esc(nomeTamanho(c?.tamanho))}</dd></div>
        <div><dt>Frutas</dt><dd>${lista(frutas, "nenhuma")}</dd></div>
        <div><dt>Complementos</dt><dd>${lista(complementos, "nenhum")}</dd></div>
      </dl>`;
  }

  // O que abre no botão "Montagem": os copos em camadas e a observação.
  // (Pagamento e valor ficam na linha aberta, em htmlPagamento.)
  function htmlDetalhe(p) {
    const copos = Array.isArray(p.copos) ? p.copos : [];
    const extras = extrasDe(p);
    return `
      <div class="p-detalhe">
        ${copos.length ? `<div class="p-copos">${copos.map(htmlCopo).join("")}</div>` : ""}
        <div class="p-detalhe-info">
          ${extras.length ? `<p class="p-separar"><strong>Separar também:</strong> ${esc(extras.map(textoExtra).join(", "))}</p>` : ""}
          ${etiquetas(p)}
          ${p.observacoes ? `<p class="p-obs"><strong>Obs.:</strong> ${esc(p.observacoes)}</p>` : ""}
          ${copos.length ? `<p class="p-legenda">Monte de baixo (<b>1</b>) para cima (<b>5</b>). O açaí nunca vai no fundo.</p>` : ""}
        </div>
      </div>`;
  }

  function renderResumo() {
    const hoje = dataSP(new Date());
    const deHoje = pedidos.filter((p) => p.status !== "cancelado" && dataSP(new Date(p.criado_em)) === hoje);
    const copos = deHoje.reduce((s, p) => s + (Array.isArray(p.copos) ? p.copos : []).reduce((t, c) => t + (Number(c?.qtd) || 1), 0), 0);
    const total = deHoje.reduce((s, p) => s + Number(p.total || 0), 0);
    $("[data-resumo]").innerHTML = deHoje.length
      ? `<strong>Hoje:</strong> ${deHoje.length} ${deHoje.length === 1 ? "pedido" : "pedidos"} · ${copos} ${copos === 1 ? "copo" : "copos"} · ${dinheiro(total)}`
      : "<strong>Hoje:</strong> nenhum pedido ainda";
  }

  /* ---------- abas ---------- */
  let abaAtual = "fila";
  // Celular estreito: a aba escolhida não fica escondida no fim da barra (rola só a barra, não a página).
  function mostrarAbaNaBarra() {
    const botaoAba = $(`[data-aba="${abaAtual}"]`);
    const barra = botaoAba?.parentElement;
    if (!barra || barra.scrollWidth <= barra.clientWidth) return;
    const b = botaoAba.getBoundingClientRect();
    const n = barra.getBoundingClientRect();
    if (b.right > n.right) barra.scrollLeft += b.right - n.right + 8;
    else if (b.left < n.left) barra.scrollLeft -= n.left - b.left + 8;
  }
  // A fonte e os números (pedidos novos, esgotados) mudam a largura das abas depois.
  if ("ResizeObserver" in window) {
    const observador = new ResizeObserver(() => mostrarAbaNaBarra());
    $$("[data-aba]").forEach((b) => observador.observe(b));
  }

  function abrirAba(nome) {
    if (!["fila", "historico", "cupons", "esgotados", "caixa"].includes(nome)) nome = "fila";
    abaAtual = nome;
    $$("[data-aba]").forEach((b) => (b.dataset.aba === nome ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    $$("[data-secao]").forEach((s) => (s.hidden = s.dataset.secao !== nome));
    mostrarAbaNaBarra();
    guardar("ganath-painel:aba", nome);
    if (nome === "historico" && rodando) carregarHistorico();
    if (nome === "caixa" && rodando) carregarCaixa();
  }
  $$("[data-aba]").forEach((b) => b.addEventListener("click", () => abrirAba(b.dataset.aba)));

  /* ---------- conexão ---------- */
  function atualizarConexao() {
    const el = $("[data-conexao]");
    if (falhou) {
      el.dataset.estado = "erro";
      el.textContent = "Sem conexão";
    } else if (tempoReal) {
      el.dataset.estado = "ok";
      el.textContent = "Ao vivo";
    } else {
      el.dataset.estado = "lento";
      el.textContent = "Conectando…";
    }
  }
  addEventListener("online", () => recarregar());

  /* ---------- loja aberta / fechada (botão no topo) ----------
     O site lê esta situação para mostrar "Aberto agora" ou "Fechado no momento". */
  let loja = null; // { aberta, atualizado_em, esgotados } ou null enquanto não carregou
  let mudandoLoja = false;
  const pendentes = new Map(); // esgotados: id → esgotar? (enquanto o banco não confirma)

  async function carregarLoja() {
    const { data, error } = await sb.from("loja").select("aberta, atualizado_em, esgotados").eq("id", 1);
    if (!error && Array.isArray(data) && data[0] && !mudandoLoja) loja = data[0];
    renderLoja();
    renderEsgotados();
  }

  function renderLoja() {
    const b = $("[data-loja]");
    if (!loja) {
      b.dataset.estado = "";
      b.disabled = true;
      $("[data-loja-texto]").textContent = "Loja…";
      $("[data-loja-dica]").textContent = "";
      return;
    }
    b.disabled = mudandoLoja;
    b.dataset.estado = loja.aberta ? "aberta" : "fechada";
    b.setAttribute("aria-pressed", String(loja.aberta));
    $("[data-loja-texto]").textContent = loja.aberta ? "Loja ABERTA" : "Loja FECHADA";
    const desde = loja.atualizado_em ? ` desde ${dataSP(new Date(loja.atualizado_em)) === dataSP(new Date()) ? horaSP(loja.atualizado_em) : `${diaSP(loja.atualizado_em)} ${horaSP(loja.atualizado_em)}`}` : "";
    $("[data-loja-dica]").textContent = `${loja.aberta ? "aberta" : "fechada"}${desde} · toque para ${loja.aberta ? "fechar" : "abrir"}`;
  }

  $("[data-loja]").addEventListener("click", async () => {
    if (!loja || mudandoLoja) return;
    const abrir = !loja.aberta;
    const fora = nomesEsgotados();
    const pergunta = abrir
      ? `ABRIR a loja?\n\nO site passa a mostrar "Aberto agora" para os clientes.${
          fora.length ? `\n\nLembrete: continua marcado como esgotado: ${fora.join(", ")}.` : ""
        }`
      : "FECHAR a loja?\n\nO site passa a mostrar \"Fechado no momento\". Os clientes ainda conseguem mandar pedido, avisados de que vocês respondem quando abrir.";
    if (!confirm(pergunta)) return;
    const antes = loja;
    mudandoLoja = true;
    loja = { ...loja, aberta: abrir, atualizado_em: new Date().toISOString() };
    renderLoja();
    const { error } = await sb.from("loja").update({ aberta: abrir }).eq("id", 1);
    mudandoLoja = false;
    if (error) {
      loja = antes;
      toast("Não deu para mudar. Confira a internet e tente de novo.");
    } else {
      vibrar(20);
      toast(abrir ? "Loja aberta! O site já mostra \"Aberto agora\"." : "Loja fechada. O site já mostra \"Fechado no momento\".");
    }
    carregarLoja();
  });

  /* ---------- esgotados (aba "Esgotados") ----------
     O que for marcado aqui some do site: fica cinza, não dá para escolher, e quem
     já tinha na sacola é avisado para tirar do copo. O site confere a cada 30 s
     e sempre que o cliente abre a sacola. */
  const GRUPOS_CARDAPIO = [
    ["frutas", L.frutas || []],
    ["acompanhamentos", L.acompanhamentos || []],
    ["extras", EXTRAS],
  ];
  const fotoItem = (i) => (i.img ? `/${String(i.img).replace(/^\/+/, "")}` : "");
  // produto sem foto (pão de mel): o mesmo desenho do site
  const DESENHO_DOCE = `<svg viewBox="0 0 64 64"><path d="M12 27v13c0 4.4 9 8 20 8s20-3.6 20-8V27" fill="#4a2414"/><ellipse cx="32" cy="27" rx="20" ry="8" fill="#6e3a22"/><path d="M17 26c4 3.4 7.5-1.6 11.5 1.4S36 26 40 28.6s6.5-1.4 7.5-1.6" fill="none" stroke="#e0b866" stroke-width="2.2" stroke-linecap="round"/></svg>`;
  $$("[data-grupo-extras]").forEach((el) => (el.hidden = !EXTRAS.length));

  function estaEsgotado(id) {
    if (pendentes.has(id)) return pendentes.get(id);
    return !!loja && Array.isArray(loja.esgotados) && loja.esgotados.includes(id);
  }
  const nomesEsgotados = () => [...ITENS, ...EXTRAS].filter((i) => estaEsgotado(i.id)).map((i) => i.nome);

  function renderEsgotados() {
    const fora = nomesEsgotados();
    const badge = $("[data-contagem-esgotados]");
    badge.textContent = fora.length;
    badge.hidden = !fora.length;
    $("[data-repor-tudo]").hidden = !loja || !fora.length;
    $("[data-resumo-esgotados]").innerHTML = !loja
      ? "Carregando…"
      : fora.length
        ? `<strong>Fora do site agora:</strong> ${esc(fora.join(", "))}`
        : "Tudo disponível. Toque no que acabar e o site para de oferecer na hora.";
    for (const [grupo, itens] of GRUPOS_CARDAPIO) {
      $(`[data-lista-esgotados="${grupo}"]`).innerHTML = itens
        .map((i) => {
          const esgotado = estaEsgotado(i.id);
          return `
            <button type="button" class="p-item" data-item="${esc(i.id)}" data-estado="${esgotado ? "esgotado" : "tem"}" aria-pressed="${esgotado}" ${!loja || pendentes.has(i.id) ? "disabled" : ""}>
              ${
                fotoItem(i)
                  ? `<span class="p-item-foto" style="background-image:url('${esc(fotoItem(i))}')" aria-hidden="true"></span>`
                  : `<span class="p-item-foto p-item-desenho" aria-hidden="true">${DESENHO_DOCE}</span>`
              }
              <span class="p-item-textos">
                <strong>${esc(i.nome)}</strong>
                <small>${esgotado ? "Esgotado · toque quando chegar" : "Disponível · toque se acabar"}</small>
              </span>
            </button>`;
        })
        .join("");
    }
  }

  async function alternarEsgotado(id) {
    if (!loja || pendentes.has(id) || (!ITEM[id] && !EXTRA[id])) return;
    const esgotar = !estaEsgotado(id);
    pendentes.set(id, esgotar);
    renderEsgotados();
    // marca/desmarca um item de cada vez: os dois aparelhos podem mexer juntos sem um desfazer o outro
    const { data, error } = await sb.rpc("marcar_esgotado", { p_item: id, p_esgotado: esgotar });
    pendentes.delete(id);
    if (error) {
      toast("Não deu para salvar. Confira a internet e tente de novo.");
    } else {
      if (Array.isArray(data) && loja) loja = { ...loja, esgotados: data };
      vibrar(15);
      toast(esgotar ? `${nomeItem(id)}: esgotado. Saiu do site.` : `${nomeItem(id)} voltou para o site.`);
    }
    renderEsgotados();
    $(`[data-item="${id}"]`)?.focus({ preventScroll: true });
  }

  async function reporTudo() {
    const fora = nomesEsgotados();
    if (!loja || !fora.length) return;
    if (!confirm(`Marcar tudo como disponível de novo?\n\nVolta para o site: ${fora.join(", ")}.`)) return;
    const { error } = await sb.from("loja").update({ esgotados: [] }).eq("id", 1);
    if (error) toast("Não deu para salvar. Confira a internet e tente de novo.");
    else {
      if (loja) loja = { ...loja, esgotados: [] };
      vibrar(15);
      toast("Tudo de volta no site.");
    }
    renderEsgotados();
    carregarLoja();
  }

  $('[data-secao="esgotados"]').addEventListener("click", (e) => {
    const item = e.target.closest("[data-item]");
    if (item) alternarEsgotado(item.dataset.item);
    else if (e.target.closest("[data-repor-tudo]")) reporTudo();
  });

  /* ---------- som de novo pedido ---------- */
  let audio = null;
  let somLigado = ler("ganath-painel:som", true);
  function prepararSom() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume().then(atualizarBotaoSom, () => {});
    } catch {
      /* sem áudio */
    }
    atualizarBotaoSom();
  }
  document.addEventListener("pointerdown", prepararSom, { passive: true });
  document.addEventListener("keydown", prepararSom);

  function tocarSom() {
    if (!somLigado || !audio || audio.state !== "running") return;
    const t = audio.currentTime + 0.02;
    [
      [880, 0],
      [1318.5, 0.16],
      [880, 0.5],
      [1318.5, 0.66],
    ].forEach(([freq, atraso]) => {
      const osc = audio.createOscillator();
      const ganho = audio.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      ganho.gain.setValueAtTime(0.0001, t + atraso);
      ganho.gain.exponentialRampToValueAtTime(0.4, t + atraso + 0.02);
      ganho.gain.exponentialRampToValueAtTime(0.0001, t + atraso + 0.34);
      osc.connect(ganho).connect(audio.destination);
      osc.start(t + atraso);
      osc.stop(t + atraso + 0.36);
    });
  }

  function atualizarBotaoSom() {
    const b = $("[data-som]");
    const travado = somLigado && (!audio || audio.state !== "running");
    b.setAttribute("aria-pressed", String(somLigado));
    b.textContent = !somLigado ? "Som desligado" : travado ? "Toque para ativar o som" : "Som ligado";
    b.classList.toggle("p-chip-alerta", travado);
  }
  // Se o som estava "travado" pelo navegador, o toque só destrava (não desliga).
  const botaoSom = $("[data-som]");
  let travadoNoToque = false;
  const marcarToque = () => (travadoNoToque = somLigado && (!audio || audio.state !== "running"));
  botaoSom.addEventListener("pointerdown", marcarToque);
  botaoSom.addEventListener("keydown", marcarToque);
  botaoSom.addEventListener("click", () => {
    if (!travadoNoToque) {
      somLigado = !somLigado;
      guardar("ganath-painel:som", somLigado);
    }
    travadoNoToque = false;
    prepararSom();
    setTimeout(tocarSom, 150);
  });
  atualizarBotaoSom();

  /* ---------- tela sempre acesa (bom para o celular na bancada) ---------- */
  let telaAcesa = ler("ganath-painel:tela", false);
  let trava = null;
  const temWakeLock = "wakeLock" in navigator;
  $("[data-tela-acesa]").hidden = !temWakeLock;

  async function aplicarTelaAcesa() {
    atualizarBotaoTela();
    if (!temWakeLock || !telaAcesa || trava || document.visibilityState !== "visible" || !rodando) return;
    try {
      trava = await navigator.wakeLock.request("screen");
      trava.addEventListener("release", () => {
        trava = null;
        atualizarBotaoTela();
      });
    } catch {
      /* o navegador recusou (bateria fraca, etc.) */
    }
    atualizarBotaoTela();
  }
  function soltarTelaAcesa() {
    trava?.release().catch(() => {});
    trava = null;
  }
  function atualizarBotaoTela() {
    const b = $("[data-tela-acesa]");
    b.setAttribute("aria-pressed", String(telaAcesa));
    b.textContent = telaAcesa ? "Tela sempre acesa" : "Manter tela acesa";
  }
  $("[data-tela-acesa]").addEventListener("click", () => {
    telaAcesa = !telaAcesa;
    guardar("ganath-painel:tela", telaAcesa);
    if (telaAcesa) aplicarTelaAcesa();
    else {
      soltarTelaAcesa();
      atualizarBotaoTela();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !rodando) return;
    aplicarTelaAcesa();
    recarregar();
  });

  /* ============================================================
     HISTÓRICO (últimas 2 semanas, só para consulta)
     ============================================================ */
  let historico = [];
  const historicoAbertos = new Set();
  let carregandoHistorico = false;

  const fmtDia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit" });
  function diaSP(iso) {
    // "sex., 13/11" → "Sex 13/11"
    const t = fmtDia.format(new Date(iso)).replace(/[.,]/g, "").replace(/\s+/g, " ").trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  async function carregarHistorico() {
    if (carregandoHistorico) return;
    carregandoHistorico = true;
    try {
      const desde = new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString();
      const { data, error } = await sb
        .from("pedidos")
        .select("*")
        .gte("criado_em", desde)
        .order("criado_em", { ascending: false })
        .limit(1000);
      if (error) throw error;
      historico = data;
      for (const id of historicoAbertos) if (!historico.some((p) => p.id === id)) historicoAbertos.delete(id);
      renderHistorico();
    } catch {
      if (!historico.length) $("[data-lista-historico]").innerHTML = `<p class="p-vazio">Não deu para carregar o histórico. Confira a internet.</p>`;
    } finally {
      carregandoHistorico = false;
    }
  }

  function renderHistorico() {
    const validos = historico.filter((p) => p.status !== "cancelado");
    const soma = validos.reduce((s, p) => s + Number(p.total || 0), 0);
    const taxa = validos.reduce((s, p) => s + taxaDe(p), 0);
    const repasse = validos.reduce((s, p) => s + repasseDe(p), 0);
    const tirou = [taxa > 0 ? `${dinheiro(taxa)} de taxa da maquininha` : "", repasse > 0 ? `${dinheiro(repasse)} de repasse do ${esc(NOME_REPASSE)}` : ""].filter(Boolean);
    const cancelados = historico.length - validos.length;
    $("[data-resumo-historico]").innerHTML = validos.length
      ? `${validos.length} ${validos.length === 1 ? "pedido" : "pedidos"} · <strong>${dinheiro(soma - taxa - repasse)}</strong>${
          tirou.length ? ` <span class="p-nada">(vendido ${dinheiro(soma)} − ${tirou.join(" − ")})</span>` : ""
        }${cancelados ? ` <span class="p-nada">· sem contar ${cancelados} cancelado${cancelados > 1 ? "s" : ""}</span>` : ""}`
      : "";
    $("[data-lista-historico]").innerHTML = historico.length
      ? historico.map(htmlHistorico).join("")
      : `<p class="p-vazio">Nenhum pedido nas últimas 2 semanas.</p>`;
  }

  function htmlHistorico(p) {
    const aberto = historicoAbertos.has(p.id);
    const copos = Array.isArray(p.copos) ? p.copos : [];
    const cancelado = p.status === "cancelado";
    const info = [
      `<span><b>Situação:</b> ${esc(NOME_STATUS[p.status] || p.status)}${ATIVOS.includes(p.status) ? "" : ` às ${horaSP(p.atualizado_em)}`}</span>`,
      sinalValor(p, "p-sinal"),
      htmlPagamentoHist(p),
      taxaDe(p) > 0 ? `<span><b>Taxa da maquininha:</b> − ${dinheiro(taxaDe(p))}${repasseDe(p) > 0 ? "" : ` (sobra ${dinheiro(liquidoPedido(p))})`}</span>` : "",
      repasseDe(p) > 0 ? `<span><b>Repasse (${esc(NOME_REPASSE)}):</b> − ${dinheiro(repasseDe(p))} (sobra ${dinheiro(liquidoPedido(p))})</span>` : "",
      Number(p.desconto) > 0 ? `<span><b>Cupom ${esc(p.cupom || "")}:</b> − ${dinheiro(p.desconto)}</span>` : "",
      p.observacoes ? `<span><b>Obs.:</b> ${esc(p.observacoes)}</span>` : "",
    ].join("");
    return `
      <div class="p-linha${aberto ? " aberta" : ""}" data-hist="${p.id}" data-status="${esc(p.status)}">
        <button type="button" class="p-abrir p-abrir-hist" data-expandir-hist aria-expanded="${aberto}">
          <span class="p-codigo">#${esc(p.codigo || p.id)}</span>
          <span class="p-data"><b>${diaSP(p.criado_em)}</b> ${horaSP(p.criado_em)}</span>
          <span class="p-quem"><strong>${esc(p.nome)}</strong> <span>Torre ${esc(p.predio)} · Apto ${esc(p.apartamento)}</span></span>
          <span class="p-valor${cancelado ? " cancelado" : ""}">${cancelado ? `<span class="p-sinal p-alerta">Cancelado</span> ` : ""}<b>${dinheiro(p.total)}</b><i class="p-seta" aria-hidden="true"></i></span>
        </button>
        ${aberto ? `<div class="p-escolhas">${copos.map(htmlEscolha).join("")}${htmlExtras(p)}</div><p class="p-hist-info">${info}</p>` : ""}
      </div>`;
  }

  /* ---------- corrigir a forma de pagamento (ex.: escolheu Cartão e pagou no Pix) ---------- */
  let mudandoPagamento = null; // id do pedido com as opções abertas

  function htmlPagamentoHist(p) {
    if (mudandoPagamento !== p.id) {
      return `<span><b>Pagamento:</b> ${esc(textoPagamento(p))} <button type="button" class="p-link p-link-mini" data-mudar-pagamento>Mudar</button></span>`;
    }
    const opcoes = [...new Set([...(L.formasPagamento || []), p.pagamento].filter(Boolean))];
    return `
      <span class="p-mudar-pag" role="group" aria-label="Como o pedido #${esc(p.codigo || p.id)} foi pago">
        <b>Pagou com:</b>
        ${opcoes.map((f) => `<button type="button" class="p-mini" data-pagou="${esc(f)}" aria-pressed="${f === p.pagamento}">${esc(f)}</button>`).join("")}
        <button type="button" class="p-link p-link-mini" data-pagou-cancelar>Cancelar</button>
      </span>`;
  }

  async function mudarPagamento(id, forma) {
    const p = historico.find((x) => x.id === id);
    mudandoPagamento = null;
    if (!p || forma === p.pagamento) return renderHistorico();
    // troco só faz sentido no dinheiro que o cliente avisou; ao corrigir, ele sai
    const dados = { pagamento: forma, troco: null };
    const antes = { pagamento: p.pagamento, troco: p.troco };
    Object.assign(p, dados);
    renderHistorico();
    const { error } = await sb.from("pedidos").update(dados).eq("id", id);
    if (error) {
      Object.assign(p, antes);
      renderHistorico();
      toast("Não deu para mudar o pagamento. Confira a internet e tente de novo.");
      return;
    }
    toast(`#${p.codigo || p.id}: pagamento mudou para ${forma}.`);
    agendarRecarga(); // atualiza a lista de pedidos (e o outro aparelho recebe pelo tempo real)
  }

  $("[data-lista-historico]").addEventListener("click", (e) => {
    const linha = e.target.closest("[data-hist]");
    if (!linha) return;
    const idLinha = Number(linha.dataset.hist);
    if (e.target.closest("[data-mudar-pagamento]")) {
      mudandoPagamento = idLinha;
      renderHistorico();
      ($(`[data-hist="${idLinha}"] [data-pagou][aria-pressed="true"]`) || $(`[data-hist="${idLinha}"] [data-pagou]`))?.focus({ preventScroll: true });
      return;
    }
    if (e.target.closest("[data-pagou-cancelar]")) {
      mudandoPagamento = null;
      renderHistorico();
      $(`[data-hist="${idLinha}"] [data-mudar-pagamento]`)?.focus({ preventScroll: true });
      return;
    }
    const opcao = e.target.closest("[data-pagou]");
    if (opcao) {
      mudarPagamento(idLinha, opcao.dataset.pagou);
      return;
    }
    const botao = e.target.closest("[data-expandir-hist]");
    if (!botao) return;
    const id = idLinha;
    if (historicoAbertos.has(id)) historicoAbertos.delete(id);
    else historicoAbertos.add(id);
    renderHistorico();
    $(`[data-hist="${id}"] [data-expandir-hist]`)?.focus({ preventScroll: true });
  });

  /* ---------- planilha: TODOS os pedidos, desde o primeiro, num arquivo que abre no Excel ---------- */
  const fmtDataBR = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });

  // Todas as linhas de uma tabela (o banco entrega no máximo 1000 por vez).
  async function buscarTudo(tabela, colunas = "*") {
    const lote = 1000;
    const todos = [];
    for (let de = 0; ; de += lote) {
      const { data, error } = await sb.from(tabela).select(colunas).order("id", { ascending: true }).range(de, de + lote - 1);
      if (error) throw error;
      todos.push(...data);
      if (data.length < lote) return todos;
    }
  }
  const buscarTodosPedidos = () => buscarTudo("pedidos");

  // Texto numa célula. Quebra de linha (ex.: na observação) vira " / ", para cada pedido
  // ficar numa linha só. O que o cliente digitou e começa com = + - @ vai como texto,
  // senão o Excel poderia tratar como fórmula.
  function celula(v) {
    let t = String(v ?? "").replace(/\s*[\r\n]+\s*/g, " / ");
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  }
  // Valor com vírgula e sem "R$", para o Excel somar.
  const valorPlanilha = (v) => (v === null || v === undefined || v === "" ? "" : (Number(v) || 0).toFixed(2).replace(".", ","));

  const coposDe = (p) => (Array.isArray(p.copos) ? p.copos : []);
  const contarCopos = (p, tamanho) =>
    coposDe(p).reduce((s, c) => s + (tamanho && c?.tamanho !== tamanho ? 0 : Math.max(1, Number(c?.qtd) || 1)), 0);
  const textoCopos = (p) =>
    [
      ...coposDe(p).map((c) => {
        const itens = (Array.isArray(c?.itens) ? c.itens : []).map(String).sort(porOrdemDoCardapio).map(nomeItem);
        return `${Math.max(1, Number(c?.qtd) || 1)}× ${nomeTamanho(c?.tamanho)}: ${itens.length ? itens.join(", ") : "só açaí"}`;
      }),
      ...extrasDe(p).map(textoExtra),
    ].join(" | ");
  const contarExtra = (p, id) => extrasDe(p).reduce((s, x) => s + (x?.id === id ? qtdExtra(x) : 0), 0);

  function linhasPlanilha(pedidos) {
    const tamanhos = L.tamanhos || [];
    const cabecalho = ["Código", "Data", "Hora", "Situação", "Nome", "Torre", "Apto", "Copos", ...tamanhos.map((t) => `Copos ${t.nome}`),
      ...EXTRAS.map((e) => e.plural || e.nome),
      "Pedido", "Subtotal", "Cupom", "Desconto", "Total", "Taxa da maquininha",
      ...(COM_REPASSE.length ? [`Repasse (${NOME_REPASSE})`] : []),
      "Líquido", "Pagamento", "Troco para", "Observação", "Loja fechada", "Conferir"];
    const linha = (p) => {
      const esperado = valorNaoConfere(p);
      const conferir = [esperado !== null ? `valor: pelo cardápio daria ${valorPlanilha(esperado)}` : "", p.cupom_ok === false ? "cupom" : ""];
      return [
        celula(p.codigo || p.id),
        fmtDataBR.format(new Date(p.criado_em)),
        horaSP(p.criado_em),
        celula(NOME_STATUS[p.status] || p.status),
        celula(p.nome),
        celula(p.predio),
        celula(p.apartamento),
        contarCopos(p),
        ...tamanhos.map((t) => contarCopos(p, t.id)),
        ...EXTRAS.map((e) => contarExtra(p, e.id)),
        celula(textoCopos(p)),
        valorPlanilha(p.subtotal),
        celula(p.cupom),
        valorPlanilha(p.desconto ?? 0),
        valorPlanilha(p.total),
        valorPlanilha(taxaDe(p)),
        ...(COM_REPASSE.length ? [valorPlanilha(repasseDe(p))] : []),
        // o que fica de verdade: total menos a taxa e o repasse (cancelado = 0, então dá para somar a coluna direto)
        valorPlanilha(p.status === "cancelado" ? 0 : liquidoPedido(p)),
        celula(p.pagamento || "Combinar no WhatsApp"),
        valorPlanilha(p.troco),
        celula(p.observacoes),
        p.loja_fechada ? "Sim" : "Não",
        celula(conferir.filter(Boolean).join(", ")),
      ].join(";");
    };
    return [cabecalho.map(celula).join(";"), ...pedidos.map(linha)];
  }

  async function baixarPlanilha() {
    const botao = $("[data-baixar-planilha]");
    if (botao.disabled) return;
    const rotulo = botao.textContent;
    botao.disabled = true;
    botao.textContent = "Preparando…";
    try {
      const pedidos = await buscarTodosPedidos();
      if (!pedidos.length) {
        toast("Ainda não tem nenhum pedido para baixar.");
        return;
      }
      // ﻿ no começo: faz o Excel abrir com os acentos certos.
      const arquivo = new Blob(["﻿" + linhasPlanilha(pedidos).join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(arquivo);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ganath-pedidos-${dataSP(new Date())}.csv`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast(`Planilha baixada: ${pedidos.length} ${pedidos.length === 1 ? "pedido" : "pedidos"}, do primeiro até hoje.`);
    } catch {
      toast("Não deu para baixar a planilha. Confira a internet e tente de novo.");
    } finally {
      botao.disabled = false;
      botao.textContent = rotulo;
    }
  }
  $("[data-baixar-planilha]").addEventListener("click", baixarPlanilha);

  /* ============================================================
     CAIXA E GASTOS
     - Fechamento do mês = vendas do mês (sem cancelados) − taxa da maquininha − repasse do pão de mel − gastos do mês.
     - Em caixa = último valor contado (acerto) + pedidos ENTREGUES depois dele (sem a taxa e sem o repasse)
                  − gastos "do caixa" anotados depois dele.
     ============================================================ */
  let caixaDados = null; // { pedidos, gastos, acerto }
  let mesVisto = null; // "aaaa-mm"
  let carregandoCaixa = false;
  let caixaDeNovo = false;
  let timerCaixa;

  const centavos = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const dinheiroSinal = (v) => (centavos(v) < 0 ? `− ${dinheiro(-centavos(v))}` : dinheiro(centavos(v)));
  const fmtNumero = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const valorRecibo = (v) => fmtNumero.format(centavos(v));
  const mesDe = (iso) => dataSP(new Date(iso)).slice(0, 7);
  const meioDia = (dia) => `${dia}T12:00:00-03:00`; // "2026-11-30" → meio-dia em SP (não cai no dia anterior)
  function somarMes(chave, n) {
    const [a, m] = chave.split("-").map(Number);
    const d = new Date(Date.UTC(a, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  const fmtMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  const fmtSoMes = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });
  const fmtDiaLongo = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" });
  const maiuscula = (t) => t.replace(/^./, (c) => c.toUpperCase());
  const dataDoMes = (chave) => new Date(`${chave}-15T12:00:00Z`);
  const nomeMes = (chave) => maiuscula(fmtMes.format(dataDoMes(chave)));
  const soMes = (chave) => fmtSoMes.format(dataDoMes(chave));
  const diaLongo = (dia) => maiuscula(fmtDiaLongo.format(new Date(meioDia(dia))));
  const diaCurto = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  const somar =(lista, f) => centavos(lista.reduce((s, x) => s + f(x), 0));
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  // "Açaí 5 L" e "acai 5 l" são o mesmo produto
  const chaveProduto = (nome) =>
    String(nome || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\s+/g, " ");
  const gastosRecentes = () => (caixaDados?.gastos || []).slice().sort((a, b) => b.id - a.id);
  function ultimaCompra(nome) {
    const k = chaveProduto(nome);
    return k ? gastosRecentes().find((g) => chaveProduto(g.produto) === k) : null;
  }

  function agendarCaixa() {
    clearTimeout(timerCaixa);
    timerCaixa = setTimeout(carregarCaixa, 300);
  }

  async function carregarCaixa() {
    if (carregandoCaixa) {
      caixaDeNovo = true;
      return;
    }
    carregandoCaixa = true;
    try {
      const [todosPedidos, gastos, acertos] = await Promise.all([
        buscarTudo("pedidos", "id, status, total, pagamento, extras, criado_em, atualizado_em"),
        buscarTudo("gastos"),
        sb
          .from("caixa_acertos")
          .select("*")
          .order("id", { ascending: false })
          .limit(1)
          .then(({ data, error }) => {
            if (error) throw error;
            return data;
          }),
      ]);
      caixaDados = { pedidos: todosPedidos, gastos, acerto: acertos[0] || null };
      renderCaixa();
    } catch {
      if (!caixaDados) {
        $("[data-caixa-valor]").textContent = "—";
        $("[data-lista-gastos]").innerHTML = `<p class="p-vazio">Não deu para carregar o caixa. Confira a internet e abra a aba de novo.</p>`;
      }
    } finally {
      carregandoCaixa = false;
      if (caixaDeNovo) {
        caixaDeNovo = false;
        carregarCaixa();
      }
    }
  }

  function renderCaixa() {
    if (!caixaDados) return;
    const { pedidos: todos, gastos, acerto } = caixaDados;
    const hoje = dataSP(new Date());
    const mesAtual = hoje.slice(0, 7);
    const validos = todos.filter((p) => p.status !== "cancelado");

    renderSaldo(todos, gastos, acerto);

    // meses: do primeiro registro até o mês atual
    const primeiro = [mesAtual, ...validos.map((p) => mesDe(p.criado_em)), ...gastos.map((g) => g.dia.slice(0, 7))].sort()[0];
    if (!mesVisto || mesVisto > mesAtual) mesVisto = mesAtual;
    if (mesVisto < primeiro) mesVisto = primeiro;
    $("[data-mes-nome]").textContent = nomeMes(mesVisto);
    $('[data-mes="-1"]').disabled = mesVisto <= primeiro;
    $('[data-mes="1"]').disabled = mesVisto >= mesAtual;

    const pedMes = validos.filter((p) => mesDe(p.criado_em) === mesVisto);
    const gasMes = gastos.filter((g) => g.dia.slice(0, 7) === mesVisto);
    renderRecibo(pedMes, gasMes, mesVisto === mesAtual ? hoje : null);

    // desde a abertura: só aparece quando já existe mais de um mês
    const desde = $("[data-desde-comeco]");
    desde.hidden = primeiro === mesAtual;
    if (!desde.hidden) {
      const geral = centavos(somar(validos, liquidoPedido) - somar(gastos, (g) => Number(g.valor)));
      desde.innerHTML = `Desde a abertura, a Ganath está com <strong class="${geral < 0 ? "negativo" : geral > 0 ? "positivo" : ""}">${dinheiroSinal(geral)}</strong>${
        geral < 0 ? " (ainda pagando o que foi investido)" : ""
      }.`;
    }

    renderDestino(gasMes);
    renderListaGastos(gasMes);
    renderSugestoes();
  }

  function renderSaldo(todos, gastos, acerto) {
    const valor = $("[data-caixa-valor]");
    const detalhe = $("[data-caixa-detalhe]");
    const comecar = $("[data-form-comecar]");
    const acertar = $("[data-acertar-caixa]");
    if (!acerto) {
      valor.textContent = "Ainda não começou";
      valor.className = "p-saldo-valor p-saldo-vazio";
      detalhe.hidden = true;
      acertar.hidden = true;
      comecar.hidden = false;
      return;
    }
    const desde = new Date(acerto.criado_em).getTime();
    const entregues = todos.filter((p) => p.status === "entregue" && new Date(p.atualizado_em).getTime() > desde);
    const doCaixa = gastos.filter((g) => g.pago_com === "caixa" && new Date(g.criado_em).getTime() > desde);
    const entrou = somar(entregues, (p) => Number(p.total || 0) - taxaDe(p));
    const repasse = somar(entregues, repasseDe);
    const saiu = somar(doCaixa, (g) => Number(g.valor));
    const agora = centavos(Number(acerto.valor) + entrou - repasse - saiu);
    valor.textContent = dinheiroSinal(agora);
    valor.className = `p-saldo-valor${agora < 0 ? " negativo" : ""}`;
    comecar.hidden = true;
    acertar.hidden = false;
    detalhe.hidden = false;
    $("[data-caixa-conta]").innerHTML = `
      <div><dt>Contado em ${diaSP(acerto.criado_em)}, ${horaSP(acerto.criado_em)}</dt><dd>${dinheiro(acerto.valor)}</dd></div>
      <div><dt>${plural(entregues.length, "pedido entregue", "pedidos entregues")} depois</dt><dd class="p-entrou">+ ${dinheiro(entrou)}</dd></div>
      ${repasse > 0 ? `<div><dt>Repasse (${esc(NOME_REPASSE)})</dt><dd class="p-saiu">− ${dinheiro(repasse)}</dd></div>` : ""}
      <div><dt>${plural(doCaixa.length, "gasto pago", "gastos pagos")} com o caixa depois</dt><dd class="p-saiu">− ${dinheiro(saiu)}</dd></div>`;
  }

  // O fechamento do mês, impresso como o cupom de um caixa.
  function renderRecibo(pedMes, gasMes, ateHoje) {
    const vendas = somar(pedMes, (p) => Number(p.total || 0));
    const taxas = somar(pedMes, taxaDe);
    const repasses = somar(pedMes, repasseDe);
    // "13 pães de mel"
    const unidades = COM_REPASSE.map((e) => ({ id: e.id, qtd: pedMes.reduce((s, p) => s + contarExtra(p, e.id), 0) }))
      .filter((x) => x.qtd > 0)
      .map(textoExtra)
      .join(", ");
    const gasto = somar(gasMes, (g) => Number(g.valor));
    const resultado = centavos(vendas - taxas - repasses - gasto);
    const estado = resultado < 0 ? "negativo" : resultado > 0 ? "positivo" : "";
    const frase =
      resultado < 0
        ? `Faltaram ${dinheiro(-resultado)} para empatar.`
        : resultado > 0
          ? `Sobraram ${dinheiro(resultado)}.`
          : pedMes.length || gasMes.length
            ? "Empatou."
            : "Nada anotado neste mês.";
    $("[data-recibo]").innerHTML = `
      <article class="p-recibo" aria-label="Fechamento de ${soMes(mesVisto)}">
        <p class="p-recibo-titulo">Fechamento de ${soMes(mesVisto)}</p>
        <p class="p-recibo-sub">${ateHoje ? `parcial, até ${diaCurto(ateHoje)}` : "mês completo"}</p>
        <dl class="p-recibo-linhas">
          <div><dt>Vendas <small>${plural(pedMes.length, "pedido", "pedidos")}</small></dt><dd>${valorRecibo(vendas)}</dd></div>
          ${taxas > 0 ? `<div><dt>Taxa da maquininha</dt><dd>− ${valorRecibo(taxas)}</dd></div>` : ""}
          ${repasses > 0 ? `<div><dt>Repasse <small>${esc(unidades)}</small></dt><dd>− ${valorRecibo(repasses)}</dd></div>` : ""}
          <div><dt>Gastos <small>${plural(gasMes.length, "item", "itens")}</small></dt><dd>− ${valorRecibo(gasto)}</dd></div>
        </dl>
        <div class="p-recibo-total ${estado}"><span>Resultado</span><strong>${dinheiroSinal(resultado)}</strong></div>
        <p class="p-recibo-frase">${frase}</p>
      </article>`;
  }

  // Os produtos que mais pesaram no mês.
  function renderDestino(gasMes) {
    const bloco = $("[data-destino]");
    bloco.hidden = !gasMes.length;
    if (!gasMes.length) return;
    const grupos = new Map();
    for (const g of gasMes.slice().sort((a, b) => b.id - a.id)) {
      const k = chaveProduto(g.produto);
      const grupo = grupos.get(k) || { nome: g.produto.trim(), valor: 0 };
      grupo.valor += Number(g.valor);
      grupos.set(k, grupo);
    }
    const total = somar(gasMes, (g) => Number(g.valor)) || 1;
    const ordem = [...grupos.values()].sort((a, b) => b.valor - a.valor);
    const topo = ordem.slice(0, 5);
    const resto = ordem.slice(5);
    const maior = topo[0].valor || 1;
    const linha = (nome, valor, classe = "") => `
      <li class="${classe}">
        <span class="p-destino-nome">${esc(nome)}</span>
        <span class="p-destino-valor">${dinheiro(valor)}<small>${Math.round((valor / total) * 100)}%</small></span>
        <span class="p-destino-barra" style="--p: ${Math.min(100, Math.max(2, (valor / maior) * 100)).toFixed(1)}%" aria-hidden="true"></span>
      </li>`;
    $("[data-destino-lista]").innerHTML =
      topo.map((g) => linha(g.nome, g.valor)).join("") +
      (resto.length ? linha(`Outros ${plural(resto.length, "produto", "produtos")}`, resto.reduce((s, g) => s + g.valor, 0), "p-destino-outros") : "");
  }

  function renderListaGastos(gasMes) {
    $("[data-titulo-gastos]").textContent = `Gastos de ${soMes(mesVisto)}`;
    const lista = $("[data-lista-gastos]");
    if (!gasMes.length) {
      lista.innerHTML = `<p class="p-cx-vazio">Nenhum gasto anotado em ${soMes(mesVisto)}. Quando comprarem algo, toquem em “Anotar gasto”.</p>`;
      return;
    }
    const abertos = new Set($$("details[data-gasto][open]", lista).map((d) => d.dataset.gasto));
    const porDia = new Map();
    for (const g of gasMes.slice().sort((a, b) => (a.dia === b.dia ? b.id - a.id : a.dia < b.dia ? 1 : -1))) {
      if (!porDia.has(g.dia)) porDia.set(g.dia, []);
      porDia.get(g.dia).push(g);
    }
    // cabeçalho das colunas (só aparece quando a lista vira tabela, em tela larga)
    const cabeca = `<div class="p-gastos-cabeca" aria-hidden="true"><span>Produto</span><span>Quantidade</span><span>Pago com</span><span>Valor</span></div>`;
    lista.innerHTML = cabeca + [...porDia]
      .map(([dia, itens]) => {
        // celular, dia com muitas compras: mostra as primeiras e o resto num toque
        // (no computador a lista rola dentro do próprio painel)
        const cheio = !telaLarga.matches && itens.length > DIA_VISIVEIS + 2 && !diasAbertos.has(dia);
        const visiveis = cheio ? itens.slice(0, DIA_VISIVEIS) : itens;
        // o dia inteiro foi pago do bolso? diz uma vez só, no título
        const tudoDoBolso = itens.length > 1 && itens.every((g) => g.pago_com === "bolso");
        return `
      <section class="p-dia" data-dia="${dia}" aria-label="${diaLongo(dia)}">
        <h3 class="p-dia-titulo">
          <span>${diaLongo(dia)}${tudoDoBolso ? ` <span class="p-bolso">tudo do bolso</span>` : ""}</span>
          <span>${dinheiro(somar(itens, (g) => Number(g.valor)))}</span>
        </h3>
        <ul class="p-dia-lista">
          ${visiveis.map((g) => htmlGasto(g, abertos.has(String(g.id)), !tudoDoBolso)).join("")}
          ${cheio ? `<li><button type="button" class="p-dia-mais" data-dia-mais="${dia}">Mostrar os outros ${itens.length - DIA_VISIVEIS}</button></li>` : ""}
        </ul>
      </section>`;
      })
      .join("");
  }
  const DIA_VISIVEIS = 6;
  const diasAbertos = new Set();
  const telaLarga = window.matchMedia("(min-width: 1000px)");
  telaLarga.addEventListener?.("change", () => caixaDados && renderCaixa());
  // o painel de gastos termina no fim da tela: mede o topo fixo e a barra de abas
  const topoFixo = $(".p-topo");
  const barraAbas = $(".p-abas");
  if (topoFixo && barraAbas && "ResizeObserver" in window) {
    const medir = () => {
      document.documentElement.style.setProperty("--topo-h", `${topoFixo.offsetHeight}px`);
      document.documentElement.style.setProperty("--abas-h", `${barraAbas.offsetHeight}px`);
    };
    const observador = new ResizeObserver(medir);
    observador.observe(topoFixo);
    observador.observe(barraAbas);
  }
  $("[data-lista-gastos]").addEventListener("click", (e) => {
    const mais = e.target.closest("[data-dia-mais]");
    if (!mais) return;
    const dia = mais.dataset.diaMais;
    diasAbertos.add(dia);
    renderCaixa();
    // o foco vai para o primeiro item que apareceu
    const secao = $$(".p-dia").find((s) => s.dataset.dia === dia);
    secao?.querySelectorAll("details[data-gasto] summary")[DIA_VISIVEIS]?.focus({ preventScroll: true });
  });

  function htmlGasto(g, aberto, marcarBolso = true) {
    const detalhes = [g.quantidade ? esc(g.quantidade) : "", marcarBolso && g.pago_com === "bolso" ? `<span class="p-bolso">do bolso</span>` : ""].filter(Boolean).join(", ");
    return `
      <li>
        <details class="p-gasto" data-gasto="${g.id}"${aberto ? " open" : ""}>
          <summary>
            <span class="p-gasto-nome">${esc(g.produto)}${detalhes ? `<small>${detalhes}</small>` : ""}</span>
            <span class="p-gasto-qtd">${g.quantidade ? esc(g.quantidade) : "—"}</span>
            <span class="p-gasto-pago${g.pago_com === "bolso" ? " p-bolso" : ""}">${g.pago_com === "bolso" ? "Do bolso" : "Caixa"}</span>
            <span class="p-gasto-valor">${dinheiro(g.valor)}</span>
          </summary>
          <div class="p-gasto-acoes">
            <span>${g.pago_com === "bolso" ? "Pago do bolso" : "Pago com o dinheiro do caixa"}. Anotado em ${diaSP(g.criado_em)}.</span>
            <button type="button" class="p-link p-perigo" data-apagar-gasto>Apagar gasto</button>
          </div>
        </details>
      </li>`;
  }

  // Produtos já comprados, para sugerir enquanto digitam: os mais comprados primeiro
  // (e, no empate, os mais recentes). Guarda a última compra de cada um.
  let produtosConhecidos = [];
  function renderSugestoes() {
    const produtos = new Map();
    gastosRecentes().forEach((g, ordem) => {
      const chave = chaveProduto(g.produto);
      if (!chave) return;
      const p = produtos.get(chave) || { nome: g.produto.trim(), chave, vezes: 0, ordem, ultima: g };
      p.vezes += 1;
      produtos.set(chave, p);
    });
    produtosConhecidos = [...produtos.values()].sort((a, b) => b.vezes - a.vezes || a.ordem - b.ordem);
    if (dialogoGasto.open) atualizarDicas();
  }

  /* ---------- ações ---------- */
  // meses
  $$("[data-mes]").forEach((b) =>
    b.addEventListener("click", () => {
      if (!mesVisto) return;
      mesVisto = somarMes(mesVisto, Number(b.dataset.mes));
      renderCaixa();
    }),
  );

  // abrir uma linha mostra os detalhes; "Apagar gasto" fica lá dentro
  $("[data-lista-gastos]").addEventListener("click", async (e) => {
    const botao = e.target.closest("[data-apagar-gasto]");
    if (!botao || !caixaDados) return;
    const id = Number(botao.closest("[data-gasto]").dataset.gasto);
    const g = caixaDados.gastos.find((x) => x.id === id);
    if (!g || !confirm(`Apagar “${g.produto}” (${dinheiro(g.valor)})?`)) return;
    botao.disabled = true;
    const { error } = await sb.from("gastos").delete().eq("id", id);
    if (error) {
      botao.disabled = false;
      toast("Não deu para apagar. Confira a internet e tente de novo.");
      return;
    }
    caixaDados.gastos = caixaDados.gastos.filter((x) => x.id !== id);
    renderCaixa();
    toast(`${g.produto} apagado dos gastos.`);
    agendarCaixa();
  });

  // folhas (dialog): fechar no ×, no Esc (nativo) ou tocando fora
  const dialogoGasto = $("[data-dialogo-gasto]");
  const dialogoAcerto = $("[data-dialogo-acerto]");
  const ponteiroFino = window.matchMedia("(pointer: fine)");
  function abrirFolha(dialogo, foco) {
    if (!dialogo.open) dialogo.showModal();
    // no celular, não abre o teclado sozinho (ele cobriria os atalhos)
    if (foco && ponteiroFino.matches) foco.focus();
  }
  $$("[data-fechar-dialogo]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));
  $$("dialog.p-folha").forEach((d) =>
    d.addEventListener("click", (e) => {
      if (e.target === d) d.close();
    }),
  );

  // anotar gasto
  const formGasto = $("[data-form-gasto]");
  /* ---------- medida da quantidade ----------
     No banco fica um texto só ("3 potes", "1,5 kg"); o formulário separa o número da medida. */
  const MEDIDAS = [
    { id: "un", rotulo: "Unidades (un)", um: "un", varios: "un" },
    { id: "kg", rotulo: "Quilos (kg)", um: "kg", varios: "kg" },
    { id: "g", rotulo: "Gramas (g)", um: "g", varios: "g" },
    { id: "L", rotulo: "Litros (L)", um: "L", varios: "L" },
    { id: "ml", rotulo: "Mililitros (ml)", um: "ml", varios: "ml" },
    { id: "caixa", rotulo: "Caixas", um: "caixa", varios: "caixas" },
    { id: "pacote", rotulo: "Pacotes", um: "pacote", varios: "pacotes" },
    { id: "pote", rotulo: "Potes", um: "pote", varios: "potes" },
    { id: "bandeja", rotulo: "Bandejas", um: "bandeja", varios: "bandejas" },
    { id: "lata", rotulo: "Latas", um: "lata", varios: "latas" },
    { id: "duzia", rotulo: "Dúzias", um: "dúzia", varios: "dúzias" },
    { id: "kit", rotulo: "Kits", um: "kit", varios: "kits" },
    { id: "rolo", rotulo: "Rolos", um: "rolo", varios: "rolos" },
    { id: "fardo", rotulo: "Fardos", um: "fardo", varios: "fardos" },
  ];
  const MEDIDA = Object.fromEntries(MEDIDAS.map((m) => [m.id, m]));
  // "potes", "pote", "KG", "Dúzias"… → id da medida
  const MEDIDA_POR_NOME = new Map(MEDIDAS.flatMap((m) => [m.id, m.um, m.varios].map((n) => [chaveProduto(n), m.id])));
  const fmtQuantidade = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3, useGrouping: false });
  const textoQuantidade = (n, medida) => {
    const m = MEDIDA[medida] || MEDIDA.un;
    return `${fmtQuantidade.format(n)} ${n === 1 ? m.um : m.varios}`;
  };
  // "3 potes" → { numero: 3, medida: "pote" }; texto antigo fora do padrão ("kit 250 un") → null
  function lerQuantidade(texto) {
    const achado = /^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(String(texto || "").trim());
    if (!achado) return null;
    const medida = MEDIDA_POR_NOME.get(chaveProduto(achado[2]) || "un");
    return medida ? { numero: Number(achado[1].replace(",", ".")), medida } : null;
  }
  $("[data-medidas]").innerHTML = MEDIDAS.map((m) => `<option value="${m.id}">${m.rotulo}</option>`).join("");
  let medidaEscolhida = false; // mexeram na medida? então ela não muda sozinha
  formGasto.elements.medida.addEventListener("change", () => (medidaEscolhida = true));

  // produto já comprado antes: mostra a última compra e já marca a mesma medida
  function atualizarDicas() {
    const f = formGasto.elements;
    const ultima = ultimaCompra(f.produto.value);
    const dica = $("[data-dica-ultima]");
    dica.hidden = !ultima;
    if (ultima) {
      dica.textContent = `Última compra: ${ultima.quantidade ? `${ultima.quantidade}, ` : ""}${dinheiro(ultima.valor)} em ${diaCurto(ultima.dia)}.`;
    }
    const anterior = ultima?.quantidade ? lerQuantidade(ultima.quantidade) : null;
    if (!medidaEscolhida) f.medida.value = anterior?.medida || "un";
  }

  /* ---------- sugestões enquanto digita o produto ---------- */
  const campoProduto = formGasto.elements.produto;
  const listaSugestoes = $("[data-sugestoes]");
  let sugestoes = [];
  let ativa = -1;
  let escFechouLista = false;

  function fecharSugestoes() {
    listaSugestoes.hidden = true;
    listaSugestoes.innerHTML = "";
    campoProduto.setAttribute("aria-expanded", "false");
    campoProduto.removeAttribute("aria-activedescendant");
    sugestoes = [];
    ativa = -1;
  }
  // destaca o pedaço digitado ("aca" em "Açaí 5 L"); as posições batem porque a busca só tira os acentos
  function destacar(nome, inicio, tamanho) {
    if (chaveProduto(nome).length !== nome.length) return esc(nome);
    return `${esc(nome.slice(0, inicio))}<mark>${esc(nome.slice(inicio, inicio + tamanho))}</mark>${esc(nome.slice(inicio + tamanho))}`;
  }
  function mostrarSugestoes() {
    const busca = chaveProduto(campoProduto.value);
    if (!busca) return fecharSugestoes();
    const achados = [];
    for (const p of produtosConhecidos) {
      const pos = p.chave.indexOf(busca);
      if (pos < 0) continue;
      // primeiro o que começa com o digitado, depois começo de palavra, depois no meio
      achados.push({ p, pos, nivel: pos === 0 ? 0 : p.chave[pos - 1] === " " ? 1 : 2 });
    }
    achados.sort((a, b) => a.nivel - b.nivel);
    sugestoes = achados.slice(0, 6);
    // nada parecido, ou o nome já está completo: não há o que sugerir
    if (!sugestoes.length || (sugestoes.length === 1 && sugestoes[0].p.chave === busca)) return fecharSugestoes();
    listaSugestoes.innerHTML = sugestoes
      .map(
        ({ p, pos }, i) => `
        <li class="p-sugestao" id="sugestao-${i}" role="option" aria-selected="false" data-i="${i}">
          <span>${destacar(p.nome, pos, busca.length)}</span>
          <small>${p.ultima.quantidade ? `${esc(p.ultima.quantidade)}, ` : ""}${dinheiro(p.ultima.valor)}</small>
        </li>`,
      )
      .join("");
    ativa = -1;
    listaSugestoes.hidden = false;
    campoProduto.setAttribute("aria-expanded", "true");
    campoProduto.removeAttribute("aria-activedescendant");
  }
  function marcarAtiva(i) {
    ativa = i;
    $$(".p-sugestao", listaSugestoes).forEach((li, n) => li.setAttribute("aria-selected", String(n === i)));
    campoProduto.setAttribute("aria-activedescendant", `sugestao-${i}`);
    $(`#sugestao-${i}`)?.scrollIntoView({ block: "nearest" });
  }
  function escolherSugestao(i) {
    const s = sugestoes[i];
    if (!s) return;
    campoProduto.value = s.p.nome;
    fecharSugestoes();
    atualizarDicas();
    formGasto.elements.quantidade.focus();
  }
  campoProduto.addEventListener("input", () => {
    atualizarDicas();
    mostrarSugestoes();
  });
  campoProduto.addEventListener("keydown", (e) => {
    if (listaSugestoes.hidden) {
      if (e.key === "ArrowDown" && campoProduto.value.trim()) {
        e.preventDefault();
        mostrarSugestoes();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      marcarAtiva((ativa + 1) % sugestoes.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      marcarAtiva(ativa <= 0 ? sugestoes.length - 1 : ativa - 1);
    } else if (e.key === "Enter" && ativa >= 0) {
      // Enter só completa quando uma sugestão foi escolhida nas setas; senão, salva o nome novo
      e.preventDefault();
      escolherSugestao(ativa);
    } else if (e.key === "Escape") {
      e.preventDefault();
      escFechouLista = true;
      setTimeout(() => (escFechouLista = false), 0);
      fecharSugestoes();
    }
  });
  // Esc com a lista aberta fecha só a lista, não a folha
  dialogoGasto.addEventListener("cancel", (e) => {
    if (escFechouLista) e.preventDefault();
  });
  // tocar numa sugestão não tira o foco do campo antes da hora
  listaSugestoes.addEventListener("pointerdown", (e) => e.preventDefault());
  listaSugestoes.addEventListener("click", (e) => {
    const li = e.target.closest("[data-i]");
    if (li) escolherSugestao(Number(li.dataset.i));
  });
  campoProduto.addEventListener("blur", () => setTimeout(fecharSugestoes, 150));

  $("[data-novo-gasto]").addEventListener("click", () => {
    formGasto.reset();
    fecharSugestoes();
    medidaEscolhida = false;
    const hoje = dataSP(new Date());
    formGasto.elements.dia.value = hoje;
    formGasto.elements.dia.max = hoje;
    $("[data-erro-gasto]").textContent = "";
    atualizarDicas();
    formGasto.scrollTop = 0;
    abrirFolha(dialogoGasto, campoProduto);
  });
  formGasto.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = formGasto.elements;
    const erro = $("[data-erro-gasto]");
    const falha = (texto, campo) => {
      erro.textContent = texto;
      campo?.focus();
    };
    const produto = f.produto.value.trim().replace(/\s+/g, " ");
    const qtdDigitada = f.quantidade.value.trim();
    const qtd = qtdDigitada ? numero(qtdDigitada) : null;
    const valor = numero(f.valor.value);
    const dia = f.dia.value;
    const pagoCom = f.pago_com.value === "bolso" ? "bolso" : "caixa";
    const hoje = dataSP(new Date());
    if (!produto) return falha("Escreva o que foi comprado.", f.produto);
    if (qtd !== null && (!(qtd > 0) || qtd >= 100000)) return falha("A quantidade é só o número. Ex.: 3 ou 1,5", f.quantidade);
    const quantidade = qtd === null ? null : textoQuantidade(qtd, f.medida.value);
    if (!(valor > 0) || valor >= 100000) return falha("Digite quanto custou, em reais. Ex.: 79,99", f.valor);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia < "2025-01-01") return falha("Escolha o dia da compra.", f.dia);
    if (dia > hoje) return falha("O dia da compra não pode ser depois de hoje.", f.dia);

    erro.textContent = "";
    const botao = $("button[type=submit]", formGasto);
    botao.disabled = true;
    const { error } = await sb.from("gastos").insert({ dia, produto, quantidade, valor: centavos(valor), pago_com: pagoCom });
    botao.disabled = false;
    if (error) return falha("Não deu para salvar. Confira a internet e tente de novo.", f.produto);
    dialogoGasto.close();
    mesVisto = dia.slice(0, 7); // mostra o mês em que o gasto entrou
    const outroMes = mesVisto === hoje.slice(0, 7) ? "" : ` em ${soMes(mesVisto)}`;
    toast(`Gasto salvo${outroMes}: ${produto}, ${dinheiro(valor)}.`);
    carregarCaixa();
  });

  // começar o caixa (primeira vez) e acertar (depois)
  const formComecar = $("[data-form-comecar]");
  const formAcerto = $("[data-form-acerto]");
  async function salvarAcerto(form, erro, comecando) {
    const campo = form.elements.valor;
    const texto = campo.value.trim();
    const valor = numero(texto);
    if (!texto || !(valor >= 0) || valor >= 1000000) {
      erro.textContent = "Digite quanto tem, em reais. Ex.: 350,00 (pode ser 0).";
      campo.focus();
      return false;
    }
    erro.textContent = "";
    const botao = $("button[type=submit]", form);
    botao.disabled = true;
    const { error } = await sb.from("caixa_acertos").insert({ valor: centavos(valor) });
    botao.disabled = false;
    if (error) {
      erro.textContent = "Não deu para salvar. Confira a internet e tente de novo.";
      return false;
    }
    form.reset();
    toast(comecando ? `Caixa começou com ${dinheiro(valor)}.` : `Caixa acertado: ${dinheiro(valor)}.`);
    carregarCaixa();
    return true;
  }
  formComecar.addEventListener("submit", (e) => {
    e.preventDefault();
    salvarAcerto(formComecar, $("[data-erro-comecar]"), true);
  });
  $("[data-acertar-caixa]").addEventListener("click", () => {
    formAcerto.reset();
    $("[data-erro-acerto]").textContent = "";
    abrirFolha(dialogoAcerto, formAcerto.elements.valor);
  });
  formAcerto.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (await salvarAcerto(formAcerto, $("[data-erro-acerto]"), false)) dialogoAcerto.close();
  });

  /* ============================================================
     CUPONS
     ============================================================ */
  let cupons = [];

  async function carregarCupons() {
    const { data, error } = await sb.from("cupons").select("*").order("criado_em", { ascending: false });
    if (error) {
      $("[data-lista-cupons]").innerHTML = `<p class="p-vazio">Não deu para carregar os cupons. Recarregue a página.</p>`;
      return;
    }
    cupons = data;
    renderCupons();
  }

  const numeroBR = (v) => String(Number(v)).replace(".", ",");
  const descricaoCupom = (c) => (c.tipo === "percentual" ? `${numeroBR(c.valor)}% de desconto` : `${dinheiro(c.valor)} de desconto`);
  const dataBR = (aaaammdd) => aaaammdd.split("-").reverse().join("/");

  function situacaoCupom(c) {
    if (!c.ativo) return ["desligado", "Desligado"];
    if (c.valido_ate && c.valido_ate < dataSP(new Date())) return ["vencido", "Vencido"];
    if (c.usos_max && c.usos >= c.usos_max) return ["esgotado", "Esgotado"];
    return ["valendo", "Valendo"];
  }

  function renderCupons() {
    const caixa = $("[data-lista-cupons]");
    if (!cupons.length) {
      caixa.innerHTML = `<p class="p-vazio">Nenhum cupom ainda. Crie o primeiro acima.</p>`;
      return;
    }
    caixa.innerHTML = cupons
      .map((c) => {
        const [classe, texto] = situacaoCupom(c);
        const regras = [
          c.pedido_minimo ? `pedidos a partir de ${dinheiro(c.pedido_minimo)}` : "",
          c.valido_ate ? `vale até ${dataBR(c.valido_ate)}` : "sem data para acabar",
          c.uso_unico === false ? "pode repetir" : "1 vez por cliente",
          c.usos_max ? `usado ${c.usos} de ${c.usos_max}` : `usado ${c.usos} ${c.usos === 1 ? "vez" : "vezes"}`,
        ].filter(Boolean);
        return `
          <article class="p-cupom" data-cupom="${c.id}" data-situacao="${classe}">
            <div class="p-cupom-info">
              <p class="p-cupom-codigo">${esc(c.codigo)}</p>
              <p class="p-cupom-desc">${esc(descricaoCupom(c))}</p>
              <p class="p-cupom-regras">${esc(regras.join(" · "))}</p>
            </div>
            <span class="p-situacao" data-situacao="${classe}">${texto}</span>
            <div class="p-cupom-acoes">
              <label class="p-chave">
                <input type="checkbox" data-ativar ${c.ativo ? "checked" : ""}>
                <span>${c.ativo ? "Ligado" : "Desligado"}</span>
              </label>
              <button type="button" class="p-link" data-copiar>Copiar convite</button>
              <button type="button" class="p-link p-perigo" data-apagar>Apagar</button>
            </div>
          </article>`;
      })
      .join("");
  }

  $("[data-lista-cupons]").addEventListener("change", async (e) => {
    const chave = e.target.closest("[data-ativar]");
    if (!chave) return;
    const c = cupons.find((x) => x.id === Number(chave.closest("[data-cupom]").dataset.cupom));
    if (!c) return;
    const { error } = await sb.from("cupons").update({ ativo: chave.checked }).eq("id", c.id);
    if (error) toast("Não salvou. Tente de novo.");
    else toast(chave.checked ? `Cupom ${c.codigo} ligado.` : `Cupom ${c.codigo} desligado.`);
    carregarCupons();
  });

  $("[data-lista-cupons]").addEventListener("click", async (e) => {
    const cartao = e.target.closest("[data-cupom]");
    if (!cartao) return;
    const c = cupons.find((x) => x.id === Number(cartao.dataset.cupom));
    if (!c) return;
    if (e.target.closest("[data-apagar]")) {
      if (!confirm(`Apagar o cupom ${c.codigo}? Quem ainda não usou não vai conseguir mais.`)) return;
      const { error } = await sb.from("cupons").delete().eq("id", c.id);
      if (error) toast("Não deu para apagar. Tente de novo.");
      else toast(`Cupom ${c.codigo} apagado.`);
      carregarCupons();
    } else if (e.target.closest("[data-copiar]")) {
      const extra = c.pedido_minimo ? ` em pedidos a partir de ${dinheiro(c.pedido_minimo)}` : "";
      const texto = `Use o cupom ${c.codigo} e ganhe ${descricaoCupom(c)}${extra} no ${L.nome || "Ganath Açaí"}: ${location.origin}/`;
      try {
        await navigator.clipboard.writeText(texto);
        toast("Convite copiado. É só colar no WhatsApp.");
      } catch {
        prompt("Copie o convite:", texto);
      }
    }
  });

  const formCupom = $("[data-form-cupom]");
  formCupom.elements.codigo.addEventListener("input", (e) => {
    const campo = e.target;
    const limpo = campo.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (limpo !== campo.value) campo.value = limpo;
  });

  formCupom.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = formCupom.elements;
    const erro = $("[data-erro-cupom]");
    const falha = (texto, campo) => {
      erro.textContent = texto;
      campo?.focus();
    };
    const codigo = f.codigo.value.trim().toUpperCase();
    const tipo = f.tipo.value;
    const valor = numero(f.valor.value);
    const minimo = f.minimo.value.trim() ? numero(f.minimo.value) : null;
    const usos = f.usos.value.trim() ? Number(f.usos.value.replace(/\D/g, "")) : null;
    const validade = f.validade.value || null;
    const usoUnico = f.uso_unico.checked;

    if (!/^[A-Z0-9]{3,20}$/.test(codigo)) return falha("O código precisa ter de 3 a 20 letras ou números (sem espaço e sem acento).", f.codigo);
    if (!(valor > 0)) return falha("Informe quanto é o desconto.", f.valor);
    if (tipo === "percentual" && valor > 100) return falha("A porcentagem vai até 100%.", f.valor);
    if (minimo !== null && !(minimo >= 0)) return falha("O pedido mínimo precisa ser um valor em reais.", f.minimo);
    if (usos !== null && !(usos > 0)) return falha("O limite de usos precisa ser um número maior que zero.", f.usos);
    if (validade && validade < dataSP(new Date())) return falha("A data já passou.", f.validade);

    erro.textContent = "";
    const botao = $("button[type=submit]", formCupom);
    botao.disabled = true;
    const { error } = await sb.from("cupons").insert({
      codigo,
      tipo,
      valor: Math.round(valor * 100) / 100,
      pedido_minimo: minimo,
      valido_ate: validade,
      uso_unico: usoUnico,
      usos_max: usos,
    });
    botao.disabled = false;
    if (error) {
      return falha(error.code === "23505" ? "Já existe um cupom com esse código." : "Não deu para criar o cupom. Confira os campos.", f.codigo);
    }
    formCupom.reset();
    toast(`Cupom ${codigo} criado.`);
    carregarCupons();
  });
})();
