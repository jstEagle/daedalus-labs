export function GET(request: Request) {
  const pair = new URL(request.url).searchParams.get("pair") ?? "SOL -> USDC";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#F7F8FB"/>
    <rect x="70" y="70" width="1060" height="490" rx="18" fill="#FFFFFF" stroke="#D8DEE9"/>
    <path d="M150 205h210l75 75-75 75H150l75-75-75-75Z" fill="#2457FF"/>
    <path d="M380 205h210l75 75-75 75H380l75-75-75-75Z" fill="#00C2A8"/>
    <circle cx="710" cy="280" r="36" fill="#FFB020"/>
    <text x="150" y="445" fill="#111827" font-family="Arial, sans-serif" font-size="64" font-weight="700">Blink Intent Router</text>
    <text x="150" y="505" fill="#64748B" font-family="Arial, sans-serif" font-size="34">${escapeSvg(pair)}</text>
  </svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=300",
    },
  });
}

function escapeSvg(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
