'use client';

import type { Session } from '@/lib/auth-types';
import { useQuery } from '@tanstack/react-query';

const sessionQueryKey = ['auth', 'session'] as const;

async function fetchJson<T>(
  input: RequestInfo,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;

  if (!response.ok) {
    throw new Error(payload?.error || `Request failed with ${response.status}`);
  }

  return payload as T;
}

function useSession() {
  const isClerkConfigured = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  );
  const query = useQuery({
    queryKey: sessionQueryKey,
    queryFn: async () => {
      const response = await fetch('/api/session', { cache: 'no-store' });
      if (response.status === 401) return null;

      const payload = (await response.json().catch(() => null)) as
        | Session
        | { error?: string }
        | null;

      if (!response.ok) {
        throw new Error(
          (payload as { error?: string } | null)?.error ||
            'Failed to fetch session'
        );
      }

      return payload as Session | null;
    },
    enabled: isClerkConfigured,
    retry: false,
  });

  return {
    data: isClerkConfigured ? (query.data ?? null) : null,
    error: query.error,
    isPending: isClerkConfigured ? query.isPending : false,
    refetch: query.refetch,
  };
}

export const authClient = {
  useSession,
  admin: {
    banUser: async (payload: {
      userId: string;
      banReason: string;
      banExpiresIn?: number;
    }) =>
      fetchJson('/api/admin/users/ban', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    unbanUser: async (payload: { userId: string }) =>
      fetchJson('/api/admin/users/unban', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
};
