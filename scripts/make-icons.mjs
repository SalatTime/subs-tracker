import sharp from "sharp";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.join(root, "assets");
const www = path.join(root, "www");
const brandDeep = "#09090B";
await mkdir(assets, { recursive: true });
await mkdir(www, { recursive: true });

// The user-approved master image is the single source for every full-colour app icon.
const masterPath = path.join(assets, "lopyra-icon-master.webp");
const icon1024 = await sharp(masterPath)
  .resize(1024, 1024, { fit: "cover" })
  .flatten({ background: brandDeep })
  .png()
  .toBuffer();
const foreground1024 = icon1024;
const background1024 = await sharp({
  create: { width: 1024, height: 1024, channels: 3, background: brandDeep }
}).png().toBuffer();

// Build a white alpha-mask from the visible artwork for Android themed icons.
const monochromeMask = await sharp(icon1024)
  .removeAlpha()
  .greyscale()
  .threshold(14)
  .png()
  .toBuffer();
const whiteCanvas = await sharp({
  create: { width: 1024, height: 1024, channels: 3, background: "#FFFFFF" }
}).png().toBuffer();
const monochrome1024 = await sharp(whiteCanvas)
  .joinChannel(monochromeMask)
  .png()
  .toBuffer();

await sharp(icon1024).resize(192, 192).png().toFile(path.join(root, "icon-192.png"));
await sharp(icon1024).resize(512, 512).png().toFile(path.join(root, "icon-512.png"));
await copyFile(path.join(root, "icon-192.png"), path.join(www, "icon-192.png"));
await copyFile(path.join(root, "icon-512.png"), path.join(www, "icon-512.png"));
await sharp(icon1024).png().toFile(path.join(assets, "icon-only.png"));
await sharp(foreground1024).png().toFile(path.join(assets, "icon-foreground.png"));
await sharp(background1024).png().toFile(path.join(assets, "icon-background.png"));
await sharp(monochrome1024).png().toFile(path.join(assets, "icon-monochrome.png"));
await sharp(icon1024).resize(512, 512).png().toFile(path.join(assets, "google-play-icon-512.png"));

const splashBase = await sharp(background1024).resize(2732, 2732).png().toBuffer();
const splashMark = await sharp(foreground1024).resize(1350, 1350).png().toBuffer();
await sharp(splashBase)
  .composite([{ input: splashMark, gravity: "centre" }])
  .png()
  .toFile(path.join(assets, "splash.png"));

const manifestPath = path.join(root, "manifest.webmanifest");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.name = "Lopyra";
manifest.short_name = "Lopyra";
manifest.theme_color = brandDeep;
manifest.icons = [
  { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }
];
const manifestJson = JSON.stringify(manifest, null, 2) + "\n";
await writeFile(manifestPath, manifestJson);
await writeFile(path.join(www, "manifest.webmanifest"), manifestJson);
console.log("Generated Lopyra icons from assets/lopyra-icon-master.webp.");
