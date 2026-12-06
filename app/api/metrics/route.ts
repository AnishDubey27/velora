import { registry } from "@/lib/metrics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return new Response(await registry.metrics(), {
    headers: { "Content-Type": registry.contentType },
  });
}
