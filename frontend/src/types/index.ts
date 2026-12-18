export type BusinessCategory =
  | 'RESTAURANT'
  | 'HOTEL'
  | 'CAFE'
  | 'RESORT'
  | 'HOSPITALITY'
  | 'OTHER';

export type MembershipRole = 'OWNER' | 'STAFF';

export type LocationType = 'TABLE' | 'ROOM' | 'BRANCH' | 'AREA' | 'OTHER';

export type FormStatus = 'DRAFT' | 'PUBLISHED' | 'INACTIVE' | 'ARCHIVED';

export type FieldType =
  | 'SHORT_TEXT'
  | 'LONG_TEXT'
  | 'FULL_NAME'
  | 'PHONE'
  | 'EMAIL'
  | 'NUMBER'
  | 'DROPDOWN'
  | 'RADIO'
  | 'CHECKBOXES'
  | 'DATE'
  | 'TIME'
  | 'RATING'
  | 'YES_NO'
  | 'MULTIPLE_CHOICE'
  | 'GUEST_COUNT'
  | 'TABLE_NUMBER'
  | 'ROOM_NUMBER'
  | 'FOOD_PREFERENCE'
  | 'FILE_UPLOAD';

export type SyncStatus = 'PENDING' | 'SYNCED' | 'FAILED' | 'NOT_CONFIGURED';

export interface FieldConfig {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
  options?: string[];
  allowedFileTypes?: string[];
  maxFileSizeMb?: number;
}

export interface FormField {
  id?: string;
  key: string;
  type: FieldType;
  label: string;
  placeholder?: string | null;
  helpText?: string | null;
  defaultValue?: string | null;
  required: boolean;
  order: number;
  config: FieldConfig;
}

export interface BusinessSummary {
  id: string;
  name: string;
  slug: string;
  category: BusinessCategory;
  logoUrl?: string | null;
  brandColor?: string;
  accentColor?: string;
  timezone?: string;
  retentionDays?: number;
  privacyNotice?: string | null;
  role: MembershipRole;
}

export type ModuleKey =
  | 'whatsapp'
  | 'booking'
  | 'booking_resavenue'
  | 'booking_manual'
  | 'food_order'
  | 'room_query';

export interface ModulePermissions {
  whatsapp: boolean;
  booking: boolean;
  booking_resavenue: boolean;
  booking_manual: boolean;
  food_order: boolean;
  room_query: boolean;
}

export type AccessRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ModuleAccessRequestRecord {
  id: string;
  module: ModuleKey;
  status: AccessRequestStatus;
  note?: string | null;
  adminNote?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
  user?: { id: string; email: string; fullName: string } | null;
  business?: { id: string; name: string; category: string } | null;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  fullName: string;
  emailVerified: boolean;
  isPlatformAdmin: boolean;
  modulePermissions: ModulePermissions;
  businesses: Array<{ id: string; name: string; category: string; role: string }>;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface AdminOverviewResponse {
  stats: {
    totalUsers: number;
    pendingRequests: number;
    whatsappEnabledUsers: number;
    bookingEnabledUsers: number;
    foodOrderEnabledUsers: number;
    roomQueryEnabledUsers: number;
  };
  pendingRequests: ModuleAccessRequestRecord[];
  recentRequests: ModuleAccessRequestRecord[];
  users: AdminUserRecord[];
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  emailVerified: boolean;
  isPlatformAdmin?: boolean;
  modulePermissions?: ModulePermissions;
}

export interface FormRecord {
  id: string;
  publicId: string;
  title: string;
  description?: string | null;
  category: string;
  status: FormStatus;
  logoUrl?: string | null;
  brandColor?: string | null;
  successMessage: string;
  privacyNotice?: string | null;
  requireConsent: boolean;
  consentLabel?: string | null;
  enableCaptcha: boolean;
  availableFrom?: string | null;
  availableUntil?: string | null;
  publishedVersion: number;
  updatedAt: string;
  createdAt: string;
  fields?: FormField[];
  qrCodes?: QrCodeRecord[];
  spreadsheetConnection?: SpreadsheetConnection | null;
  _count?: {
    fields?: number;
    submissions?: number;
    qrCodes?: number;
  };
}

export interface BusinessLocation {
  id: string;
  name: string;
  code: string;
  locationType: LocationType;
  branchName?: string | null;
  qrToken?: string;
  isActive: boolean;
  activeBookingId?: string | null;
  assignedGuestName?: string | null;
  assignedCheckOutAt?: string | null;
  _count?: { qrCodes: number; submissions: number };
}

export interface QrCodeRecord {
  id: string;
  formId: string;
  locationId?: string | null;
  token: string;
  label: string;
  locationLabel?: string | null;
  isActive: boolean;
  scanCount: number;
  submissionCount: number;
  lastScannedAt?: string | null;
  publicUrl?: string;
  svg?: string;
  pngDataUrl?: string;
  location?: BusinessLocation | null;
}

export interface SpreadsheetConnection {
  id: string;
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl?: string | null;
  sheetName: string;
  headerSynced: boolean;
  isActive: boolean;
}

export interface SubmissionRecord {
  id: string;
  formId: string;
  locationLabel?: string | null;
  answers: Record<string, unknown>;
  attachments?: Array<{
    fieldKey: string;
    storedName: string;
    originalName: string;
    mimeType: string;
    size: number;
  }> | null;
  consentGiven: boolean;
  syncStatus: SyncStatus;
  submittedAt: string;
  archivedAt?: string | null;
  form?: {
    id: string;
    title: string;
    fields?: Array<{ key: string; label: string; type: FieldType }>;
  };
  syncJob?: {
    id: string;
    status: string;
    retryCount: number;
    errorCategory?: string | null;
    lastErrorMessage?: string | null;
    syncedAt?: string | null;
  } | null;
}

export type PaymentStatus = 'PENDING_MANUAL_VERIFICATION' | 'PAID' | 'NOT_PAID';

export interface PaymentConfigRecord {
  id: string;
  publicSlug: string;
  enabled: boolean;
  businessName: string;
  upiId: string;
  upiPayeeName: string;
  entryFeeAmount: number;
  allowCustomAmount?: boolean;
  paymentMode?: 'UPI_INTENT' | 'PINELABS_PAY_BY_LINK';
  pineLabsEnvironment?: 'UAT' | 'PRODUCTION';
  pineLabsMerchantId?: string | null;
  pineLabsClientId?: string | null;
  pineLabsSecretHint?: string | null;
  pineLabsApiBaseUrl?: string | null;
  pineLabsConfigured?: boolean;
  pineLabsWebhookUrl?: string;
  pageHeading: string;
  pageDescription: string;
  qrToken: string;
  spreadsheetId?: string | null;
  spreadsheetTitle?: string | null;
  spreadsheetUrl?: string | null;
  sheetName: string;
  publicUrl: string;
  svg: string;
  pngDataUrl: string;
}

export interface PaymentSubmissionRecord {
  id: string;
  referenceId: string;
  customerName: string;
  mobileNumber: string;
  entryAmount: number;
  paymentStatus: PaymentStatus;
  syncStatus: SyncStatus;
  syncError?: string | null;
  submittedAt: string;
  verifiedAt?: string | null;
}

export interface PaymentStats {
  totalSubmissions: number;
  verifiedPaidCount: number;
  pendingVerificationCount: number;
  syncedCount: number;
  failedSyncCount: number;
  totalCollectedAmount: number;
  todayEntries: number;
}

export interface AutoReplySequenceStep {
  delayValue: number;
  delayUnit: 'MINUTES' | 'HOURS';
  message: string;
  includeOfferLink: boolean;
}

export interface WhatsAppConfigRecord {
  id: string;
  publicSlug: string;
  enabled: boolean;
  businessName: string;
  whatsappNumber: string;
  defaultMessage: string;
  autoReplyEnabled?: boolean;
  autoReplyMessage?: string;
  autoReplyImageUrl?: string | null;
  autoReplyButtonText?: string;
  autoReplySequence?: AutoReplySequenceStep[];
  dotpeUseTemplate?: boolean;
  dotpeTemplateName?: string | null;
  dotpeTemplateLanguage?: string | null;
  dotpeTemplateHeaderParam?: string | null;
  dotpeTemplateBodyParams?: string[];
  lastAutoReplyStatus?: string | null;
  lastAutoReplyError?: string | null;
  lastAutoReplyAt?: string | null;
  qrToken: string;
  phoneNumberId?: string | null;
  wabaId?: string | null;
  spreadsheetId?: string | null;
  spreadsheetTitle?: string | null;
  spreadsheetUrl?: string | null;
  sheetName: string;
  publicUrl: string;
  waMeUrl: string;
  qrTargetUrl?: string;
  svg: string;
  pngDataUrl: string;
  webhookUrl: string;
  sharedWebhookUrl?: string;
  webhookVerifyToken?: string | null;
  scheduledStepStatuses?: Record<
    number,
    {
      status: string;
      deliveryStatus?: string | null;
      error?: string | null;
      customerName?: string;
      toPhone?: string;
      sendAt?: string;
      sentAt?: string | null;
    }
  >;
  cloudIntegration: {
    provider?: 'META' | 'DOTPE';
    dotpeWabaNumber?: string | null;
    dotpeApiKeyConfigured?: boolean;
    dotpeApiKeyHint?: string | null;
    webhookVerifyTokenConfigured: boolean;
    appSecretConfigured: boolean;
    appSecretHint?: string | null;
    accessTokenConfigured: boolean;
    accessTokenHint?: string | null;
    phoneNumberIdConfigured?: boolean;
    defaultPhoneNumberIdConfigured: boolean;
  };
}

export interface WhatsAppLeadRecord {
  id: string;
  messageId: string;
  customerName: string;
  whatsappId: string;
  phoneNumber?: string | null;
  incomingMessage: string;
  leadSource: string;
  messageTimestamp: string;
  syncStatus: SyncStatus;
  syncError?: string | null;
}

export interface WhatsAppStats {
  totalLeads: number;
  todayLeads: number;
  recentMessages: WhatsAppLeadRecord[];
}

export type DayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY'
  | 'DEFAULT';

export interface DailyOfferRecord {
  id: string;
  dayOfWeek: DayOfWeek;
  offerTitle: string;
  discountText: string;
  couponPrefix: string;
  termsAndConditions: string;
  validHours: string;
  printDelayMinutes: number;
  landingPageUrl: string;
  paymentQrDataUrl?: string | null;
  hotelLogoDataUrl?: string | null;
  importantContacts?: string;
  menuHighlights?: string;
  isActive: boolean;
  updatedAt?: string;
}

export interface CustomerLogMessage {
  text: string;
  timestamp: string;
}

export interface CustomerLogRecord {
  id: string;
  name: string;
  phone: string;
  source: string;
  checkInTime: string;
  lastMessageAt?: string;
  hasUnreadMessage?: boolean;
  messages?: CustomerLogMessage[];
  bookingId?: string | null;
  bookedRoomName?: string | null;
  bookingCheckedOut?: boolean;
  hasActiveBooking?: boolean;
  offerTitle: string;
  discountText: string;
  couponCode: string;
  termsAndConditions: string;
  landingPageUrl: string;
  voiceAnnounced: boolean;
  printed: boolean;
  printScheduledAt: string;
  acknowledgedAt?: string | null;
}

export interface ExternalApiLogRecord {
  id: string;
  provider: string;
  guestName: string;
  phone: string;
  bookingRef: string;
  amount: number;
  status: string;
  bookingDate?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  roomType?: string | null;
  assignedRoomId?: string | null;
  assignedRoomName?: string | null;
  whatsappSent: boolean;
  whatsappSentAt?: string | null;
  whatsappError?: string | null;
  createdAt: string;
}

export type RoomQueryCategory =
  | 'Room Service'
  | 'Housekeeping'
  | 'Maintenance'
  | 'Reception'
  | 'General';

export type RoomQueryStatus = 'NEW' | 'IN_PROGRESS' | 'COMPLETED';

export interface RoomQueryLogRecord {
  id: string;
  businessId: string;
  locationId?: string | null;
  roomNumber: string;
  category: RoomQueryCategory;
  message: string;
  guestName?: string | null;
  guestPhone?: string | null;
  voiceAnnounced: boolean;
  status: RoomQueryStatus;
  createdAt: string;
}

export interface FoodOrderLogRecord {
  id: string;
  businessId: string;
  platform: string;
  orderId: string;
  customerName: string;
  phone: string;
  itemsSummary: string;
  items: unknown[];
  totalAmount: number;
  status: string;
  createdAt: string;
}
