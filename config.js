window.DASHBOARD_CONFIG = {
  appName: 'Polymarket Live Dashboard v10',
  timezone: 'America/Chicago',
  timezoneLabel: 'CT',
  refreshMs: 15000,
  walletTradeLookback: 120,
  autoStreamIfPossible: false,
  signalStrength: 'balanced',
  activity: {
    showAutoWalletsInActivity: false
  },
  alerts: {
    includeAutoTrackedInClusters: true
  },
  autoAddTrending: {
    enabled: true,
    category: 'OVERALL',
    timePeriod: 'DAY',
    orderBy: 'PNL',
    limit: 16,
    minPnl: 5000,
    minVolume: 25000,
    includeVerifiedOnly: false,
    maxAutoTracked: 6
  },
  signalFilters: {
    minWalletTradeCash: 2500,
    recentTradeWindowHours: 72,
    clusterWindowMinutes: 30,
    clusterWalletCount: 2,
    minArbEdgePct: 1.25,
    minArbDepthCash: 1500,
    minMarketVolume24h: 100000,
    minWalletWinRatePct: 65,
    minProfitFactor: 1.8
  },
  charts: {
    pnlWindow: 'monthly'
  },
  wallets: [
    { label: 'JPMorgan101', address: '0xb6d6e99d3bfe055874a04279f659f009fd57be17', priority: 'Watch' },
    { label: 'denizz', address: '0xbaa2bcb5439e985ce4ccf815b4700027d1b92c73', priority: 'Watch' },
    { label: 'SecondWindCapital', address: '0x8c80d213c0cbad777d06ee3f58f6ca4bc03102c3', priority: 'Watch carefully' },
    { label: 'The Spirit of Ukraine>UMA', address: '0x0c0e270cf879583d6a0142fc817e05b768d0434e', priority: 'Watch' }
  ],
  markets: [
    { label: 'US recession by end of 2026', slug: 'us-recession-by-end-of-2026', relativeMoveThreshold: 0.04, assetIds: [] },
    { label: 'GPT-5.5 released by Apr 30', slug: 'gpt-5pt5-released-by', relativeMoveThreshold: 0.05, assetIds: [] },
    { label: 'Strait of Hormuz returns to normal by Apr 30', slug: 'strait-of-hormuz-traffic-returns-to-normal-by-april-30', relativeMoveThreshold: 0.04, assetIds: [] }
  ],
  notifications: {
    enableServerPush: false,
    minSeverity: 'High'
  }
};
