// @vitest-environment jsdom
import { render, fireEvent, screen, cleanup, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Demo from "@/features/home/demo";
import { sampleCsv } from "@/features/home/sample";

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const log = () => within(screen.getByRole("region", { name: "Sample shift log" }));
const visitor = () => within(screen.getByRole("complementary", { name: "Visitor view" }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("plays the whole visit locally and keeps the visitor view and shift log in sync", () => {
  const network = vi.spyOn(globalThis, "fetch");
  render(<Demo />);
  click("Edit sample property");
  change("Property name", "Demo warehouse");
  change("Arrival instructions", "Wait outside gate 4");
  click("Continue to check-in");
  expect(screen.getByText(/Wait outside gate 4/)).toBeTruthy();
  change("Full name", "  Avery Park  ");
  click("Request entry");
  expect(log().getByText("Avery Park")).toBeTruthy();
  expect(visitor().getByText("Demo warehouse")).toBeTruthy();
  expect(visitor().getByText("Waiting")).toBeTruthy();
  change("Driver instructions", "Back up to Bay 6");
  click("Approve delivery");
  expect(visitor().getByText("Back up to Bay 6")).toBeTruthy();
  expect(visitor().getByText("Wait for the guard before entering.")).toBeTruthy();
  expect(log().queryByText("8:08 AM")).toBeNull();
  click("Record entry");
  expect(visitor().getByText(/Entry recorded/)).toBeTruthy();
  expect(log().getByText("8:08 AM")).toBeTruthy();
  expect(log().queryByText("8:45 AM")).toBeNull();
  click("Check out");
  expect(screen.getByText(/Completed visit/)).toBeTruthy();
  expect(visitor().getByText(/Visit complete/)).toBeTruthy();
  expect(log().getByText("8:45 AM")).toBeTruthy();
  click("Reset");
  expect(screen.getByDisplayValue("Riverbend Distribution")).toBeTruthy();
  expect(log().queryByText("Avery Park")).toBeNull();
  expect(network).not.toHaveBeenCalled();
});

it.each(["decline", "withdraw"])("never records admission after a %s decision", (decision) => {
  render(<Demo />);
  click("Approval");
  if (decision === "decline") click("Decline");
  else {
    click("Approve delivery");
    click("Revoke approval");
  }
  click("History");
  expect(screen.getByRole("button", { name: "Entry" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("button", { name: "Checkout" }).hasAttribute("disabled")).toBe(true);
  expect(
    visitor().getByText(decision === "decline" ? "Declined" : "Approval withdrawn"),
  ).toBeTruthy();
  expect(log().queryByText("8:08 AM")).toBeNull();
  expect(log().queryByText("8:45 AM")).toBeNull();
  expect(screen.queryByText("Record entry")).toBeNull();
});

it("validates property and arrival data even when skipping ahead", () => {
  render(<Demo />);
  click("Edit sample property");
  change("Property name", "  ");
  click("Approval");
  expect(screen.getByRole("alert").textContent).toContain("property name");
  change("Property name", "South Yard");
  click("Open sample QR link");
  change("Purpose", "meeting");
  click("History");
  expect(screen.getByRole("alert").textContent).toContain("reason");
  expect(screen.getByDisplayValue("Jordan Lee")).toBeTruthy();
  change("Host, reference or reason", "Office");
  click("Request entry");
  expect(screen.getByRole("button", { name: "Approve request" })).toBeTruthy();
});
it("escapes edited sample names and spreadsheet formulas on export", () => {
  expect(sampleCsv([['+Demo "Visit"', "Meeting"]])).toContain('"\'+Demo ""Visit""","Meeting"');
});

it("keeps one current step and the correct role as the walkthrough advances", () => {
  render(<Demo />);
  const steps = within(screen.getByRole("list", { name: "Sample visit steps" }));
  const expected = [
    ["Gate setup", "Property owner", "Continue to check-in"],
    ["Check-in", "Driver", "Request entry"],
    ["Approval", "Manager", "Approve delivery"],
    ["Entry", "Guard", "Record entry"],
    ["Checkout", "Guard", "Check out"],
    ["History", "Visit history", "Start again"],
  ];
  expect(steps.getAllByRole("button")).toHaveLength(expected.length);
  for (const [stage, role, action] of expected) {
    expect(steps.getByRole("button", { current: "step" }).getAttribute("aria-label")).toBe(stage);
    expect(screen.getByText(role)).toBeTruthy();
    click(action);
  }
  expect(steps.getByRole("button", { current: "step" }).getAttribute("aria-label")).toBe(
    "Gate setup",
  );
});

it("shows the completed visitor even when the shift list was previously filtered", () => {
  render(<Demo />);
  click("History");
  click("On site 1");
  expect(log().queryByText("Jordan Lee")).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "View shift log" }));
  expect(log().getByText("Jordan Lee")).toBeTruthy();
  expect(log().getByText("8:45 AM")).toBeTruthy();
});

it("reopens staff review from the demo phone and keeps the revoked visit in the shift log", () => {
  const network = vi.spyOn(globalThis, "fetch");
  render(<Demo />);
  click("Entry");
  click("Revoke approval");
  expect(visitor().getByText("Ref. G-1042")).toBeTruthy();
  click("Request entry again");
  expect(visitor().getByText("Ref. G-1043")).toBeTruthy();
  expect(visitor().getByText("Waiting")).toBeTruthy();
  expect(log().getByText("Withdrawn")).toBeTruthy();
  expect(log().getAllByText("Jordan Lee")).toHaveLength(2);
  expect((screen.getByLabelText("Driver instructions") as HTMLInputElement).value).toBe("");
  expect(screen.queryByText("Record entry")).toBeNull();
  click("Reset");
  expect(log().queryByText("Withdrawn")).toBeNull();
  expect(network).not.toHaveBeenCalled();
});
