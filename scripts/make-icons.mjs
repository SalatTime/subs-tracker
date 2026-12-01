import sharp from "sharp";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.join(root, "assets");
const www = path.join(root, "www");
const teal = "#102D33";

await mkdir(assets, { recursive: true });
await mkdir(www, { recursive: true });

const iconSvg = await readFile(path.join(root, "icon.svg"), "utf8");
const foregroundSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<path d="M190 132v170c0 43 26 69 69 69h104" fill="none" stroke="#F4F8F5" stroke-width="48" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M254 252l38 38 76-89" fill="none" stroke="#55D7B8" stroke-width="29" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="364" cy="371" r="23" fill="#D8EB84"/>
<circle cx="364" cy="371" r="8" fill="#102D33"/>
</svg>`);

const icon1024 = await sharp(Buffer.from(iconSvg)).resize(1024, 1024).png().toBuffer();
const foreground1024 = await sharp(foregroundSvg).resize(1024, 1024).png().toBuffer();
const background1024 = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: teal } }).png().toBuffer();

await sharp(icon1024).resize(192, 192).png().toFile(path.join(root, "icon-192.png"));
await sharp(icon1024).resize(512, 512).png().toFile(path.join(root, "icon-512.png"));
await copyFile(path.join(root, "icon-192.png"), path.join(www, "icon-192.png"));
await copyFile(path.join(root, "icon-512.png"), path.join(www, "icon-512.png"));

await sharp(icon1024).png().toFile(path.join(assets, "icon-only.png"));
await sharp(foreground1024).png().toFile(path.join(assets, "icon-foreground.png"));
await sharp(background1024).png().toFile(path.join(assets, "icon-background.png"));

const splashSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732"><rect width="2732" height="2732" fill="${teal}"/></svg>`);
const splashBase = await sharp(splashSvg).png().toBuffer();
const splashMark = await sharp(icon1024).resize(900, 900).png().toBuffer();
await sharp(splashBase).composite([{ input: splashMark, gravity: "centre" }]).png().toFile(path.join(assets, "splash.png"));

const manifestPath = path.join(root, "manifest.webmanifest");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.icons = [
  { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }
];
const manifestJson = JSON.stringify(manifest, null, 2) + "\n";
await writeFile(manifestPath, manifestJson);
await writeFile(path.join(www, "manifest.webmanifest"), manifestJson);

console.log("Generated PWA PNG icons and Capacitor Android asset sources.");
