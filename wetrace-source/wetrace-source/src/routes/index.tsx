import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import logo from "@/assets/wetrace-logo.png.asset.json";
import { validateEmail, checkEmail, type CheckResult } from "@/lib/breach-check";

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

function Index() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);

  async function runCheck() {
    const msg = validateEmail(email);
    setError(msg ?? "");
    if (msg || loading) return;
    setLoading(true);
    setResult(null);
    setResult(await checkEmail(email.trim()));
    setLoading(false);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    runCheck();
  }

  return (
    <>
      <header className="wt-header" id="home">
        <img src={logo.url} alt="weTrace logo" />
      </header>
      <nav className="wt-nav">
        <a href="#home">Home</a>
        <a href="#how">How It Works</a>
        <a href="#tips">Security Tips</a>
        <a href="#about">About</a>
      </nav>

      <main className="wt-main">
        <section>
          <p className="wt-tagline">See beyond the surface.</p>
          <h1>Check if your email has been exposed</h1>
          <p>
            weTrace helps you check whether your email address appears in known data breaches
            and gives you advice on protecting your accounts.
          </p>
          <p className="wt-demo">
            <strong>Demonstration mode:</strong> weTrace is not connected to a real breach
            database yet, so actual breach checks are not available. No real results are shown.
          </p>

          <form className="wt-form" onSubmit={onSubmit} noValidate>
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              placeholder="example@email.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (error) setError(""); }}
              aria-describedby="email-error"
              aria-invalid={!!error}
            />
            {error && <p id="email-error" className="wt-error" role="alert">{error}</p>}
            <div>
              <button className="wt-btn" type="submit" disabled={loading}>
                {loading ? "Checking..." : "Check Email"}
              </button>
            </div>
          </form>
          <p className="wt-note">
            Privacy: your email address is only used for this check. It is not saved, not put in
            the page address, and not recorded. We never ask for your password. In demonstration
            mode your email is not sent anywhere.
          </p>

          {loading && <p aria-live="polite"><strong>Checking for known data breaches, please wait...</strong></p>}
          {result && <Result result={result} onRetry={runCheck} />}
        </section>

        <section id="how">
          <h2>How it works</h2>
          <ol>
            <li>Enter the email address you want to check.</li>
            <li>weTrace checks the available breach records.</li>
            <li>Review the result and follow the recommended security advice.</li>
          </ol>
          <p>Note: breach databases may not contain every incident.</p>
        </section>

        <section id="tips">
          <h2>How to protect yourself</h2>
          <ol>
            <li><strong>Use unique passwords.</strong> Do not reuse the same password across multiple accounts.</li>
            <li><strong>Change affected passwords.</strong> If an account was involved in a breach, change its password immediately.</li>
            <li><strong>Enable two-factor authentication.</strong> Add an extra layer of protection to important accounts, such as a code sent to your phone when you log in.</li>
            <li><strong>Watch out for phishing.</strong> Phishing means fake messages that try to trick you. Avoid suspicious emails, links, and attachments.</li>
            <li><strong>Use a password manager.</strong> An app that creates and remembers strong, unique passwords for you.</li>
            <li><strong>Check your accounts.</strong> Look for unfamiliar logins, messages, or account changes.</li>
          </ol>
        </section>

        <section id="about">
          <h2>About weTrace</h2>
          <p>
            weTrace is a data-breach awareness project designed to help people understand their
            exposure to known data breaches and learn practical ways to protect their accounts.
          </p>
          <p className="wt-note">Created as an MYP5 Personal Project.</p>
        </section>
      </main>

      <footer className="wt-footer">
        <a href="#home">Home</a>
        <a href="#about">About</a>
        <a href="#tips">Security Tips</a>
      </footer>
    </>
  );
}

function Result({ result, onRetry }: { result: CheckResult; onRetry: () => void }) {
  if (result.status === "error") {
    return (
      <div className="wt-result" role="status">
        <h2>The breach check could not be completed.</h2>
        <p>{result.message} The service may be temporarily unavailable. Please try again.</p>
        <button className="wt-btn" onClick={onRetry}>Retry</button>
      </div>
    );
  }
  if (result.status === "demo") {
    return (
      <div className="wt-result" role="status">
        <h2>Demonstration only — no real check was made</h2>
        <p>
          Your email address passed the format check, but weTrace is not yet connected to a
          real breach database. This is not a result about your email.
        </p>
        <p>Whatever the result would be, follow the security tips below to protect your accounts.</p>
      </div>
    );
  }
  if (result.status === "none") {
    return (
      <div className="wt-result" role="status">
        <h2>No matching breaches were found.</h2>
        <p>This only covers records available to the service and does not guarantee your email has never been exposed.</p>
        <p>We still recommend following the security tips below.</p>
      </div>
    );
  }
  return (
    <div className="wt-result" role="status">
      <h2>Your email appeared in known breach records.</h2>
      <p>This does not necessarily mean your account is currently compromised.</p>
      <ul>
        {result.breaches.map((b) => (
          <li key={b.name}>
            <strong>{b.name}</strong>
            {b.date && <> — {b.date}</>}
            {b.dataClasses?.length ? <> (exposed: {b.dataClasses.join(", ")})</> : null}
          </li>
        ))}
      </ul>
      <p>Change the password for these accounts and anywhere you reused it, and turn on two-factor authentication.</p>
    </div>
  );
}
