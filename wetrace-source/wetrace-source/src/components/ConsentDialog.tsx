import { useEffect, useId, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";

// TODO: replace with the address people should write to about their data.
export const CONTACT_EMAIL = "your-contact@example.com";

type Props = {
  open: boolean;
  onAccept: () => void;
  onDecline: () => void;
};

// GDPR-style consent request shown before an email address is checked.
// Consent must be freely given, specific, informed and unambiguous (GDPR Art. 4(11), 7),
// so the boxes start unticked and declining is as easy as accepting.
export function ConsentDialog({ open, onAccept, onDecline }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [agreed, setAgreed] = useState(false);
  const [ageOk, setAgeOk] = useState(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setAgreed(false);
      setAgeOk(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="wt-dialog"
      aria-labelledby={titleId}
      // Escape key counts as declining.
      onCancel={(e) => { e.preventDefault(); onDecline(); }}
    >
      <div className="wt-dialog-head">
        <span className="wt-icon" aria-hidden><ShieldCheck size={20} /></span>
        <h2 id={titleId}>Your privacy before we check</h2>
      </div>

      <div className="wt-dialog-body">
        <p>
          To check whether your email address appears in known data breaches, weTrace needs to
          use your email address. Under the EU General Data Protection Regulation (GDPR) we ask
          for your consent first.
        </p>

        <dl className="wt-facts">
          <dt>What we use</dt>
          <dd>Only the email address you type. We never ask for your password.</dd>

          <dt>Why</dt>
          <dd>Only to run this breach check. It is not used for marketing, profiling or anything else.</dd>

          <dt>Legal basis</dt>
          <dd>Your consent (GDPR Art. 6(1)(a)).</dd>

          <dt>Who receives it</dt>
          <dd>
            Your email is sent securely (HTTPS) from the weTrace server to these breach-checking
            services, only to look it up:{" "}
            <a href="https://haveibeenpwned.com/Privacy" target="_blank" rel="noreferrer">Have I Been Pwned</a>,{" "}
            <a href="https://xposedornot.com/privacy" target="_blank" rel="noreferrer">XposedOrNot</a> and{" "}
            <a href="https://leakcheck.io/privacy" target="_blank" rel="noreferrer">LeakCheck</a>.
            They may process it outside the EU, and their own privacy policies apply to the lookup.
            weTrace only receives breach names, dates and the kinds of data exposed, never leaked passwords.
          </dd>

          <dt>How long we keep it</dt>
          <dd>
            weTrace does not keep it. It is not saved, logged, put in the page address, or stored in
            cookies. Your consent choice is only remembered until you reload or leave this page.
          </dd>

          <dt>Your rights</dt>
          <dd>
            You can withdraw consent at any time using "Withdraw consent" below the form.
            You also have the right to access, correct and delete your data, and to complain to
            your national data protection authority. Contact: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </dd>
        </dl>

        <label className="wt-check-row">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>I agree that weTrace may use my email address to check it against known data breaches, as described above.</span>
        </label>
        <label className="wt-check-row">
          <input type="checkbox" checked={ageOk} onChange={(e) => setAgeOk(e.target.checked)} />
          <span>I am 16 or older, or my parent or guardian has agreed to this.</span>
        </label>
      </div>

      <div className="wt-dialog-actions">
        <button type="button" className="wt-btn wt-btn-ghost" onClick={onDecline}>
          Decline
        </button>
        <button type="button" className="wt-btn" disabled={!agreed || !ageOk} onClick={onAccept}>
          Accept and continue
        </button>
      </div>
    </dialog>
  );
}
