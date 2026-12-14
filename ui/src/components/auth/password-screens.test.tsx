import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NewPasswordScreen } from "@/components/auth/password-screens";
import { ToastProvider } from "@/components/ui/toast";

const resetPassword = vi.fn();
const replace = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn() }) }));
vi.mock("@/lib/services/participant", () => ({
  participantApi: { resetPassword: (...args: unknown[]) => resetPassword(...args) },
}));
vi.mock("@/lib/services/admin", () => ({ adminApi: {} }));

const RULES_ERROR = "The password does not meet all the rules below.";

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Save Password" }));
}

beforeEach(() => {
  resetPassword.mockReset();
  replace.mockReset();
});
afterEach(cleanup);

describe("NewPasswordScreen (SANDBOX-174)", () => {
  it("drops the rules error once a valid password is typed, then saves it", async () => {
    resetPassword.mockResolvedValue(undefined);
    render(
      <ToastProvider>
        <NewPasswordScreen role="user" token="tok" />
      </ToastProvider>,
    );

    type(/^New Password/, "weak");
    type(/^Confirm Password/, "weak");
    save();
    expect(screen.getByText(RULES_ERROR)).toBeTruthy();
    expect(resetPassword).not.toHaveBeenCalled();

    type(/^New Password/, "Strong@123");
    expect(screen.queryByText(RULES_ERROR)).toBeNull();

    type(/^Confirm Password/, "Strong@123");
    save();
    await waitFor(() => expect(resetPassword).toHaveBeenCalledWith("tok", "Strong@123"));
    expect(screen.queryByText(RULES_ERROR)).toBeNull();
  });
});
