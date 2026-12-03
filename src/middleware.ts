import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

// Fast edge check of the signed cookie. Pages and server actions re-verify against the database
// (role, active status, session version) — this only keeps anonymous visitors out early.

const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET || "dev-only-secret-change-me-dev-only-secret");

async function valid(token: string | undefined, kind: string) {
  if (!token) return false;
  // Never accept the development fallback secret on a live site
  if (process.env.NODE_ENV === "production" && (process.env.AUTH_SECRET ?? "").length < 32) return false;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return payload.kind === kind;
  } catch {
    return false;
  }
}

const PUBLIC_ACCOUNT = ["/account/login", "/account/register", "/account/verify", "/account/forgot", "/account/reset"];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (pathname.startsWith("/admin") && !pathname.startsWith("/admin/login")) {
    if (!(await valid(req.cookies.get("bb_admin")?.value, "admin"))) {
      const url = req.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = `?next=${encodeURIComponent(pathname + search)}`;
      return NextResponse.redirect(url);
    }
  }

  if (pathname.startsWith("/account") && !PUBLIC_ACCOUNT.some((p) => pathname.startsWith(p))) {
    if (!(await valid(req.cookies.get("bb_session")?.value, "customer"))) {
      const url = req.nextUrl.clone();
      url.pathname = "/account/login";
      url.search = `?next=${encodeURIComponent(pathname)}`;
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/account/:path*"] };
