import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

// Ensure this route is always executed on the server and not statically cached
export const dynamic = 'force-dynamic';

// GET /api/keep-alive - Minimal query to keep Supabase project active
export async function GET() {
  try {
    // Perform a trivial read to keep the database connection active
    const { error } = await supabaseAdmin
      .from('users')
      .select('id')
      .limit(1);

    if (error) {
      console.error('Keep-alive query failed:', error);
      return NextResponse.json(
        { ok: false, error: 'Database query failed' },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, alive: true, checkedAt: new Date().toISOString() });
  } catch (err: any) {
    console.error('Keep-alive error:', err);
    return NextResponse.json(
      { ok: false, error: err?.message || 'Unknown error' },
      { status: 500 }
    );
  }
}


