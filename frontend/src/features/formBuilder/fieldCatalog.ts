import type { FieldType, FormField } from '../../types';

export interface FieldCatalogItem {
  type: FieldType;
  label: string;
  category: 'Hospitality' | 'Text & Identity' | 'Choices & Ratings' | 'Schedule & Files';
  defaultPlaceholder?: string;
  hasOptions?: boolean;
  defaultOptions?: string[];
  isNumeric?: boolean;
  isTextLength?: boolean;
}

export const FIELD_CATALOG: FieldCatalogItem[] = [
  // Hospitality
  {
    type: 'TABLE_NUMBER',
    label: 'Table Number',
    category: 'Hospitality',
    defaultPlaceholder: 'e.g. Table 04',
    isTextLength: true,
  },
  {
    type: 'ROOM_NUMBER',
    label: 'Room Number',
    category: 'Hospitality',
    defaultPlaceholder: 'e.g. 204',
    isTextLength: true,
  },
  {
    type: 'GUEST_COUNT',
    label: 'Guest Count',
    category: 'Hospitality',
    defaultPlaceholder: '2',
    isNumeric: true,
  },
  {
    type: 'FOOD_PREFERENCE',
    label: 'Food Preference',
    category: 'Hospitality',
    hasOptions: true,
    defaultOptions: ['Vegetarian', 'Vegan', 'Non-Vegetarian', 'Gluten-Free', 'No Preference'],
  },

  // Text & Identity
  {
    type: 'FULL_NAME',
    label: 'Full Name',
    category: 'Text & Identity',
    defaultPlaceholder: 'Your full name',
    isTextLength: true,
  },
  {
    type: 'PHONE',
    label: 'Phone Number',
    category: 'Text & Identity',
    defaultPlaceholder: '+91 98765 43210',
  },
  {
    type: 'EMAIL',
    label: 'Email',
    category: 'Text & Identity',
    defaultPlaceholder: 'guest@example.com',
  },
  {
    type: 'SHORT_TEXT',
    label: 'Short Text',
    category: 'Text & Identity',
    defaultPlaceholder: 'Enter a short answer',
    isTextLength: true,
  },
  {
    type: 'LONG_TEXT',
    label: 'Long Text',
    category: 'Text & Identity',
    defaultPlaceholder: 'Share your detailed thoughts...',
    isTextLength: true,
  },
  {
    type: 'NUMBER',
    label: 'Number',
    category: 'Text & Identity',
    defaultPlaceholder: '0',
    isNumeric: true,
  },

  // Choices & Ratings
  {
    type: 'RATING',
    label: 'Rating (1–5 Stars)',
    category: 'Choices & Ratings',
  },
  {
    type: 'YES_NO',
    label: 'Yes / No',
    category: 'Choices & Ratings',
  },
  {
    type: 'DROPDOWN',
    label: 'Dropdown',
    category: 'Choices & Ratings',
    hasOptions: true,
    defaultOptions: ['Option 1', 'Option 2', 'Option 3'],
  },
  {
    type: 'RADIO',
    label: 'Radio Buttons',
    category: 'Choices & Ratings',
    hasOptions: true,
    defaultOptions: ['Excellent', 'Good', 'Fair', 'Needs Attention'],
  },
  {
    type: 'MULTIPLE_CHOICE',
    label: 'Multiple Choice',
    category: 'Choices & Ratings',
    hasOptions: true,
    defaultOptions: ['Dining', 'Room Service', 'Housekeeping', 'Concierge'],
  },
  {
    type: 'CHECKBOXES',
    label: 'Checkboxes',
    category: 'Choices & Ratings',
    hasOptions: true,
    defaultOptions: ['Quick Service', 'Warm Staff', 'Clean Space', 'Great Value'],
  },

  // Schedule & Files
  {
    type: 'DATE',
    label: 'Date Picker',
    category: 'Schedule & Files',
  },
  {
    type: 'TIME',
    label: 'Time Picker',
    category: 'Schedule & Files',
  },
  {
    type: 'FILE_UPLOAD',
    label: 'File Upload',
    category: 'Schedule & Files',
  },
];

export function createNewField(item: FieldCatalogItem, order: number): FormField {
  const randomSuffix = Math.random().toString(36).slice(2, 6);
  const key = `${item.type.toLowerCase()}_${randomSuffix}`;
  return {
    key,
    type: item.type,
    label: item.label,
    placeholder: item.defaultPlaceholder ?? null,
    helpText: null,
    defaultValue: null,
    required: false,
    order,
    config: {
      ...(item.hasOptions ? { options: [...(item.defaultOptions ?? [])] } : {}),
      ...(item.type === 'FILE_UPLOAD'
        ? {
            allowedFileTypes: ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'],
            maxFileSizeMb: 5,
          }
        : {}),
    },
  };
}
