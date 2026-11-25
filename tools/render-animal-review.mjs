// Produce a review image from the actual renderer output, not image generation.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1536, height: 1024 }, deviceScaleFactor: 1 });
  const svg = await readFile('test-artifacts/approved-animals.svg', 'utf8');
  await page.setContent('<html><body style="margin:0;background:#f6efdf">' + svg + '</body></html>');
  const png = await page.screenshot({ path: 'test-artifacts/approved-animals.png' });
  // The authenticated GitLab trace lets the reviewer inspect the real PNG remotely.
  console.log('ANIMAL_REVIEW_PNG=' + png.toString('base64'));
  const poses = await readFile('test-artifacts/animal-poses.svg', 'utf8');
  await page.setViewportSize({ width: 600, height: 1000 });
  await page.setContent('<html><body style="margin:0">' + poses + '</body></html>');
  await page.screenshot({ path: 'test-artifacts/animal-poses.png' });
  await writeFile('test-artifacts/README.txt', 'The PNG and SVG sheets are drawn by the production animal renderer. approved-animals shows the five new designs; animal-poses shows their existing unique reactions.\n');
} finally { await browser.close(); }
