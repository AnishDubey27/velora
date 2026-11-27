import { NextResponse } from "next/server";
import { fetchInvestorHoldingsFromSEC, SUPER_INVESTOR_BY_CIK } from "@/lib/sec-edgar";

export const revalidate = 86400;
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cik: string }> }
) {
  const { cik } = await params;
  const paddedCik = cik.padStart(10, "0");
  const investorMeta = SUPER_INVESTOR_BY_CIK[paddedCik];

  if (!investorMeta) {
    return NextResponse.json(
      { error: `Unknown investor CIK: ${cik}` },
      { status: 404 }
    );
  }

  try {
    const { filingDate, reportDate, holdings, has13FFiling } =
      await fetchInvestorHoldingsFromSEC(paddedCik);
    const totalValue = holdings.reduce((sum, h) => sum + h.value, 0);

    return NextResponse.json({
      investor: {
        name: investorMeta.name,
        person: investorMeta.person,
        cik: paddedCik,
        description: investorMeta.description,
      },
      filingDate: filingDate ?? (has13FFiling ? "Unavailable" : "No 13F Filing"),
      reportDate: reportDate ?? (has13FFiling ? "Unavailable" : "N/A"),
      holdings,
      totalValue,
      source: "SEC EDGAR Form 13F-HR",
    });
  } catch (err) {
    console.error(
      `[GET /api/signals/super-investors/${paddedCik}] Failed to fetch investor 13F profile:`,
      err
    );

    return NextResponse.json(
      {
        investor: {
          name: investorMeta.name,
          person: investorMeta.person,
          cik: paddedCik,
          description: investorMeta.description,
        },
        filingDate: "Unavailable",
        reportDate: "Unavailable",
        holdings: [],
        totalValue: 0,
        error: "SEC 13F filing temporarily unavailable from EDGAR",
      },
      { status: 503 }
    );
  }
}
