import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import { getServiceSupabase } from "@/lib/supabase/service";
import { serverEnv } from "@/lib/env";

function constantTimeMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isAuthorizedCronRequest(request: NextRequest): boolean {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return false;

  const cronSecret = process.env.CRON_SECRET?.trim() ?? "";
  const serviceKey = serverEnv().serviceRoleKey.trim();

  if (cronSecret && constantTimeMatch(token, cronSecret)) return true;
  if (serviceKey && constantTimeMatch(token, serviceKey)) return true;
  return false;
}

async function handleCron(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getServiceSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }

  const { data, error } = await supabase.rpc("run_scheduled_lucky_draw_jobs");
  if (error) {
    console.error("[cron:lucky-draw]", error.message);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  revalidatePath("/", "layout");
  revalidatePath("/register");
  revalidatePath("/lucky-draw/winners");
  revalidatePath("/admin/lucky-draw");
  revalidatePath("/admin/winners");

  return NextResponse.json({ ok: true, result: data });
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
