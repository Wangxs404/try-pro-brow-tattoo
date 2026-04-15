import 'server-only';

import { websiteConfig } from '@/config/website';
import {
  addMonthlyFreeCredits,
  addRegisterGiftCredits,
} from '@/credits/credits';
import { getDb } from '@/db';
import { user } from '@/db/schema';
import { subscribe } from '@/newsletter';
import { auth as clerkAuth, currentUser } from '@clerk/nextjs/server';
import { eq } from 'drizzle-orm';
import { getAllPricePlans } from './price-plan';

type CurrentClerkUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

type ClerkWebhookEmailAddress = {
  id?: string | null;
  email_address?: string | null;
  emailAddress?: string | null;
  verification?: {
    status?: string | null;
  } | null;
};

type ClerkWebhookUser = {
  id: string;
  full_name?: string | null;
  fullName?: string | null;
  first_name?: string | null;
  firstName?: string | null;
  last_name?: string | null;
  lastName?: string | null;
  image_url?: string | null;
  imageUrl?: string | null;
  primary_email_address_id?: string | null;
  email_addresses?: ClerkWebhookEmailAddress[] | null;
};

type SyncedUserInput = {
  id: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  name: string;
};

function getPrimaryEmailAddress(clerkUser: CurrentClerkUser | null) {
  return (
    clerkUser?.primaryEmailAddress?.emailAddress ??
    clerkUser?.emailAddresses?.[0]?.emailAddress ??
    ''
  );
}

function getDisplayName(
  input: {
    fullName?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  },
  email: string
) {
  const fullName = input.fullName?.trim();
  if (fullName) return fullName;

  const firstName = input.firstName?.trim();
  const lastName = input.lastName?.trim();
  const parts = [firstName, lastName].filter(Boolean);
  if (parts.length > 0) return parts.join(' ');

  return email.split('@')[0] || 'User';
}

function getWebhookPrimaryEmailAddress(clerkUser: ClerkWebhookUser) {
  const emailAddresses = clerkUser.email_addresses ?? [];
  const primaryEmail =
    emailAddresses.find(
      (emailAddress) =>
        emailAddress.id &&
        emailAddress.id === clerkUser.primary_email_address_id
    ) ?? emailAddresses[0];

  return (
    primaryEmail?.email_address ??
    primaryEmail?.emailAddress ??
    ''
  ).trim();
}

function getWebhookEmailVerified(clerkUser: ClerkWebhookUser) {
  const emailAddresses = clerkUser.email_addresses ?? [];
  const primaryEmail =
    emailAddresses.find(
      (emailAddress) =>
        emailAddress.id &&
        emailAddress.id === clerkUser.primary_email_address_id
    ) ?? emailAddresses[0];

  return primaryEmail?.verification?.status === 'verified';
}

async function onCreateUser(createdUser: typeof user.$inferSelect) {
  if (
    createdUser.email &&
    websiteConfig.newsletter.enable &&
    websiteConfig.newsletter.autoSubscribeAfterSignUp
  ) {
    setTimeout(async () => {
      try {
        await subscribe(createdUser.email);
      } catch (error) {
        console.error('Newsletter subscription error:', error);
      }
    }, 2000);
  }

  if (
    websiteConfig.credits.enableCredits &&
    websiteConfig.credits.registerGiftCredits.enable &&
    websiteConfig.credits.registerGiftCredits.amount > 0
  ) {
    try {
      await addRegisterGiftCredits(createdUser.id);
    } catch (error) {
      console.error('Register gift credits error:', error);
    }
  }

  if (websiteConfig.credits.enableCredits) {
    const pricePlans = getAllPricePlans();
    const freePlan = pricePlans.find(
      (plan) => plan.isFree && !plan.disabled && plan.credits?.enable
    );

    if (freePlan) {
      try {
        await addMonthlyFreeCredits(createdUser.id, freePlan.id);
      } catch (error) {
        console.error('Free monthly credits error:', error);
      }
    }
  }
}

async function upsertUserRecord(
  syncedUser: SyncedUserInput
): Promise<typeof user.$inferSelect> {
  const now = new Date();
  const db = await getDb();
  const existingUser = (
    await db.select().from(user).where(eq(user.id, syncedUser.id)).limit(1)
  )[0];

  const syncedFields = {
    name: syncedUser.name,
    email: syncedUser.email,
    normalizedEmail: syncedUser.email.toLowerCase(),
    emailVerified: syncedUser.emailVerified,
    image: syncedUser.image,
    updatedAt: now,
  };

  if (existingUser) {
    await db.update(user).set(syncedFields).where(eq(user.id, syncedUser.id));
    return {
      ...existingUser,
      ...syncedFields,
    };
  }

  const newUser: typeof user.$inferInsert = {
    id: syncedUser.id,
    role: 'user',
    banned: false,
    createdAt: now,
    ...syncedFields,
  };

  await db.insert(user).values(newUser);

  const insertedUser = {
    banExpires: null,
    banReason: null,
    customerId: null,
    ...newUser,
  } as typeof user.$inferSelect;

  await onCreateUser(insertedUser);
  return insertedUser;
}

export async function syncCurrentUser() {
  if (
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    !process.env.CLERK_SECRET_KEY
  ) {
    return null;
  }

  const { userId } = await clerkAuth();
  if (!userId) return null;

  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const email = getPrimaryEmailAddress(clerkUser);
  if (!email) return null;

  return upsertUserRecord({
    id: userId,
    email,
    emailVerified:
      clerkUser.primaryEmailAddress?.verification?.status === 'verified',
    image: clerkUser.imageUrl ?? null,
    name: getDisplayName(
      {
        fullName: clerkUser.fullName,
        firstName: clerkUser.firstName,
        lastName: clerkUser.lastName,
      },
      email
    ),
  });
}

export async function syncUserFromWebhook(clerkUser: ClerkWebhookUser) {
  const email = getWebhookPrimaryEmailAddress(clerkUser);
  if (!email) return null;

  return upsertUserRecord({
    id: clerkUser.id,
    email,
    emailVerified: getWebhookEmailVerified(clerkUser),
    image: clerkUser.image_url ?? clerkUser.imageUrl ?? null,
    name: getDisplayName(
      {
        fullName: clerkUser.full_name ?? clerkUser.fullName,
        firstName: clerkUser.first_name ?? clerkUser.firstName,
        lastName: clerkUser.last_name ?? clerkUser.lastName,
      },
      email
    ),
  });
}

export async function deleteUserFromWebhook(userId: string) {
  const db = await getDb();
  await db.delete(user).where(eq(user.id, userId));
}
