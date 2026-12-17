import { createServerFn } from "@tanstack/react-start";
import {
  interpretHibpResponse,
  interpretLeakCheckResponse,
  interpretXonResponse,
  mergeOutcomes,
  sensitiveKeysFromHibpList,
  validateEmail,
  type CheckResult,
  type ProviderAnswer,
  type ProviderOutcome,
} from "./breach-check";

const USER_AGENT = "weTrace-student-project";

type Provider = {
  name: string;
  // Returns null when the provider is not set up (for example, no API key).
  request: (email: string) => { url: string; headers?: Record<string, string> } | null;
  interpret: (httpStatus: number, body: unknown) => ProviderAnswer;
};

// Most trusted first: its names and dates are shown when providers overlap.
const PROVIDERS: Provider[] = [
  {
    name: "Have I Been Pwned",
    request: (email) => {
      const key = process.env["HIBP_API_KEY"];
      if (!key) return null;
      return {
        url: `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`,
        headers: { "hibp-api-key": key },
      };
    },
    interpret: interpretHibpResponse,
  },
  {
    name: "XposedOrNot",
    request: (email) => ({ url: `https://api.xposedornot.com/v1/check-email/${encodeURIComponent(email)}` }),
    interpret: interpretXonResponse,
  },
  {
    name: "LeakCheck",
    request: (email) => ({ url: `https://leakcheck.io/api/public?check=${encodeURIComponent(email)}` }),
    interpret: interpretLeakCheckResponse,
  },
];

async function ask(provider: Provider, email: string): Promise<ProviderOutcome | null> {
  const req = provider.request(email);
  if (!req) return null;
  try {
    const res = await fetch(req.url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT, ...req.headers },
      signal: AbortSignal.timeout(8000),
    });
    const body: unknown = await res.json().catch(() => null);
    return { provider: provider.name, ...provider.interpret(res.status, body) };
  } catch {
    // Deliberately no logging: the error could include the email address.
    return { provider: provider.name, ok: false, message: "The breach service could not be reached." };
  }
}

// HIBP's public list of all breaches (no key needed), used to know which ones are
// sensitive. Kept in memory for a day. If it can't be loaded, the keyword check still works.
let sensitiveCache: { keys: Set<string>; loadedAt: number } | null = null;
const DAY_MS = 24 * 60 * 60 * 1000;

async function sensitiveKeys(): Promise<Set<string>> {
  if (sensitiveCache && Date.now() - sensitiveCache.loadedAt < DAY_MS) return sensitiveCache.keys;
  try {
    const res = await fetch("https://haveibeenpwned.com/api/v3/breaches", {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(String(res.status));
    const keys = sensitiveKeysFromHibpList(await res.json());
    if (keys.size > 0) sensitiveCache = { keys, loadedAt: Date.now() };
    return keys;
  } catch {
    return sensitiveCache?.keys ?? new Set();
  }
}

// Runs on the weTrace server only. The email arrives in a POST body (never in the page
// address), is sent over HTTPS to each breach service, and is not stored or logged.
export const lookupBreaches = createServerFn({ method: "POST" })
  .inputValidator((data: { email: string }) => {
    const email = typeof data?.email === "string" ? data.email.trim() : "";
    if (validateEmail(email)) throw new Error("Invalid email address");
    return { email };
  })
  .handler(async ({ data }): Promise<CheckResult> => {
    const [outcomes, sensitive] = await Promise.all([
      Promise.all(PROVIDERS.map((p) => ask(p, data.email))),
      sensitiveKeys(),
    ]);
    return mergeOutcomes(outcomes.filter((o): o is ProviderOutcome => o !== null), sensitive);
  });
