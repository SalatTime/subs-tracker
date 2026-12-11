export const SERVICE_SUGGESTIONS = Object.freeze([
  { id: "youtube-premium", name: "YouTube Premium", icon: "▶", color: "#FF0033", category: "entertainment", aliases: ["youtube", "yt"], asset: "assets/services/youtube-premium.svg", popular: true },
  { id: "netflix", name: "Netflix", icon: "N", color: "#E50914", category: "entertainment", asset: "assets/services/netflix.svg", popular: true },
  { id: "spotify", name: "Spotify", icon: "♫", color: "#1DB954", category: "entertainment", asset: "assets/services/spotify.svg", popular: true },
  { id: "disney-plus", name: "Disney+", icon: "D", color: "#113CCF", category: "entertainment", asset: "assets/services/disney-plus.svg", popular: true },
  { id: "prime-video", name: "Prime Video", icon: "▶", color: "#00A8E1", category: "entertainment", aliases: ["amazon video"], asset: "assets/services/prime-video.svg", popular: true },
  { id: "apple-tv", name: "Apple TV+", icon: "TV", color: "#242424", category: "entertainment", asset: "assets/services/apple-tv.svg" },
  { id: "max", name: "Max", icon: "M", color: "#5822B4", category: "entertainment", aliases: ["hbo max"], asset: "assets/services/max.svg" },
  { id: "shahid", name: "Shahid", icon: "ش", color: "#10A7A0", category: "entertainment" },
  { id: "osn-plus", name: "OSN+", icon: "O", color: "#6746C3", category: "entertainment" },
  { id: "crunchyroll", name: "Crunchyroll", icon: "C", color: "#F47521", category: "entertainment", asset: "assets/services/crunchyroll.svg" },
  { id: "deezer", name: "Deezer", icon: "≋", color: "#8B5CF6", category: "entertainment", asset: "assets/services/deezer.svg" },
  { id: "anghami", name: "Anghami", icon: "A", color: "#8E44AD", category: "entertainment" },
  { id: "facebook", name: "Facebook", icon: "f", color: "#1877F2", category: "social", aliases: ["fb", "meta"], asset: "assets/services/facebook.svg" },
  { id: "instagram", name: "Instagram", icon: "◎", color: "#D62976", category: "social", aliases: ["insta"], asset: "assets/services/instagram.svg" },
  { id: "tiktok", name: "TikTok", icon: "♪", color: "#111111", category: "social", asset: "assets/services/tiktok.svg" },
  { id: "x-premium", name: "X Premium", icon: "X", color: "#111111", category: "social", aliases: ["twitter"], asset: "assets/services/x-premium.svg" },
  { id: "snapchat-plus", name: "Snapchat+", icon: "S", color: "#FFFC00", category: "social", iconColor: "#171717", asset: "assets/services/snapchat-plus.svg" },
  { id: "google-one", name: "Google One", icon: "G", color: "#4285F4", category: "cloud", aliases: ["google storage"], asset: "assets/services/google-one.svg" },
  { id: "icloud-plus", name: "iCloud+", icon: "☁", color: "#3693F3", category: "cloud", aliases: ["icloud"], asset: "assets/services/icloud-plus.svg", popular: true },
  { id: "google-play", name: "Google Play", icon: "▶", color: "#4285F4", category: "other", aliases: ["play store"], asset: "assets/services/google-play.svg", popular: true },
  { id: "microsoft-365", name: "Microsoft 365", icon: "M", color: "#D83B01", category: "productivity", aliases: ["office 365"], asset: "assets/services/microsoft-365.svg", popular: true },
  { id: "dropbox", name: "Dropbox", icon: "D", color: "#0061FF", category: "cloud", asset: "assets/services/dropbox.svg" },
  { id: "canva-pro", name: "Canva Pro", icon: "C", color: "#00A5B5", category: "productivity", aliases: ["canva"] },
  { id: "adobe-creative-cloud", name: "Adobe Creative Cloud", icon: "A", color: "#E2231A", category: "productivity", aliases: ["adobe"] },
  { id: "chatgpt-plus", name: "ChatGPT Plus", icon: "✳", color: "#10A37F", category: "productivity", aliases: ["chatgpt", "openai"] },
  { id: "claude-pro", name: "Claude Pro", icon: "C", color: "#D97757", category: "productivity", aliases: ["claude"], asset: "assets/services/claude-pro.svg" },
  { id: "perplexity-pro", name: "Perplexity Pro", icon: "P", color: "#20808D", category: "productivity", aliases: ["perplexity"], asset: "assets/services/perplexity-pro.svg" },
  { id: "notion", name: "Notion", icon: "N", color: "#242424", category: "productivity", asset: "assets/services/notion.svg" },
  { id: "playstation-plus", name: "PlayStation Plus", icon: "PS", color: "#003791", category: "gaming", aliases: ["ps plus", "ps+"], asset: "assets/services/playstation-plus.svg" },
  { id: "xbox-game-pass", name: "Xbox Game Pass", icon: "X", color: "#107C10", category: "gaming", aliases: ["game pass", "xbox"] },
  { id: "nordvpn", name: "NordVPN", icon: "N", color: "#4687E6", asset: "assets/services/nordvpn.svg" }
].map((service) => Object.freeze(service)));

export function searchServiceSuggestions(query = "") {
  const needle = String(query).trim().toLocaleLowerCase("en");
  if (!needle) return [...SERVICE_SUGGESTIONS];
  return SERVICE_SUGGESTIONS.filter((service) =>
    service.name.toLocaleLowerCase("en").includes(needle) ||
    (service.aliases || []).some((alias) => alias.toLocaleLowerCase("en").includes(needle))
  );
}

export function serviceForName(name) {
  const normalized = String(name).toLocaleLowerCase("en");
  return SERVICE_SUGGESTIONS.find((service) =>
    service.name.toLocaleLowerCase("en") === normalized
  ) || null;
}

export function effectiveCategory(item) {
  if (item?.category && item.category !== "other") return item.category;
  return serviceForName(item?.name)?.category || "other";
}
