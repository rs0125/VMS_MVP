// Render the small, illustrative notification at high DPI before composing
// it over the gate model. The walkthrough itself uses interactive DOM controls.
import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Truck } from "lucide-react";
import { visitorExample } from "../src/domain/examples.mjs";

const font = await readFile(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
);
const truck = renderToStaticMarkup(createElement(Truck, { size: 24, strokeWidth: 1.65 }));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 284, height: 84 },
    deviceScaleFactor: 3,
  });
  await page.setContent(`
    <style>
    @font-face{font-family:Inter;src:url(data:font/woff2;base64,${font.toString("base64")})}
    body{font:500 16px Inter;letter-spacing:-.025em;display:flex;align-items:center;gap:14px;padding:18px;margin:0;background:white}
    .icon{display:grid;place-items:center;width:48px;height:48px;border-radius:12px;background:#f3f3f7;position:relative}
    .icon::after{content:"";position:absolute;width:9px;height:9px;top:-1px;right:-1px;background:#ff5900;border:2px solid white;border-radius:50%}
    .details{flex:auto}strong{font-weight:600;display:flex;justify-content:space-between;align-items:center}
    time{font-size:12px;color:#60646c;font-weight:400;letter-spacing:-.01em}
    small{display:block;font-size:13px;color:#60646c;margin-top:5px;letter-spacing:-.01em;white-space:nowrap}
    </style>
    <div class="icon">${truck}</div>
    <div class="details"><strong>New arrival <time>8:02 AM</time></strong><small>${visitorExample.name} · ${visitorExample.vehicle}</small></div>
  `);
  await page.evaluate(() => document.fonts.ready);
  if (
    await page.locator("small").evaluate((el) => el.getBoundingClientRect().right > innerWidth - 17)
  )
    throw Error("The example exceeds the notification width.");
  await page.screenshot({ path: "public/home/arrival.png" });
} finally {
  await browser.close();
}
