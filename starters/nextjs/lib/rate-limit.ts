import "server-only";

const HOUR = 3_600_000;
let recent: { ip: string; at: number }[] = [];

/** Per hour: 5 sign-ups from one visitor and 100 in total.
 *  Kept in memory, so it covers one server. On serverless hosting, use your
 *  host's rate limiting or a shared store such as Redis. */
export function allowSignUp(ip: string): boolean {
  const now = Date.now();
  recent = recent.filter((r) => r.at > now - HOUR);
  if (recent.length >= 100 || recent.filter((r) => r.ip === ip).length >= 5) return false;
  recent.push({ ip, at: now });
  return true;
}
