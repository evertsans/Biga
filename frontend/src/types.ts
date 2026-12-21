export interface User {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'AGENT' | 'CUSTOMER';
  company?: string;
  phone?: string;
}

export interface Ticket {
  id: string;
  code: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  category?: string;
  ownerId: string;
  createdAt: string;
  owner?: { name: string; email: string };
  assignee?: { name: string };
  _count?: { messages: number };
  messages?: TicketMessage[];
}

export interface TicketMessage {
  id: string;
  body: string;
  createdAt: string;
  author: { name: string; role: string };
}

export interface Campaign {
  id: string;
  name: string;
  subject: string;
  bodyHtml: string;
  linkUrl: string;
  channel: 'EMAIL' | 'PUSH' | 'BOTH';
  status: string;
  createdAt: string;
  createdBy?: { name: string };
  _count?: { recipients: number };
  recipients?: Array<{
    id: string;
    status: string;
    user: { name: string; email: string };
  }>;
}
