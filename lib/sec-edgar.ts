export type SuperInvestorMeta = {
  name: string;
  person: string;
  cik: string;
  description: string;
};

export const SUPER_INVESTORS: SuperInvestorMeta[] = [
  { name: 'Greenhaven Associates Inc', person: 'Edgar Wachenheim III', cik: '0001035048', description: 'A New York-based investment firm managing concentrated portfolios of value stocks.' },
  { name: 'Dalal Street, LLC', person: 'Mohnish Pabrai', cik: '0001549575', description: 'Managing Partner of the Pabrai Investment Funds. Follows the investment style of Warren Buffett.' },
  { name: 'Situational Awareness LP', person: 'Leopold Aschenbrenner', cik: '0002045724', description: 'Hedge fund focused on AI infrastructure, semiconductors, and power.' },
  { name: 'NVIDIA Corp', person: 'Jensen Huang', cik: '0001045810', description: 'CEO and co-founder of NVIDIA.' },
  { name: 'Alphabet Inc.', person: 'Sundar Pichai', cik: '0001652044', description: 'CEO of Alphabet Inc. and Google.' },
  { name: 'Muhlenkamp & Co Inc', person: 'Ronald H. Muhlenkamp', cik: '0000858804', description: 'Founder of Muhlenkamp & Co, focused on long-term capital appreciation.' },
  { name: 'Aquamarine Financial', person: 'Guy Spier', cik: '0001540305', description: 'Manager of the Aquamarine Fund, famously known for his value investing approach.' },
  { name: 'Icahn Carl C', person: 'Carl Icahn', cik: '0000049722', description: 'Legendary activist investor and founder of Icahn Enterprises.' },
  { name: 'Fairholme Capital Management', person: 'Bruce Berkowitz', cik: '0001112830', description: 'Founder and Chief Investment Officer of Fairholme Capital Management.' },
  { name: 'Miller Value Partners, LLC', person: 'Bill Miller IV', cik: '0001719232', description: 'Chief Investment Officer at Miller Value Partners.' },
  { name: 'Oaktree Capital Management LP', person: 'Howard Marks', cik: '0001009139', description: 'Co-founder of Oaktree Capital Management, known for distressed debt and value investing.' },
  { name: 'Tiger Global Management LLC', person: 'Chase Coleman', cik: '0001131174', description: 'Founder of Tiger Global Management, a renowned hedge fund and venture capital firm.' },
  { name: 'Dodge & Cox', person: 'David Hoeft', cik: '0000200217', description: 'Dodge & Cox is an independent, employee-owned investment management firm.' },
  { name: 'Harris Associates LP', person: 'Bill Nygren', cik: '0000862080', description: 'A value investing firm managing the Oakmark Funds.' },
  { name: 'Berkshire Hathaway Inc', person: 'Warren Buffett', cik: '0001067983', description: 'The Oracle of Omaha. Chairman and CEO of Berkshire Hathaway.' },
  { name: 'Soros Fund Management', person: 'George Soros', cik: '0001029160', description: 'Legendary macro trader and founder of Soros Fund Management.' },
  { name: 'Gates Foundation Trust', person: 'Bill Gates', cik: '0001166559', description: 'The trust managing the endowment of the Bill & Melinda Gates Foundation.' },
  { name: 'Trump Media & Technology', person: 'Donald Trump', cik: '0001849635', description: 'Majority shareholder of Trump Media & Technology Group.' },
  { name: 'Bridgewater Associates', person: 'Ray Dalio', cik: '0001350694', description: 'Founder of Bridgewater Associates, the world\'s largest hedge fund.' },
  { name: 'Pershing Square Capital', person: 'Bill Ackman', cik: '0001336528', description: 'Founder and CEO of Pershing Square Capital Management, known for activist investing.' },
  { name: 'Scion Asset Management', person: 'Michael Burry', cik: '0001649339', description: 'Founder of Scion Asset Management. Famous for predicting the 2008 financial crisis.' },
  { name: 'Appaloosa Management', person: 'David Tepper', cik: '0001656456', description: 'Founder of Appaloosa Management, known for distressed debt investing.' },
  { name: 'Duquesne Family Office', person: 'Stanley Druckenmiller', cik: '0001536411', description: 'Former chairman of Duquesne Capital. One of the most successful macro traders.' },
  { name: 'Greenlight Capital', person: 'David Einhorn', cik: '0001079114', description: 'Founder of Greenlight Capital, known for value investing and short selling.' },
  { name: 'Third Point LLC', person: 'Daniel Loeb', cik: '0001040273', description: 'Founder of Third Point LLC, an activist hedge fund.' },
  { name: 'Baupost Group', person: 'Seth Klarman', cik: '0001061768', description: 'Founder of the Baupost Group. Author of Margin of Safety.' },
];

export const SUPER_INVESTOR_BY_CIK: Record<string, SuperInvestorMeta> = Object.fromEntries(
  SUPER_INVESTORS.map((inv) => [inv.cik, inv])
);

export const SEC_HEADERS = {
  'User-Agent': 'Velora contact@velora.app',
  'Accept': 'application/json',
};

export type Holding = {
  company: string;
  cusip: string;
  value: number;
  shares: number;
};

type ParsedInfoRow = Holding & {
  putCall: string | null;
};

type FilingPointer = {
  form: string;
  filingDate: string;
  reportDate: string | null;
  accessionNumber: string;
};

export type InvestorSubmissionSummary = SuperInvestorMeta & {
  latestFilingDate: string | null;
  reportDate: string | null;
  quarter: string | null;
  has13FFiling: boolean;
  filings13F: FilingPointer[];
};

export type ConvictionAction = 'New Position' | 'Added' | 'Reduced' | 'Exited';

export type ConvictionPlay = {
  rank: number;
  ticker: string | null;
  cusip: string;
  company: string;
  investorCount: number;
  investors: string[];
  action: ConvictionAction;
  quarter: string;
};

export type NotableTrade = {
  investor: string;
  person: string;
  cik: string;
  ticker: string | null;
  cusip: string;
  company: string;
  action: ConvictionAction;
  sharesChange: number;
  currentShares: number;
  previousShares: number;
  reportedValue: number;
  previousValue: number;
  reportDate: string;
  filingDate: string;
  quarter: string;
  details: string;
  value: string;
};

export type SuperInvestorsOverview = {
  investors: Array<Omit<InvestorSubmissionSummary, 'filings13F'>>;
  convictionPlays: {
    new: ConvictionPlay[];
    added: ConvictionPlay[];
    reduced: ConvictionPlay[];
    exited: ConvictionPlay[];
  };
  notableTrades: NotableTrade[];
  reportQuarter: string;
  reportDate: string;
  priorReportDate: string;
  filersCompared: number;
  source: string;
  fetchedAt: string;
};

// Immutable per-accession cache for parsed 13F XML rows
const accessionRowsCache = new Map<string, ParsedInfoRow[]>();

// Per-CIK latest filing cache for [cik]/route.ts (TTL: 6 hours)
const PROFILE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const profileCache = new Map<
  string,
  {
    filingDate: string | null;
    reportDate: string | null;
    holdings: Holding[];
    has13FFiling: boolean;
    timestamp: number;
  }
>();

// SEC company_tickers.json cache (TTL: 24 hours)
const TICKERS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
type TickerLookup = {
  byExact: Map<string, string>;
  byNorm: Map<string, string>;
  entries: Array<{ norm: string; ticker: string; cikStr: number }>;
};
let tickerLookupCache: { data: TickerLookup; timestamp: number } | null = null;
let tickerLookupInFlight: Promise<TickerLookup | null> | null = null;

// Overview cache (TTL: 6 hours) + single-flight deduplication
const OVERVIEW_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let overviewCache: { data: SuperInvestorsOverview; timestamp: number } | null = null;
let overviewInFlight: Promise<SuperInvestorsOverview> | null = null;

const VERIFIED_CUSIP_TICKERS: Record<string, string> = {
  '02079K305': 'GOOGL',
  '02079K107': 'GOOG',
  '084670702': 'BRK.B',
  '084670108': 'BRK.A',
  '526057104': 'LEN',
  '526057302': 'LEN.B',
};

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getQuarterLabel(dateStr: string | null): string | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const [year, month] = parts;
    const q = Math.ceil(month / 3);
    return `${year} Q${q}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const q = Math.ceil((d.getUTCMonth() + 1) / 3);
  return `${d.getUTCFullYear()} Q${q}`;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  delayAfterMs: number,
  fn: (item: T, idx: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await fn(items[idx], idx);
      if (delayAfterMs > 0) {
        await delay(delayAfterMs);
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function normalizeIssuerName(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/\/[A-Z]{2,3}\s*$/g, '')
    .replace(/\bFINL\b/g, 'FINANCIAL')
    .replace(/\bMANUFAC\b/g, 'MANUFACTURING')
    .replace(/\bTECHN\b/g, 'TECHNOLOGIES')
    .replace(/[.,/#!$%^&*;:{}=\-_`~()'"]/g, ' ')
    .replace(
      /\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|PLC|LP|LLC|NV|SA|SPA|AG|SE|HLDG|HLDGS|HOLDING|HOLDINGS|GROUP|GRP|TRUST|NEW|DEL|DE|COM|CL|CLASS|ORD|SHS|ADS|ADR|SPONSORED|THE|JOINT|STOCK)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

async function getSecTickerLookup(): Promise<TickerLookup | null> {
  if (tickerLookupCache && Date.now() - tickerLookupCache.timestamp < TICKERS_CACHE_TTL_MS) {
    return tickerLookupCache.data;
  }
  if (tickerLookupInFlight) {
    return tickerLookupInFlight;
  }

  tickerLookupInFlight = (async () => {
    try {
      const res = await fetch('https://www.sec.gov/files/company_tickers.json', {
        headers: SEC_HEADERS,
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        console.error(`[sec-edgar] company_tickers.json returned HTTP ${res.status}`);
        return tickerLookupCache?.data ?? null;
      }

      const json = (await res.json()) as Record<
        string,
        { cik_str: number; ticker: string; title: string }
      >;
      const byExact = new Map<string, string>();
      const byNorm = new Map<string, string>();
      const entries: Array<{ norm: string; ticker: string; cikStr: number }> = [];

      for (const row of Object.values(json)) {
        const title = String(row.title || '');
        const ticker = String(row.ticker || '').trim();
        if (!title || !ticker) continue;

        const exactKey = title.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim();
        if (exactKey && !byExact.has(exactKey)) {
          byExact.set(exactKey, ticker);
        }

        const norm = normalizeIssuerName(title);
        if (norm) {
          if (!byNorm.has(norm)) {
            byNorm.set(norm, ticker);
          }
          entries.push({ norm, ticker, cikStr: Number(row.cik_str) });
        }
      }

      const lookup: TickerLookup = { byExact, byNorm, entries };
      tickerLookupCache = { data: lookup, timestamp: Date.now() };
      return lookup;
    } catch (err) {
      console.error('[sec-edgar] Failed to fetch SEC company_tickers.json:', err);
      return tickerLookupCache?.data ?? null;
    } finally {
      tickerLookupInFlight = null;
    }
  })();

  return tickerLookupInFlight;
}

function resolveIssuerTicker(
  company: string,
  cusip: string,
  lookup: TickerLookup | null
): string | null {
  const upperCusip = cusip.toUpperCase();
  if (VERIFIED_CUSIP_TICKERS[upperCusip]) {
    return VERIFIED_CUSIP_TICKERS[upperCusip];
  }
  if (!lookup || !company) return null;

  const exactKey = company.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim();
  if (exactKey && lookup.byExact.has(exactKey)) {
    return lookup.byExact.get(exactKey) ?? null;
  }

  const norm = normalizeIssuerName(company);
  if (!norm) return null;

  if (lookup.byNorm.has(norm)) {
    return lookup.byNorm.get(norm) ?? null;
  }

  // Handle SEC 13F ~28-char issuer truncation only when prefix uniquely identifies one CIK
  if (norm.length >= 18) {
    const prefixMatches = lookup.entries.filter((e) => e.norm.startsWith(norm));
    if (prefixMatches.length > 0) {
      const distinctCiks = new Set(prefixMatches.map((m) => m.cikStr));
      if (distinctCiks.size === 1) {
        return prefixMatches[0].ticker;
      }
    }
  }

  return null;
}

export function parseInfoTableRows(xml: string): ParsedInfoRow[] {
  const rows: ParsedInfoRow[] = [];
  const entryRegex = /<(?:[a-zA-Z0-9_]+:)?infoTable[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?infoTable>/gi;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];
    const nameMatch = entry.match(/<(?:[a-zA-Z0-9_]+:)?nameOfIssuer[^>]*>(.*?)<\/(?:[a-zA-Z0-9_]+:)?nameOfIssuer>/i);
    const cusipMatch = entry.match(/<(?:[a-zA-Z0-9_]+:)?cusip[^>]*>(.*?)<\/(?:[a-zA-Z0-9_]+:)?cusip>/i);
    const valueMatch = entry.match(/<(?:[a-zA-Z0-9_]+:)?value[^>]*>(.*?)<\/(?:[a-zA-Z0-9_]+:)?value>/i);
    const sharesMatch = entry.match(/<(?:[a-zA-Z0-9_]+:)?sshPrnamt[^>]*>(.*?)<\/(?:[a-zA-Z0-9_]+:)?sshPrnamt>/i);
    const putCallMatch = entry.match(/<(?:[a-zA-Z0-9_]+:)?putCall[^>]*>(.*?)<\/(?:[a-zA-Z0-9_]+:)?putCall>/i);

    if (nameMatch) {
      const rawVal = parseInt((valueMatch?.[1] || '0').replace(/,/g, '').trim(), 10) || 0;
      const rawShares = parseInt((sharesMatch?.[1] || '0').replace(/,/g, '').trim(), 10) || 0;
      const putCallRaw = putCallMatch?.[1]?.trim();

      rows.push({
        company: nameMatch[1].trim(),
        cusip: (cusipMatch?.[1] || '').trim().toUpperCase(),
        value: rawVal,
        shares: rawShares,
        putCall: putCallRaw ? putCallRaw.toUpperCase() : null,
      });
    }
  }

  return rows;
}

function aggregateHoldingsForProfile(rows: ParsedInfoRow[]): Holding[] {
  const grouped = new Map<string, Holding>();
  for (const row of rows) {
    const key = `${row.cusip || row.company}:${row.putCall || 'SH'}`;
    const existing = grouped.get(key);
    const label = row.putCall ? `${row.company} (${row.putCall})` : row.company;
    if (existing) {
      existing.value += row.value;
      existing.shares += row.shares;
    } else {
      grouped.set(key, {
        company: label,
        cusip: row.cusip,
        value: row.value,
        shares: row.shares,
      });
    }
  }

  return Array.from(grouped.values()).sort((a, b) => b.value - a.value);
}

function aggregateCommonEquityByCusip(rows: ParsedInfoRow[]): Map<string, Holding> {
  const map = new Map<string, Holding>();
  for (const row of rows) {
    if (row.putCall || !row.cusip) continue;
    const existing = map.get(row.cusip);
    if (existing) {
      existing.value += row.value;
      existing.shares += row.shares;
    } else {
      map.set(row.cusip, {
        company: row.company,
        cusip: row.cusip,
        value: row.value,
        shares: row.shares,
      });
    }
  }
  return map;
}

async function fetchFilingRowsFromSEC(cik: string, accessionNumber: string): Promise<ParsedInfoRow[]> {
  const cacheKey = `${cik}:${accessionNumber}`;
  const cached = accessionRowsCache.get(cacheKey);
  if (cached) return cached;

  const cikNumber = cik.replace(/^0+/, '');
  const accPath = accessionNumber.replace(/-/g, '');
  const indexUrl = `https://www.sec.gov/Archives/edgar/data/${cikNumber}/${accPath}/${accessionNumber}-index.html`;

  const indexRes = await fetch(indexUrl, {
    headers: SEC_HEADERS,
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!indexRes.ok) {
    throw new Error(`SEC index page returned ${indexRes.status} for ${cik}/${accessionNumber}`);
  }

  const indexHtml = await indexRes.text();
  const xmlLinks = [...indexHtml.matchAll(/href="([^"]*\.xml)"/gi)]
    .map((m) => m[1])
    .filter((href) => !href.includes('xsl') && !href.includes('primary_doc'));

  const xmlHref = xmlLinks[0];
  if (!xmlHref) {
    throw new Error(`No 13F infoTable XML found in index for ${cik}/${accessionNumber}`);
  }

  const xmlUrl = xmlHref.startsWith('/')
    ? `https://www.sec.gov${xmlHref}`
    : `https://www.sec.gov/Archives/edgar/data/${cikNumber}/${accPath}/${xmlHref}`;

  const xmlRes = await fetch(xmlUrl, {
    headers: SEC_HEADERS,
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (!xmlRes.ok) {
    throw new Error(`SEC XML returned ${xmlRes.status} for ${cik}/${accessionNumber}`);
  }

  const xmlText = await xmlRes.text();
  const rows = parseInfoTableRows(xmlText);
  if (rows.length > 0) {
    accessionRowsCache.set(cacheKey, rows);
  }
  return rows;
}

async function fetchSubmissionRecord(
  investor: SuperInvestorMeta
): Promise<{ ok: boolean; summary: InvestorSubmissionSummary }> {
  try {
    const url = `https://data.sec.gov/submissions/CIK${investor.cik}.json`;
    const res = await fetch(url, {
      headers: SEC_HEADERS,
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });

    if (res.status === 404) {
      return {
        ok: true,
        summary: {
          ...investor,
          latestFilingDate: null,
          reportDate: null,
          quarter: null,
          has13FFiling: false,
          filings13F: [],
        },
      };
    }

    if (!res.ok) {
      throw new Error(`SEC submissions returned ${res.status}`);
    }

    const data = await res.json();
    const filings = data?.filings?.recent;
    if (!filings?.form) {
      return {
        ok: true,
        summary: {
          ...investor,
          latestFilingDate: null,
          reportDate: null,
          quarter: null,
          has13FFiling: false,
          filings13F: [],
        },
      };
    }

    const forms: string[] = filings.form;
    const filings13F: FilingPointer[] = [];
    const seenReportDates = new Set<string>();

    for (let i = 0; i < forms.length; i++) {
      const form = forms[i];
      if (form === '13F-HR' || form === '13F-HR/A') {
        const filingDate = filings.filingDate?.[i] || null;
        const reportDate = filings.reportDate?.[i] || null;
        const accessionNumber = filings.accessionNumber?.[i] || null;
        if (!filingDate || !accessionNumber) continue;

        // Keep one primary 13F-HR entry per reportDate for clean quarter-over-quarter comparisons,
        // while preserving the very latest filing (13F-HR or 13F-HR/A) at index 0.
        if (filings13F.length === 0) {
          filings13F.push({ form, filingDate, reportDate, accessionNumber });
          if (reportDate && form === '13F-HR') seenReportDates.add(reportDate);
        } else if (form === '13F-HR' && reportDate && !seenReportDates.has(reportDate)) {
          seenReportDates.add(reportDate);
          filings13F.push({ form, filingDate, reportDate, accessionNumber });
          if (filings13F.length >= 4) break;
        }
      }
    }

    const latest = filings13F[0] ?? null;
    const latestDateRef = latest ? latest.reportDate || latest.filingDate : null;

    return {
      ok: true,
      summary: {
        ...investor,
        latestFilingDate: latest?.filingDate ?? null,
        reportDate: latest?.reportDate ?? null,
        quarter: getQuarterLabel(latestDateRef),
        has13FFiling: filings13F.length > 0,
        filings13F,
      },
    };
  } catch (err) {
    console.error(`[sec-edgar] Failed to fetch submissions for ${investor.name} (${investor.cik}):`, err);
    return {
      ok: false,
      summary: {
        ...investor,
        latestFilingDate: null,
        reportDate: null,
        quarter: null,
        has13FFiling: false,
        filings13F: [],
      },
    };
  }
}

export async function fetchInvestorHoldingsFromSEC(cik: string): Promise<{
  filingDate: string | null;
  reportDate: string | null;
  holdings: Holding[];
  has13FFiling: boolean;
}> {
  const paddedCik = cik.padStart(10, '0');
  const cached = profileCache.get(paddedCik);
  if (cached && Date.now() - cached.timestamp < PROFILE_CACHE_TTL_MS) {
    return {
      filingDate: cached.filingDate,
      reportDate: cached.reportDate,
      holdings: cached.holdings,
      has13FFiling: cached.has13FFiling,
    };
  }

  const investorMeta = SUPER_INVESTOR_BY_CIK[paddedCik];
  const url = `https://data.sec.gov/submissions/CIK${paddedCik}.json`;
  const res = await fetch(url, {
    headers: SEC_HEADERS,
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });

  if (res.status === 404) {
    return { filingDate: null, reportDate: null, holdings: [], has13FFiling: false };
  }
  if (!res.ok) {
    throw new Error(`SEC returned ${res.status} for ${investorMeta?.name || paddedCik}`);
  }

  const data = await res.json();
  const filings = data?.filings?.recent;
  if (!filings?.form) {
    return { filingDate: null, reportDate: null, holdings: [], has13FFiling: false };
  }

  const forms: string[] = filings.form;
  const idx = forms.findIndex((f: string) => f === '13F-HR' || f === '13F-HR/A');
  if (idx < 0) {
    return { filingDate: null, reportDate: null, holdings: [], has13FFiling: false };
  }

  const filingDate: string | null = filings.filingDate?.[idx] || null;
  const reportDate: string | null = filings.reportDate?.[idx] || null;
  const accessionNumber: string | undefined = filings.accessionNumber?.[idx];

  if (!accessionNumber) {
    return { filingDate, reportDate, holdings: [], has13FFiling: true };
  }

  const rows = await fetchFilingRowsFromSEC(paddedCik, accessionNumber);
  const holdings = aggregateHoldingsForProfile(rows);

  if (holdings.length > 0) {
    profileCache.set(paddedCik, {
      filingDate,
      reportDate,
      holdings,
      has13FFiling: true,
      timestamp: Date.now(),
    });
  }

  return { filingDate, reportDate, holdings, has13FFiling: true };
}

function formatCompactUsd(value: number): string {
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `$${(value / 1e3).toFixed(0)}K`;
  return `$${value.toFixed(0)}`;
}

function formatCompactShares(shares: number): string {
  const abs = Math.abs(shares);
  if (abs >= 1e9) return `${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(abs / 1e3).toFixed(0)}K`;
  return abs.toLocaleString('en-US');
}

export async function getSuperInvestorsOverview(): Promise<SuperInvestorsOverview> {
  if (overviewCache && Date.now() - overviewCache.timestamp < OVERVIEW_CACHE_TTL_MS) {
    return overviewCache.data;
  }
  if (overviewInFlight) {
    return overviewInFlight;
  }

  overviewInFlight = buildSuperInvestorsOverview();
  try {
    const data = await overviewInFlight;
    overviewCache = { data, timestamp: Date.now() };
    return data;
  } finally {
    overviewInFlight = null;
  }
}

async function buildSuperInvestorsOverview(): Promise<SuperInvestorsOverview> {
  const [submissionResults, tickerLookup] = await Promise.all([
    mapWithConcurrency(SUPER_INVESTORS, 5, 80, (inv) => fetchSubmissionRecord(inv)),
    getSecTickerLookup(),
  ]);

  const succeededCount = submissionResults.filter((r) => r.ok).length;
  if (succeededCount === 0) {
    throw new Error('All SEC EDGAR submission requests failed');
  }

  const summaries = submissionResults.map((r) => r.summary);

  // Identify the most recent reporting quarter shared by filers with >= 2 13F-HR filings
  // so quarter-over-quarter diffs never mix different years/quarters.
  const quarterPairs = new Map<string, number>();
  for (const s of summaries) {
    const pure13F = s.filings13F.filter((f) => f.form === '13F-HR' && f.reportDate);
    if (pure13F.length >= 2 && pure13F[0].reportDate) {
      const rd = pure13F[0].reportDate;
      quarterPairs.set(rd, (quarterPairs.get(rd) ?? 0) + 1);
    }
  }

  if (quarterPairs.size === 0) {
    throw new Error('No tracked investors have consecutive 13F-HR filings available on SEC EDGAR');
  }

  const sortedReportDates = [...quarterPairs.entries()].sort((a, b) => {
    // Prefer the latest reportDate that at least 2 filers share
    const aMulti = a[1] >= 2 ? 1 : 0;
    const bMulti = b[1] >= 2 ? 1 : 0;
    if (aMulti !== bMulti) return bMulti - aMulti;
    return b[0].localeCompare(a[0]);
  });

  const targetReportDate = sortedReportDates[0][0];
  const targetQuarter = getQuarterLabel(targetReportDate) ?? targetReportDate;

  const participatingFilers = summaries
    .map((s) => {
      const pure13F = s.filings13F.filter((f) => f.form === '13F-HR' && f.reportDate);
      const currIdx = pure13F.findIndex((f) => f.reportDate === targetReportDate);
      if (currIdx < 0 || currIdx + 1 >= pure13F.length) return null;
      return {
        summary: s,
        currentFiling: pure13F[currIdx],
        priorFiling: pure13F[currIdx + 1],
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  type BucketItem = {
    cusip: string;
    company: string;
    ticker: string | null;
    new: Set<string>;
    added: Set<string>;
    reduced: Set<string>;
    exited: Set<string>;
    weightNew: number;
    weightAdded: number;
    weightReduced: number;
    weightExited: number;
  };

  const cusipBuckets = new Map<string, BucketItem>();
  const allMoves: Array<NotableTrade & { rankScore: number }> = [];
  let comparedFilers = 0;
  let priorReportDate = '';

  const filerComparisons = await mapWithConcurrency(
    participatingFilers,
    4,
    80,
    async (filer) => {
      try {
        const [currRows, prevRows] = await Promise.all([
          fetchFilingRowsFromSEC(filer.summary.cik, filer.currentFiling.accessionNumber),
          fetchFilingRowsFromSEC(filer.summary.cik, filer.priorFiling.accessionNumber),
        ]);
        return { filer, currRows, prevRows, ok: currRows.length > 0 && prevRows.length > 0 };
      } catch (err) {
        console.error(
          `[sec-edgar] Failed to load 13F XML diff for ${filer.summary.name} (${filer.summary.cik}):`,
          err
        );
        return { filer, currRows: [] as ParsedInfoRow[], prevRows: [] as ParsedInfoRow[], ok: false };
      }
    }
  );

  for (const res of filerComparisons) {
    if (!res.ok) continue;
    comparedFilers += 1;
    const { filer, currRows, prevRows } = res;
    if (!priorReportDate && filer.priorFiling.reportDate) {
      priorReportDate = filer.priorFiling.reportDate;
    }

    // Also warm the per-CIK profile cache with the current filing we just parsed
    const profileHoldings = aggregateHoldingsForProfile(currRows);
    if (profileHoldings.length > 0 && !profileCache.has(filer.summary.cik)) {
      profileCache.set(filer.summary.cik, {
        filingDate: filer.currentFiling.filingDate,
        reportDate: filer.currentFiling.reportDate,
        holdings: profileHoldings,
        has13FFiling: true,
        timestamp: Date.now(),
      });
    }

    const currEquity = aggregateCommonEquityByCusip(currRows);
    const prevEquity = aggregateCommonEquityByCusip(prevRows);
    const priorQuarter =
      getQuarterLabel(filer.priorFiling.reportDate || filer.priorFiling.filingDate) ?? 'prior Q';

    const getBucket = (cusip: string, company: string): BucketItem => {
      let bucket = cusipBuckets.get(cusip);
      if (!bucket) {
        bucket = {
          cusip,
          company,
          ticker: resolveIssuerTicker(company, cusip, tickerLookup),
          new: new Set<string>(),
          added: new Set<string>(),
          reduced: new Set<string>(),
          exited: new Set<string>(),
          weightNew: 0,
          weightAdded: 0,
          weightReduced: 0,
          weightExited: 0,
        };
        cusipBuckets.set(cusip, bucket);
      }
      return bucket;
    };

    for (const [cusip, curr] of currEquity) {
      const prev = prevEquity.get(cusip);
      const bucket = getBucket(cusip, curr.company);

      if (!prev) {
        bucket.new.add(filer.summary.person);
        bucket.weightNew += curr.value;
        allMoves.push({
          investor: filer.summary.name,
          person: filer.summary.person,
          cik: filer.summary.cik,
          ticker: bucket.ticker,
          cusip,
          company: curr.company,
          action: 'New Position',
          sharesChange: curr.shares,
          currentShares: curr.shares,
          previousShares: 0,
          reportedValue: curr.value,
          previousValue: 0,
          reportDate: targetReportDate,
          filingDate: filer.currentFiling.filingDate,
          quarter: targetQuarter,
          details: `${formatCompactShares(curr.shares)} shares reported in ${targetQuarter} 13F`,
          value: formatCompactUsd(curr.value),
          rankScore: curr.value,
        });
      } else if (curr.shares > prev.shares) {
        const delta = curr.shares - prev.shares;
        const pct = ((delta / prev.shares) * 100).toFixed(1);
        bucket.added.add(filer.summary.person);
        bucket.weightAdded += curr.value;
        allMoves.push({
          investor: filer.summary.name,
          person: filer.summary.person,
          cik: filer.summary.cik,
          ticker: bucket.ticker,
          cusip,
          company: curr.company,
          action: 'Added',
          sharesChange: delta,
          currentShares: curr.shares,
          previousShares: prev.shares,
          reportedValue: curr.value,
          previousValue: prev.value,
          reportDate: targetReportDate,
          filingDate: filer.currentFiling.filingDate,
          quarter: targetQuarter,
          details: `+${formatCompactShares(delta)} shares (+${pct}%) vs ${priorQuarter} • ${formatCompactShares(curr.shares)} total`,
          value: `${formatCompactUsd(curr.value)} pos`,
          rankScore: Math.abs(curr.value - prev.value),
        });
      } else if (curr.shares < prev.shares) {
        const delta = curr.shares - prev.shares;
        const pct = ((delta / prev.shares) * 100).toFixed(1);
        bucket.reduced.add(filer.summary.person);
        bucket.weightReduced += Math.max(prev.value - curr.value, curr.value);
        allMoves.push({
          investor: filer.summary.name,
          person: filer.summary.person,
          cik: filer.summary.cik,
          ticker: bucket.ticker,
          cusip,
          company: curr.company,
          action: 'Reduced',
          sharesChange: delta,
          currentShares: curr.shares,
          previousShares: prev.shares,
          reportedValue: curr.value,
          previousValue: prev.value,
          reportDate: targetReportDate,
          filingDate: filer.currentFiling.filingDate,
          quarter: targetQuarter,
          details: `-${formatCompactShares(delta)} shares (${pct}%) vs ${priorQuarter} • ${formatCompactShares(curr.shares)} left`,
          value: `${formatCompactUsd(curr.value)} pos`,
          rankScore: Math.abs(prev.value - curr.value),
        });
      }
    }

    for (const [cusip, prev] of prevEquity) {
      if (currEquity.has(cusip)) continue;
      const bucket = getBucket(cusip, prev.company);
      bucket.exited.add(filer.summary.person);
      bucket.weightExited += prev.value;
      allMoves.push({
        investor: filer.summary.name,
        person: filer.summary.person,
        cik: filer.summary.cik,
        ticker: bucket.ticker,
        cusip,
        company: prev.company,
        action: 'Exited',
        sharesChange: -prev.shares,
        currentShares: 0,
        previousShares: prev.shares,
        reportedValue: 0,
        previousValue: prev.value,
        reportDate: targetReportDate,
        filingDate: filer.currentFiling.filingDate,
        quarter: targetQuarter,
        details: `Exited ${formatCompactShares(prev.shares)} shares held in ${priorQuarter} 13F`,
        value: `${formatCompactUsd(prev.value)} prior`,
        rankScore: prev.value,
      });
    }
  }

  if (comparedFilers === 0) {
    throw new Error('Failed to load 13F XML filings from SEC EDGAR for all participating investors');
  }

  const buildTopPlays = (
    key: 'new' | 'added' | 'reduced' | 'exited',
    weightKey: 'weightNew' | 'weightAdded' | 'weightReduced' | 'weightExited',
    action: ConvictionAction
  ): ConvictionPlay[] => {
    return Array.from(cusipBuckets.values())
      .filter((b) => b[key].size > 0)
      .sort((a, b) => {
        if (b[key].size !== a[key].size) return b[key].size - a[key].size;
        return b[weightKey] - a[weightKey];
      })
      .slice(0, 5)
      .map((b, idx) => ({
        rank: idx + 1,
        ticker: b.ticker,
        cusip: b.cusip,
        company: b.company,
        investorCount: b[key].size,
        investors: Array.from(b[key]),
        action,
        quarter: targetQuarter,
      }));
  };

  // Select up to 16 notable moves with per-investor diversity (max 2 per fund first, then fill)
  const sortedMoves = [...allMoves].sort((a, b) => b.rankScore - a.rankScore);
  const perInvestorCount = new Map<string, number>();
  const diverseMoves: NotableTrade[] = [];

  for (const move of sortedMoves) {
    const count = perInvestorCount.get(move.cik) ?? 0;
    if (count >= 2) continue;
    perInvestorCount.set(move.cik, count + 1);
    const { rankScore: _score, ...clean } = move;
    diverseMoves.push(clean);
    if (diverseMoves.length >= 16) break;
  }

  // Sort investors with active 13F filings first (most recent filingDate descending)
  const cleanInvestors = summaries
    .map(({ filings13F: _filings, ...rest }) => rest)
    .sort((a, b) => {
      if (a.latestFilingDate && !b.latestFilingDate) return -1;
      if (!a.latestFilingDate && b.latestFilingDate) return 1;
      if (a.latestFilingDate && b.latestFilingDate) {
        return b.latestFilingDate.localeCompare(a.latestFilingDate);
      }
      return 0;
    });

  return {
    investors: cleanInvestors,
    convictionPlays: {
      new: buildTopPlays('new', 'weightNew', 'New Position'),
      added: buildTopPlays('added', 'weightAdded', 'Added'),
      reduced: buildTopPlays('reduced', 'weightReduced', 'Reduced'),
      exited: buildTopPlays('exited', 'weightExited', 'Exited'),
    },
    notableTrades: diverseMoves,
    reportQuarter: targetQuarter,
    reportDate: targetReportDate,
    priorReportDate: priorReportDate || 'Prior Quarter',
    filersCompared: comparedFilers,
    source: 'SEC EDGAR Form 13F-HR',
    fetchedAt: new Date().toISOString(),
  };
}
