import { describe, it, expect, vi } from "vitest";
import {
  validateEmail,
  checkEmail,
  interpretHibpResponse,
  interpretXonResponse,
  interpretLeakCheckResponse,
  mergeOutcomes,
  sensitiveKeysFromHibpList,
  isSensitiveBreach,
  looksSensitive,
} from "@/lib/breach-check";

describe("validateEmail", () => {
  it("empty input", () => expect(validateEmail("  ")).toBe("Please enter your email address."));
  it("invalid format", () => expect(validateEmail("abc@")).toBe("Please enter a valid email address."));
  it("valid email", () => expect(validateEmail("me@example.com")).toBeNull());
});

describe("interpretHibpResponse", () => {
  it("reads titles, dates and data classes", () => {
    const body = [{ Name: "Adobe", Title: "Adobe", BreachDate: "2013-10-04", DataClasses: ["Email addresses", "Passwords"] }];
    expect(interpretHibpResponse(200, body)).toEqual({
      ok: true,
      breaches: [{ name: "Adobe", date: "2013-10" }],
      dataTypes: ["Email addresses", "Passwords"],
    });
  });
  it("treats 404 as no breaches", () => {
    expect(interpretHibpResponse(404, null)).toEqual({ ok: true, breaches: [], dataTypes: [] });
  });
  it("reports a bad key and rate limiting as failures", () => {
    expect(interpretHibpResponse(401, null).ok).toBe(false);
    expect(interpretHibpResponse(429, null).ok).toBe(false);
  });
});

describe("interpretXonResponse", () => {
  it("lists breach names when found", () => {
    expect(interpretXonResponse(200, { breaches: [["Adobe", "LinkedIn"]] })).toEqual({
      ok: true,
      breaches: [{ name: "Adobe" }, { name: "LinkedIn" }],
      dataTypes: [],
    });
  });
  it("treats Not found as no breaches", () => {
    expect(interpretXonResponse(200, { Error: "Not found", email: null })).toEqual({ ok: true, breaches: [], dataTypes: [] });
  });
  it("fails on an odd answer", () => expect(interpretXonResponse(500, null).ok).toBe(false));
});

describe("interpretLeakCheckResponse", () => {
  it("reads sources and maps field names, ignoring unknown fields", () => {
    const body = { success: true, found: 2, fields: ["password", "ip1", "ip2", "origin"], sources: [{ name: "LinkedIn.com", date: "2016-05" }, { name: "Foo", date: "" }] };
    expect(interpretLeakCheckResponse(200, body)).toEqual({
      ok: true,
      breaches: [{ name: "LinkedIn.com", date: "2016-05" }, { name: "Foo" }],
      dataTypes: ["Passwords", "IP addresses", "IP addresses"],
    });
  });
  it("treats Not found as no breaches", () => {
    expect(interpretLeakCheckResponse(200, { success: false, error: "Not found" }).ok).toBe(true);
  });
});

describe("mergeOutcomes", () => {
  it("merges the same breach from different providers", () => {
    const result = mergeOutcomes([
      { provider: "HIBP", ok: true, breaches: [{ name: "LinkedIn", date: "2012-05" }], dataTypes: ["Passwords"] },
      { provider: "XON", ok: true, breaches: [{ name: "linkedin.com" }, { name: "Adobe" }], dataTypes: [] },
      { provider: "LC", ok: false, message: "down" },
    ]);
    expect(result).toEqual({
      status: "found",
      breaches: [
        { name: "LinkedIn", date: "2012-05", sources: ["HIBP", "XON"] },
        { name: "Adobe", sources: ["XON"] },
      ],
      dataTypes: ["Passwords"],
      providers: [
        { provider: "HIBP", ok: true },
        { provider: "XON", ok: true },
        { provider: "LC", ok: false },
      ],
    });
  });
  it("reports none when every working provider found nothing", () => {
    expect(mergeOutcomes([{ provider: "XON", ok: true, breaches: [], dataTypes: [] }]).status).toBe("none");
  });
  it("is an error only when every provider failed", () => {
    expect(mergeOutcomes([{ provider: "XON", ok: false, message: "down" }])).toEqual({ status: "error", message: "down" });
    expect(mergeOutcomes([]).status).toBe("error");
  });
});

describe("checkEmail", () => {
  it("rejects invalid email without calling the service", async () => {
    const lookup = vi.fn();
    expect((await checkEmail("bad", lookup)).status).toBe("error");
    expect(lookup).not.toHaveBeenCalled();
  });
  it("passes the trimmed email to the lookup", async () => {
    const lookup = vi.fn().mockResolvedValue({ status: "none", providers: [] });
    await checkEmail("  me@example.com ", lookup);
    expect(lookup).toHaveBeenCalledWith("me@example.com");
  });
  it("turns a failed lookup into an error", async () => {
    const lookup = vi.fn().mockRejectedValue(new Error("network"));
    expect((await checkEmail("me@example.com", lookup)).status).toBe("error");
  });
  it("times out slow lookups", async () => {
    const lookup = () => new Promise<never>(() => {});
    expect(await checkEmail("me@example.com", lookup, 20)).toEqual({ status: "error", message: "The request took too long." });
  });
});

describe("sensitive breaches", () => {
  const hibpList = [
    { Name: "AshleyMadison", Title: "Ashley Madison", Domain: "ashleymadison.com", IsSensitive: true },
    { Name: "Adobe", Title: "Adobe", Domain: "adobe.com", IsSensitive: false },
  ];

  it("collects HIBP's sensitive breaches by name, title and domain", () => {
    const keys = sensitiveKeysFromHibpList(hibpList);
    expect(isSensitiveBreach("AshleyMadison", keys)).toBe(true);
    expect(isSensitiveBreach("ashleymadison.com", keys)).toBe(true);
    expect(isSensitiveBreach("Adobe", keys)).toBe(false);
  });

  it("catches obvious names HIBP doesn't know, without flagging normal ones", () => {
    for (const name of ["Sexclub.ru", "Fling.com", "PornHub", "Escort-Ads", "Adult FriendFinder"]) {
      expect(looksSensitive(name)).toBe(true);
    }
    for (const name of ["Essex Council", "Sussex", "Updating Inc", "LinkedIn", "Adobe", "Canva"]) {
      expect(looksSensitive(name)).toBe(false);
    }
  });

  it("leaves sensitive breaches out of the merged result", () => {
    const keys = sensitiveKeysFromHibpList(hibpList);
    const result = mergeOutcomes(
      [{ provider: "XON", ok: true, breaches: [{ name: "AshleyMadison" }, { name: "Sexclub.ru" }, { name: "Adobe" }], dataTypes: [] }],
      keys,
    );
    expect(result.status === "found" && result.breaches.map((b) => b.name)).toEqual(["Adobe"]);
  });

  it("reports none when every breach found was sensitive", () => {
    const result = mergeOutcomes([{ provider: "XON", ok: true, breaches: [{ name: "Sexclub.ru" }], dataTypes: [] }]);
    expect(result.status).toBe("none");
  });
});
