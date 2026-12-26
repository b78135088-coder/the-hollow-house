// Sample average colours from screenshots (for lighting/colour QA). Usage: node tests/pix.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--allow-file-access-from-files'] });
const page = await browser.newPage();
const samples = JSON.parse(fs.readFileSync(process.argv[2] || 'screenshots/pix-spec.json', 'utf8'));
for (const s of samples) {
  const b64 = fs.readFileSync(s.file).toString('base64');
  const out = await page.evaluate(async ({ b64, boxes }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const res = { size: [img.width, img.height], boxes: {} };
    for (const [name, [bx, by, bw, bh]] of Object.entries(boxes)) {
      const d = x.getImageData(bx, by, bw, bh).data; let r = 0, g = 0, b = 0, n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      res.boxes[name] = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    }
    return res;
  }, { b64, boxes: s.boxes });
  console.log(s.file, JSON.stringify(out));
}
await browser.close();
