import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  KeyRound,
  RefreshCw,
  ShieldCheck,
  MailWarning,
  Vault,
  Eye,
} from "lucide-react";
import logoUrl from "@/assets/wetrace-logo.png";
import { validateEmail, checkEmail, type CheckResult, type ProviderStatus } from "@/lib/breach-check";
import { lookupBreaches } from "@/lib/breach-check.functions";
import { ConsentDialog } from "@/components/ConsentDialog";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "weTrace — Data Breach Checker" },
      { name: "description", content: "Check whether your email appears in known data breaches and learn how to protect your accounts." },
      { property: "og:title", content: "weTrace — See beyond the surface" },
      { property: "og:description", content: "A simple data-breach awareness tool and security tips." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const TIPS: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <KeyRound size={20} />, title: "Use unique passwords", text: "Do not reuse the same password across multiple accounts." },
  { icon: <RefreshCw size={20} />, title: "Change affected passwords", text: "If an account was involved in a breach, change its password immediately." },
  { icon: <ShieldCheck size={20} />, title: "Enable two-factor authentication", text: "Add an extra layer of protection to important accounts, such as a code sent to your phone when you log in." },
  { icon: <MailWarning size={20} />, title: "Watch out for phishing", text: "Phishing means fake messages that try to trick you. Avoid suspicious emails, links, and attachments." },
  { icon: <Vault size={20} />, title: "Use a password manager", text: "An app that creates and remembers strong, unique passwords for you." },
  { icon: <Eye size={20} />, title: "Check your accounts", text: "Look for unfamiliar logins, messages, or account changes." },
];

// Fades sections in as they scroll into view.
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll(".wt-reveal");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

function Index() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  // Consent is kept in memory only: nothing is written to cookies or storage.
  const [consent, setConsent] = useState<"unknown" | "given" | "declined">("unknown");
  const [consentOpen, setConsentOpen] = useState(false);
  const lookup = useServerFn(lookupBreaches);
  useReveal();

  function onEmailChange(value: string) {
    setEmail(value);
    if (error) setError("");
    // Ask for consent as soon as the person starts typing.
    if (consent === "unknown" && value !== "") setConsentOpen(true);
  }

  function acceptConsent() {
    setConsent("given");
    setConsentOpen(false);
  }

  function declineConsent() {
    setConsent("declined");
    setConsentOpen(false);
    setResult(null);
  }

  async function runCheck() {
    if (consent !== "given") {
      setConsentOpen(true);
      return;
    }
    const msg = validateEmail(email);
    setError(msg ?? "");
    if (msg || loading) return;
    setLoading(true);
    setResult(null);
    setResult(await checkEmail(email.trim(), (e) => lookup({ data: { email: e } })));
    setLoading(false);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    runCheck();
  }

  return (
    <>
      <header className="wt-header" id="home">
        <a href="#home" aria-label="weTrace home">
          <img src={logoUrl} alt="weTrace logo" />
        </a>
        <nav className="wt-nav" aria-label="Main">
          <a href="#home">Home</a>
          <a href="#how">How It Works</a>
          <a href="#tips">Security Tips</a>
          <a href="#about">About</a>
        </nav>
      </header>

      <main className="wt-main">
        <section className="wt-hero">
          <p className="wt-tagline">See beyond the surface</p>
          <h1>
            Check if your email has been <span>exposed</span>
          </h1>
          <p className="wt-lead">
            weTrace helps you check whether your email address appears in known data breaches
            and gives you advice on protecting your accounts.
          </p>

          <div className="wt-card wt-check">
            <form className="wt-form" onSubmit={onSubmit} noValidate>
              <label htmlFor="email">Email address</label>
              <div className="wt-form-row">
                <input
                  id="email"
                  type="email"
                  placeholder="example@email.com"
                  value={email}
                  onChange={(e) => onEmailChange(e.target.value)}
                  aria-describedby="email-error"
                  aria-invalid={!!error}
                />
                <button className="wt-btn" type="submit" disabled={loading}>
                  {loading && <span className="wt-spinner" aria-hidden />}
                  {loading ? "Checking..." : "Check Email"}
                </button>
              </div>
              {error && <p id="email-error" className="wt-error" role="alert">{error}</p>}
            </form>

            {consent === "declined" && (
              <p className="wt-note wt-declined" role="status">
                You have not given consent, so no check will be made. You can change this with "Privacy &amp; consent" below.
              </p>
            )}
            {loading && (
              <p className="wt-note" aria-live="polite" style={{ marginTop: 12 }}>
                Checking for known data breaches, please wait...
              </p>
            )}
            {result && <Result result={result} onRetry={runCheck} />}

            <p className="wt-note">
              Privacy: your email address is only used for this check. It is not saved, not put in
              the page address, and not recorded. We never ask for your password. Breach data is provided
              by <a href="https://haveibeenpwned.com" target="_blank" rel="noreferrer">Have I Been Pwned</a>,{" "}
              <a href="https://xposedornot.com" target="_blank" rel="noreferrer">XposedOrNot</a> and{" "}
              <a href="https://leakcheck.io" target="_blank" rel="noreferrer">LeakCheck</a>.
            </p>
            <button type="button" className="wt-link-btn" onClick={() => setConsentOpen(true)}>
              Privacy &amp; consent
            </button>
            {consent === "given" && (
              <button type="button" className="wt-link-btn" onClick={declineConsent}>
                Withdraw consent
              </button>
            )}
          </div>
          <ConsentDialog open={consentOpen} onAccept={acceptConsent} onDecline={declineConsent} />
        </section>

        <section id="how" className="wt-reveal">
          <h2>How it works</h2>
          <ol className="wt-steps">
            <li className="wt-card"><span className="wt-step-num">1</span>Enter the email address you want to check.</li>
            <li className="wt-card"><span className="wt-step-num">2</span>weTrace checks the address against several breach databases at once.</li>
            <li className="wt-card"><span className="wt-step-num">3</span>Review the result and follow the recommended security advice.</li>
          </ol>
          <p className="wt-note">Note: breach databases may not contain every incident.</p>
        </section>

        <section id="tips" className="wt-reveal">
          <h2>How to protect yourself</h2>
          <ul className="wt-tips">
            {TIPS.map((tip) => (
              <li key={tip.title} className="wt-card">
                <span className="wt-icon" aria-hidden>{tip.icon}</span>
                <h3>{tip.title}</h3>
                <p>{tip.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="about" className="wt-reveal">
          <h2>About weTrace</h2>
          <p>
            weTrace is a data-breach awareness project designed to help people understand their
            exposure to known data breaches and learn practical ways to protect their accounts.
          </p>
          <p className="wt-note">Created as an MYP5 Personal Project.</p>
        </section>
      </main>

      <footer className="wt-footer">
        <nav aria-label="Footer">
          <a href="#home">Home</a>
          <a href="#about">About</a>
          <a href="#tips">Security Tips</a>
        </nav>
        <p style={{ margin: 0 }}>© {new Date().getFullYear()} weTrace</p>
      </footer>
    </>
  );
}

function Sources({ providers }: { providers: ProviderStatus[] }) {
  return (
    <>
    <p className="wt-sources">
      Checked with:{" "}
      {providers.map((p) => (
        <span key={p.provider} className={p.ok ? "wt-src-ok" : "wt-src-fail"}>
          {p.ok ? "✓" : "✕"} {p.provider}
          {!p.ok && " (unavailable)"}
        </span>
      ))}
    </p>
    <p className="wt-sources">
      To protect people's privacy, breaches from sensitive sites (such as adult, dating or
      health sites) are never shown.
    </p>
    </>
  );
}

function Result({ result, onRetry }: { result: CheckResult; onRetry: () => void }) {
  if (result.status === "error") {
    return (
      <div className="wt-result wt-result-error" role="status">
        <h2>The breach check could not be completed.</h2>
        <p>{result.message} The services may be temporarily unavailable. Please try again.</p>
        <button className="wt-btn" onClick={onRetry}>Retry</button>
      </div>
    );
  }
  const someFailed = result.providers.some((p) => !p.ok);
  if (result.status === "none") {
    return (
      <div className="wt-result" role="status">
        <h2>No matching breaches were found.</h2>
        <p>
          This only covers records available to these services and does not guarantee your email
          has never been exposed.{someFailed && " Not every service answered, so try again later for a fuller check."}
        </p>
        <p>We still recommend following the security tips below.</p>
        <Sources providers={result.providers} />
      </div>
    );
  }
  const count = result.breaches.length;
  return (
    <div className="wt-result wt-result-found" role="status">
      <h2>Your email appeared in {count} known {count === 1 ? "breach" : "breaches"}.</h2>
      <p>This does not necessarily mean your account is currently compromised.</p>
      {result.dataTypes.length > 0 && (
        <p>
          <strong>Types of data exposed:</strong> {result.dataTypes.join(", ")}.
        </p>
      )}
      <ul className="wt-breach-list">
        {result.breaches.map((b) => (
          <li key={b.name} title={`Reported by ${b.sources.join(", ")}`}>
            {b.name}
            {b.date && <span className="wt-breach-date"> · {b.date}</span>}
          </li>
        ))}
      </ul>
      <p>Change the password for these accounts and anywhere you reused it, and turn on two-factor authentication.</p>
      <Sources providers={result.providers} />
    </div>
  );
}
