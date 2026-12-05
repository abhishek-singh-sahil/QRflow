import { MembershipRole } from './enums.js';

export interface ModulePermissions {
  form: boolean;
  payment: boolean;
  whatsapp: boolean;
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  email: string;
  fullName: string;
  businessId: string;
  role: MembershipRole;
  isPlatformAdmin: boolean;
  modulePermissions: ModulePermissions;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
