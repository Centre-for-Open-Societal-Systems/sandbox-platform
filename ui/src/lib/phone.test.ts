import { describe, expect, it } from "vitest";

import { mobileDigits, mobileNumberError } from "@/lib/phone";

describe("mobileNumberError (SANDBOX-175)", () => {
  it("accepts an Ethiopian number in national, local and international form", () => {
    expect(mobileNumberError("911234567", "ET")).toBeNull();
    expect(mobileNumberError("0911234567", "ET")).toBeNull();
    expect(mobileNumberError("+251 911 234 567", "ET")).toBeNull();
  });

  it("rejects an Ethiopian number with more or fewer than 9 digits", () => {
    const message = "Mobile number must be 9 digits after the country code (+251), e.g. +251911234567 or 0911234567.";
    expect(mobileNumberError("9112345678", "ET")).toBe(message);
    expect(mobileNumberError("91123456", "ET")).toBe(message);
    expect(mobileNumberError("+2519112345678", "ET")).toBe(message);
  });

  it("uses each country's length", () => {
    expect(mobileNumberError("8031234567", "NG")).toBeNull();
    expect(mobileNumberError("803123456", "NG")).toMatch(/must be 10 digits/);
    expect(mobileNumberError("712345678", "KE")).toBeNull();
  });

  it("asks for a number and refuses letters", () => {
    expect(mobileNumberError("  ", "ET")).toBe("Mobile number is required.");
    expect(mobileNumberError("91123abc7", "ET")).toBe("Mobile number can contain digits only.");
  });
});

describe("mobileDigits (sign-up field)", () => {
  it("keeps digits only, at most the country's length", () => {
    expect(mobileDigits("91a12-34 5678", "ET")).toBe("911234567");
    expect(mobileDigits("9112345678", "ET")).toBe("911234567");
    expect(mobileDigits("80312345678", "NG")).toBe("8031234567");
  });

  it("drops a leading 0 and a pasted dialling code", () => {
    expect(mobileDigits("0911234567", "ET")).toBe("911234567");
    expect(mobileDigits("+251 911 234 567", "ET")).toBe("911234567");
  });
});
