import { unauthorizedResponse } from '@/lib/require-session';
import { getSession } from '@/lib/server';
import { NextResponse } from 'next/server';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return unauthorizedResponse();
  }

  return NextResponse.json(session);
}
