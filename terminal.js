/** AETHER X Terminal — Phases 1–4 client */
(function () {
  var WL_KEY = "aetherx_watchlist_v2";
  var HIST_KEY = "aetherx_signal_hist_v2";
  var SET_KEY = "aetherx_symbol_settings_v1";
  var UNIVERSE =
    typeof window.APEX_SUPPORTED_SYMBOLS !== "undefined"
      ? window.APEX_SUPPORTED_SYMBOLS
      : [{ symbol: "XAUUSD", name: "Gold", category: "metals" }];
  var STRAT_IDS = ["smc", "trend", "mean_reversion", "session", "volatility", "crt"];

  var state = {
    watchlist: [],
    symbol: null,
    tf: "H1",
    chart: null,
    candleSeries: null,
    priceLines: [],
    quotes: {},
    signalCache: {},
    history: [],
    settings: {},
    sfilter: "ALL",
    strategies: []
  };

  function $(id) {
    return document.getElementById(id);
  }
  function setText(id, v) {
    var el = $(id);
    if (el) el.textContent = v == null || v === "" ? "—" : String(v);
  }

  function loadWatch() {
    try {
      var raw = JSON.parse(localStorage.getItem(WL_KEY) || "[]");
      if (!Array.isArray(raw)) raw = [];
      state.watchlist = raw
        .map(function (s) {
          return String(s).toUpperCase();
        })
        .filter(function (s) {
          return UNIVERSE.some(function (u) {
            return u.symbol === s;
          });
        });
    } catch (e) {
      state.watchlist = [];
    }
    if (!state.watchlist.length) {
      state.watchlist = ["XAUUSD", "BTCUSD"];
      saveWatch();
    }
    if (!state.symbol || state.watchlist.indexOf(state.symbol) < 0) state.symbol = state.watchlist[0] || null;
    try {
      state.history = JSON.parse(localStorage.getItem(HIST_KEY) || "[]");
      if (!Array.isArray(state.history)) state.history = [];
    } catch (e2) {
      state.history = [];
    }
    try {
      state.settings = JSON.parse(localStorage.getItem(SET_KEY) || "{}");
      if (!state.settings || typeof state.settings !== "object") state.settings = {};
    } catch (e3) {
      state.settings = {};
    }
  }
  function saveWatch() {
    try {
      localStorage.setItem(WL_KEY, JSON.stringify(state.watchlist));
    } catch (e) {}
  }
  function saveHist() {
    try {
      localStorage.setItem(HIST_KEY, JSON.stringify(state.history.slice(0, 150)));
    } catch (e) {}
  }
  function saveSettings() {
    try {
      localStorage.setItem(SET_KEY, JSON.stringify(state.settings));
    } catch (e) {}
  }

  function meta(sym) {
    for (var i = 0; i < UNIVERSE.length; i++) if (UNIVERSE[i].symbol === sym) return UNIVERSE[i];
    return { symbol: sym, name: sym, category: "" };
  }
  function fmt(sym, n) {
    if (n == null || isNaN(n)) return "—";
    var dig = 2;
    if (sym === "BTCUSD") dig = 1;
    if (sym === "USDJPY") dig = 3;
    if (/^(EUR|GBP|AUD|NZD|USD)(USD|JPY|CAD|CHF)$/.test(sym) && sym !== "USDJPY") dig = 5;
    return Number(n).toFixed(dig);
  }
  function clock() {
    var el = $("live-clock");
    if (el)
      el.textContent = new Date().toLocaleString("en-ZA", {
        timeZone: "Africa/Johannesburg",
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
  }

  function getSymSettings(sym) {
    var d = state.settings[sym] || {};
    return {
      minConfidence: d.minConfidence != null ? d.minConfidence : 75,
      minRR: d.minRR != null ? d.minRR : 1.8,
      enabled: d.enabled && d.enabled.length ? d.enabled : STRAT_IDS.slice()
    };
  }

  function addSymbol(sym) {
    sym = String(sym || "").toUpperCase();
    if (
      !UNIVERSE.some(function (u) {
        return u.symbol === sym;
      })
    )
      return;
    if (state.watchlist.indexOf(sym) >= 0) return;
    state.watchlist.push(sym);
    saveWatch();
    state.symbol = sym;
    renderWatch();
    renderChartSelect();
    renderSettingsSymbol();
    loadQuotes();
  }
  function removeSymbol(sym) {
    sym = String(sym || "").toUpperCase();
    state.watchlist = state.watchlist.filter(function (s) {
      return s !== sym;
    });
    saveWatch();
    if (state.symbol === sym) state.symbol = state.watchlist[0] || null;
    delete state.signalCache[sym];
    renderWatch();
    renderChartSelect();
    renderSettingsSymbol();
    renderSignals();
    loadQuotes();
  }

  function renderSearch(q) {
    var box = $("search-results");
    if (!box) return;
    q = String(q || "").trim().toLowerCase();
    if (!q) {
      box.innerHTML = "";
      return;
    }
    var hits = UNIVERSE.filter(function (u) {
      return (
        u.symbol.toLowerCase().indexOf(q) >= 0 ||
        (u.name && u.name.toLowerCase().indexOf(q) >= 0) ||
        (u.category && u.category.toLowerCase().indexOf(q) >= 0)
      );
    }).slice(0, 12);
    if (!hits.length) {
      box.innerHTML = '<div class="empty">No match in supported universe</div>';
      return;
    }
    box.innerHTML = hits
      .map(function (u) {
        var on = state.watchlist.indexOf(u.symbol) >= 0;
        return (
          '<div class="hit"><div><div class="sym">' +
          u.symbol +
          '</div><div class="nm">' +
          u.name +
          " · " +
          u.category +
          "</div></div>" +
          (on
            ? '<span class="badge">Added</span>'
            : '<button type="button" class="btn btn-gold btn-sm" data-add="' + u.symbol + '">Add</button>') +
          "</div>"
        );
      })
      .join("");
    box.querySelectorAll("[data-add]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        addSymbol(btn.getAttribute("data-add"));
        var inp = $("sym-search");
        if (inp) {
          inp.value = "";
          renderSearch("");
        }
      });
    });
  }

  function renderWatch() {
    setText("stat-wl", String(state.watchlist.length));
    setText("stat-uni", String(UNIVERSE.length));
    var list = $("watch-list");
    if (!list) return;
    if (!state.watchlist.length) {
      list.innerHTML = '<div class="empty">Search above and press Add.</div>';
      return;
    }
    list.innerHTML = state.watchlist
      .map(function (sym) {
        var m = meta(sym);
        var q = state.quotes[sym];
        var px = q && q.ok ? fmt(sym, q.price) : "—";
        var pct = q && q.pct != null ? Number(q.pct) : null;
        var pctStr = pct != null ? (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%" : "";
        var cls = pct != null ? (pct < 0 ? "dn" : pct > 0 ? "up" : "") : "";
        return (
          '<div class="wrow"><button type="button" class="main" data-focus="' +
          sym +
          '"><div class="sym">' +
          sym +
          '</div><div class="nm">' +
          m.name +
          " · " +
          m.category +
          '</div></button><div class="px"><div class="p">' +
          px +
          '</div><div class="c ' +
          cls +
          '">' +
          pctStr +
          '</div></div><button type="button" class="btn btn-danger btn-sm" data-remove="' +
          sym +
          '">Remove</button></div>'
        );
      })
      .join("");
    list.querySelectorAll("[data-remove]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        removeSymbol(btn.getAttribute("data-remove"));
      });
    });
    list.querySelectorAll("[data-focus]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.symbol = btn.getAttribute("data-focus");
        renderChartSelect();
        loadOne(state.symbol);
        goNav("chart");
      });
    });
  }

  function renderChartSelect() {
    ["chart-symbol", "bt-symbol", "settings-symbol"].forEach(function (id) {
      var sel = $(id);
      if (!sel) return;
      var src = id === "bt-symbol" ? UNIVERSE.map(function (u) {
        return u.symbol;
      }) : state.watchlist;
      if (id === "settings-symbol" && !src.length) src = state.watchlist;
      sel.innerHTML = (src.length ? src : ["XAUUSD"])
        .map(function (s) {
          return (
            '<option value="' +
            s +
            '"' +
            (s === state.symbol ? " selected" : "") +
            ">" +
            s +
            " — " +
            meta(s).name +
            "</option>"
          );
        })
        .join("");
    });
  }

  function renderSettingsSymbol() {
    renderChartSelect();
    var sel = $("settings-symbol");
    if (!sel) return;
    var sym = sel.value || state.symbol;
    var s = getSymSettings(sym);
    var conf = $("set-conf");
    var rr = $("set-rr");
    if (conf) conf.value = s.minConfidence;
    if (rr) rr.value = s.minRR;
    var box = $("set-strats");
    if (!box) return;
    box.innerHTML = STRAT_IDS.map(function (id) {
      var on = s.enabled.indexOf(id) >= 0;
      return (
        '<button type="button" class="chip' +
        (on ? " on" : "") +
        '" data-strat="' +
        id +
        '">' +
        id +
        "</button>"
      );
    }).join("");
    box.querySelectorAll("[data-strat]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        btn.classList.toggle("on");
      });
    });
  }

  function signalMatchesFilter(sig, filter) {
    if (filter === "ALL") return true;
    if (filter === "HISTORY") return false;
    if (filter === "ACTIVE") return sig.decision === "BUY" || sig.decision === "SELL";
    if (filter === "NO_TRADE") return sig.decision === "NO_TRADE" || !sig.decision;
    if (filter === "BUY") return sig.decision === "BUY";
    if (filter === "SELL") return sig.decision === "SELL";
    return true;
  }

  function renderSignalCard(sym, sig, idx) {
    var dec = (sig && sig.decision) || "NO_TRADE";
    var cls = dec === "BUY" ? "buy" : dec === "SELL" ? "sell" : "";
    var conf = sig && sig.confidence != null ? sig.confidence + "/100" : "—";
    var strat = (sig && (sig.strategyName || sig.selectedStrategy || sig.strategy)) || "—";
    var regime = (sig && sig.marketRegime) || "—";
    var levels =
      dec === "BUY" || dec === "SELL"
        ? '<div class="levels"><div class="lv"><div class="l">Entry</div><div class="x">' +
          fmt(sym, sig.entry) +
          '</div></div><div class="lv"><div class="l">SL</div><div class="x" style="color:var(--red)">' +
          fmt(sym, sig.sl) +
          '</div></div><div class="lv"><div class="l">TP1</div><div class="x" style="color:var(--green)">' +
          fmt(sym, sig.tp1) +
          '</div></div><div class="lv"><div class="l">RR</div><div class="x">' +
          (sig.rr1 != null ? Number(sig.rr1).toFixed(2) : "—") +
          "</div></div></div>"
        : "";
    var research =
      !sig || sig.researchOnly !== false
        ? '<span class="badge" style="margin-left:6px">Research</span>'
        : "";
    var warn =
      sig && sig.highImpactWarning
        ? '<div class="warn" style="margin-top:6px">High-impact event window — caution</div>'
        : "";
    return (
      '<div class="sig ' +
      cls +
      '" data-open-sig="' +
      (idx != null ? idx : sym) +
      '"><div class="top"><div><div style="font-size:12px;color:var(--muted)">' +
      sym +
      " · " +
      meta(sym).name +
      research +
      '</div><div class="dec">' +
      dec +
      '</div><div style="font-size:11px;color:var(--muted);margin-top:4px">' +
      strat +
      " · " +
      regime +
      '</div></div><div style="text-align:right"><div style="font-size:10px;color:var(--dim)">CONF</div><div class="mono" style="font-weight:600">' +
      conf +
      "</div></div></div><div class="why">" +
      ((sig && (sig.explanation || sig.reason || sig.invalidation)) || "Pending scan") +
      "</div>" +
      levels +
      warn +
      "</div>"
    );
  }

  function renderSignals() {
    var box = $("signals-list");
    var metaEl = $("signals-meta");
    if (!box) return;
    var activeCount = 0;
    Object.keys(state.signalCache).forEach(function (k) {
      var d = state.signalCache[k] && state.signalCache[k].decision;
      if (d === "BUY" || d === "SELL") activeCount++;
    });
    setText("stat-active", String(activeCount));

    if (state.sfilter === "HISTORY") {
      if (metaEl) metaEl.textContent = "Local history (this browser)";
      if (!state.history.length) {
        box.innerHTML = '<div class="empty">No history yet</div>';
        return;
      }
      box.innerHTML = state.history
        .slice(0, 40)
        .map(function (sig, i) {
          return renderSignalCard(sig.symbol || "?", sig, "h" + i);
        })
        .join("");
      bindSignalOpens();
      return;
    }

    if (!state.watchlist.length) {
      box.innerHTML = '<div class="card"><div class="empty">Add symbols, then Scan all.</div></div>';
      if (metaEl) metaEl.textContent = "Watchlist empty";
      return;
    }
    if (metaEl)
      metaEl.textContent =
        state.watchlist.length + " symbol(s) · filter " + state.sfilter + " · research mode";

    var html = state.watchlist
      .map(function (sym) {
        var sig = state.signalCache[sym];
        if (!sig) {
          if (state.sfilter !== "ALL") return "";
          return (
            '<div class="sig"><div class="top"><div style="font-weight:700">' +
            sym +
            '</div><div style="color:var(--dim);font-size:12px">Pending</div></div></div>'
          );
        }
        if (!signalMatchesFilter(sig, state.sfilter)) return "";
        return renderSignalCard(sym, sig, sym);
      })
      .join("");
    box.innerHTML = html || '<div class="empty">No signals match this filter</div>';
    bindSignalOpens();

    var dash = $("dash-signals");
    if (dash) {
      var cards = state.watchlist
        .map(function (sym) {
          return state.signalCache[sym] ? renderSignalCard(sym, state.signalCache[sym], sym) : "";
        })
        .filter(Boolean)
        .slice(0, 4)
        .join("");
      dash.innerHTML = cards || '<div class="empty">Scan from Signals tab</div>';
      bindSignalOpens();
    }
  }

  function bindSignalOpens() {
    document.querySelectorAll("[data-open-sig]").forEach(function (el) {
      el.style.cursor = "pointer";
      el.onclick = function () {
        var key = el.getAttribute("data-open-sig");
        var sig =
          key.indexOf("h") === 0
            ? state.history[parseInt(key.slice(1), 10)]
            : state.signalCache[key];
        openSigDetail(sig || { symbol: key, decision: "NO_TRADE", reason: "No data" });
      };
    });
  }

  function openSigDetail(sig) {
    var box = $("sig-detail");
    var drawer = $("sig-drawer");
    if (!box || !drawer) return;
    var sym = sig.symbol || "?";
    box.innerHTML =
      "<div class=\"mono\" style=\"font-size:13px;line-height:1.55\">" +
      "<div><b>" +
      (sig.decision || "NO_TRADE") +
      "</b> " +
      sym +
      "</div>" +
      "<div>Strategy: " +
      (sig.strategyName || sig.selectedStrategy || "—") +
      "</div>" +
      "<div>Regime: " +
      (sig.marketRegime || "—") +
      "</div>" +
      "<div>Confidence: " +
      (sig.confidence != null ? sig.confidence : "—") +
      "</div>" +
      "<div>Entry: " +
      fmt(sym, sig.entry) +
      " · SL: " +
      fmt(sym, sig.sl) +
      "</div>" +
      "<div>TP1/2/3: " +
      fmt(sym, sig.tp1) +
      " / " +
      fmt(sym, sig.tp2) +
      " / " +
      fmt(sym, sig.tp3) +
      "</div>" +
      "<div>RR: " +
      (sig.rr1 != null ? Number(sig.rr1).toFixed(2) : "—") +
      "</div>" +
      "<div>Status: " +
      (sig.status || "—") +
      "</div>" +
      "<div>Created: " +
      (sig.createdAt || sig.at || "—") +
      "</div>" +
      "<div>Expires: " +
      (sig.expiresAt || "—") +
      "</div>" +
      "<div style=\"margin-top:8px;color:var(--muted)\">" +
      (sig.explanation || sig.reason || "") +
      "</div>" +
      "<div style=\"margin-top:8px;color:var(--dim)\">Invalidation: " +
      (sig.invalidation || "—") +
      "</div>" +
      "<div class=\"note\">" +
      (sig.disclaimer || "Research signal — not financial advice.") +
      "</div></div>";
    drawer.classList.add("on");
  }

  function renderPerfHistory() {
    var box = $("perf-history");
    if (!box) return;
    if (!state.history.length) {
      box.innerHTML = '<div class="empty">No local history</div>';
      return;
    }
    box.innerHTML =
      "<table><thead><tr><th>When</th><th>Sym</th><th>Dir</th><th>Conf</th><th>Strat</th></tr></thead><tbody>" +
      state.history
        .slice(0, 30)
        .map(function (h) {
          return (
            "<tr><td>" +
            (h.createdAt || h.at || "").slice(0, 19) +
            "</td><td>" +
            (h.symbol || "") +
            "</td><td>" +
            (h.decision || "") +
            "</td><td>" +
            (h.confidence != null ? h.confidence : "") +
            "</td><td>" +
            (h.selectedStrategy || h.strategy || "") +
            "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table>";
  }

  async function loadQuotes() {
    if (!state.watchlist.length) return;
    try {
      var r = await fetch("/api/price?symbol=" + encodeURIComponent(state.watchlist.join(",")), {
        cache: "no-store"
      });
      var data = await r.json();
      if (data && data.quotes) {
        state.quotes = data.quotes;
        renderWatch();
      }
    } catch (e) {}
  }

  async function loadOne(sym) {
    if (!sym) return;
    setText("feed-status", "Scanning " + sym + "…");
    try {
      var r = await fetch(
        "/api/chart-analysis?symbol=" + encodeURIComponent(sym) + "&tf=" + encodeURIComponent(state.tf),
        { cache: "no-store" }
      );
      var data = await r.json();
      if (!data.ok) {
        state.signalCache[sym] = {
          decision: "NO_TRADE",
          reason: data.error || "FEED_UNAVAILABLE",
          confidence: 0,
          explanation: data.detail || data.error,
          symbol: sym,
          status: "REJECTED"
        };
        setText("ch-dec", "NO TRADE");
        setText("ch-conf", "—");
        setText("feed-status", data.error || "Unavailable");
        renderSignals();
        return;
      }
      var sig = data.signal || {};
      sig.symbol = sym;
      state.signalCache[sym] = sig;
      if (sig.decision === "BUY" || sig.decision === "SELL") {
        state.history.unshift(Object.assign({ at: new Date().toISOString() }, sig));
        saveHist();
        try {
          await fetch("/api/signals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ signal: sig })
          });
        } catch (e2) {}
      }
      if (state.candleSeries && data.series) {
        state.candleSeries.setData(data.series);
        if (state.chart) state.chart.timeScale().fitContent();
        state.priceLines.forEach(function (pl) {
          try {
            state.candleSeries.removePriceLine(pl);
          } catch (e) {}
        });
        state.priceLines = [];
        var lv = data.overlays && data.overlays.levels;
        if (lv) {
          [
            ["entry", "#60a5fa", "IN"],
            ["sl", "#f87171", "SL"],
            ["tp1", "#34d399", "TP1"]
          ].forEach(function (row) {
            if (lv[row[0]] == null) return;
            state.priceLines.push(
              state.candleSeries.createPriceLine({
                price: lv[row[0]],
                color: row[1],
                lineWidth: 1,
                lineStyle: LightweightCharts.LineStyle.Dashed,
                axisLabelVisible: true,
                title: row[2]
              })
            );
          });
        }
      }
      setText("ch-dec", sig.decision || "NO_TRADE");
      setText("ch-conf", sig.confidence != null ? sig.confidence + "/100" : "—");
      setText("ch-entry", fmt(sym, sig.entry));
      setText("ch-sl", fmt(sym, sig.sl));
      setText(
        "feed-status",
        (data.source || "") +
          " · " +
          (sig.strategyName || sig.selectedStrategy || "") +
          " · " +
          (sig.marketRegime || "") +
          " · " +
          (data.candleCount || 0) +
          " bars"
      );
      if ($("risk-entry") && sig.entry != null) $("risk-entry").value = sig.entry;
      if ($("risk-sl") && sig.sl != null) $("risk-sl").value = sig.sl;
      if ($("risk-tp") && sig.tp1 != null) $("risk-tp").value = sig.tp1;
      renderSignals();
      renderPerfHistory();
    } catch (e) {
      setText("feed-status", "Network error");
    }
  }

  async function scanAll() {
    var btn = $("btn-scan-all");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Scanning…";
    }
    for (var i = 0; i < state.watchlist.length; i++) await loadOne(state.watchlist[i]);
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Scan all";
    }
    renderSignals();
  }

  async function loadStrategies() {
    try {
      var r = await fetch("/api/strategies", { cache: "no-store" });
      var data = await r.json();
      state.strategies = (data && data.strategies) || [];
      var box = $("strat-list");
      if (!box) return;
      box.innerHTML = state.strategies
        .map(function (s) {
          return (
            '<div class="sig" style="margin-bottom:8px"><div class="top"><div><div class="dec" style="font-size:15px">' +
            s.name +
            '</div><div style="font-size:12px;color:var(--muted)">' +
            s.id +
            " · research</div></div></div><div class="why">" +
            (s.description || "") +
            " · regimes: " +
            ((s.regimes || []).join(", ") || "—") +
            "</div></div>"
          );
        })
        .join("") || '<div class="empty">No strategies</div>';
    } catch (e) {
      var b = $("strat-list");
      if (b) b.innerHTML = '<div class="empty">Could not load strategies</div>';
    }
  }

  async function loadNews() {
    try {
      var r = await fetch("/api/calendar", { cache: "no-store" });
      var data = await r.json();
      var list = (data && data.upcoming) || [];
      var html = list.length
        ? list
            .map(function (e) {
              return (
                '<div class="hit"><div><div class="sym">' +
                e.name +
                '</div><div class="nm">' +
                e.impact +
                " · " +
                (e.currency || "") +
                " · " +
                (e.at || "").replace("T", " ").slice(0, 16) +
                " UTC</div></div><span class="badge">" +
                e.impact +
                "</span></div>"
              );
            })
            .join("")
        : '<div class="empty">No upcoming anchors</div>';
      if ($("news-list")) $("news-list").innerHTML = html;
      if ($("dash-news")) $("dash-news").innerHTML = html;
    } catch (e) {
      if ($("news-list")) $("news-list").innerHTML = '<div class="empty">Calendar unavailable</div>';
    }
  }

  async function loadHealth() {
    try {
      var r = await fetch("/api/health", { cache: "no-store" });
      var data = await r.json();
      if ($("dash-health"))
        $("dash-health").textContent =
          "OK · " +
          (data.symbols || "?") +
          " symbols · " +
          (data.strategies || "?") +
          " strategies · execution " +
          (data.execution || "DISABLED");
      var pill = $("health-pill");
      if (pill) {
        pill.textContent = "OK";
        pill.classList.add("live");
      }
    } catch (e) {
      setText("dash-health", "Health check failed");
    }
  }

  async function runBacktest() {
    var sym = ($("bt-symbol") || {}).value || "XAUUSD";
    var strat = ($("bt-strategy") || {}).value || "trend";
    setText("bt-stats", "");
    var stats = $("bt-stats");
    var table = $("bt-table");
    if (stats) stats.innerHTML = '<div class="empty">Running…</div>';
    try {
      var r = await fetch(
        "/api/backtest?symbol=" +
          encodeURIComponent(sym) +
          "&strategy=" +
          encodeURIComponent(strat),
        { cache: "no-store" }
      );
      var data = await r.json();
      if (!data.ok) {
        if (stats) stats.innerHTML = '<div class="empty">' + (data.error || "Failed") + "</div>";
        return;
      }
      var s = data.stats || {};
      if (stats)
        stats.innerHTML =
          '<div class="stat"><div class="l">Sample</div><div class="v" style="font-size:16px">' +
          (s.sampleSize || 0) +
          '</div></div><div class="stat"><div class="l">Win rate</div><div class="v" style="font-size:16px">' +
          (s.winRate != null ? (s.winRate * 100).toFixed(1) + "%" : "—") +
          '</div></div><div class="stat"><div class="l">Avg R</div><div class="v" style="font-size:16px">' +
          (s.avgR != null ? s.avgR.toFixed(2) : "—") +
          '</div></div><div class="stat"><div class="l">Max DD R</div><div class="v" style="font-size:16px">' +
          (s.maxDrawdownR != null ? s.maxDrawdownR.toFixed(2) : "—") +
          "</div></div>";
      if (table) {
        var rows = (data.trades || []).slice(-15).reverse();
        table.innerHTML =
          "<table><thead><tr><th>Dir</th><th>Out</th><th>R</th><th>Bars</th></tr></thead><tbody>" +
          rows
            .map(function (t) {
              return (
                "<tr><td>" +
                t.direction +
                "</td><td>" +
                t.outcome +
                "</td><td>" +
                (t.rMultiple != null ? t.rMultiple.toFixed(2) : "") +
                "</td><td>" +
                t.barsHeld +
                "</td></tr>"
              );
            })
            .join("") +
          "</tbody></table>";
      }
    } catch (e) {
      if (stats) stats.innerHTML = '<div class="empty">Network error</div>';
    }
  }

  function goNav(view) {
    if (view === "more") {
      var d = $("more-drawer");
      if (d) d.classList.add("on");
      return;
    }
    var md = $("more-drawer");
    if (md) md.classList.remove("on");
    document.querySelectorAll(".nav [data-nav]").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-nav") === view);
    });
    // highlight More parent when in secondary views
    var secondary = { strategies: 1, news: 1, performance: 1, settings: 1 };
    if (secondary[view]) {
      document.querySelectorAll(".nav [data-nav]").forEach(function (b) {
        b.classList.toggle("on", b.getAttribute("data-nav") === "more");
      });
    }
    document.querySelectorAll("[data-panel]").forEach(function (p) {
      p.classList.toggle("on", p.getAttribute("data-panel") === view);
    });
    if (view === "chart" && state.chart)
      setTimeout(function () {
        state.chart.timeScale().fitContent();
      }, 40);
    if (view === "signals") renderSignals();
    if (view === "performance") renderPerfHistory();
  }

  function initNav() {
    document.querySelectorAll("[data-nav]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        goNav(btn.getAttribute("data-nav"));
      });
    });
    var cm = $("btn-close-more");
    if (cm)
      cm.addEventListener("click", function () {
        $("more-drawer").classList.remove("on");
      });
    var cs = $("btn-close-sig");
    if (cs)
      cs.addEventListener("click", function () {
        $("sig-drawer").classList.remove("on");
      });
  }

  function initChart() {
    var el = $("chart-container");
    if (!el || typeof LightweightCharts === "undefined") return;
    state.chart = LightweightCharts.createChart(el, {
      layout: { background: { color: "#0c0c11" }, textColor: "#8b8b9e" },
      grid: { vertLines: { color: "#1a1a24" }, horzLines: { color: "#1a1a24" } },
      rightPriceScale: { borderColor: "#22222e" },
      timeScale: { borderColor: "#22222e", timeVisible: true },
      width: el.clientWidth,
      height: Math.max(320, Math.min(420, window.innerHeight * 0.38))
    });
    state.candleSeries = state.chart.addCandlestickSeries({
      upColor: "#34d399",
      downColor: "#f87171",
      borderUpColor: "#34d399",
      borderDownColor: "#f87171",
      wickUpColor: "#34d399",
      wickDownColor: "#f87171"
    });
    window.addEventListener("resize", function () {
      if (state.chart && el) state.chart.applyOptions({ width: el.clientWidth });
    });
  }

  function initControls() {
    var search = $("sym-search");
    if (search)
      search.addEventListener("input", function () {
        renderSearch(search.value);
      });
    var clr = $("btn-clear-watch");
    if (clr)
      clr.addEventListener("click", function () {
        if (!confirm("Clear entire watchlist?")) return;
        state.watchlist = [];
        saveWatch();
        state.symbol = null;
        state.signalCache = {};
        renderWatch();
        renderChartSelect();
        renderSignals();
      });
    var scanAllBtn = $("btn-scan-all");
    if (scanAllBtn) scanAllBtn.addEventListener("click", scanAll);
    var scanOne = $("btn-scan-one");
    if (scanOne)
      scanOne.addEventListener("click", function () {
        loadOne(state.symbol);
      });
    var sel = $("chart-symbol");
    if (sel)
      sel.addEventListener("change", function () {
        state.symbol = sel.value;
        loadOne(state.symbol);
      });
    document.querySelectorAll("[data-tf]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.tf = btn.getAttribute("data-tf");
        document.querySelectorAll("[data-tf]").forEach(function (b) {
          b.classList.toggle("on", b === btn);
        });
        loadOne(state.symbol);
      });
    });
    document.querySelectorAll("[data-sfilter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.sfilter = btn.getAttribute("data-sfilter");
        document.querySelectorAll("[data-sfilter]").forEach(function (b) {
          b.classList.toggle("on", b === btn);
        });
        renderSignals();
      });
    });
    var saveSet = $("btn-save-settings");
    if (saveSet)
      saveSet.addEventListener("click", function () {
        var sym = ($("settings-symbol") || {}).value;
        if (!sym) return;
        var enabled = [];
        document.querySelectorAll("#set-strats .chip.on").forEach(function (c) {
          enabled.push(c.getAttribute("data-strat"));
        });
        state.settings[sym] = {
          minConfidence: Number(($("set-conf") || {}).value) || 75,
          minRR: Number(($("set-rr") || {}).value) || 1.8,
          enabled: enabled.length ? enabled : STRAT_IDS.slice()
        };
        saveSettings();
        alert("Saved settings for " + sym + " (this browser). Server profiles still apply as defaults on scan.");
      });
    var setSel = $("settings-symbol");
    if (setSel)
      setSel.addEventListener("change", function () {
        renderSettingsSymbol();
      });
    var bt = $("btn-backtest");
    if (bt) bt.addEventListener("click", runBacktest);
    var risk = $("btn-risk");
    if (risk)
      risk.addEventListener("click", function () {
        var bal = parseFloat(($("risk-bal") || {}).value) || 0;
        var pct = parseFloat(($("risk-pct") || {}).value) || 0.25;
        var entry = parseFloat(($("risk-entry") || {}).value);
        var sl = parseFloat(($("risk-sl") || {}).value);
        var tp = parseFloat(($("risk-tp") || {}).value);
        var riskAmt = bal * (pct / 100);
        var dist = Math.abs(entry - sl);
        var reward = Math.abs(tp - entry);
        var rr = dist > 0 ? reward / dist : 0;
        setText("risk-out-amt", "R " + riskAmt.toFixed(2));
        setText("risk-out-dist", isFinite(dist) ? dist.toFixed(2) : "—");
        setText("risk-out-rr", isFinite(rr) ? rr.toFixed(2) : "—");
        setText("risk-out-reward", isFinite(reward) ? reward.toFixed(2) : "—");
      });
  }

  function boot() {
    loadWatch();
    clock();
    setInterval(clock, 1000);
    initNav();
    initChart();
    initControls();
    renderWatch();
    renderChartSelect();
    renderSettingsSymbol();
    renderSignals();
    renderPerfHistory();
    loadQuotes();
    loadStrategies();
    loadNews();
    loadHealth();
    setInterval(loadQuotes, 20000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
