export enum BusinessCategory {
  RESTAURANT = 'RESTAURANT',
  HOTEL = 'HOTEL',
  CAFE = 'CAFE',
  RESORT = 'RESORT',
  HOSPITALITY = 'HOSPITALITY',
  OTHER = 'OTHER',
}

export enum MembershipRole {
  OWNER = 'OWNER',
  STAFF = 'STAFF',
}

export enum LocationType {
  TABLE = 'TABLE',
  ROOM = 'ROOM',
  BRANCH = 'BRANCH',
  AREA = 'AREA',
  OTHER = 'OTHER',
}

export enum FormStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  INACTIVE = 'INACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export enum FieldType {
  SHORT_TEXT = 'SHORT_TEXT',
  LONG_TEXT = 'LONG_TEXT',
  FULL_NAME = 'FULL_NAME',
  PHONE = 'PHONE',
  EMAIL = 'EMAIL',
  NUMBER = 'NUMBER',
  DROPDOWN = 'DROPDOWN',
  RADIO = 'RADIO',
  CHECKBOXES = 'CHECKBOXES',
  DATE = 'DATE',
  TIME = 'TIME',
  RATING = 'RATING',
  YES_NO = 'YES_NO',
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',
  GUEST_COUNT = 'GUEST_COUNT',
  TABLE_NUMBER = 'TABLE_NUMBER',
  ROOM_NUMBER = 'ROOM_NUMBER',
  FOOD_PREFERENCE = 'FOOD_PREFERENCE',
  FILE_UPLOAD = 'FILE_UPLOAD',
}

export enum SyncStatus {
  PENDING = 'PENDING',
  SYNCED = 'SYNCED',
  FAILED = 'FAILED',
  NOT_CONFIGURED = 'NOT_CONFIGURED',
}

export enum SyncJobStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  SYNCED = 'SYNCED',
  FAILED = 'FAILED',
  DEAD_LETTER = 'DEAD_LETTER',
}

export enum GoogleIntegrationStatus {
  CONNECTED = 'CONNECTED',
  REVOKED = 'REVOKED',
  ERROR = 'ERROR',
  DISCONNECTED = 'DISCONNECTED',
}

export enum PaymentStatus {
  PENDING_MANUAL_VERIFICATION = 'PENDING_MANUAL_VERIFICATION',
  PAID = 'PAID',
  NOT_PAID = 'NOT_PAID',
}

export enum AppModule {
  WHATSAPP = 'whatsapp',
  BOOKING = 'booking',
  BOOKING_RESAVENUE = 'booking_resavenue',
  BOOKING_MANUAL = 'booking_manual',
  FOOD_ORDER = 'food_order',
  ROOM_QUERY = 'room_query',
}

export enum AccessRequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}
