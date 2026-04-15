import type { User } from '@/db/types';

export interface Session {
  user: SessionUser;
}

export type SessionUser = User;
