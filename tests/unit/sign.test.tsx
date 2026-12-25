// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Sign } from "@/features/setup/sign";
import { gateUrl } from "@/domain/config";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it.each([false, true])(
  "prints the complete QR with a quiet zone and visible fallback (pass = %s)",
  (pass) => {
    const code = "32a94dc67f5a492a8eb966e4ca459418";
    const value = pass ? code : gateUrl(code);
    const title = pass ? "A".repeat(100) + " · " + "B".repeat(100) : "Example property";
    // Capture the actual module grid drawn by QRCodeCanvas's non-Path2D renderer.
    const ctx = { scale: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<Sign value={value} title={title} pass={pass} />);
    expect(screen.getByText(value)).toBeTruthy();
    const qr = screen.getByRole("img");
    if (pass) expect(screen.queryByRole("link")).toBeNull();
    else
      expect(screen.getByRole("link", { name: "Preview form" }).getAttribute("href")).toBe(value);
    const [[, , size], ...dots] = ctx.fillRect.mock.calls;
    expect(dots.length).toBeGreaterThan(100);
    expect(
      dots.every(
        ([x, y, w, h]) => x >= 4 && y >= 4 && x < size - 4 && y < size - 4 && w === 1 && h === 1,
      ),
    ).toBe(true);
    if (process.env.GATE_QR_VERIFY) {
      const bitmap = Buffer.alloc(size * size, 255);
      for (const [x, y] of dots) bitmap[y * size + x] = 0;
      writeFileSync(
        join(process.env.GATE_QR_VERIFY, pass ? "pass.pgm" : "gate.pgm"),
        Buffer.concat([Buffer.from("P5\n" + size + " " + size + "\n255\n"), bitmap]),
      );
    }
    fireEvent.click(screen.getByText("Download PNG"));
    const [source, , top] = ctx.drawImage.mock.calls[0];
    expect(source).toBe(qr);
    expect(ctx.fillText.mock.calls.at(-1)?.[0]).toBe(value);
    expect(ctx.fillText.mock.calls.slice(0, -2).every(([, , y]) => y < top)).toBe(true);
  },
);
