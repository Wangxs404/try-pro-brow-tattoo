import 'server-only';

import { cache } from 'react';
import { syncCurrentUser } from './auth';

/**
 * Get the current session
 *
 * NOTICE: do not call it from middleware
 */
export const getSession = cache(async () => {
  const user = await syncCurrentUser();
  if (!user || user.banned) {
    return null;
  }

  return { user };
});
