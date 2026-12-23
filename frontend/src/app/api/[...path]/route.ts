import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

const backend = (process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8010").replace(/\/$/, "");
const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const suffix = path.map((part) => encodeURIComponent(part)).join("/");
  const trailingSlash = suffix === "soil-records" || suffix === "soil-images" || suffix === "fields";
  const backendPath = suffix === "health" ? "/health" : `/api/${suffix}${trailingSlash ? "/" : ""}`;
  const target = `${backend}${backendPath}${request.nextUrl.search}`;
  const headers = new Headers();
  for (const name of ["accept", "content-type", "cookie", "origin", "x-csrf-token", "user-agent"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const reqHost = request.headers.get("host");
  if (reqHost) headers.set("x-forwarded-host", reqHost);
  headers.set("x-forwarded-proto", request.nextUrl.protocol.replace(":", "") || "http");
  const hasBody = !["GET", "HEAD"].includes(request.method);
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return NextResponse.json(
      { detail: "Backend service is waking up or unreachable. Please retry in a few seconds." },
      { status: 503 },
    );
  }
  const responseHeaders = new Headers();
  for (const name of ["content-type", "content-disposition", "cache-control", "location"]) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
  return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
export const OPTIONS = async () => new NextResponse(null, { status: 204, headers: { Allow: methods.join(", ") } });
