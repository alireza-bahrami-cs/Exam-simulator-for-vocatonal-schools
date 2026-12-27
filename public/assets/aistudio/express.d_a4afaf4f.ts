import type { UserRow } from './models';

declare global {
  namespace Express {
    interface Request {
      authUser?: UserRow;
      authToken?: string;
    }
  }
}

export {};
