import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { error: 'API key testing is currently disabled.' },
    { status: 501 }
  );
}
