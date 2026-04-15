import { deleteUserFromWebhook, syncUserFromWebhook } from '@/lib/auth';
import { verifyWebhook } from '@clerk/nextjs/webhooks';
import { type NextRequest, NextResponse } from 'next/server';

function getWebhookUserId(data: unknown) {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const value = (data as { id?: unknown }).id;
  return typeof value === 'string' ? value : null;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!process.env.CLERK_WEBHOOK_SIGNING_SECRET) {
    return NextResponse.json(
      { error: 'CLERK_WEBHOOK_SIGNING_SECRET is not configured.' },
      { status: 503 }
    );
  }

  let event: Awaited<ReturnType<typeof verifyWebhook>>;

  try {
    event = await verifyWebhook(req);
  } catch (error) {
    console.error('Failed to verify Clerk webhook:', error);
    return NextResponse.json(
      { error: 'Invalid Clerk webhook signature.' },
      { status: 400 }
    );
  }

  try {
    switch (event.type) {
      case 'user.created':
      case 'user.updated':
        await syncUserFromWebhook(
          event.data as Parameters<typeof syncUserFromWebhook>[0]
        );
        break;
      case 'user.deleted': {
        const userId = getWebhookUserId(event.data);
        if (userId) {
          await deleteUserFromWebhook(userId);
        }
        break;
      }
      default:
        break;
    }
  } catch (error) {
    console.error(`Failed to process Clerk webhook ${event.type}:`, error);
    return NextResponse.json(
      { error: 'Failed to process Clerk webhook.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ received: true, type: event.type });
}
