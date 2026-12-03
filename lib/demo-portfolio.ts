export interface DemoHolding {
  id: string;
  symbol: string;
  name: string;
  shares: number;
  purchasePrice: number;
}

export interface DemoHoldingRow {
  id: string;
  symbol: string;
  name: string;
  shares: number;
  purchase_price: number;
}

export const DEMO_PORTFOLIO_HOLDINGS: readonly DemoHolding[] = [
  { id: "demo-aapl", symbol: "AAPL", name: "Apple Inc", shares: 4, purchasePrice: 195.0 },
  { id: "demo-msft", symbol: "MSFT", name: "Microsoft", shares: 3, purchasePrice: 390.0 },
  { id: "demo-nvda", symbol: "NVDA", name: "Nvidia Corp", shares: 10, purchasePrice: 88.0 },
  { id: "demo-amzn", symbol: "AMZN", name: "Amazon.com Inc", shares: 2, purchasePrice: 178.0 },
  { id: "demo-googl", symbol: "GOOGL", name: "Alphabet Inc", shares: 2, purchasePrice: 165.0 },
  { id: "demo-meta", symbol: "META", name: "Meta Platforms", shares: 1, purchasePrice: 585.0 },
] as const;

export function getDemoHoldingRows(): DemoHoldingRow[] {
  return DEMO_PORTFOLIO_HOLDINGS.map((h) => ({
    id: h.id,
    symbol: h.symbol,
    name: h.name,
    shares: h.shares,
    purchase_price: h.purchasePrice,
  }));
}
