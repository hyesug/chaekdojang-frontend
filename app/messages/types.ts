// 쪽지 API 응답 모양 (백엔드 domain/message/dto 와 같다)
export type MessageUser = { id: number; nickname: string; profileImage: string | null; deleted: boolean };

export type ConversationSummary = {
  partner: MessageUser;
  lastContent: string;
  lastMine: boolean;
  lastAt: string;
  unreadCount: number;
};

export type DirectMessage = {
  id: number;
  mine: boolean;
  content: string;
  createdAt: string;
  readAt: string | null;
};

export type Conversation = {
  partner: MessageUser;
  messages: DirectMessage[];
  hasMore: boolean;
  blockedByMe: boolean;
  canSend: boolean;
};

export const MESSAGE_MAX_LENGTH = 1000;

/** 오늘이면 시:분, 올해면 월.일, 그 전이면 연.월.일 */
export function formatMessageTime(iso: string, now = new Date()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  if (date.toDateString() === now.toDateString()) return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1}.${date.getDate()}`;
  return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`;
}
