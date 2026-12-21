import { DeliveryStatus, NotificationEvent } from '@prisma/client';

export type NotificationChannel = 'EMAIL' | 'WEB_PUSH' | 'FCM';

export interface NotificationJob {
  userId: string;
  event: NotificationEvent;
  title: string;
  body: string;
  url?: string;
  channel: NotificationChannel;
  ticketId?: string;
  campaignId?: string;
  campaignRecipientId?: string;
}

export interface NotificationResult {
  status: DeliveryStatus;
  error?: string;
}

export const NOTIFICATION_QUEUE = 'bigasup-notifications';
