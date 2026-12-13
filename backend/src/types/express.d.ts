import { MembershipRole } from './enums.js';

export interface ModulePermissions {
  whatsapp: boolean;
  booking: boolean;
  booking_resavenue: boolean;
  booking_manual: boolean;
  food_order: boolean;
  room_query: boolean;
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
