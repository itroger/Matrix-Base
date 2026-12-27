import { proxyToApi } from "../../../../lib/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return proxyToApi(request);
}

export async function POST(request: Request): Promise<Response> {
  return proxyToApi(request);
}
