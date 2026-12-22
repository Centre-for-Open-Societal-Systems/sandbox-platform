import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SiteHeader } from "@/components/layout/site-header";
import { STORAGE_KEYS } from "@/lib/config";

vi.mock("next/navigation", () => ({ usePathname: () => "/catalog" }));

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe("SiteHeader", () => {
  it("offers Sign Up and Login to a visitor", () => {
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Login" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Back to Console" })).toBeNull();
  });

  it("links a signed-in administrator back to the console", () => {
    window.sessionStorage.setItem(STORAGE_KEYS.admin, JSON.stringify({ access_token: "t" }));
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Back to Console" }).getAttribute("href")).toBe("/admin/dashboard");
    expect(screen.queryByRole("link", { name: "Login" })).toBeNull();
  });

  it("links a signed-in participant to their dashboard", () => {
    window.localStorage.setItem(STORAGE_KEYS.participant, JSON.stringify({ access_token: "t" }));
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: "My Dashboard" }).getAttribute("href")).toBe("/participant/dashboard");
    expect(screen.queryByRole("link", { name: "Sign Up" })).toBeNull();
  });
});
