// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/main";

describe("Volta app smoke flow", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders the wallet-empty trading desk", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "Volta" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect wallet" })).toBeTruthy();
    expect(screen.getAllByText("Wallet is not connected.").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Reserve quote" }).hasAttribute("disabled")).toBe(true);
  });

  it("shows a paused state when the oracle is stale", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Stale oracle" }));

    expect(screen.getByText("Trading paused")).toBeTruthy();
    expect(screen.getByText("Oracle update is stale.")).toBeTruthy();
  });

  it("connects a browser wallet, reserves a quote, and applies settlement preview", async () => {
    Object.defineProperty(window, "solana", {
      configurable: true,
      value: {
        connect: vi.fn().mockResolvedValue({ publicKey: { toBase58: () => "Volta111111111111111111111111111111111111" } }),
        disconnect: vi.fn().mockResolvedValue(undefined),
      },
    });

    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Connect wallet" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Volt...1111" })).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Reserve quote" }));

    expect(screen.getByText("Quote reserved locally. Submit the matching Anchor instruction after devnet deploy.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Settle option" }).hasAttribute("disabled")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Settle option" }));

    expect(screen.getByText("Settlement preview applied locally. On-chain settlement requires a deployed devnet program.")).toBeTruthy();
  });

  it("surfaces invalid ticket quantities as disabled error states", () => {
    render(<App />);

    const quantity = screen.getByLabelText("Contracts");
    fireEvent.change(quantity, { target: { value: "0" } });

    expect(screen.getByText("Contract quantity must be greater than zero.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reserve quote" }).hasAttribute("disabled")).toBe(true);
  });
});
