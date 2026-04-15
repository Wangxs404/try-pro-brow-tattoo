import { getDb } from '@/db';
import { user } from '@/db/schema';
import { getSession } from '@/lib/server';
import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.user || session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    userId?: string;
    banReason?: string;
    banExpiresIn?: number;
  } | null;

  if (!body?.userId || !body.banReason) {
    return NextResponse.json(
      { error: 'Invalid request body' },
      { status: 400 }
    );
  }

  const banExpires =
    typeof body.banExpiresIn === 'number' && body.banExpiresIn > 0
      ? new Date(Date.now() + body.banExpiresIn * 1000)
      : null;

  const db = await getDb();
  await db
    .update(user)
    .set({
      banned: true,
      banReason: body.banReason,
      banExpires,
      updatedAt: new Date(),
    })
    .where(eq(user.id, body.userId));

  return NextResponse.json({ success: true });
}
