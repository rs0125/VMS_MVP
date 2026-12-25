// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { credentials, forget } from "@/features/visits/credentials";
import { ArrivalForm } from "@/features/visits/arrival";
it("keeps two independent retry credentials by gate until success", () => {
  const pair = credentials("a");
  expect(credentials("a")).toEqual(pair);
  expect(credentials("b")).not.toEqual(pair);
  expect(pair.secret).toMatch(/^[a-f0-9]{64}$/);
  forget("a");
  expect(credentials("a")).not.toEqual(pair);
});
it("keeps entered details on failure and adapts required inputs", async () => {
  const mock = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error());
  render(<ArrivalForm code="other" />);
  const name = screen.getByLabelText("Full name") as HTMLInputElement;
  fireEvent.change(name, { target: { value: "Lee" } });
  fireEvent.change(screen.getByLabelText("Purpose"), { target: { value: "meeting" } });
  expect((screen.getByLabelText(/Company/) as HTMLInputElement).required).toBe(false);
  fireEvent.change(screen.getByLabelText(/Host/), { target: { value: "Ava" } });
  fireEvent.click(screen.getByText("Request entry"));
  expect((await screen.findByRole("alert")).textContent).toMatch(/Connection lost/);
  expect(name.value).toBe("Lee");
  mock.mockRestore();
});
it("keeps retry credentials in memory when session storage is unavailable", () => {
  const blocked = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("Blocked");
  });
  try {
    const saved = credentials("private");
    expect(credentials("private")).toEqual(saved);
    forget("private");
    expect(credentials("private")).not.toEqual(saved);
  } finally {
    blocked.mockRestore();
  }
});
