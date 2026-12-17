# weTrace: requirements for a data breach API

What weTrace needs from a breach-check API before it can leave demonstration mode,
and which APIs could meet those needs. Prices and limits change, so check each
provider's own pages before you decide. (Researched December 2026.)

> **Status:** weTrace asks several services at once and merges their answers:
> Have I Been Pwned (only when `HIBP_API_KEY` is set in `.env.local`), XposedOrNot and the
> LeakCheck public API. The server code is in `src/lib/breach-check.functions.ts`, and the
> response parsing and merging are in `src/lib/breach-check.ts`. To add a provider, add an
> entry to `PROVIDERS` plus an `interpret...Response` function with tests.

## Must have

1. **Look up a single email address** and return the *names* of the breaches it appears in
   (for example "ExampleSite, 2019"). It must never return the leaked passwords or other
   leaked values. weTrace only needs to say *where* an address was exposed.
2. **HTTPS only**, so the email address is encrypted on its way to the service.
3. **Clear "not found" answer**, kept separate from errors, so weTrace can tell "no breaches
   found" apart from "the check failed" (the page already shows different messages for these).
4. **Privacy terms that fit GDPR**: the provider says it does not store, log or resell the
   email addresses people look up, or it offers a Data Processing Agreement (DPA). If its
   servers are outside the EU, it should describe how that transfer is protected.
5. **Allowed for this use**: the terms of use let a public website check addresses that
   visitors type in themselves.
6. **Free, or a low price a student project can afford**, with a rate limit high enough
   for a school demo (a few checks per minute is enough).

## Nice to have

- Breach details that help users act: the breach date and the *types* of data exposed
  (email, password, phone number), but not the data itself.
- A verified or trusted flag, so weTrace doesn't present unconfirmed leaks as fact.
- A test mode or test addresses, so the page can be shown without using real emails.
- Clear documentation, and a stable, versioned API (for example `/v3/`).
- The email is sent in the request body or a hashed form rather than in the URL
  (URLs are more likely to end up in server logs).

## How weTrace will use the API

- The API key stays on the server. The browser calls a weTrace server function, which
  calls the breach API. The key is never put in the page's code.
- No request is sent until the visitor has given consent in the consent popup.
- weTrace does not store the email address or the result.
- Requests time out after 10 seconds, and the page shows the "check could not be
  completed" message with a Retry button.

## Candidate APIs

| API | Cost | API key | Fits the must-haves? |
| --- | --- | --- | --- |
| [Have I Been Pwned](https://haveibeenpwned.com/API/v3) (`breachedaccount`) | Paid monthly subscription. The cheapest tier is a few dollars a month (around $4) with a low request limit. Check the [current prices](https://haveibeenpwned.com/Subscription). | Yes, sent in the `hibp-api-key` header | Best fit. Returns breach names, dates and data types, never the leaked values. Well known and trusted. The email goes in the URL path, so it must only be called from the server. |
| [XposedOrNot](https://xposedornot.com) (`/v1/check-email/{email}`) | Free | Not needed for email checks | Good free option for a student project. Limit of about 1 request per second. Also puts the email in the URL. Read its privacy terms before using it. |
| [LeakCheck](https://leakcheck.io) (public API) | Free public API. Paid plans exist. | Not needed for the public API | Possible. The public API lists the breach sources without the leaked values. Its official docs need checking, because some of its paid features return raw leaked data, which weTrace must not use. |
| [OathNet](https://docs.oathnet.org) (`/service/v2/breach/search`) | Paid plans with a daily lookup limit | Yes, sent in the `x-api-key` header | **Not used.** It returns the full leaked records (plaintext passwords, addresses, dates of birth, even SSNs and IBANs) for any email. weTrace can't check that the person typing actually owns the address, so this would let anyone pull a stranger's leaked data through weTrace. |

**Recommendation:** start with **XposedOrNot**, because it is free and fine for a demo.
Move to **Have I Been Pwned** if the project needs the most trusted, best-documented
source. Avoid services that return leaked passwords or full records. Showing those
would go against what weTrace is for.

## Questions to ask the provider before going live

1. Do you log or keep the email addresses that are looked up? If you do, for how long?
2. Where are your servers, and is there a DPA for EU users?
3. May a public, non-commercial website show results to the person who typed the address?
4. What are the rate limits, and what error does the API return when they are reached?
5. Is there a test key or a set of test email addresses?
