import { NextResponse } from "next/server";
import { routerConfig } from "@/config/app.config";

export function GET(request: Request) {
  const origin = new URL(request.url).origin || routerConfig.baseUrl;

  return NextResponse.json(
    {
      rules: [
        {
          pathPattern: "/api/actions/intent**",
          apiPath: `${origin}/api/actions/intent`,
        },
      ],
    },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
