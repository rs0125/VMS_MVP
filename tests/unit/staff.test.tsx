// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, act } from "@testing-library/react";
import { Queue } from "@/features/staff/queue";
import { PropertyForm } from "@/features/setup/property-form";
import { VisitorStatus } from "@/features/visits/status";
import { api } from "@/features/api";
const staff = vi.hoisted(() => ({ role: "guard" }));
vi.mock("@/features/staff/shell", () => ({ useStaff: () => ({ staff, live: true }) }));
vi.mock("@/features/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/api")>()),
  api: vi.fn(),
}));
const row = {
  name: "Morgan",
  reference: "101",
  company: "Shipco",
  purpose: "pickup",
  vehicle: "TX",
  id: "one",
  version: 1,
  status: "waiting",
  requested_at: new Date().toISOString(),
};
beforeEach(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.mocked(api).mockReset();
  vi.unstubAllGlobals();
});
it("hides manager actions for a guard and disables transitions when stale", async () => {
  staff.role = "guard";
  vi.mocked(api).mockResolvedValue([row]);
  render(<Queue />);
  await screen.findByText(/Morgan/);
  expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  fireEvent(window, new Event("offline"));
  expect(screen.getByRole("alert").textContent).toContain("Disconnected");
  expect(screen.getByRole("button", { name: "Cancel visit" }).hasAttribute("disabled")).toBe(true);
  vi.mocked(api).mockResolvedValue([]);
  fireEvent(window, new Event("online"));
  await screen.findByText("No visitors waiting");
  expect(screen.queryByRole("alert")).toBeNull();
});
it("does not claim success on a failed approval and reconciles with the server", async () => {
  staff.role = "manager";
  vi.mocked(api)
    .mockResolvedValueOnce([row])
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValue([row]);
  render(<Queue />);
  fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
  fireEvent.change(screen.getByLabelText(/Visitor instructions/), { target: { value: "Bay 4" } });
  fireEvent.click(screen.getByRole("button", { name: "Approve visit" }));
  await screen.findByText(/Connection lost/);
  expect(screen.getByRole("button", { name: "Approved 0" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Waiting 1" })).toBeTruthy();
  expect(vi.mocked(api).mock.calls.map(([op]) => op)).toEqual(["queue", "approve", "queue"]);
});
it("resumes unfinished property setup after a reload in the same tab", () => {
  const form = <PropertyForm account="owner@example.test" done={vi.fn()} />;
  render(form);
  fireEvent.change(screen.getByLabelText("City"), { target: { value: "Austin" } });
  cleanup();
  render(form);
  expect((screen.getByLabelText("City") as HTMLInputElement).value).toEqual("Austin");
});
it("shows the latest receipt status on refresh and removes an old instruction after expiry", async () => {
  const read = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        status: "approved",
        property: "Depot",
        instruction: "Bay 5",
        reference: "AA",
      }),
    )
    .mockResolvedValue(Response.json(null));
  vi.stubGlobal("fetch", read);
  render(<VisitorStatus />);
  await screen.findByText("Bay 5");
  fireEvent.click(screen.getByText("Refresh"));
  await waitFor(() => expect(screen.queryByText("Bay 5")).toBeNull());
  expect(screen.getByText(/No active receipt/)).toBeTruthy();
});
it("refreshes a visible receipt every five seconds", async () => {
  vi.useFakeTimers();
  try {
    const read = vi.fn().mockImplementation(async () => Response.json(null));
    vi.stubGlobal("fetch", read);
    render(<VisitorStatus />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10001);
    });
    expect(read).toHaveBeenCalledTimes(3);
  } finally {
    vi.useRealTimers();
  }
});
it("finds an on-site visitor from the default waiting tab", async () => {
  vi.mocked(api).mockResolvedValue([{ ...row, status: "on_site", entered_at: row.requested_at }]);
  render(<Queue />);
  await screen.findByText("No visitors waiting");
  fireEvent.change(screen.getByLabelText("Search active visits"), { target: { value: "Shipco" } });
  expect(screen.getByText(/Morgan/)).toBeTruthy();
  expect(screen.getByText("Check out")).toBeTruthy();
});
it("restores the previous status filter and focus when search closes", async () => {
  vi.mocked(api).mockResolvedValue([row]);
  render(<Queue />);
  fireEvent.click(await screen.findByRole("button", { name: "Approved 0" }));
  const trigger = screen.getByRole("button", { name: "Search visits" });
  fireEvent.click(trigger);
  const input = screen.getByRole("searchbox");
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: "Shipco" } });
  fireEvent.click(screen.getByRole("button", { name: "Waiting 1" }));
  expect(screen.getByText(/Morgan/)).toBeTruthy();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(screen.getByText("No approved visits")).toBeTruthy();
  expect(document.activeElement).toBe(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
});
it("clears a checkout confirmation automatically and keeps the queue usable", async () => {
  vi.mocked(api)
    .mockResolvedValueOnce([{ ...row, status: "on_site", entered_at: row.requested_at }])
    .mockResolvedValueOnce({})
    .mockResolvedValue([]);
  render(<Queue />);
  fireEvent.click(await screen.findByRole("button", { name: "On site 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Check out" }));
  vi.useFakeTimers();
  try {
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirm checkout" }));
    });
    expect(screen.getByRole("status").textContent).toContain("Morgan · Checked out");
    expect(screen.getByText("No one on site")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(3500);
    });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("button", { name: "On site 0" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  } finally {
    vi.useRealTimers();
  }
});
it("does not allow export of a previous search while filters have unapplied edits", async () => {
  staff.role = "owner";
  Object.assign(staff, { workspace: { timezone: "America/Chicago" } });
  vi.mocked(api).mockResolvedValue({ total: 11, rows: [], timezone: "America/Chicago" });
  const { History } = await import("@/features/staff/history");
  render(<History />);
  const button = await screen.findByRole("button", { name: "Export 11 to CSV" });
  fireEvent.change(screen.getByLabelText("Search"), { target: { value: "Shipco" } });
  expect(button.hasAttribute("disabled")).toBe(true);
});
it("keeps the queue stale if a request started before a disconnect finishes late", async () => {
  let finish!: (value: unknown) => void;
  vi.mocked(api)
    .mockResolvedValueOnce([row])
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  render(<Queue />);
  await screen.findByText(/Morgan/);
  fireEvent(window, new Event("focus"));
  fireEvent(window, new Event("offline"));
  await act(async () => finish([row]));
  expect(screen.queryByRole("alert")?.textContent).toContain("Disconnected");
  expect(screen.getByText("Cancel visit").hasAttribute("disabled")).toBe(true);
});
it("applies a slow queue read and coalesces a burst of changes into one follow-up", async () => {
  let finish!: (value: unknown) => void;
  vi.mocked(api)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockImplementation(() => new Promise(() => {}));
  render(<Queue />);
  for (let i = 0; i < 4; i++) fireEvent(window, new Event("queue-change"));
  await act(async () => finish([row]));
  expect(screen.queryByText(/Morgan/)).toBeTruthy();
  expect(api).toHaveBeenCalledTimes(2);
});
it("hides directions immediately offline and ignores a late approval after reconnect", async () => {
  const approved = () =>
    Response.json({ status: "approved", instruction: "Bay 5", reference: "AA", property: "Depot" });
  let finish!: (value: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(approved())
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValueOnce(
        Response.json({ status: "declined", withdrawn: true, reference: "AA", property: "Depot" }),
      ),
  );
  render(<VisitorStatus />);
  await screen.findByText("Bay 5");
  fireEvent.click(screen.getByText("Refresh"));
  fireEvent(window, new Event("offline"));
  expect(screen.queryByText("Bay 5")).toBeNull();
  expect(screen.queryByText("Approved")).toBeNull();
  fireEvent(window, new Event("online"));
  await screen.findByText("Approval withdrawn");
  await act(async () => finish(approved()));
  expect(screen.queryByText("Bay 5")).toBeNull();
  expect(screen.getByText("Approval withdrawn")).toBeTruthy();
});
it("retries a failed vendor list on reconnect without losing a draft", async () => {
  const { Vendors } = await import("@/features/staff/vendors");
  vi.mocked(api).mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce([]);
  render(<Vendors />);
  await screen.findByRole("alert");
  expect(screen.queryByText("Loading passes…")).toBeNull();
  fireEvent.change(screen.getByLabelText("Vendor name"), { target: { value: "Jo" } });
  fireEvent(window, new Event("online"));
  await screen.findByText("No passes yet.");
  expect(screen.queryByRole("alert")).toBeNull();
  expect((screen.getByLabelText("Vendor name") as HTMLInputElement).value).toBe("Jo");
});
it("does not submit an empty or duplicate correction while a save is pending", async () => {
  Object.assign(staff, { role: "manager", workspace: { timezone: "America/Chicago" } });
  vi.mocked(api)
    .mockResolvedValueOnce({
      total: 1,
      rows: [{ ...row, status: "declined" }],
      timezone: "America/Chicago",
    })
    .mockResolvedValueOnce([])
    .mockImplementation(() => new Promise(() => {}));
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const { History } = await import("@/features/staff/history");
  render(<History />);
  fireEvent.click(await screen.findByText("Morgan"));
  const field = await screen.findByLabelText(/Correction note/);
  const append = screen.getByText("Append correction");
  fireEvent.change(field, { target: { value: " \n " } });
  fireEvent.click(append);
  expect(vi.mocked(api).mock.calls.filter(([op]) => op === "correct")).toHaveLength(0);
  fireEvent.change(field, { target: { value: "Check-in was at gate 2." } });
  fireEvent.click(append);
  fireEvent.click(append);
  expect(vi.mocked(api).mock.calls.filter(([op]) => op === "correct")).toHaveLength(1);
});

it("prevents a decision on an arrival that changed while the confirmation was open", async () => {
  staff.role = "manager";
  vi.mocked(api).mockResolvedValueOnce([row]).mockResolvedValue([]);
  render(<Queue />);
  fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
  fireEvent(window, new Event("queue-change"));
  expect(await screen.findByText(/queue changed or disconnected/)).toBeTruthy();
  const submit = screen.getByRole("button", { name: "Approve visit" });
  expect(submit.hasAttribute("disabled")).toBe(true);
  fireEvent.click(submit);
  expect(vi.mocked(api).mock.calls.map(([op]) => op)).toEqual(["queue", "queue"]);
});

it("keeps staff notes separate from visitor directions on a decline", async () => {
  staff.role = "manager";
  vi.mocked(api).mockResolvedValueOnce([row]).mockResolvedValueOnce({}).mockResolvedValue([]);
  render(<Queue />);
  fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
  fireEvent.change(screen.getByLabelText(/Staff-only reason/), { target: { value: "Wrong bay" } });
  fireEvent.click(screen.getByRole("button", { name: "Decline request" }));
  await screen.findByText("Morgan · Declined");
  expect(vi.mocked(api).mock.calls[1]).toEqual([
    "decline",
    expect.objectContaining({ instruction: "", note: "Wrong bay" }),
  ]);
});

it("keeps the arrival range inclusive across the property year boundary", async () => {
  const { HistoryFilters, defaultFilters } = await import("@/features/staff/history-filters");
  const apply = vi.fn();
  const today = "2026-01-01";
  render(
    <HistoryFilters
      today={today}
      filters={{ ...defaultFilters(today), purpose: "pickup" }}
      apply={apply}
      search=""
      onSearch={vi.fn()}
      submit={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Yesterday" }));
  expect(apply).toHaveBeenCalledWith({
    from: "2025-12-31",
    to: "2025-12-31",
    outcome: "",
    purpose: "pickup",
  });
  fireEvent.click(screen.getByRole("button", { name: "Last 7 days" }));
  expect(apply).toHaveBeenLastCalledWith({
    from: "2025-12-26",
    to: today,
    outcome: "",
    purpose: "pickup",
  });
});

it("validates dates and discards unapplied edits when the filter panel closes", async () => {
  const { HistoryFilters, defaultFilters } = await import("@/features/staff/history-filters");
  const apply = vi.fn();
  const today = "2026-01-01";
  render(
    <HistoryFilters
      today={today}
      filters={defaultFilters(today)}
      apply={apply}
      search=""
      onSearch={vi.fn()}
      submit={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-02-01" } });
  expect(screen.getByRole("alert").textContent).toMatch(/end date/);
  expect(screen.getByRole("button", { name: "Apply filters" }).hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "Filters" }));
  expect((screen.getByLabelText("From") as HTMLInputElement).value).toBe(today);
  expect(apply).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Outcome"), { target: { value: "declined" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
  expect(apply).toHaveBeenCalledWith({ ...defaultFilters(today), outcome: "declined" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("only offers a new request for a withdrawn approval and keeps the same secret on retry", async () => {
  const withdrawn = {
    status: "declined",
    withdrawn: true,
    reference: "A21B432F",
    property: "Depot",
  };
  const apiMock = vi.mocked(api);
  apiMock
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce({ reference: "6789ABCD" });
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ...withdrawn, withdrawn: false }))
      .mockResolvedValueOnce(Response.json(withdrawn))
      .mockResolvedValueOnce(Response.json(withdrawn))
      .mockResolvedValueOnce(
        Response.json({ ...withdrawn, status: "waiting", withdrawn: false, reference: "6789ABCD" }),
      ),
  );
  render(<VisitorStatus />);
  await screen.findByText("Declined");
  expect(screen.queryByText("Request entry again")).toBeNull();
  fireEvent.click(screen.getByText("Refresh"));
  fireEvent.click(await screen.findByText("Request entry again"));
  expect((await screen.findByRole("alert")).textContent).toMatch(/Connection lost/);
  await waitFor(() =>
    expect(screen.getByText("Request entry again").hasAttribute("disabled")).toBe(false),
  );
  fireEvent.click(screen.getByText("Request entry again"));
  await screen.findByText("Waiting");
  expect(screen.getByText("Ref. 6789ABCD")).toBeTruthy();
  expect(screen.queryByText("Request entry again")).toBeNull();
  expect(apiMock.mock.calls[0]).toEqual([
    "resubmit",
    { reference: withdrawn.reference, secret: expect.stringMatching(/^[a-f0-9]{64}$/) },
  ]);
  expect(apiMock.mock.calls[1]).toEqual(apiMock.mock.calls[0]);
});

it("keeps the gate form inert while checking for a receipt and supports retry", async () => {
  const { GateArrival } = await import("@/features/visits/gate-arrival");
  const check = Promise.withResolvers<unknown>();
  vi.mocked(api).mockReturnValueOnce(check.promise).mockResolvedValueOnce({ resume: false });
  render(<GateArrival code="example" />);
  expect(screen.getByRole("status").textContent).toContain("Checking for an existing visit");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  await act(async () => check.reject(new Error("network")));
  expect(screen.getByRole("alert").textContent).toContain("Connection lost");
  expect(screen.queryByRole("status")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByLabelText("Full name");
  expect(screen.queryByRole("status")).toBeNull();
});

it("shows queue placeholders only on first load and preserves the list on a live update", async () => {
  staff.role = "owner";
  const first = Promise.withResolvers<unknown>();
  const next = Promise.withResolvers<unknown>();
  vi.mocked(api).mockReturnValueOnce(first.promise).mockReturnValueOnce(next.promise);
  render(<Queue />);
  expect(screen.getByRole("status").textContent).toContain("Loading visits");
  expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  await act(async () => first.resolve([row]));
  fireEvent(window, new Event("queue-change"));
  expect(screen.getByText(/Morgan/)).toBeTruthy();
  expect(screen.queryByText("Loading visits…")).toBeNull();
  await act(async () => next.resolve([]));
  expect(screen.getByText("No visitors waiting")).toBeTruthy();
});

it("replaces the initial receipt skeleton with the offline warning on failure", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(<VisitorStatus />);
  await screen.findByRole("alert");
  expect(screen.queryByText("Checking visit…")).toBeNull();
  expect(screen.queryByText("Approved")).toBeNull();
  expect(screen.getByRole("button", { name: "Refresh" })).toBeTruthy();
});
