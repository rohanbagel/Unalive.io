import { issueIceConfig } from "../../../server/turn-credentials";

export const runtime = "nodejs";

export function POST(request: Request) {
  return issueIceConfig(request);
}
