// Breach-check logic. No real breach service is connected yet, so this runs in
// demonstration mode and never invents breach records.

export type Breach = { name: string; date?: string; dataClasses?: string[] };
export type CheckResult =
  | { status: "demo" }
  | { status: "none" }
  | { status: "found"; breaches: Breach[] }
  | { status: "error"; message: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Returns an error message, or null if the email looks valid.
// A valid format does not prove the address exists.
export function validateEmail(value: string): string | null {
  const email = value.trim();
  if (email === "") return "Please enter your email address.";
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return "Please enter a valid email address.";
  return null;
}

export async function checkEmail(email: string, timeoutMs = 10000): Promise<CheckResult> {
  if (validateEmail(email)) return { status: "error", message: "The email address was not valid." };
  try {
    // Demonstration mode: short pause so the loading message is visible.
    await new Promise((resolve, reject) => {
      const t = setTimeout(resolve, 1200);
      setTimeout(() => { clearTimeout(t); reject(new Error("timeout")); }, timeoutMs);
    });
    return { status: "demo" };
  } catch {
    return { status: "error", message: "The request took too long." };
  }
}
