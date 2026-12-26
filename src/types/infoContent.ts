export type InfoContentType = 'notice' | 'guide';

export interface InfoContentItem {
  id: string;
  type: InfoContentType;
  category?: string;
  title: string;
  content: string;
  notifyUsers: boolean;
  notificationAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InfoContentDraft {
  type: InfoContentType;
  category: string;
  title: string;
  content: string;
  notifyUsers: boolean;
  sendPush?: boolean;
}
