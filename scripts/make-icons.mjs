import sharp from "sharp";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.join(root, "assets");
const www = path.join(root, "www");
const themeColor = "#EBC629";
await mkdir(assets, { recursive: true });
await mkdir(www, { recursive: true });
const readSvg = (name) => readFile(path.join(root, name), "utf8");
const iconSvg = await readSvg("icon.svg");
const backgroundSvg = await readSvg("icon-background.svg");
const foregroundGroup = iconSvg.match(/<g>([\s\S]*?)<\/g><\/svg>$/)?.[1];
if (!foregroundGroup) throw new Error("Could not derive adaptive icon foreground from icon.svg");
const foregroundTransform = 'transform="translate(256 256) scale(0.88) translate(-256 -256)"';
const foregroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g ${foregroundTransform}>${foregroundGroup}</g></svg>`;
// Themed icons need a single-colour silhouette, so the card is filled and the
// dollar and recurring-payment marks are punched out with a luminance mask.
const markPaths = [...foregroundGroup.matchAll(/<path\b[^>]*\/>/g)].map((match) =>
  match[0].replace(/(stroke|fill)="#[0-9a-fA-F]{6}"/g, '$1="#000000"')
).join("");
const monochromeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><mask id="cut"><rect width="512" height="512" fill="#FFFFFF"/><g ${foregroundTransform}>${markPaths}</g></mask></defs><g ${foregroundTransform} mask="url(#cut)"><rect x="86" y="134" width="340" height="232" rx="42" fill="#FFFFFF"/><rect x="86" y="168" width="340" height="30" fill="#FFFFFF"/></g></svg>`;
await writeFile(path.join(root, "icon-foreground.svg"), foregroundSvg);
await writeFile(path.join(root, "icon-monochrome.svg"), monochromeSvg);
const icon1024 = await sharp(Buffer.from(iconSvg)).resize(1024, 1024).png().toBuffer();
const foreground1024 = await sharp(Buffer.from(foregroundSvg)).resize(1024, 1024).png().toBuffer();
const background1024 = await sharp(Buffer.from(backgroundSvg)).resize(1024, 1024).png().toBuffer();
const monochrome1024 = await sharp(Buffer.from(monochromeSvg)).resize(1024, 1024).png().toBuffer();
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
const splashMark = await sharp(foreground1024).resize(900, 900).png().toBuffer();
await sharp(splashBase).composite([{ input: splashMark, gravity: "centre" }]).png().toFile(path.join(assets, "splash.png"));
const manifestPath = path.join(root, "manifest.webmanifest");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.name = "Lopyra"; manifest.short_name = "Lopyra"; manifest.theme_color = themeColor; manifest.background_color = "#F5D547";
manifest.icons = [{ src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }];
const manifestJson = JSON.stringify(manifest, null, 2) + "\n";
await writeFile(manifestPath, manifestJson);
await writeFile(path.join(www, "manifest.webmanifest"), manifestJson);
console.log("Generated Lopyra app, adaptive, monochrome, Play Store and PWA icon assets.");
