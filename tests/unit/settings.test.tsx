// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { api } from "@/features/api";
import { Settings } from "@/features/staff/settings";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/features/staff/shell", () => ({
  useStaff: () => ({
    staff: {
      email: "owner@example.test",
      workspace: {
        name: "Test depot",
        code: "local",
        timezone: "America/New_York",
        retention: 90,
      },
    },
    refresh,
  }),
}));
vi.mock("@/features/api", async (original) => ({
  ...(await original<typeof import("@/features/api")>()),
  api: vi.fn(),
}));
const team = { members: [], invites: [] };

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.mocked(api).mockResolvedValueOnce(team);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.mocked(api).mockReset();
  refresh.mockReset();
});

it("keeps the saved period visible when a retention change fails and allows a retry", async () => {
  vi.mocked(api).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({});
  render(<Settings />);
  const save = screen.getByRole("button", { name: "Save retention period" });
  expect(save.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: "180 days" }));
  expect(api).toHaveBeenCalledTimes(1);
  fireEvent.click(save);
  expect((await screen.findByRole("alert")).textContent).toMatch(/Connection lost/);
  expect(screen.getByText("Current").closest("label")?.textContent).toContain("90 days");
  expect(refresh).not.toHaveBeenCalled();
  expect(screen.queryByText("Retention period saved.")).toBeNull();
  fireEvent.click(save);
  await screen.findByText("Retention period saved.");
  expect(api).toHaveBeenLastCalledWith("retention", { days: 180 });
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("leaves the gate link unchanged when the owner cancels code replacement", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<Settings />);
  const preview = screen.getByRole("link", { name: "Preview form" });
  const existing = preview.getAttribute("href");
  fireEvent.click(screen.getByRole("button", { name: "Rotate gate code" }));
  expect(confirm).toHaveBeenCalledOnce();
  expect(api).toHaveBeenCalledTimes(1);
  expect(preview.getAttribute("href")).toBe(existing);
  expect(refresh).not.toHaveBeenCalled();
});

it("shows a fresh invitation link only after the server accepts the invitation", async () => {
  vi.mocked(api)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ token: "sample-link" })
    .mockResolvedValue(team);
  render(<Settings />);
  const invites = within(screen.getByRole("heading", { name: "Invite staff" }).parentElement!);
  fireEvent.change(invites.getByLabelText("Staff email"), {
    target: { value: "team@example.test" },
  });
  fireEvent.change(invites.getByRole("combobox"), { target: { value: "manager" } });
  const submit = invites.getByRole("button", { name: "Create invite link" });
  fireEvent.click(submit);
  await invites.findByRole("alert");
  expect(invites.queryByText(/\/join\//)).toBeNull();
  fireEvent.click(submit);
  await invites.findByText(/\/join\/sample-link/);
  expect(api).toHaveBeenCalledWith("invite", { email: "team@example.test", role: "manager" });
  expect(invites.queryByRole("alert")).toBeNull();
});
