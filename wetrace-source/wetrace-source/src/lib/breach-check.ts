// Breach-check logic shared by the page and the server function.
// weTrace asks several breach services at once (see breach-check.functions.ts) and merges
// their answers. Only breach *names*, dates and the *kinds* of data exposed are used:
// never leaked values such as passwords.

export type Breach = { name: string; date?: string; sources: string[] };
export type ProviderStatus = { provider: string; ok: boolean };
export type CheckResult =
  | { status: "none"; providers: ProviderStatus[] }
  | { status: "found"; breaches: Breach[]; dataTypes: string[]; providers: ProviderStatus[] }
  | { status: "error"; message: string };

// What one provider answered.
export type ProviderAnswer =
  | { ok: true; breaches: { name: string; date?: string }[]; dataTypes: string[] }
  | { ok: false; message: string };
export type ProviderOutcome = ProviderAnswer & { provider: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Returns an error message, or null if the email looks valid.
// A valid format does not prove the address exists.
export function validateEmail(value: string): string | null {
  const email = value.trim();
  if (email === "") return "Please enter your email address.";
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return "Please enter a valid email address.";
  return null;
}

const RATE_LIMITED: ProviderAnswer = { ok: false, message: "Too many checks were made in a short time. Wait a minute." };
const UNREACHABLE: ProviderAnswer = { ok: false, message: "The breach service could not be reached." };
const NOTHING: ProviderAnswer = { ok: true, breaches: [], dataTypes: [] };

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : [];
}

// ---------- Have I Been Pwned: GET /api/v3/breachedaccount/{email}?truncateResponse=false ----------
// Found: 200 [{ Name, Title, BreachDate: "2012-05-05", DataClasses: [...] }]. Not found: 404.
export function interpretHibpResponse(httpStatus: number, body: unknown): ProviderAnswer {
  if (httpStatus === 404) return NOTHING;
  if (httpStatus === 429) return RATE_LIMITED;
  if (httpStatus === 401 || httpStatus === 403) return { ok: false, message: "The HIBP API key was refused." };
  if (httpStatus !== 200 || !Array.isArray(body)) return UNREACHABLE;
  const breaches: { name: string; date?: string }[] = [];
  const dataTypes: string[] = [];
  for (const item of body as Record<string, unknown>[]) {
    const name = typeof item?.["Title"] === "string" ? item["Title"] : item?.["Name"];
    if (typeof name !== "string" || name === "") continue;
    const date = typeof item["BreachDate"] === "string" ? item["BreachDate"].slice(0, 7) : undefined;
    breaches.push(date ? { name, date } : { name });
    dataTypes.push(...strings(item["DataClasses"]));
  }
  return { ok: true, breaches, dataTypes };
}

// ---------- XposedOrNot: GET /v1/check-email/{email} ----------
// Found: 200 {"breaches": [["Adobe", "LinkedIn", ...]]}. Not found: {"Error": "Not found"}.
export function interpretXonResponse(httpStatus: number, body: unknown): ProviderAnswer {
  if (httpStatus === 429) return RATE_LIMITED;
  const data = (body ?? {}) as { breaches?: unknown; Error?: unknown };
  if (data.Error === "Not found") return NOTHING;
  if (httpStatus !== 200 || !Array.isArray(data.breaches)) return UNREACHABLE;
  return { ok: true, breaches: strings(data.breaches.flat()).map((name) => ({ name })), dataTypes: [] };
}

// ---------- LeakCheck public API: GET /api/public?check={email} ----------
// Found: {"success": true, "fields": ["password", ...], "sources": [{"name": "X.com", "date": "2021-07"}]}
// Not found: {"success": false, "error": "Not found"}.
const LEAKCHECK_FIELDS: Record<string, string> = {
  password: "Passwords", username: "Usernames", phone: "Phone numbers",
  ip: "IP addresses", ip1: "IP addresses", ip2: "IP addresses",
  name: "Names", first_name: "Names", last_name: "Names", middle_name: "Names", profile_name: "Names",
  address: "Physical addresses", city: "Physical addresses", zip: "Physical addresses", state: "Physical addresses",
  dob: "Dates of birth", ssn: "Government ID numbers", gender: "Genders",
  country: "Countries", company_name: "Employers",
};
export function interpretLeakCheckResponse(httpStatus: number, body: unknown): ProviderAnswer {
  if (httpStatus === 429) return RATE_LIMITED;
  const data = (body ?? {}) as { success?: unknown; error?: unknown; sources?: unknown; fields?: unknown };
  if (data.success === false && data.error === "Not found") return NOTHING;
  if (httpStatus !== 200 || data.success !== true || !Array.isArray(data.sources)) return UNREACHABLE;
  const breaches = (data.sources as Record<string, unknown>[])
    .filter((s) => typeof s?.["name"] === "string" && s["name"] !== "")
    .map((s) => {
      const date = typeof s["date"] === "string" && s["date"] !== "" ? s["date"] : undefined;
      return date ? { name: s["name"] as string, date } : { name: s["name"] as string };
    });
  const dataTypes = strings(data.fields).flatMap((f) => (LEAKCHECK_FIELDS[f] ? [LEAKCHECK_FIELDS[f]] : []));
  return { ok: true, breaches, dataTypes };
}

// "LinkedIn", "linkedin.com" and "Linked In" count as the same breach.
export function breachKey(name: string): string {
  return name.toLowerCase().replace(/\.(com|net|org|ru|io|co|in|me|tv)$/, "").replace(/[^a-z0-9]/g, "");
}

// ---------- Sensitive breaches ----------
// Being in some breaches (adult or dating sites, health services, spyware...) reveals
// something private about a person. Anyone can type anyone's email, so weTrace never
// shows these. HIBP flags them in its public breach list (GET /api/v3/breaches, no key
// needed): see sensitiveKeysFromHibpList. Names HIBP doesn't know are caught by keywords.
const SENSITIVE_WORDS = new Set([
  "adult", "dating", "date", "hookup", "escort", "escorts", "erotic", "erotica", "nude", "nudes",
  "fetish", "swinger", "swingers", "milf", "hentai", "xxx", "camgirl", "camgirls", "onlyfans",
  "fling", "affair", "affairs", "gay", "lesbian", "lgbt", "grindr", "kink", "bdsm",
]);
const SENSITIVE_PARTS = ["porn", "sexclub", "sexshop", "sexcam", "sexchat", "sexdate", "xxx", "hentai", "erotic", "escort"];

export function looksSensitive(name: string): boolean {
  const lower = name.toLowerCase();
  if (SENSITIVE_PARTS.some((part) => lower.replace(/[^a-z]/g, "").includes(part))) return true;
  return lower.split(/[^a-z]+/).some((word) => SENSITIVE_WORDS.has(word) || /^sex/.test(word));
}

// Builds the set of breach keys (by name, title and domain) that HIBP marks as sensitive.
export function sensitiveKeysFromHibpList(body: unknown): Set<string> {
  const keys = new Set<string>();
  if (!Array.isArray(body)) return keys;
  for (const b of body as Record<string, unknown>[]) {
    if (b?.["IsSensitive"] !== true) continue;
    for (const field of ["Name", "Title", "Domain"]) {
      const value = b[field];
      if (typeof value === "string" && value !== "") keys.add(breachKey(value));
    }
  }
  return keys;
}

export function isSensitiveBreach(name: string, sensitiveKeys: Set<string>): boolean {
  return sensitiveKeys.has(breachKey(name)) || looksSensitive(name);
}

// Combines all provider answers into one result. The first provider listed wins for
// display names and dates, so list the most trusted provider first.
// Breaches from sensitive sites are left out (see isSensitiveBreach).
export function mergeOutcomes(outcomes: ProviderOutcome[], sensitiveKeys: Set<string> = new Set()): CheckResult {
  const providers = outcomes.map((o) => ({ provider: o.provider, ok: o.ok }));
  const working = outcomes.filter((o): o is ProviderOutcome & { ok: true } => o.ok);
  if (working.length === 0) {
    const failed = outcomes.find((o) => !o.ok);
    return { status: "error", message: failed && !failed.ok ? failed.message : "No breach service is configured." };
  }

  const byKey = new Map<string, Breach>();
  for (const o of working) {
    for (const b of o.breaches) {
      const key = breachKey(b.name);
      if (!key || isSensitiveBreach(b.name, sensitiveKeys)) continue;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, b.date ? { name: b.name, date: b.date, sources: [o.provider] } : { name: b.name, sources: [o.provider] });
      } else {
        if (!existing.sources.includes(o.provider)) existing.sources.push(o.provider);
        if (!existing.date && b.date) existing.date = b.date;
      }
    }
  }
  if (byKey.size === 0) return { status: "none", providers };

  const seen = new Set<string>();
  const dataTypes = working.flatMap((o) => o.dataTypes).filter((t) => {
    const k = t.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  // Newest first, undated last.
  const breaches = [...byKey.values()].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return { status: "found", breaches, dataTypes, providers };
}

export type Lookup = (email: string) => Promise<CheckResult>;

// Validates, then runs the lookup with a time limit.
export async function checkEmail(email: string, lookup: Lookup, timeoutMs = 12000): Promise<CheckResult> {
  if (validateEmail(email)) return { status: "error", message: "The email address was not valid." };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<CheckResult>((resolve) => {
    timer = setTimeout(() => resolve({ status: "error", message: "The request took too long." }), timeoutMs);
  });
  try {
    return await Promise.race([lookup(email.trim()), timeout]);
  } catch {
    return { status: "error", message: "The check could not be completed." };
  } finally {
    clearTimeout(timer);
  }
}
