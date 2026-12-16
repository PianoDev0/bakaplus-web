export type QeroStatus = 'ONLINE' | 'AWAY' | 'BUSY' | 'OFFLINE';

export interface QeroBadge {
    icon: string;
    title: string;
}

export interface QeroUser {
    id: string;
    name: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    badges: QeroBadge[];
    memberSince: string;
    status: QeroStatus;
    statusText: string | null;
    deleted: boolean;
    friendCode?: string;
}

export interface QeroContact {
    id: string;
    userId: string;
    name: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    badges: QeroBadge[];
    memberSince: string;
    status: QeroStatus;
    statusText: string | null;
    blocked: boolean;
    blockedMe: boolean;
    removed: boolean;
    removedMe: boolean;
    deleted: boolean;
}

export interface QeroChat {
    id: string;
    contactId: string;
    name: string;
    global: boolean;
    unread: number;
    icon: string | null;
}

export interface QeroReply {
    id: string;
    authorId: string | null;
    text: string | null;
    edited: boolean;
    deleted: boolean;
}

export interface QeroMessage {
    id: string;
    replyTo: QeroReply | null;
    authorId: string;
    text: string;
    createdAt: string;
    edited: boolean;
}

export interface QeroFriendRequest {
    id: number;
    name: string;
    avatar: string | null;
    note: string | null;
}

export type QeroUploadType = 'PROFILE_PICTURE' | 'BANNER' | 'CHAT_ICON';

export interface QeroMessagesPage {
    messages: QeroMessage[];
    hasMore: boolean;
}

export interface QeroFriendRequestsResponse {
    incoming: QeroFriendRequest[];
    outgoing: QeroFriendRequest[];
}

export interface QeroSession {
    id: string;
    userAgent: string | null;
    createdAt: string;
    lastUsedAt: string;
    current: boolean;
}

export interface QeroRegisterPayload {
    name: string;
    email: string;
    password: string;
    agreeTerms: boolean;
    ageConfirmed: boolean;
    agreeNews?: boolean;
    remember?: boolean;
    captchaToken?: string;
}
