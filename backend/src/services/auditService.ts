import { logger } from '../config/logger.js';
import { AuditLog, parseObjectId } from '../models/index.js';

export interface AuditInput {
  businessId?: string | null;
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await AuditLog.create({
      businessId: input.businessId ? parseObjectId(input.businessId, 'businessId') : null,
      userId: input.userId ? parseObjectId(input.userId, 'userId') : null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      metadata: input.metadata ?? null,
      ipAddress: input.ipAddress ?? null,
    });
  } catch (err) {
    logger.warn({ err, action: input.action }, 'Failed to write audit log');
  }
}
