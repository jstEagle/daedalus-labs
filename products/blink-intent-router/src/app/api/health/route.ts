import { NextResponse } from "next/server";
import { routerConfig } from "@/config/app.config";

export function GET() {
  return NextResponse.json({
    ok: true,
    app: routerConfig.appName,
    cluster: routerConfig.cluster,
    settlementProgramId: routerConfig.settlementProgramId,
  });
}
