const DATA_API = 'https://data-api.polymarket.com';
const GAMMA_API = 'https://gamma-api.polymarket.com';
const CLOB_API = 'https://clob.polymarket.com';

function qs(obj) {
  const usp = new URLSearchParams();
  Object.entries(obj || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') usp.set(k, String(v));
  });
  return usp.toString();
}

async function getJson(url) {
  const res = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'polymarket-live-dashboard-v10'
    }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return await res.json();
}

function uniqBy(arr, keyFn) {
  const seen = new Set();
  return arr.filter((item) => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeTs(ts) {
  if (!ts) return '';
  if (typeof ts === 'string' && /\d{4}-\d{2}-\d{2}T/.test(ts)) return ts;
  const n = Number(ts);
  if (!Number.isFinite(n)) return '';
  const ms = n > 1e12 ? n : n * 1000;
  return new Date(ms).toISOString();
}

function bestAsk(book) { return Number(book?.asks?.[0]?.price || 0); }
function bestBid(book) { return Number(book?.bids?.[0]?.price || 0); }
function askDepthCash(book) {
  const px = Number(book?.asks?.[0]?.price || 0);
  const size = Number(book?.asks?.[0]?.size || 0);
  return px * size;
}

function normalizeWinRate(raw) {
  const val = Number(raw);
  if (!Number.isFinite(val)) return null;
  if (val <= 1) return val * 100;
  return val;
}


function aggregateWallet(wallet, positions, recentTrades, meta = {}) {
  const currentValue = positions.reduce((s, p) => s + Number(p.currentValue || p.value || 0), 0);
  const realizedPnl = positions.reduce((s, p) => s + Number(p.cashPnl ?? p.realizedPnl ?? 0), 0);
  const costBasis = positions.reduce((s, p) => s + Number(p.initialValue ?? p.costBasis ?? p.amountSpent ?? p.boughtValue ?? 0), 0);
  const impliedUnrealized = costBasis > 0 ? (currentValue - costBasis) : 0;
  const unrealizedPnl = positions.reduce((s, p) => s + Number(p.unrealizedPnl ?? p.unrealized_profit ?? 0), 0) || impliedUnrealized;
  const totalCashPnl = realizedPnl + unrealizedPnl;
  const pct = positions.map((p) => Number(p.percentPnl || p.pnlPercent || 0)).filter((v) => Number.isFinite(v));
  const avgPct = pct.length ? pct.reduce((a, b) => a + b, 0) / pct.length : 0;
  const grossWins = positions.reduce((s, p) => s + Math.max(0, Number(p.cashPnl ?? p.realizedPnl ?? 0)), 0);
  const grossLosses = positions.reduce((s, p) => s + Math.abs(Math.min(0, Number(p.cashPnl ?? p.realizedPnl ?? 0))), 0);
  const profitFactor = grossWins > 0 && grossLosses === 0 ? 999 : (grossLosses > 0 ? grossWins / grossLosses : null);
  const notionalExposure = positions.reduce((s, p) => s + Number(p.currentValue || p.size || p.notional || p.amount || 0), 0);

  const knownWin = normalizeWinRate(meta.estimatedWinRate ?? meta.winRate ?? meta.winrate ?? meta.correctRate ?? meta.correctPct);
  let estimatedWinRate = knownWin;
  let winRateKnown = Number.isFinite(knownWin);
  if (!winRateKnown && positions.length) {
    const positive = positions.filter((p) => Number((p.cashPnl ?? p.realizedPnl ?? 0)) > 0).length;
    estimatedWinRate = (positive / positions.length) * 100;
    winRateKnown = positions.length >= 3;
  }
  if (!winRateKnown && recentTrades.length >= 5) estimatedWinRate = 50;

  const recentTradeCount = recentTrades.length;
  const avgTradeSize = recentTrades.length ? recentTrades.reduce((s, t) => s + Number(t.size || 0), 0) / recentTrades.length : 0;
  const recencyHours = recentTrades.length ? Math.max(1, (Date.now() - new Date(normalizeTs(recentTrades[0]?.timestamp || recentTrades[0]?.createdAt || recentTrades[0]?.time) || Date.now()).getTime()) / 3600000) : 999;
  const recencyScore = recentTradeCount ? Math.max(0, 20 - Math.min(20, recencyHours / 3)) : 0;

  const qualityScore = Math.max(0,
    Math.min(25, realizedPnl / 1500) +
    Math.min(15, Math.max(0, unrealizedPnl) / 1500) +
    Math.min(15, Math.max(0, avgPct) * 1.5) +
    Math.min(12, positions.length * 1.5) +
    Math.min(18, (estimatedWinRate || 0) / 4.5) +
    Math.min(10, recentTradeCount) +
    (wallet.source === 'trending' ? 4 : 8)
  );

  const weightedScore = Math.max(0,
    Math.min(22, realizedPnl / 2000) +
    Math.min(14, Math.max(0, unrealizedPnl) / 1800) +
    Math.min(16, currentValue / 5000) +
    Math.min(16, (estimatedWinRate || 50) / 4) +
    Math.min(14, Number.isFinite(Number(profitFactor)) ? Number(profitFactor || 0) * 3 : 6) +
    Math.min(8, avgTradeSize / 2000) +
    recencyScore
  );

  return {
    label: wallet.label,
    address: wallet.address,
    source: wallet.source || 'manual',
    priority: wallet.priority || 'Watch',
    openPositions: positions.length,
    positions,
    currentValue,
    notionalExposure,
    realizedPnl,
    unrealizedPnl,
    totalCashPnl,
    avgPercentPnl: avgPct,
    estimatedWinRate: estimatedWinRate || 0,
    winRateKnown,
    profitFactor,
    qualityScore,
    weightedScore,
    recentTradeCount,
    avgTradeSize
  };
}


function severityFromEdge(edgePct) {
  if (edgePct >= 3) return 'High';
  if (edgePct >= 1) return 'Medium';
  return 'Low';
}


async function getTrendingWallets(cfg) {
  const tr = cfg.autoAddTrending || {};
  if (!tr.enabled) return [];
  const rows = await getJson(`${DATA_API}/v1/leaderboard?${qs({
    category: tr.category || 'OVERALL',
    timePeriod: tr.timePeriod || 'DAY',
    orderBy: tr.orderBy || 'PNL',
    limit: tr.limit || 12
  })}`).catch(() => []);

  return (Array.isArray(rows) ? rows : [])
    .map((r) => {
      const pnl = Number(r.pnl || 0);
      const vol = Number(r.vol || 0);
      const efficiency = vol > 0 ? pnl / vol : 0;
      const estimatedWinRate = normalizeWinRate(r.winRate ?? r.winrate ?? r.correctRate ?? r.correctPct);
      const profitFactor = Number.isFinite(Number(r.profitFactor)) ? Number(r.profitFactor) : null;
      const recencyBonus = Math.max(0, 16 - Number(r.rank || 16));
      const weightedScore = (
        Math.min(24, pnl / 2000) +
        Math.min(16, vol / 20000) +
        Math.min(18, (estimatedWinRate || 50) / 4) +
        Math.min(14, Number.isFinite(profitFactor) ? profitFactor * 3 : 5) +
        Math.min(8, efficiency * 500) +
        recencyBonus +
        (r.verifiedBadge ? 5 : 0)
      );
      const score = (pnl / 1000) + (efficiency * 250) + ((estimatedWinRate || 50) / 10) + (r.verifiedBadge ? 6 : 0) + recencyBonus;
      const sharpeLike = ((estimatedWinRate || 50) / 50) * Math.max(0.5, Number.isFinite(profitFactor) ? Math.min(4, profitFactor) : 1.0) * Math.max(0.5, Math.min(2.5, efficiency * 200 + 0.8));
      return {
        label: r.userName || r.xUsername || r.proxyWallet,
        address: r.proxyWallet,
        rank: r.rank,
        pnl,
        vol,
        efficiency,
        score,
        weightedScore,
        sharpeLike,
        profitFactor,
        estimatedWinRate: estimatedWinRate || 0,
        winRateKnown: Number.isFinite(estimatedWinRate),
        verifiedBadge: !!r.verifiedBadge,
        source: 'trending',
        priority: 'Candidate'
      };
    })
    .filter((r) => Number(r.pnl || 0) >= Number(tr.minPnl || 0))
    .filter((r) => Number(r.vol || 0) >= Number(tr.minVolume || 0))
    .filter((r) => !tr.includeVerifiedOnly || !!r.verifiedBadge)
    .sort((a, b) => Number(b.weightedScore || 0) - Number(a.weightedScore || 0));
}


function detectClusterAlerts(wallets, tradesByWallet, opts) {
  const grouped = new Map();
  const nowMs = Date.now();
  const recentCutoffMs = nowMs - (opts.recentTradeWindowHours * 3600 * 1000);

  for (const wallet of wallets) {
    for (const tr of (tradesByWallet[wallet.address] || [])) {
      const cash = Number(tr.size || 0);
      if (cash < opts.minTradeCash) continue;
      const whenIso = normalizeTs(tr.timestamp || tr.createdAt || tr.time);
      const whenMs = whenIso ? new Date(whenIso).getTime() : 0;
      if (!whenMs || whenMs < recentCutoffMs) continue;
      const key = tr.conditionId || tr.slug || tr.title;
      if (!key) continue;

      if (!grouped.has(key)) grouped.set(key, new Map());
      const walletMap = grouped.get(key);
      const existing = walletMap.get(wallet.address);
      if (!existing || new Date(whenIso).getTime() < new Date(existing.whenIso).getTime()) {
        walletMap.set(wallet.address, {
          label: wallet.label,
          whenIso,
          title: tr.title || key
        });
      }
    }
  }

  const alerts = [];
  for (const [key, walletMap] of grouped.entries()) {
    const entries = Array.from(walletMap.values()).sort((a, b) => new Date(a.whenIso).getTime() - new Date(b.whenIso).getTime());
    if (entries.length < opts.clusterWalletCount) continue;
    const first = new Date(entries[0].whenIso).getTime();
    const last = new Date(entries[entries.length - 1].whenIso).getTime();
    if ((last - first) <= opts.clusterWindowMinutes * 60 * 1000) {
      const labels = entries.map((e) => e.label);
      const preview = labels.slice(0, 2).join(', ');
      const tail = labels.length > 2 ? ` + ${labels.length - 2} more` : '';
      alerts.push({
        timestamp: new Date().toISOString(),
        type: 'cluster_trade',
        subject: entries[0].title || key,
        severity: entries.length >= opts.clusterWalletCount + 1 ? 'High' : 'Medium',
        message: `${labels.length} unique wallets entered within ${opts.clusterWindowMinutes}m (${preview}${tail})`
      });
    }
  }

  return alerts;
}


function walletPassesFilters(wallet, minWalletWinRatePct, minProfitFactor) {
  const winKnown = !!wallet.winRateKnown;
  const winPass = winKnown ? Number(wallet.estimatedWinRate || 0) >= minWalletWinRatePct : false;
  const pfKnown = Number.isFinite(Number(wallet.profitFactor));
  const pfPass = pfKnown ? Number(wallet.profitFactor || 0) >= minProfitFactor : false;
  if (!winKnown && !pfKnown) return true;
  return winPass || pfPass;
}


function downsamplePoints(points, maxPoints = 160) {
  if (points.length <= maxPoints) return points;
  const step = (points.length - 1) / (maxPoints - 1);
  const out = [];
  for (let i = 0; i < maxPoints; i++) out.push(points[Math.round(i * step)]);
  return out;
}

function sharpeLikeFromSeries(points) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  const changes = [];
  for (let i = 1; i < points.length; i++) changes.push(Number(points[i].value || 0) - Number(points[i - 1].value || 0));
  if (!changes.length) return 0;
  const mean = changes.reduce((a, b) => a + b, 0) / changes.length;
  const variance = changes.reduce((s, x) => s + Math.pow(x - mean, 2), 0) / Math.max(1, changes.length - 1);
  const stdev = Math.sqrt(variance);
  if (!stdev) return mean > 0 ? 4 : 0;
  return (mean / stdev) * Math.sqrt(Math.min(30, changes.length));
}

function buildCurvesForTrades(trades, nowMs) {
  const windows = {
    daily: { buckets: 24, bucketMs: 3600 * 1000 },
    weekly: { buckets: 7, bucketMs: 24 * 3600 * 1000 },
    monthly: { buckets: 30, bucketMs: 24 * 3600 * 1000 }
  };
  const out = {};
  for (const [name, meta] of Object.entries(windows)) {
    const arr = Array.from({ length: meta.buckets }, (_, i) => ({ x: i, value: 0 }));
    for (const tr of trades) {
      const whenMs = tr.when ? new Date(tr.when).getTime() : 0;
      if (!whenMs) continue;
      const ageMs = nowMs - whenMs;
      if (ageMs < 0 || ageMs > meta.buckets * meta.bucketMs) continue;
      const bucketIndex = meta.buckets - 1 - Math.floor(ageMs / meta.bucketMs);
      if (bucketIndex >= 0 && bucketIndex < meta.buckets) arr[bucketIndex].value += Number(tr.markToMarket || 0);
    }
    let running = 0;
    out[name] = arr.map((p, i) => {
      running += Number(p.value || 0);
      return { x: i, value: running };
    });
  }
  let run = 0;
  const allPts = trades
    .filter((tr) => tr.when)
    .sort((a, b) => String(a.when).localeCompare(String(b.when)))
    .map((tr, i) => {
      run += Number(tr.markToMarket || 0);
      return { x: i, value: run, when: tr.when };
    });
  out.alltime = downsamplePoints(allPts, 180);
  return out;
}


module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const raw = req.query.config || '{}';
    const cfg = JSON.parse(raw);
    const manualWallets = Array.isArray(cfg.wallets) ? cfg.wallets : [];
    const markets = Array.isArray(cfg.markets) ? cfg.markets : [];
    const minTradeCash = Number(cfg.signalFilters?.minWalletTradeCash || 2500);
    const clusterWindowMinutes = Number(cfg.signalFilters?.clusterWindowMinutes || 30);
    const clusterWalletCount = Number(cfg.signalFilters?.clusterWalletCount || 2);
    const walletTradeLookback = Number(cfg.walletTradeLookback || 25);
    const recentTradeWindowHours = Number(cfg.signalFilters?.recentTradeWindowHours || 72);
    const minArbEdgePct = Number(cfg.signalFilters?.minArbEdgePct || 1.25);
    const minArbDepthCash = Number(cfg.signalFilters?.minArbDepthCash || 1500);
    const minMarketVolume24h = Number(cfg.signalFilters?.minMarketVolume24h || 100000);
    const minWalletWinRatePct = Number(cfg.signalFilters?.minWalletWinRatePct || 65);
    const minProfitFactor = Number(cfg.signalFilters?.minProfitFactor || 1.8);

    const trendingWallets = await getTrendingWallets(cfg);
    const maxAutoTracked = Number(cfg?.autoAddTrending?.maxAutoTracked || 0);

    const autoWallets = trendingWallets
      .filter((w) => walletPassesFilters(w, minWalletWinRatePct, minProfitFactor))
      .slice(0, maxAutoTracked)
      .map((w) => ({
        label: w.label,
        address: w.address,
        priority: 'Auto-added',
        source: 'trending',
        estimatedWinRate: w.estimatedWinRate,
        winRateKnown: w.winRateKnown
      }));

    const allWallets = uniqBy([...manualWallets.map((w) => ({ ...w, source: w.source || 'manual' })), ...autoWallets], (w) => (w.address || '').toLowerCase());
    const manualAddressSet = new Set(manualWallets.map((w) => (w.address || '').toLowerCase()));

    const positionsByWallet = {};
    const tradesByWallet = {};
    await Promise.all(allWallets.map(async (w) => {
      const [positions, trades] = await Promise.all([
        getJson(`${DATA_API}/positions?${qs({ user: w.address })}`).catch(() => []),
        getJson(`${DATA_API}/trades?${qs({ user: w.address, limit: walletTradeLookback })}`).catch(() => [])
      ]);
      positionsByWallet[w.address] = Array.isArray(positions) ? positions : [];
      tradesByWallet[w.address] = Array.isArray(trades) ? trades : [];
    }));

    const walletRowsRaw = allWallets.map((w) => {
      const trendingMeta = trendingWallets.find((t) => t.address.toLowerCase() === w.address.toLowerCase()) || {};
      return aggregateWallet(w, positionsByWallet[w.address] || [], tradesByWallet[w.address] || [], trendingMeta);
    });

    const walletRows = walletRowsRaw
      .filter((w) => walletPassesFilters(w, minWalletWinRatePct, minProfitFactor))
      .sort((a, b) => Number(b.weightedScore || 0) - Number(a.weightedScore || 0));

    const clusterWallets = walletRows.filter((w) => {
      if (cfg.alerts?.includeAutoTrackedInClusters === false) return w.source === 'manual';
      return true;
    });

    const trendingAnnotated = trendingWallets.map((w) => {
      const lower = (w.address || '').toLowerCase();
      const manual = manualAddressSet.has(lower);
      const autoAdded = autoWallets.some((a) => a.address.toLowerCase() === lower);
      const belowWin = w.winRateKnown && Number(w.estimatedWinRate || 0) < minWalletWinRatePct;
      const belowPf = Number.isFinite(Number(w.profitFactor)) && Number(w.profitFactor || 0) < minProfitFactor;
      const filteredOut = !autoAdded && !manual && !( (w.winRateKnown && !belowWin) || (Number.isFinite(Number(w.profitFactor)) && !belowPf) || (!w.winRateKnown && !Number.isFinite(Number(w.profitFactor))) );
      const floorReason = belowWin && belowPf ? `below WR ${minWalletWinRatePct}% and PF ${minProfitFactor.toFixed(1)}`
        : belowWin ? `below ${minWalletWinRatePct}% win-rate floor`
        : belowPf ? `below PF ${minProfitFactor.toFixed(1)} floor`
        : 'candidate';
      return {
        ...w,
        trackingStatus: manual ? 'manual'
          : autoAdded ? 'auto-added'
          : filteredOut ? floorReason
          : 'candidate'
      };
    }).sort((a,b)=> Number(b.weightedScore || b.score || 0) - Number(a.weightedScore || a.score || 0));

    const watchedMarkets = await Promise.all(markets.map(async (m) => {
      const rows = await getJson(`${GAMMA_API}/markets?${qs({ slug: m.slug, limit: 1 })}`).catch(() => []);
      const row = Array.isArray(rows) && rows.length ? rows[0] : {};
      const yesAssetId = (m.assetIds && m.assetIds[0]) || row.clobTokenIds?.[0] || '';
      const noAssetId = (m.assetIds && m.assetIds[1]) || row.clobTokenIds?.[1] || '';
      let yesBook = null;
      let noBook = null;
      if (yesAssetId) yesBook = await getJson(`${CLOB_API}/book?${qs({ token_id: yesAssetId })}`).catch(() => null);
      if (noAssetId) noBook = await getJson(`${CLOB_API}/book?${qs({ token_id: noAssetId })}`).catch(() => null);
      const yesAsk = bestAsk(yesBook);
      const noAsk = bestAsk(noBook);
      const yesBid = bestBid(yesBook);
      const noBid = bestBid(noBook);
      const syntheticAskCost = (yesAsk || 0) + (noAsk || 0);
      const syntheticBidRevenue = (yesBid || 0) + (noBid || 0);
      const askArbitrage = yesAsk > 0 && noAsk > 0 && syntheticAskCost < 1;
      const bidArbitrage = yesBid > 0 && noBid > 0 && syntheticBidRevenue > 1;
      const volume24h = Number(row.volume24hr || row.volume24Hr || row.volume24h || row.volumeNum || 0);
      const arbDepthCash = Math.min(askDepthCash(yesBook), askDepthCash(noBook)) || 0;
      const grossEdgePct = askArbitrage ? (1 - syntheticAskCost) * 100 : (bidArbitrage ? (syntheticBidRevenue - 1) * 100 : 0);
      const quality = askArbitrage && grossEdgePct >= minArbEdgePct && arbDepthCash >= minArbDepthCash && volume24h >= minMarketVolume24h
        ? 'Actionable'
        : (grossEdgePct > 0 ? 'Watch' : 'None');

      return {
        label: m.label,
        slug: m.slug,
        price: Number(row.price || row.lastTradePrice || yesBook?.last_trade_price || 0),
        volume24h,
        relativeMoveThreshold: Number(m.relativeMoveThreshold || 0.04),
        conditionId: row.conditionId || yesBook?.market || noBook?.market || '',
        yesAssetId,
        noAssetId,
        arb: (yesAssetId && noAssetId) ? {
          yesBestAsk: yesAsk,
          noBestAsk: noAsk,
          yesBestBid: yesBid,
          noBestBid: noBid,
          syntheticAskCost,
          syntheticBidRevenue,
          askArbitrage,
          bidArbitrage,
          minAskDepthCash: arbDepthCash,
          grossEdgePct,
          quality
        } : null
      };
    }));

    const priceByAsset = {};
    watchedMarkets.forEach((m) => {
      if (m.yesAssetId) priceByAsset[m.yesAssetId] = m.arb?.yesBestAsk || m.price || 0;
      if (m.noAssetId) priceByAsset[m.noAssetId] = m.arb?.noBestAsk || (1 - m.price) || 0;
    });

    const nowMs = Date.now();
    const recentCutoffMs = nowMs - (recentTradeWindowHours * 3600 * 1000);
    const activitySourceSet = new Set(
      walletRows
        .filter((w) => (cfg.activity?.showAutoWalletsInActivity ? true : w.source === 'manual'))
        .map((w) => w.address.toLowerCase())
    );

    const tradeTape = [];
    for (const wallet of walletRows) {
      if (!activitySourceSet.has(wallet.address.toLowerCase())) continue;
      for (const tr of (tradesByWallet[wallet.address] || []).slice(0, walletTradeLookback)) {
        const when = normalizeTs(tr.timestamp || tr.createdAt || tr.time);
        const whenMs = when ? new Date(when).getTime() : 0;
        if (!whenMs || whenMs < recentCutoffMs) continue;
        const cashSize = Number(tr.size || 0);
        if (cashSize < minTradeCash) continue;
        const currentPrice = Number(priceByAsset[tr.asset] || tr.price || 0);
        const tradePx = Number(tr.price || 0);
        const side = String(tr.side || '').toUpperCase();
        const delta = side === 'SELL' ? (tradePx - currentPrice) : (currentPrice - tradePx);
        const markToMarket = cashSize * delta;
        tradeTape.push({
          walletLabel: wallet.label,
          walletAddress: wallet.address,
          title: tr.title || tr.slug || tr.conditionId,
          side,
          outcome: tr.outcome || '',
          price: tradePx,
          currentPrice,
          size: cashSize,
          markToMarket,
          when,
          asset: tr.asset || ''
        });
      }
    }
    tradeTape.sort((a, b) => (b.when || '').localeCompare(a.when || ''));

    const tradeTapeByWallet = {};
    for (const row of tradeTape) {
      const key = String(row.walletAddress || '').toLowerCase();
      if (!tradeTapeByWallet[key]) tradeTapeByWallet[key] = [];
      tradeTapeByWallet[key].push(row);
    }


    const pnlBucketsByWallet = {};
    walletRows.forEach((w) => {
      const key = String(w.address || '').toLowerCase();
      const trades = tradeTapeByWallet[key] || [];
      pnlBucketsByWallet[key] = { daily: 0, weekly: 0, monthly: 0, alltime: 0 };
      for (const row of trades) {
        const whenMs = row.when ? new Date(row.when).getTime() : 0;
        const ageMs = whenMs ? (nowMs - whenMs) : Number.POSITIVE_INFINITY;
        const mtm = Number(row.markToMarket || 0);
        if (ageMs <= 24 * 3600 * 1000) pnlBucketsByWallet[key].daily += mtm;
        if (ageMs <= 7 * 24 * 3600 * 1000) pnlBucketsByWallet[key].weekly += mtm;
        if (ageMs <= 30 * 24 * 3600 * 1000) pnlBucketsByWallet[key].monthly += mtm;
        pnlBucketsByWallet[key].alltime += mtm;
      }
      w.recentPnl = pnlBucketsByWallet[key];
      w.curves = buildCurvesForTrades([...trades].sort((a,b)=>String(a.when).localeCompare(String(b.when))), nowMs);
      w.sharpeLike = sharpeLikeFromSeries(w.curves.monthly?.length ? w.curves.monthly : w.curves.alltime);
      w.weightedScore = Number(w.weightedScore || 0) + Math.min(12, Math.max(0, Number(w.sharpeLike || 0) * 4));
      w.topTodayScore = Number(w.weightedScore || 0) + Math.max(0, Number(w.recentPnl.daily || 0) / 500) + Math.min(10, trades.length);
    });
    walletRows.sort((a,b)=> Number(b.topTodayScore || b.weightedScore || 0) - Number(a.topTodayScore || a.weightedScore || 0));

    const arbitrage = watchedMarkets
      .filter((m) => m.arb)
      .map((m) => ({
        label: m.label,
        slug: m.slug,
        syntheticAskCost: m.arb.syntheticAskCost,
        syntheticBidRevenue: m.arb.syntheticBidRevenue,
        minAskDepthCash: m.arb.minAskDepthCash,
        grossEdgePct: m.arb.grossEdgePct,
        askArbitrage: m.arb.askArbitrage,
        bidArbitrage: m.arb.bidArbitrage,
        quality: m.arb.quality
      }))
      .filter((a) => Number(a.grossEdgePct || 0) >= 0.01)
      .sort((a, b) => Number(b.grossEdgePct || 0) - Number(a.grossEdgePct || 0));

    const alerts = [
      ...detectClusterAlerts(clusterWallets, tradesByWallet, {
        clusterWindowMinutes,
        clusterWalletCount,
        recentTradeWindowHours,
        minTradeCash
      }),
      ...arbitrage
        .filter((a) => Number(a.grossEdgePct || 0) >= minArbEdgePct && Number(a.minAskDepthCash || 0) >= minArbDepthCash)
        .map((a) => ({
          timestamp: new Date().toISOString(),
          type: 'orderbook_arb',
          subject: a.label,
          severity: severityFromEdge(Number(a.grossEdgePct || 0)),
          message: `Synthetic edge ${Number(a.grossEdgePct || 0).toFixed(2)}% with buy-both cost ${Number(a.syntheticAskCost || 0).toFixed(3)} and depth ${Math.round(Number(a.minAskDepthCash || 0))}`
        }))
    ];

    res.status(200).json({
      timestamp: new Date().toISOString(),
      wallets: walletRows,
      trendingWallets: trendingAnnotated,
      markets: watchedMarkets,
      arbitrage,
      tradeTape,
      alerts
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'snapshot_failed' });
  }
};
