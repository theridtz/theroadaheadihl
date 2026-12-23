import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Row } from "./validate";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
let c: SupabaseClient | null = null;
export const supabase = () => url && key ? (c ??= createClient(url, key)) : null;
/** Reads a whole table past the 1,000-row page limit. */
export async function readAll(db: SupabaseClient, table: string): Promise<Row[]> {
  const out: Row[] = []; for (let i = 0; ; i += 1000) { const { data, error } = await db.from(table).select("*").order("id").range(i, i + 999); if (error) throw new Error(`${table}: ${error.message}`); out.push(...(data as Row[])); if (data.length < 1000) return out; }
}
