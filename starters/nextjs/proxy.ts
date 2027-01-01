import { NextResponse, type NextRequest } from "next/server";
import { isOwner } from "./lib/owner";

export const config = { matcher: ["/inbox", "/inbox/:path*"] };

// Asks for the password before anyone can open the inbox. Any user name works.
export function proxy(request: NextRequest) {
  if (isOwner(request.headers.get("authorization"))) return NextResponse.next();
  return new NextResponse("Sign in to see the inbox.", {
    status: 401, headers: { "www-authenticate": 'Basic realm="Inbox"', "cache-control": "no-store" },
  });
}
