import { NextResponse } from 'next/server';

function unsupported() {
  return NextResponse.json(
    {
      error:
        'Legacy auth routes have been removed. Use Clerk auth pages instead.',
    },
    { status: 410 }
  );
}

export const GET = unsupported;
export const POST = unsupported;
