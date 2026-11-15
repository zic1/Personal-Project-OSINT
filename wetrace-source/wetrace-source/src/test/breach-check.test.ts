import { describe, it, expect } from "vitest";
import { validateEmail, checkEmail } from "@/lib/breach-check";

describe("validateEmail", () => {
  it("empty input", () => expect(validateEmail("  ")).toBe("Please enter your email address."));
  it("invalid format", () => expect(validateEmail("abc@")).toBe("Please enter a valid email address."));
  it("valid email", () => expect(validateEmail("me@example.com")).toBeNull());
});

describe("checkEmail", () => {
  it("never claims a real result in demo mode", async () => {
    expect((await checkEmail("me@example.com")).status).toBe("demo");
  });
  it("rejects invalid email without checking", async () => {
    expect((await checkEmail("bad")).status).toBe("error");
  });
});
