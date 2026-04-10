(function () {
  const STORAGE_KEY = 'pm_live_dashboard_config_override_v10';
  const ALERTS_KEY = 'pm_live_dashboard_alert_history_v10';
  const BASELINES_KEY = 'pm_live_dashboard_market_baselines_v10';
  const FOLLOWED_KEY = 'pm_live_dashboard_followed_wallets_v10';

  const PRESETS = {
    aggressive: {
      minArbEdgePct: 0.75,
      minArbDepthCash: 750,
      minMarketVolume24h: 50000,
      minWalletTradeCash: 1000,
      recentTradeWindowHours: 96,
      clusterWalletCount: 2,
      minWalletWinRatePct: 58,
      minProfitFactor: 1.6,
      leaderboardMinPnl: 2500,
      leaderboardMinVolume: 10000,
      maxAutoTracked: 8,
      verifiedOnly: false
    },
    balanced: {
      minArbEdgePct: 1.25,
      minArbDepthCash: 1500,
      minMarketVolume24h: 100000,
      minWalletTradeCash: 2500,
      recentTradeWindowHours: 72,
      clusterWalletCount: 2,
      minWalletWinRatePct: 65,
      minProfitFactor: 1.8,
      leaderboardMinPnl: 5000,
      leaderboardMinVolume: 25000,
      maxAutoTracked: 6,
      verifiedOnly: false
    },
    conservative: {
      minArbEdgePct: 2.0,
      minArbDepthCash: 5000,
      minMarketVolume24h: 250000,
      minWalletTradeCash: 5000,
      recentTradeWindowHours: 48,
      clusterWalletCount: 3,
      minWalletWinRatePct: 72,
      minProfitFactor: 2.5,
      leaderboardMinPnl: 15000,
      leaderboardMinVolume: 75000,
      maxAutoTracked: 4,
      verifiedOnly: true
    }
  };

  const els = {
    appName: document.getElementById('appName'),
    liveState: document.getElementById('liveState'),
    lastUpdated: document.getElementById('lastUpdated'),
    kpis: document.getElementById('kpis'),
    walletTable: document.getElementById('walletTable'),
    pnlChart: document.getElementById('pnlChart'),
    pnlWindowSelect: document.getElementById('pnlWindowSelect'),
    trendingTable: document.getElementById('trendingTable'),
    marketTable: document.getElementById('marketTable'),
    arbTable: document.getElementById('arbTable'),
    tradeTable: document.getElementById('tradeTable'),
    alertTable: document.getElementById('alertTable'),
    configEditor: document.getElementById('configEditor'),
    refreshSelect: document.getElementById('refreshSelect'),
    signalStrengthSelect: document.getElementById('signalStrengthSelect'),
    minArbEdgePct: document.getElementById('minArbEdgePct'),
    minArbDepthCash: document.getElementById('minArbDepthCash'),
    minMarketVolume24h: document.getElementById('minMarketVolume24h'),
    minWalletTradeCash: document.getElementById('minWalletTradeCash'),
    recentTradeWindowHours: document.getElementById('recentTradeWindowHours'),
    clusterWalletCount: document.getElementById('clusterWalletCount'),
    minWalletWinRatePct: document.getElementById('minWalletWinRatePct'),
    minProfitFactor: document.getElementById('minProfitFactor'),
    leaderboardMinPnl: document.getElementById('leaderboardMinPnl'),
    leaderboardMinVolume: document.getElementById('leaderboardMinVolume'),
    maxAutoTracked: document.getElementById('maxAutoTracked'),
    verifiedOnly: document.getElementById('verifiedOnly'),
    showAutoInActivity: document.getElementById('showAutoInActivity')
  };

  let ws = null;
  let timer = null;
  let currentConfig = loadConfig();

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function getJSON(key, fallback) { try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); } catch { return fallback; } }
  function setJSON(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
  function getAlertHistory() { return getJSON(ALERTS_KEY, []); }
  function setAlertHistory(rows) { setJSON(ALERTS_KEY, rows.slice(0, 500)); }
  function getBaselines() { return getJSON(BASELINES_KEY, {}); }
  function setBaselines(v) { setJSON(BASELINES_KEY, v); }
  function getFollowedWallets() { return getJSON(FOLLOWED_KEY, []); }
  function setFollowedWallets(rows) { setJSON(FOLLOWED_KEY, Array.from(new Set((rows || []).map((x) => String(x).toLowerCase())))); }
  function isFollowedWallet(address) { return getFollowedWallets().includes(String(address || '').toLowerCase()); }
  function toggleFollowWallet(address) {
    const key = String(address || '').toLowerCase();
    const rows = new Set(getFollowedWallets());
    if (rows.has(key)) rows.delete(key); else rows.add(key);
    setFollowedWallets(Array.from(rows));
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return clone(window.DASHBOARD_CONFIG);
  }

  function saveConfig(cfg) {
    currentConfig = clone(cfg);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentConfig));
    document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-follow-wallet]');
    if (!btn) return;
    toggleFollowWallet(btn.getAttribute('data-follow-wallet'));
    refresh();
  });

  hydrateStaticState();
  }

  function hydrateStaticState() {
    const preset = currentConfig.signalStrength || 'balanced';
    const sf = currentConfig.signalFilters || {};
    const tr = currentConfig.autoAddTrending || {};
    const act = currentConfig.activity || {};
    els.appName.textContent = currentConfig.appName || 'Polymarket Live Dashboard v10';
    els.configEditor.value = JSON.stringify(currentConfig, null, 2);
    els.refreshSelect.value = String(currentConfig.refreshMs || 15000);
    els.signalStrengthSelect.value = preset;
    els.minArbEdgePct.value = sf.minArbEdgePct ?? PRESETS[preset].minArbEdgePct;
    els.minArbDepthCash.value = sf.minArbDepthCash ?? PRESETS[preset].minArbDepthCash;
    els.minMarketVolume24h.value = sf.minMarketVolume24h ?? PRESETS[preset].minMarketVolume24h;
    els.minWalletTradeCash.value = sf.minWalletTradeCash ?? PRESETS[preset].minWalletTradeCash;
    els.recentTradeWindowHours.value = sf.recentTradeWindowHours ?? PRESETS[preset].recentTradeWindowHours;
    els.clusterWalletCount.value = sf.clusterWalletCount ?? PRESETS[preset].clusterWalletCount;
    els.minWalletWinRatePct.value = sf.minWalletWinRatePct ?? PRESETS[preset].minWalletWinRatePct;
    els.minProfitFactor.value = sf.minProfitFactor ?? PRESETS[preset].minProfitFactor;
    els.pnlWindowSelect.value = currentConfig.charts?.pnlWindow || 'monthly';
    els.leaderboardMinPnl.value = tr.minPnl ?? PRESETS[preset].leaderboardMinPnl;
    els.leaderboardMinVolume.value = tr.minVolume ?? PRESETS[preset].leaderboardMinVolume;
    els.maxAutoTracked.value = tr.maxAutoTracked ?? PRESETS[preset].maxAutoTracked;
    els.verifiedOnly.checked = !!tr.includeVerifiedOnly;
    els.showAutoInActivity.checked = !!act.showAutoWalletsInActivity;
  }

  function cfgFromControls(applyPresetToo = false) {
    const cfg = clone(currentConfig);
    cfg.refreshMs = Number(els.refreshSelect.value || 15000);
    cfg.signalStrength = els.signalStrengthSelect.value || 'balanced';
    cfg.signalFilters = cfg.signalFilters || {};
    cfg.autoAddTrending = cfg.autoAddTrending || {};
    cfg.activity = cfg.activity || {};
    cfg.charts = cfg.charts || {};
    const preset = PRESETS[cfg.signalStrength] || PRESETS.balanced;

    if (applyPresetToo) {
      cfg.signalFilters.minArbEdgePct = preset.minArbEdgePct;
      cfg.signalFilters.minArbDepthCash = preset.minArbDepthCash;
      cfg.signalFilters.minMarketVolume24h = preset.minMarketVolume24h;
      cfg.signalFilters.minWalletTradeCash = preset.minWalletTradeCash;
      cfg.signalFilters.recentTradeWindowHours = preset.recentTradeWindowHours;
      cfg.signalFilters.clusterWalletCount = preset.clusterWalletCount;
      cfg.signalFilters.minWalletWinRatePct = preset.minWalletWinRatePct;
      cfg.signalFilters.minProfitFactor = preset.minProfitFactor;
      cfg.autoAddTrending.minPnl = preset.leaderboardMinPnl;
      cfg.autoAddTrending.minVolume = preset.leaderboardMinVolume;
      cfg.autoAddTrending.maxAutoTracked = preset.maxAutoTracked;
      cfg.autoAddTrending.includeVerifiedOnly = preset.verifiedOnly;
    } else {
      cfg.signalFilters.minArbEdgePct = Number(els.minArbEdgePct.value || preset.minArbEdgePct);
      cfg.signalFilters.minArbDepthCash = Number(els.minArbDepthCash.value || preset.minArbDepthCash);
      cfg.signalFilters.minMarketVolume24h = Number(els.minMarketVolume24h.value || preset.minMarketVolume24h);
      cfg.signalFilters.minWalletTradeCash = Number(els.minWalletTradeCash.value || preset.minWalletTradeCash);
      cfg.signalFilters.recentTradeWindowHours = Number(els.recentTradeWindowHours.value || preset.recentTradeWindowHours);
      cfg.signalFilters.clusterWalletCount = Number(els.clusterWalletCount.value || preset.clusterWalletCount);
      cfg.signalFilters.minWalletWinRatePct = Number(els.minWalletWinRatePct.value || preset.minWalletWinRatePct);
      cfg.signalFilters.minProfitFactor = Number(els.minProfitFactor.value || preset.minProfitFactor);
      cfg.autoAddTrending.minPnl = Number(els.leaderboardMinPnl.value || preset.leaderboardMinPnl);
      cfg.autoAddTrending.minVolume = Number(els.leaderboardMinVolume.value || preset.leaderboardMinVolume);
      cfg.autoAddTrending.maxAutoTracked = Number(els.maxAutoTracked.value || preset.maxAutoTracked);
      cfg.autoAddTrending.includeVerifiedOnly = !!els.verifiedOnly.checked;
    }

    cfg.activity.showAutoWalletsInActivity = !!els.showAutoInActivity.checked;
    cfg.charts.pnlWindow = els.pnlWindowSelect.value || 'monthly';
    return cfg;
  }

  function restartTimer() {
    if (timer) clearInterval(timer);
    timer = setInterval(refresh, Number(currentConfig.refreshMs || 15000));
  }

  function fmtMoney(v) {
    return Number(v || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  }
  function fmtPctFromNumber(v, digits = 0) { return `${Number(v || 0).toFixed(digits)}%`; }
  function fmtNum(v, d = 3) { return Number(v || 0).toFixed(d); }
  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function sevClass(sev) { return sev === 'High' ? 'pill-high' : sev === 'Medium' ? 'pill-medium' : 'pill-low'; }
  function boolPill(on, yes='Yes', no='No') { return `<span class="pill ${on ? 'pill-high' : 'pill-low'}">${on ? yes : no}</span>`; }

  function formatCentralTimeWithAgo(ts) {
    if (!ts) return '—';
    const date = new Date(ts);
    if (Number.isNaN(date.getTime())) return escapeHtml(String(ts));
    const now = new Date();
    const diffMs = Math.max(0, now - date);
    const minutes = Math.floor(diffMs / 60000);
    const hours = Math.floor(diffMs / 3600000);
    let ago = '';
    if (minutes < 60) ago = `${minutes}m ago`;
    else if (hours < 24) ago = `${hours}h ago`;
    else ago = `${Math.floor(hours / 24)}d ago`;
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: currentConfig.timezone || 'America/Chicago',
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true
    }).format(date);
    return `${ago} • ${formatted} ${currentConfig.timezoneLabel || 'CT'}`;
  }

  async function fetchSnapshot() {
    const params = new URLSearchParams({ config: JSON.stringify(currentConfig) });
    const res = await fetch(`/api/snapshot?${params.toString()}`, { cache: 'no-store' });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Snapshot failed: ${res.status}${body ? ` · ${body}` : ''}`);
    }
    return res.json();
  }

  function deriveMarketAlerts(snapshot) {
    const baselines = getBaselines();
    const alerts = [];
    (snapshot.markets || []).forEach((m) => {
      const key = m.slug || m.conditionId || m.label;
      const threshold = Number(m.relativeMoveThreshold || 0.04);
      const base = Number(baselines[key] ?? m.price ?? 0);
      const price = Number(m.price || 0);
      const rel = base ? ((price - base) / base) : 0;
      if (!(key in baselines)) baselines[key] = price;
      if (Math.abs(rel) >= threshold) {
        alerts.push({
          timestamp: new Date().toISOString(),
          type: 'market_threshold',
          subject: m.label,
          severity: Math.abs(rel) >= threshold * 2 ? 'High' : 'Medium',
          message: `Moved ${(rel * 100).toFixed(1)}% vs local baseline`
        });
        baselines[key] = price;
      }
      m.baseline = base;
      m.relativeMove = rel;
    });
    setBaselines(baselines);
    return alerts;
  }

  function mergeAlerts(serverAlerts, localAlerts) {
    const rows = [...serverAlerts, ...localAlerts].filter(Boolean);
    const seen = new Set();
    return rows.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || ''))).filter((row) => {
      const key = `${row.type}|${row.subject}|${row.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 200);
  }

  function formatProfitFactor(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    if (n >= 999) return '∞';
    return `1:${n.toFixed(2).replace(/\.00$/, '')}`;
  }

  function formatSharpe(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    return n.toFixed(2);
  }


  function scoreBreakdown(wallet) {
    const win = Math.min(20, Number(wallet.estimatedWinRate || 0) / 5);
    const pf = Math.min(20, Number.isFinite(Number(wallet.profitFactor)) ? Number(wallet.profitFactor || 0) * 5 : 6);
    const realized = Math.min(20, Math.max(0, Number(wallet.realizedPnl || wallet.totalCashPnl || 0) / 2000));
    const unrealized = Math.min(10, Math.max(0, Number(wallet.unrealizedPnl || 0) / 1500));
    const size = Math.min(15, Number(wallet.currentValue || wallet.notionalExposure || 0) / 7000);
    const recency = Math.min(10, Number(wallet.recentTradeCount || 0) * 1.2);
    const sharpe = Math.min(15, Math.max(0, Number(wallet.sharpeLike || 0) * 6));
    return { win, pf, realized, unrealized, size, recency, sharpe, total: win + pf + realized + unrealized + size + recency + sharpe };
  }

  function signalStrength(wallet) {
    const score = Math.max(0, Math.min(100, Number(wallet.weightedScore || wallet.qualityScore || 0)));
    if (score >= 85) return { label: 'Elite', pct: score };
    if (score >= 70) return { label: 'Strong', pct: score };
    if (score >= 55) return { label: 'Watch', pct: score };
    return { label: 'Weak', pct: score };
  }

  function meterHtml(pct, label) {
    const safe = Math.max(0, Math.min(100, Number(pct || 0)));
    return `<div class="meter" aria-label="${escapeHtml(label)}"><span style="width:${safe}%"></span></div><div class="meter-label">${escapeHtml(label)} · ${safe.toFixed(0)}/100</div>`;
  }

  function maxDrawdown(points) {
    let peak = -Infinity;
    let dd = 0;
    for (const p of (points || [])) {
      const v = Number(p.value || 0);
      if (v > peak) peak = v;
      dd = Math.min(dd, v - peak);
    }
    return dd;
  }

  function deriveFollowedWalletAlerts(snapshot) {
    const followed = new Set(getFollowedWallets());
    if (!followed.size) return [];
    const rows = [];
    for (const tr of (snapshot.tradeTape || [])) {
      const addr = String(tr.walletAddress || '').toLowerCase();
      if (!followed.has(addr)) continue;
      rows.push({
        timestamp: tr.when || new Date().toISOString(),
        type: 'followed_wallet_trade',
        subject: tr.walletLabel || addr,
        severity: Number(tr.size || 0) >= Number(currentConfig.signalFilters?.minWalletTradeCash || 0) * 2 ? 'High' : 'Medium',
        message: `${tr.walletLabel || addr} ${String(tr.side || '').toUpperCase()} ${tr.outcome || ''} in ${tr.title || 'market'} for ${fmtMoney(tr.size || 0)}`
      });
    }
    return rows;
  }

  function renderPnlChart(rows) {
    const windowKey = currentConfig.charts?.pnlWindow || 'weekly';
    const items = [...(rows || [])]
      .map((w) => ({
        ...w,
        chartPnl: Number(w.recentPnl?.[windowKey] ?? w.totalCashPnl ?? 0),
        score: Number(w.weightedScore ?? w.qualityScore ?? 0)
      }))
      .sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
      .slice(0, 5);

    if (!items.length) {
      els.pnlChart.innerHTML = '<div class="chart-empty">No wallet P&amp;L data yet.</div>';
      return;
    }

    const seriesByWallet = items.map((w) => {
      const pts = Array.isArray(w.curves?.[windowKey]) ? w.curves[windowKey] : [];
      return {
        label: w.label,
        address: w.address,
        weightedScore: Number(w.weightedScore ?? w.qualityScore ?? 0),
        estimatedWinRate: Number(w.estimatedWinRate || 0),
        profitFactor: w.profitFactor,
        total: Number(w.recentPnl?.[windowKey] ?? 0),
        sharpeLike: Number(w.sharpeLike || 0),
        points: pts
      };
    });

    const pointCount = Math.max(...seriesByWallet.map((s) => s.points.length), 0);
    if (!pointCount) {
      els.pnlChart.innerHTML = '<div class="chart-empty">No curve data yet for the selected window.</div>';
      return;
    }

    const allVals = seriesByWallet.flatMap((s) => s.points.map((p) => Number(p.value || 0)));
    const maxAbs = Math.max(1, ...allVals.map((v) => Math.abs(v)));
    const width = 920;
    const height = 280;
    const pad = { t: 16, r: 16, b: 28, l: 16 };
    const innerW = width - pad.l - pad.r;
    const innerH = height - pad.t - pad.b;
    const palette = ['#61d9a8', '#4ea1ff', '#ffb86b', '#d49fff', '#ff7f90'];

    function linePath(points) {
      if (!points.length) return '';
      return points.map((p, idx) => {
        const x = pad.l + (pointCount <= 1 ? 0 : (idx / (pointCount - 1)) * innerW);
        const y = pad.t + innerH * (1 - ((Number(p.value || 0) + maxAbs) / (2 * maxAbs)));
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      }).join(' ');
    }

    const gridVals = [-maxAbs, -maxAbs/2, 0, maxAbs/2, maxAbs];
    const grid = gridVals.map((v) => {
      const y = pad.t + innerH * (1 - ((v + maxAbs) / (2 * maxAbs)));
      return `<line x1="${pad.l}" y1="${y.toFixed(1)}" x2="${width-pad.r}" y2="${y.toFixed(1)}" class="grid-line"></line>`;
    }).join('');

    const paths = seriesByWallet.map((s, idx) => `<path d="${linePath(s.points)}" fill="none" stroke="${palette[idx % palette.length]}" stroke-width="3" stroke-linecap="round"></path>`).join('');
    const endDots = seriesByWallet.map((s, idx) => {
      if (!s.points.length) return '';
      const last = s.points[s.points.length - 1];
      const x = pad.l + (pointCount <= 1 ? 0 : ((s.points.length - 1) / (pointCount - 1)) * innerW);
      const y = pad.t + innerH * (1 - ((Number(last.value || 0) + maxAbs) / (2 * maxAbs)));
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${palette[idx % palette.length]}"></circle>`;
    }).join('');

    const xLabel = windowKey === 'daily' ? '24h cumulative' : (windowKey === 'weekly' ? '7d cumulative' : (windowKey === 'monthly' ? '30d cumulative' : 'all-time cumulative'));
    const legend = seriesByWallet.map((s, idx) => { const dd = maxDrawdown(s.points); return `<div class="curve-legend-item">
      <span class="curve-dot" style="background:${palette[idx % palette.length]}"></span>
      <span class="curve-name">${escapeHtml(s.label)}</span>
      <span class="curve-meta">score ${Number(s.weightedScore || 0).toFixed(0)} · win ${fmtPctFromNumber(s.estimatedWinRate || 0, 0)} · PF ${escapeHtml(formatProfitFactor(s.profitFactor))} · Sharpe ${escapeHtml(formatSharpe(s.sharpeLike))} · max DD <span class="${dd < 0 ? 'neg-soft' : 'pos-soft'}">${fmtMoney(dd)}</span></span>
      <span class="curve-value ${s.total >= 0 ? 'pos' : 'neg'}">${fmtMoney(s.total)}</span>
    </div>`; }).join('');

    const followedCount = getFollowedWallets().length;
    const avgDrawdown = seriesByWallet.length ? seriesByWallet.reduce((s, row) => s + Math.abs(maxDrawdown(row.points)), 0) / seriesByWallet.length : 0;

    els.pnlChart.innerHTML = `<div class="curve-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="curve-svg" role="img" aria-label="Wallet cumulative P&L chart">
        ${grid}
        <line x1="${pad.l}" y1="${pad.t + innerH/2}" x2="${width-pad.r}" y2="${pad.t + innerH/2}" class="zero-line"></line>
        ${paths}
        ${endDots}
      </svg>
      <div class="curve-axis-label">${escapeHtml(xLabel)} · cumulative estimated mark-to-market P&amp;L</div>
      <div class="curve-legend">${legend}</div>
      <div class="legend-note-grid">
        <div class="legend-stat"><div class="k">Followed wallets</div><div class="v">${followedCount}</div></div>
        <div class="legend-stat"><div class="k">Avg max drawdown</div><div class="v">${fmtMoney(-avgDrawdown)}</div></div>
        <div class="legend-stat"><div class="k">Window</div><div class="v">${escapeHtml(xLabel)}</div></div>
      </div>
      <div class="legend-note">Wallets are ranked with weighted scoring, then plotted as cumulative P&amp;L curves. A wallet can qualify by clearing the win-rate floor OR the profit-factor floor.</div>
    </div>`;
  }


  function render(snapshot) {
    const localDerivedAlerts = deriveMarketAlerts(snapshot);
    const followAlerts = deriveFollowedWalletAlerts(snapshot);
    const history = getAlertHistory();
    const mergedAlerts = mergeAlerts(snapshot.alerts || [], [...localDerivedAlerts, ...followAlerts, ...history]);
    setAlertHistory(mergedAlerts);

    const walletRows = snapshot.wallets || [];
    const trendingRows = snapshot.trendingWallets || [];
    const marketRows = snapshot.markets || [];
    const arbRows = snapshot.arbitrage || [];
    const tradeRows = snapshot.tradeTape || [];
    const totalPnl = walletRows.reduce((s, w) => s + Number(w.totalCashPnl || 0), 0);
    const openPositions = walletRows.reduce((s, w) => s + Number(w.openPositions || 0), 0);
    const strongestArb = arbRows.reduce((m, a) => Math.max(m, Number(a.grossEdgePct || 0)), 0);
    const actionableAlerts = mergedAlerts.filter((a) => ['High', 'Medium'].includes(a.severity || 'Low')).length;
    const avgWinRate = walletRows.length ? walletRows.reduce((s, w) => s + Number(w.estimatedWinRate || 0), 0) / walletRows.length : 0;
    const profitFactorRows = walletRows.filter((w) => Number.isFinite(Number(w.profitFactor)));
    const avgProfitFactor = profitFactorRows.length ? profitFactorRows.reduce((s, w) => s + Number(w.profitFactor || 0), 0) / profitFactorRows.length : 0;
    const realizedTotal = walletRows.reduce((s, w) => s + Number(w.realizedPnl || 0), 0);
    const unrealizedTotal = walletRows.reduce((s, w) => s + Number(w.unrealizedPnl || 0), 0);
    const avgSharpe = walletRows.length ? walletRows.reduce((s, w) => s + Number(w.sharpeLike || 0), 0) / walletRows.length : 0;

    const kpiRows = [
      ['Tracked wallets', walletRows.length],
      ['Open positions', openPositions],
      ['Realized PnL', fmtMoney(realizedTotal)],
      ['Unrealized PnL', fmtMoney(unrealizedTotal)],
      ['Watchlist markets', marketRows.length],
      ['Best gross arb', `${strongestArb.toFixed(2)}%`],
      ['Avg. win rate', fmtPctFromNumber(avgWinRate, 0)],
      ['Avg. Sharpe', formatSharpe(avgSharpe)]
    ];
    els.kpis.innerHTML = kpiRows.map(([label, val]) => `<div class="card kpi"><div class="label">${label}</div><div class="value">${val}</div></div>`).join('');

    els.walletTable.innerHTML = `<thead><tr><th>Wallet</th><th>Source</th><th>Priority</th><th class="num">Win rate</th><th class="num">Profit factor</th><th class="num">Sharpe</th><th class="num">Open value</th><th class="num">Realized</th><th class="num">Unrealized</th><th class="num">Notional</th><th>Score breakdown</th><th>Copy signal</th><th>Follow</th></tr></thead><tbody>${walletRows.map((w) => { const sb = scoreBreakdown(w); const sig = signalStrength(w); const followed = isFollowedWallet(w.address); return `<tr><td>${escapeHtml(w.label)}</td><td>${escapeHtml(w.source || 'manual')}</td><td>${escapeHtml(w.priority || 'Watch')}</td><td class="num">${fmtPctFromNumber(w.estimatedWinRate || 0, 0)}</td><td class="num">${escapeHtml(formatProfitFactor(w.profitFactor))}</td><td class="num">${escapeHtml(formatSharpe(w.sharpeLike))}</td><td class="num">${fmtMoney(w.currentValue)}</td><td class="num ${Number(w.realizedPnl || 0) >= 0 ? 'pos' : 'neg'}">${fmtMoney(w.realizedPnl)}</td><td class="num ${Number(w.unrealizedPnl || 0) >= 0 ? 'pos' : 'neg'}">${fmtMoney(w.unrealizedPnl)}</td><td class="num">${fmtMoney(w.notionalExposure)}</td><td><div class="score-stack"><div class="score-mini">win ${sb.win.toFixed(0)} · PF ${sb.pf.toFixed(0)} · real ${sb.realized.toFixed(0)} · unrl ${sb.unrealized.toFixed(0)} · sharpe ${sb.sharpe.toFixed(0)}</div><div class="score-mini">size ${sb.size.toFixed(0)} · recency ${sb.recency.toFixed(0)} · weighted ${Number(w.weightedScore || 0).toFixed(0)} · quality ${Number(w.qualityScore || 0).toFixed(0)}</div></div></td><td>${meterHtml(sig.pct, sig.label)}</td><td><button class="follow-btn ${followed ? 'active' : ''}" data-follow-wallet="${escapeHtml(w.address)}">${followed ? 'Following' : 'Follow'}</button></td></tr>`; }).join('')}</tbody>`;

    renderPnlChart(walletRows);

    els.trendingTable.innerHTML = `<thead><tr><th>Wallet</th><th class="num">Rank</th><th class="num">PnL</th><th class="num">Volume</th><th class="num">Win rate</th><th class="num">Profit factor</th><th class="num">Weighted</th><th class="num">Sharpe</th><th>Why it ranked</th><th>Follow</th></tr></thead><tbody>${trendingRows.map((w) => { const followed = isFollowedWallet(w.address); const reason = []; if (Number(w.weightedScore||0) >= 70) reason.push('strong weighted score'); if (Number(w.estimatedWinRate||0) >= Number(currentConfig.signalFilters?.minWalletWinRatePct||0)) reason.push('clears win floor'); if (Number(w.profitFactor||0) >= Number(currentConfig.signalFilters?.minProfitFactor||0)) reason.push('clears PF floor'); if (w.verifiedBadge) reason.push('verified'); return `<tr><td>${escapeHtml(w.label)}</td><td class="num">${escapeHtml(w.rank || '')}</td><td class="num ${Number(w.pnl || 0) >= 0 ? 'pos' : 'neg'}">${fmtMoney(w.pnl)}</td><td class="num">${fmtMoney(w.vol)}</td><td class="num">${w.winRateKnown ? fmtPctFromNumber(w.estimatedWinRate || 0, 0) : '—'}</td><td class="num">${escapeHtml(formatProfitFactor(w.profitFactor))}</td><td class="num">${Number((w.weightedScore ?? w.score ?? 0)).toFixed(1)}</td><td class="num">${escapeHtml(formatSharpe(w.sharpeLike))}</td><td>${escapeHtml(reason.join(' · ') || 'scored for consistency and recency')}</td><td><button class="follow-btn ${followed ? 'active' : ''}" data-follow-wallet="${escapeHtml(w.address)}">${followed ? 'Following' : 'Follow'}</button></td></tr>`; }).join('')}</tbody>`;

    els.marketTable.innerHTML = `<thead><tr><th>Market</th><th class="num">Price</th><th class="num">Baseline</th><th class="num">Move</th><th class="num">YES ask</th><th class="num">NO ask</th><th class="num">Cross sum</th><th class="num">24h vol</th><th>Signal</th></tr></thead><tbody>${marketRows.map((m) => {
      const quality = m.arb?.quality || 'None';
      const qClass = quality === 'Actionable' ? 'pill-high' : quality === 'Watch' ? 'pill-medium' : 'pill-low';
      return `<tr><td>${escapeHtml(m.label)}</td><td class="num">${fmtNum(m.price)}</td><td class="num">${fmtNum(m.baseline)}</td><td class="num ${Number(m.relativeMove || 0) >= 0 ? 'pos' : 'neg'}">${(Number(m.relativeMove || 0) * 100).toFixed(1)}%</td><td class="num">${m.arb ? fmtNum(m.arb.yesBestAsk) : '—'}</td><td class="num">${m.arb ? fmtNum(m.arb.noBestAsk) : '—'}</td><td class="num ${m.arb && Number(m.arb.syntheticAskCost) < 1 ? 'pos' : 'warn'}">${m.arb ? fmtNum(m.arb.syntheticAskCost) : '—'}</td><td class="num">${fmtMoney(m.volume24h)}</td><td><span class="pill ${qClass}">${escapeHtml(quality)}</span></td></tr>`;
    }).join('')}</tbody>`;

    els.arbTable.innerHTML = `<thead><tr><th>Market</th><th class="num">Gross edge</th><th class="num">Buy both</th><th class="num">Bid sum</th><th class="num">Depth</th><th>Quality</th></tr></thead><tbody>${arbRows.map((a) => `<tr><td>${escapeHtml(a.label)}</td><td class="num ${Number(a.grossEdgePct || 0) > 0 ? 'pos' : 'neg'}">${Number(a.grossEdgePct || 0).toFixed(2)}%</td><td class="num">${fmtNum(a.syntheticAskCost)}</td><td class="num">${fmtNum(a.syntheticBidRevenue)}</td><td class="num">${fmtMoney(a.minAskDepthCash)}</td><td><span class="pill ${a.quality === 'Actionable' ? 'pill-high' : a.quality === 'Watch' ? 'pill-medium' : 'pill-low'}">${escapeHtml(a.quality || 'None')}</span></td></tr>`).join('')}</tbody>`;

    els.tradeTable.innerHTML = `<thead><tr><th>Time</th><th>Wallet</th><th>Market</th><th>Side</th><th class="num">Price</th><th class="num">Size</th><th class="num">Now</th><th class="num">Est. edge</th></tr></thead><tbody>${tradeRows.map((t) => `<tr><td class="mono small">${escapeHtml(formatCentralTimeWithAgo(t.when || ''))}</td><td>${escapeHtml(t.walletLabel)}</td><td>${escapeHtml(t.title)}</td><td>${escapeHtml(`${t.side || ''} ${t.outcome || ''}`)}</td><td class="num">${fmtNum(t.price)}</td><td class="num">${fmtMoney(t.size)}</td><td class="num">${fmtNum(t.currentPrice)}</td><td class="num ${Number(t.markToMarket || 0) >= 0 ? 'pos' : 'neg'}">${fmtMoney(t.markToMarket)}</td></tr>`).join('')}</tbody>`;

    els.alertTable.innerHTML = `<thead><tr><th>Timestamp</th><th>Type</th><th>Subject</th><th>Severity</th><th>Message</th></tr></thead><tbody>${mergedAlerts.map((a) => `<tr><td class="mono small">${escapeHtml(formatCentralTimeWithAgo(a.timestamp || ''))}</td><td>${escapeHtml(a.type || '')}</td><td>${escapeHtml(a.subject || '')}</td><td><span class="pill ${sevClass(a.severity || 'Low')}">${escapeHtml(a.severity || 'Low')}</span></td><td>${escapeHtml(a.message || '')}</td></tr>`).join('')}</tbody>`;

    els.lastUpdated.textContent = formatCentralTimeWithAgo(snapshot.timestamp || new Date().toISOString());
    const wsState = ws && ws.readyState === WebSocket.OPEN ? '<span class="status-dot dot-live"></span>live websocket + polling' : '<span class="status-dot dot-poll"></span>polling';
    const activityMode = currentConfig.activity?.showAutoWalletsInActivity ? 'manual + auto activity' : 'manual-only activity';
    const pfMode = formatProfitFactor(currentConfig.signalFilters?.minProfitFactor || 0);
    const followedCount = getFollowedWallets().length;
    els.liveState.innerHTML = `${wsState} · alerts ${mergedAlerts.length} · preset ${escapeHtml(currentConfig.signalStrength || 'balanced')} · ${escapeHtml(activityMode)} · PF floor / OR filter ${escapeHtml(pfMode)} · Sharpe-aware scoring · followed ${followedCount}`;
    els.configEditor.value = JSON.stringify(currentConfig, null, 2);

    if (currentConfig.autoStreamIfPossible && !ws) connectWs(snapshot);
  }

  function topAlertsForPush(history) {
    const sevRank = { High: 3, Medium: 2, Low: 1 };
    return [...history]
      .sort((a, b) => (sevRank[b.severity || 'Low'] - sevRank[a.severity || 'Low']) || (b.timestamp || '').localeCompare(a.timestamp || ''))
      .slice(0, 5)
      .map((a) => `[${a.severity || 'Low'}] ${a.subject}: ${a.message}`)
      .join('\n');
  }

  async function refresh() {
    try {
      const snap = await fetchSnapshot();
      render(snap);
    } catch (err) {
      console.error(err);
      els.liveState.innerHTML = '<span class="status-dot dot-poll"></span>polling error';
      els.lastUpdated.textContent = err.message || 'fetch failed';
    }
  }

  function buildAssetIds(snapshot) {
    const fromConfig = (currentConfig.markets || []).flatMap((m) => m.assetIds || []).filter(Boolean);
    const fromSnapshot = (snapshot?.markets || []).flatMap((m) => [m.yesAssetId, m.noAssetId]).filter(Boolean);
    return Array.from(new Set([...fromConfig, ...fromSnapshot]));
  }

  function connectWs(snapshot) {
    const assetIds = buildAssetIds(snapshot);
    if (!assetIds.length) { alert('No asset IDs found yet. Add them in config.js or let the snapshot load first.'); return; }
    if (ws) ws.close();
    ws = new WebSocket('wss://ws-subscriptions-clob.polymarket.com/ws/market');
    ws.onopen = () => {
      ws.send(JSON.stringify({ assets_ids: assetIds, type: 'market', custom_feature_enabled: true }));
      ws._ping = setInterval(() => { try { ws.send('PING'); } catch {} }, 10000);
      els.liveState.innerHTML = '<span class="status-dot dot-live"></span>live websocket + polling';
    };
    ws.onmessage = async (ev) => {
      try {
        if (String(ev.data || '') === 'PONG') return;
        await refresh();
      } catch (e) { console.error(e); }
    };
    ws.onclose = () => {
      if (ws && ws._ping) clearInterval(ws._ping);
      ws = null;
      els.liveState.innerHTML = '<span class="status-dot dot-poll"></span>polling';
    };
  }

  document.getElementById('refreshBtn').addEventListener('click', refresh);
  document.getElementById('toggleWsBtn').addEventListener('click', async () => {
    const snapshot = await fetchSnapshot().catch(() => null);
    connectWs(snapshot);
  });
  document.getElementById('applyPresetBtn').addEventListener('click', () => {
    const cfg = cfgFromControls(true);
    saveConfig(cfg);
    restartTimer();
    refresh();
  });
  document.getElementById('saveControlsBtn').addEventListener('click', () => {
    const cfg = cfgFromControls(false);
    saveConfig(cfg);
    restartTimer();
    refresh();
  });
  document.getElementById('pnlWindowSelect').addEventListener('change', () => {
    const cfg = cfgFromControls(false);
    saveConfig(cfg);
    refresh();
  });
  document.getElementById('saveConfigBtn').addEventListener('click', () => {
    try {
      const cfg = JSON.parse(els.configEditor.value);
      saveConfig(cfg);
      restartTimer();
      refresh();
      alert('Saved local config override in this browser.');
    } catch (e) { alert(`Invalid JSON: ${e.message}`); }
  });
  document.getElementById('resetConfigBtn').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    currentConfig = clone(window.DASHBOARD_CONFIG);
    document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-follow-wallet]');
    if (!btn) return;
    toggleFollowWallet(btn.getAttribute('data-follow-wallet'));
    refresh();
  });

  hydrateStaticState();
    restartTimer();
    refresh();
  });
  document.getElementById('clearHistoryBtn').addEventListener('click', () => {
    localStorage.removeItem(ALERTS_KEY);
    localStorage.removeItem(BASELINES_KEY);
    refresh();
  });
  document.getElementById('notifyBtn').addEventListener('click', async () => {
    try {
      const message = topAlertsForPush(getAlertHistory()) || 'No alerts available yet.';
      const res = await fetch('/api/notify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message })
      });
      const data = await res.json();
      alert(data.ok ? 'Push sent.' : (data.error || 'Notification failed'));
    } catch (e) { alert(`Notification error: ${e.message}`); }
  });

  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-follow-wallet]');
    if (!btn) return;
    toggleFollowWallet(btn.getAttribute('data-follow-wallet'));
    refresh();
  });

  hydrateStaticState();
  refresh();
  restartTimer();
})();
