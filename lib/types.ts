import type { Stage } from './workflow';

interface StatusHistoryItemDTO {
  from: Stage | null;
  to: Stage;
  at: string;
}

export interface BookingDTO {
  _id: string;
  bookingId: string;
  devotee: {
    name: string;
    phone: string;
    gotra?: string;
  };
  pujaName: string;
  templeName: string;
  pujaDate: string;
  amount: number;
  status: Stage;
  videoUrl?: string;
  statusHistory: StatusHistoryItemDTO[];
  createdAt?: string;
}

export interface NotificationDTO {
  _id: string;
  booking: string;
  stage: Stage;
  to: string;
  body: string;
  status: 'SENT' | 'FAILED';
  attempts?: number;
  providerMessageId?: string;
  error?: string;
  createdAt: string;
}

export type BookingCounts = Record<'ALL' | Stage, number>;

export interface BookingListResponse {
  bookings: BookingDTO[];
  counts: BookingCounts;
}

export interface BookingDetailResponse {
  booking: BookingDTO;
  notifications: NotificationDTO[];
}

export interface NotificationLogItemDTO extends NotificationDTO {
  bookingRef: {
    _id: string;
    bookingId: string;
    devoteeName: string;
    pujaName: string;
  } | null;
}

export interface NotificationLogResponse {
  notifications: NotificationLogItemDTO[];
  counts: {
    ALL: number;
    SENT: number;
    FAILED: number;
  };
}
