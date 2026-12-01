import { MembershipRole } from './enums.js';

export interface AuthContext {
  userId: string;
  sessionId: string;
  email: string;
  fullName: string;
  businessId: string;
  role: MembershipRole;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
