// Tạo icon PNG cho PWA từ logo: node scripts/make-icons.mjs
import sharp from "sharp";
const bars = (s) => `
  <rect x="${14*s}" y="${34*s}" width="${8*s}" height="${16*s}" rx="${2*s}" fill="#F28C28"/>
  <rect x="${28*s}" y="${24*s}" width="${8*s}" height="${26*s}" rx="${2*s}" fill="#fff"/>
  <rect x="${42*s}" y="${14*s}" width="${8*s}" height="${36*s}" rx="${2*s}" fill="#fff" opacity=".75"/>`;
// any: bo góc như logo; maskable: nền tràn viền, hình thu nhỏ vào vùng an toàn 80%
const any = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1F2A44"/>${bars(1)}</svg>`;
const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1F2A44"/><g transform="translate(6.4 6.4) scale(0.8)">${bars(1)}</g></svg>`;
const out = [
  [any, 192, "icon-192.png"],
  [any, 512, "icon-512.png"],
  [full, 512, "maskable-512.png"],
  [full, 180, "apple-touch-icon.png"],
];
for (const [svg, size, name] of out) {
  await sharp(Buffer.from(svg), { density: 72 * (size / 64) * 1.2 }).resize(size, size).png().toFile(`public/icons/${name}`);
  console.log("ok", name);
}
