import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChangePasswordDialog } from "@/components/admin/change-password-dialog";
import { ToastProvider } from "@/components/ui/toast";
import { ApiError } from "@/lib/api-client";

// A plain stub rather than vi.fn(): a vi.fn() whose promise rejects fails the test
// even when the component catches the rejection.
let calls: unknown[][] = [];
let respond: () => Promise<void> = async () => {};

vi.mock("@/lib/services/admin", () => ({
  adminApi: {
    changePassword: (...args: unknown[]) => {
      calls.push(args);
      return respond();
    },
  },
}));

function renderDialog(onChanged = vi.fn()) {
  render(
    <ToastProvider>
      <ChangePasswordDialog open onOpenChange={() => {}} onChanged={onChanged} />
    </ToastProvider>,
  );
  return onChanged;
}

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
}

/** The message shown under a field (its aria-describedby), or null. */
function errorUnder(label: RegExp): string | null {
  const id = screen.getByLabelText(label).getAttribute("aria-describedby");
  return id ? (document.getElementById(id)?.textContent ?? null) : null;
}

beforeEach(() => {
  calls = [];
  respond = async () => {};
});
afterEach(cleanup);

describe("ChangePasswordDialog", () => {
  it("checks the current password first and shows its error under that field", () => {
    renderDialog();
    type(/^New password/, "weak");
    submit();

    expect(errorUnder(/^Current password/)).toBe("Enter your current password.");
    expect(errorUnder(/^New password/)).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("drops the rules error as soon as the new password is edited (SANDBOX-174)", () => {
    renderDialog();
    type(/^Current password/, "Old@1234");
    type(/^New password/, "weak");
    submit();
    expect(errorUnder(/^New password/)).toBe("The new password does not meet all the rules.");

    type(/^New password/, "Strong@123");
    expect(errorUnder(/^New password/)).toBeNull();
    expect(screen.queryByText(/does not meet all the rules/)).toBeNull();
  });

  it("shows a wrong current password from the server under the current password field", async () => {
    respond = () => Promise.reject(new ApiError("Current password is incorrect.", 400, 400));
    const onChanged = renderDialog();
    type(/^Current password/, "Wrong@123");
    type(/^New password/, "Strong@123");
    type(/^Confirm new password/, "Strong@123");
    submit();

    await waitFor(() => expect(errorUnder(/^Current password/)).toBe("Current password is incorrect."));
    expect(calls).toEqual([["Wrong@123", "Strong@123"]]);
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("saves a valid change", async () => {
    const onChanged = renderDialog();
    type(/^Current password/, "Old@1234");
    type(/^New password/, "Strong@123");
    type(/^Confirm new password/, "Strong@123");
    submit();

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
