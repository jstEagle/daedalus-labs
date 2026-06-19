import { NextResponse } from "next/server";
import { decodeIntentParams } from "@/lib/intent";
import { actionHeaders, buildActionMetadata, buildActionTransaction } from "@/lib/solana-action";

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: actionHeaders,
  });
}

export function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const intent = decodeIntentParams(url.searchParams);
    return NextResponse.json(buildActionMetadata(intent, url.origin), { headers: actionHeaders });
  } catch (error) {
    return NextResponse.json(
      {
        type: "action",
        icon: `${url.origin}/api/og/intent?pair=Invalid%20intent`,
        title: "Invalid intent",
        description: error instanceof Error ? error.message : "Intent could not be parsed.",
        label: "Quote unavailable",
        disabled: true,
        error: { message: "Invalid intent parameters." },
      },
      { status: 400, headers: actionHeaders },
    );
  }
}

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    const intent = decodeIntentParams(url.searchParams);
    const body = (await request.json()) as { account?: string; simulate?: boolean };

    if (!body.account) {
      return NextResponse.json({ error: { message: "Missing wallet account." } }, { status: 400, headers: actionHeaders });
    }

    const { response } = await buildActionTransaction({ account: body.account, intent, simulate: body.simulate });
    return NextResponse.json(response, { headers: actionHeaders });
  } catch (error) {
    return NextResponse.json(
      {
        error: {
          message: error instanceof Error ? error.message : "Unable to build transaction.",
        },
      },
      { status: 400, headers: actionHeaders },
    );
  }
}
