import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, Ticket, TicketStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/current-user.decorator';
import { CreateMessageDto, CreateTicketDto, UpdateTicketDto } from './dto/ticket.dto';

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(dto: CreateTicketDto, user: AuthUser) {
    const total = await this.prisma.ticket.count();
    const ticket = await this.prisma.ticket.create({
      data: {
        code: `TKT-${String(total + 1).padStart(5, '0')}`,
        title: dto.title,
        description: dto.description,
        priority: dto.priority ?? 'MEDIUM',
        category: dto.category,
        ownerId: user.id,
      },
      include: { owner: { select: { name: true, email: true } } },
    });

    // Dono do chamado recebe confirmação em todos os canais disponíveis.
    await this.notify(
      ticket,
      user.id,
      'TICKET_CREATED',
      `Chamado ${ticket.code} aberto`,
      `Seu chamado "${ticket.title}" foi registrado. Acompanhe pelo painel.`,
      `/tickets/${ticket.id}`,
    );

    // Atendentes e administradores também são avisados.
    const staff = await this.prisma.user.findMany({
      where: { role: { in: [Role.ADMIN, Role.AGENT] }, active: true },
      select: { id: true },
    });
    await Promise.all(
      staff
        .filter((s) => s.id !== user.id)
        .map((s) =>
          this.notify(
            ticket,
            s.id,
            'TICKET_CREATED',
            `Novo chamado ${ticket.code}`,
            `${user.name}: ${ticket.title}`,
            `/tickets/${ticket.id}`,
          ),
        ),
    );

    return ticket;
  }

  async findAll(user: AuthUser, query: {
    status?: TicketStatus;
    search?: string;
    skip?: number;
    take?: number;
  }) {
    const where: Prisma.TicketWhereInput = {};
    if (user.role === Role.CUSTOMER) where.ownerId = user.id;
    if (query.status) where.status = query.status;
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.ticket.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.skip ?? 0,
        take: Math.min(query.take ?? 50, 100),
        include: {
          owner: { select: { id: true, name: true, email: true } },
          assignee: { select: { id: true, name: true } },
          _count: { select: { messages: true } },
        },
      }),
      this.prisma.ticket.count({ where }),
    ]);

    return { items, total };
  }

  async findOne(id: string, user: AuthUser) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true, company: true } },
        assignee: { select: { id: true, name: true, email: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, name: true, role: true } } },
        },
      },
    });

    if (!ticket) throw new NotFoundException('Chamado não encontrado');
    this.assertAccess(ticket, user);
    return ticket;
  }

  async update(id: string, dto: UpdateTicketDto, user: AuthUser) {
    const current = await this.prisma.ticket.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Chamado não encontrado');

    const ticket = await this.prisma.ticket.update({
      where: { id },
      data: {
        ...dto,
        resolvedAt:
          dto.status === TicketStatus.RESOLVED || dto.status === TicketStatus.CLOSED
            ? new Date()
            : undefined,
      },
      include: { owner: { select: { name: true, email: true } } },
    });

    if (current.ownerId !== user.id) {
      await this.notify(
        ticket,
        current.ownerId,
        'TICKET_UPDATED',
        `Atualização no chamado ${ticket.code}`,
        `Status: ${ticket.status}. ${user.name} atualizou seu chamado.`,
        `/tickets/${ticket.id}`,
      );
    }
    return ticket;
  }

  async addMessage(ticketId: string, dto: CreateMessageDto, user: AuthUser) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Chamado não encontrado');
    this.assertAccess(ticket, user);

    const message = await this.prisma.ticketMessage.create({
      data: { ticketId, authorId: user.id, body: dto.body },
      include: { author: { select: { id: true, name: true, role: true } } },
    });

    const recipients =
      user.id === ticket.ownerId
        ? [ticket.assigneeId, ...(await this.staffIds())]
        : [ticket.ownerId];

    await Promise.all(
      Array.from(new Set(recipients.filter(Boolean) as string[]))
        .filter((id) => id !== user.id)
        .map((id) =>
          this.notify(
            ticket,
            id,
            'TICKET_MESSAGE',
            `Nova mensagem em ${ticket.code}`,
            `${user.name}: ${dto.body.slice(0, 140)}`,
            `/tickets/${ticket.id}`,
          ),
        ),
    );

    return message;
  }

  private async staffIds(): Promise<string[]> {
    const staff = await this.prisma.user.findMany({
      where: { role: { in: [Role.ADMIN, Role.AGENT] }, active: true },
      select: { id: true },
    });
    return staff.map((s) => s.id);
  }

  private assertAccess(ticket: Ticket, user: AuthUser): void {
    if (user.role === Role.CUSTOMER && ticket.ownerId !== user.id) {
      throw new ForbiddenException('Este chamado não pertence a você');
    }
  }

  private async notify(
    ticket: Ticket,
    userId: string,
    event: 'TICKET_CREATED' | 'TICKET_UPDATED' | 'TICKET_MESSAGE',
    title: string,
    body: string,
    url: string,
  ): Promise<void> {
    await Promise.all(
      (['EMAIL', 'WEB_PUSH', 'FCM'] as const).map((channel) =>
        this.notifications.enqueue({
          userId,
          ticketId: ticket.id,
          channel,
          event,
          title,
          body,
          url,
        }),
      ),
    );
  }
}
