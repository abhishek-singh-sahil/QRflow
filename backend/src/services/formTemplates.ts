import { FieldType } from '../types/enums.js';

export type TemplateId =
  | 'BLANK'
  | 'RESTAURANT_FEEDBACK'
  | 'HOTEL_GUEST'
  | 'HOUSEKEEPING'
  | 'CAFE_REVIEW';

export interface TemplateFieldDef {
  key: string;
  type: FieldType;
  label: string;
  placeholder?: string;
  helpText?: string;
  required: boolean;
  config?: Record<string, unknown>;
}

export const FORM_TEMPLATES: Record<TemplateId, TemplateFieldDef[]> = {
  BLANK: [],
  RESTAURANT_FEEDBACK: [
    { key: 'table_number', type: FieldType.TABLE_NUMBER, label: 'Table Number', placeholder: 'e.g. Table 04', required: false },
    { key: 'guest_name', type: FieldType.FULL_NAME, label: 'Your Name', placeholder: 'Optional', required: false },
    { key: 'food_rating', type: FieldType.RATING, label: 'Food Quality', required: true },
    { key: 'service_rating', type: FieldType.RATING, label: 'Service & Hospitality', required: true },
    { key: 'cleanliness_rating', type: FieldType.RATING, label: 'Cleanliness & Ambiance', required: true },
    { key: 'food_preference', type: FieldType.FOOD_PREFERENCE, label: 'Dietary Preference', required: false, config: { options: ['Vegetarian', 'Vegan', 'Non-Vegetarian', 'Gluten-Free', 'No Preference'] } },
    { key: 'suggestions', type: FieldType.LONG_TEXT, label: 'Suggestions or Comments', placeholder: 'Tell us what stood out or how we can improve...', required: false },
  ],
  HOTEL_GUEST: [
    { key: 'room_number', type: FieldType.ROOM_NUMBER, label: 'Room Number', placeholder: 'e.g. 204', required: true },
    { key: 'guest_name', type: FieldType.FULL_NAME, label: 'Guest Name', placeholder: 'Your full name', required: false },
    { key: 'checkin_rating', type: FieldType.RATING, label: 'Check-in / Check-out Experience', required: true },
    { key: 'room_cleanliness', type: FieldType.RATING, label: 'Room Cleanliness & Comfort', required: true },
    { key: 'staff_behavior', type: FieldType.RATING, label: 'Staff Courtesy & Responsiveness', required: true },
    { key: 'food_quality', type: FieldType.RATING, label: 'Dining & Room Service', required: false },
    { key: 'overall_experience', type: FieldType.RATING, label: 'Overall Stay Experience', required: true },
    { key: 'suggestions', type: FieldType.LONG_TEXT, label: 'Additional Feedback', placeholder: 'Share any memorable moments or areas for improvement...', required: false },
  ],
  HOUSEKEEPING: [
    { key: 'room_number', type: FieldType.ROOM_NUMBER, label: 'Room Number', placeholder: 'e.g. 308', required: true },
    { key: 'request_type', type: FieldType.MULTIPLE_CHOICE, label: 'Service Requested', required: true, config: { options: ['Room Cleaning', 'Fresh Towels & Linen', 'Toiletries Refill', 'Maintenance Check', 'Turndown Service'] } },
    { key: 'preferred_time', type: FieldType.TIME, label: 'Preferred Time', required: false },
    { key: 'notes', type: FieldType.LONG_TEXT, label: 'Special Instructions', placeholder: 'Any specific request for our housekeeping team...', required: false },
  ],
  CAFE_REVIEW: [
    { key: 'guest_name', type: FieldType.FULL_NAME, label: 'Name', placeholder: 'Optional', required: false },
    { key: 'beverage_rating', type: FieldType.RATING, label: 'Coffee & Beverage Quality', required: true },
    { key: 'pastry_rating', type: FieldType.RATING, label: 'Food & Pastries', required: false },
    { key: 'visit_again', type: FieldType.YES_NO, label: 'Would you recommend us to a friend?', required: true },
    { key: 'comments', type: FieldType.LONG_TEXT, label: 'Your Thoughts', placeholder: 'Share your experience...', required: false },
  ],
};
