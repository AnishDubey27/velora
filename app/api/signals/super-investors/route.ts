import { NextResponse } from "next/server";
import { getSuperInvestorsOverview } from "@/lib/sec-edgar";

export const revalidate = 86400;
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const overview = await getSuperInvestorsOverview();
    return NextResponse.json(overview);
  } catch (err) {
    console.error("[GET /api/signals/super-investors] Failed to load SEC EDGAR 13F overview:", err);
    return NextResponse.json(
      {
        error: "SEC EDGAR 13F filings are temporarily unavailable.",
        investors: [],
        convictionPlays: { new: [], added: [], reduced: [], exited: [] },
        notableTrades: [],
        reportQuarter: null,
        reportDate: null,
        priorReportDate: null,
        filersCompared: 0,
        source: "SEC EDGAR Form 13F-HR",
        servedAt: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
