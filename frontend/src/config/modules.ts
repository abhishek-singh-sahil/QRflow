import type { ModuleKey } from '../types';

export interface ModuleDefinition {
  key: ModuleKey;
  label: string;
  shortLabel: string;
  description: string;
  linkedFeatures: string[];
}

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  {
    key: 'whatsapp',
    label: 'WhatsApp Log',
    shortLabel: 'WhatsApp',
    description:
      'Reception WhatsApp QR check-ins, auto-greetings, daily coupon offers, and thermal slip printing.',
    linkedFeatures: ['WhatsApp Log', 'Daily Offers', 'WhatsApp Setup'],
  },
  {
    key: 'booking',
    label: 'Booking Log (ResAvenue)',
    shortLabel: 'ResAvenue',
    description:
      'Real-time ResAvenue booking feed, room assignment, guest verification, and Google Sheet sync.',
    linkedFeatures: ['Booking Log (ResAvenue)', 'Room Check-In Assignment'],
  },
  {
    key: 'food_order',
    label: 'Online Food Order',
    shortLabel: 'Food Order',
    description:
      'Centralized Zomato/Swiggy and online food order logs with instant kitchen/bill print.',
    linkedFeatures: ['Online Food Order'],
  },
  {
    key: 'room_query',
    label: 'Room Query Log',
    shortLabel: 'Room Query',
    description:
      'Live in-room QR guest assistant, reception speaker alerts, and Rooms & Tables QR management.',
    linkedFeatures: ['Room Query Log', 'Rooms & Tables'],
  },
];

export const MODULE_MAP: Record<ModuleKey, ModuleDefinition> = MODULE_DEFINITIONS.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<ModuleKey, ModuleDefinition>,
);
