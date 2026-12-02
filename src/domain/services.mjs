export const SERVICE_SUGGESTIONS = Object.freeze([
  { id: "youtube-premium", name: "YouTube Premium", icon: "▶", color: "#FF0033", aliases: ["youtube", "yt"] },
  { id: "netflix", name: "Netflix", icon: "N", color: "#E50914" },
  { id: "spotify", name: "Spotify", icon: "♫", color: "#1DB954" },
  { id: "disney-plus", name: "Disney+", icon: "D", color: "#113CCF" },
  { id: "prime-video", name: "Prime Video", icon: "▶", color: "#00A8E1", aliases: ["amazon video"] },
  { id: "apple-tv", name: "Apple TV+", icon: "TV", color: "#242424" },
  { id: "max", name: "Max", icon: "M", color: "#5822B4", aliases: ["hbo max"] },
  { id: "shahid", name: "Shahid", icon: "ش", color: "#10A7A0" },
  { id: "osn-plus", name: "OSN+", icon: "O", color: "#6746C3" },
  { id: "crunchyroll", name: "Crunchyroll", icon: "C", color: "#F47521" },
  { id: "deezer", name: "Deezer", icon: "≋", color: "#8B5CF6" },
  { id: "anghami", name: "Anghami", icon: "A", color: "#8E44AD" },
  { id: "facebook", name: "Facebook", icon: "f", color: "#1877F2", aliases: ["fb", "meta"] },
  { id: "instagram", name: "Instagram", icon: "◎", color: "#D62976", aliases: ["insta"] },
  { id: "tiktok", name: "TikTok", icon: "♪", color: "#111111" },
  { id: "x-premium", name: "X Premium", icon: "X", color: "#111111", aliases: ["twitter"] },
  { id: "snapchat-plus", name: "Snapchat+", icon: "S", color: "#FFFC00", iconColor: "#171717" },
  { id: "google-one", name: "Google One", icon: "G", color: "#4285F4", aliases: ["google storage"] },
  { id: "icloud-plus", name: "iCloud+", icon: "☁", color: "#3693F3", aliases: ["icloud"] },
  { id: "microsoft-365", name: "Microsoft 365", icon: "M", color: "#D83B01", aliases: ["office 365"] },
  { id: "dropbox", name: "Dropbox", icon: "D", color: "#0061FF" },
  { id: "canva-pro", name: "Canva Pro", icon: "C", color: "#00A5B5", aliases: ["canva"] },
  { id: "adobe-creative-cloud", name: "Adobe Creative Cloud", icon: "A", color: "#E2231A", aliases: ["adobe"] },
  { id: "chatgpt-plus", name: "ChatGPT Plus", icon: "✳", color: "#10A37F", aliases: ["chatgpt", "openai"] },
  { id: "claude-pro", name: "Claude Pro", icon: "C", color: "#D97757", aliases: ["claude"] },
  { id: "perplexity-pro", name: "Perplexity Pro", icon: "P", color: "#20808D", aliases: ["perplexity"] },
  { id: "notion", name: "Notion", icon: "N", color: "#242424" },
  { id: "playstation-plus", name: "PlayStation Plus", icon: "PS", color: "#003791", aliases: ["ps plus", "ps+"] },
  { id: "xbox-game-pass", name: "Xbox Game Pass", icon: "X", color: "#107C10", aliases: ["game pass", "xbox"] },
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
