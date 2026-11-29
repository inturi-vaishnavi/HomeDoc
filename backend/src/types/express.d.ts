import type { PublicUser } from "../modules/auth/auth.schemas";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        sessionId: string;
        user: PublicUser;
      };
    }
  }
}

export {};
