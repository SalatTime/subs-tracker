export const SERVICE_SUGGESTIONS = Object.freeze([
  { id: "youtube-premium", name: "YouTube Premium", icon: "▶", color: "#FF0033", category: "entertainment", aliases: ["youtube", "yt"] },
  { id: "netflix", name: "Netflix", icon: "N", color: "#E50914", category: "entertainment" },
  { id: "spotify", name: "Spotify", icon: "♫", color: "#1DB954", category: "entertainment" },
  { id: "disney-plus", name: "Disney+", icon: "D", color: "#113CCF", category: "entertainment" },
  { id: "prime-video", name: "Prime Video", icon: "▶", color: "#00A8E1", category: "entertainment", aliases: ["amazon video"] },
  { id: "apple-tv", name: "Apple TV+", icon: "TV", color: "#242424", category: "entertainment" },
  { id: "max", name: "Max", icon: "M", color: "#5822B4", category: "entertainment", aliases: ["hbo max"] },
  { id: "shahid", name: "Shahid", icon: "ش", color: "#10A7A0", category: "entertainment" },
  { id: "osn-plus", name: "OSN+", icon: "O", color: "#6746C3", category: "entertainment" },
  { id: "crunchyroll", name: "Crunchyroll", icon: "C", color: "#F47521", category: "entertainment" },
  { id: "deezer", name: "Deezer", icon: "≋", color: "#8B5CF6", category: "entertainment" },
  { id: "anghami", name: "Anghami", icon: "A", color: "#8E44AD", category: "entertainment" },
  { id: "facebook", name: "Facebook", icon: "f", color: "#1877F2", category: "social", aliases: ["fb", "meta"] },
  { id: "instagram", name: "Instagram", icon: "◎", color: "#D62976", category: "social", aliases: ["insta"] },
  { id: "tiktok", name: "TikTok", icon: "♪", color: "#111111", category: "social" },
  { id: "x-premium", name: "X Premium", icon: "X", color: "#111111", category: "social", aliases: ["twitter"] },
  { id: "snapchat-plus", name: "Snapchat+", icon: "S", color: "#FFFC00", category: "social", iconColor: "#171717" },
  { id: "google-one", name: "Google One", icon: "G", color: "#4285F4", category: "cloud", aliases: ["google storage"] },
  { id: "icloud-plus", name: "iCloud+", icon: "☁", color: "#3693F3", category: "cloud", aliases: ["icloud"] },
  { id: "microsoft-365", name: "Microsoft 365", icon: "M", color: "#D83B01", category: "productivity", aliases: ["office 365"] },
  { id: "dropbox", name: "Dropbox", icon: "D", color: "#0061FF", category: "cloud" },
  { id: "canva-pro", name: "Canva Pro", icon: "C", color: "#00A5B5", category: "productivity", aliases: ["canva"] },
  { id: "adobe-creative-cloud", name: "Adobe Creative Cloud", icon: "A", color: "#E2231A", category: "productivity", aliases: ["adobe"] },
  { id: "chatgpt-plus", name: "ChatGPT Plus", icon: "✳", color: "#10A37F", category: "productivity", aliases: ["chatgpt", "openai"] },
  { id: "claude-pro", name: "Claude Pro", icon: "C", color: "#D97757", category: "productivity", aliases: ["claude"] },
  { id: "perplexity-pro", name: "Perplexity Pro", icon: "P", color: "#20808D", category: "productivity", aliases: ["perplexity"] },
  { id: "notion", name: "Notion", icon: "N", color: "#242424", category: "productivity" },
  { id: "playstation-plus", name: "PlayStation Plus", icon: "PS", color: "#003791", category: "gaming", aliases: ["ps plus", "ps+"] },
  { id: "xbox-game-pass", name: "Xbox Game Pass", icon: "X", color: "#107C10", category: "gaming", aliases: ["game pass", "xbox"] },
  { id: "nordvpn", name: "NordVPN", icon: "N", color: "#4687E6" }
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
