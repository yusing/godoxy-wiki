import { type NextRequest, NextResponse } from "next/server";
import {
  latestVersion,
  resolveVersion,
  versionCookie,
  versionParam,
  versionPrefix,
} from "@/lib/versions";

// A year, matching the version dropdown.
const cookieMaxAge = 60 * 60 * 24 * 365;

/**
 * Serves every docs URL from the reader's selected version without changing
 * the URL: /docs/<page> is rewritten to /v/<version>/docs/<page>.
 *
 * `?version=<GoDoxy version>` (set by the GoDoxy WebUI) selects the matching
 * release line, stores it in the cookie, and redirects to the URL without the
 * parameter. Unknown or non-release versions select the latest docs.
 */
export function proxy(request: NextRequest) {
  const url = request.nextUrl;

  if (url.searchParams.has(versionParam)) {
    const version = resolveVersion(url.searchParams.get(versionParam) ?? "");
    const clean = url.clone();
    clean.searchParams.delete(versionParam);
    if (clean.pathname === "/") clean.pathname = "/docs/godoxy/Setup";
    const response = NextResponse.redirect(clean);
    if (version) {
      response.cookies.set(versionCookie, version, {
        path: "/",
        maxAge: cookieMaxAge,
        sameSite: "lax",
      });
    } else {
      response.cookies.delete(versionCookie);
    }
    return response;
  }

  // The home page is the same for every version.
  if (url.pathname === "/") return NextResponse.next();

  const version =
    resolveVersion(request.cookies.get(versionCookie)?.value) ?? latestVersion;
  const target = url.clone();
  target.pathname = `${versionPrefix}/${version}${rewritePath(url.pathname)}`;
  return NextResponse.rewrite(target);
}

/** Maps a public path to its path under /v/<version>. */
function rewritePath(pathname: string) {
  // /docs/<page>.mdx serves the page as Markdown.
  if (pathname.startsWith("/docs/") && pathname.endsWith(".mdx")) {
    return `/llms.mdx${pathname.slice(0, -".mdx".length)}`;
  }
  return pathname;
}

export const config = {
  matcher: [
    "/",
    "/docs",
    "/docs/:path*",
    "/llms.mdx/:path*",
    "/og/:path*",
    "/api/search",
  ],
};
