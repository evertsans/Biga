import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CampaignChannel, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/current-user.decorator';
import { CreateCampaignDto } from './dto/campaign.dto';

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(dto: CreateCampaignDto, user: AuthUser) {
    let targetIds = dto.userIds;
    if (!targetIds || targetIds.length === 0) {
      const customers = await this.prisma.user.findMany({
        where: { role: Role.CUSTOMER, active: true },
        select: { id: true },
      });
      targetIds = customers.map((c) => c.id);
    }
    targetIds = Array.from(new Set(targetIds));

    return this.prisma.campaign.create({
      data: {
        name: dto.name,
        subject: dto.subject,
        bodyHtml: dto.bodyHtml,
        linkUrl: dto.linkUrl,
        channel: dto.channel ?? CampaignChannel.BOTH,
        createdById: user.id,
        recipients: {
          create: targetIds.map((userId) => ({ userId })),
        },
      },
      include: { _count: { select: { recipients: true } } },
    });
  }

  findAll() {
    return this.prisma.campaign.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { name: true } },
        _count: { select: { recipients: true } },
      },
    });
  }

  async findOne(id: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: {
        createdBy: { select: { name: true } },
        recipients: {
          orderBy: { createdAt: 'desc' },
          include: { user: { select: { name: true, email: true } } },
        },
      },
    });
    if (!campaign) throw new NotFoundException('Campanha não encontrada');
    return campaign;
  }

  async send(id: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: { recipients: true },
    });
    if (!campaign) throw new NotFoundException('Campanha não encontrada');
    if (campaign.status !== 'DRAFT') {
      throw new BadRequestException('Esta campanha já foi enviada ou cancelada');
    }
    if (campaign.recipients.length === 0) {
      throw new BadRequestException('A campanha não tem destinatários');
    }

    await this.prisma.campaign.update({
      where: { id },
      data: { status: 'SENDING' },
    });

    const channels: Array<'EMAIL' | 'WEB_PUSH' | 'FCM'> = [];
    if (campaign.channel === 'EMAIL' || campaign.channel === 'BOTH') channels.push('EMAIL');
    if (campaign.channel === 'PUSH' || campaign.channel === 'BOTH') {
      channels.push('WEB_PUSH', 'FCM');
    }

    for (const recipient of campaign.recipients) {
      await Promise.all(
        channels.map((channel) =>
          this.notifications.enqueue({
            userId: recipient.userId,
            campaignId: campaign.id,
            campaignRecipientId: recipient.id,
            channel,
            event: 'CAMPAIGN',
            title: campaign.subject,
            body: 'Novo conteúdo educacional disponível',
            url: campaign.linkUrl,
          }),
        ),
      );
    }

    await this.prisma.campaign.update({
      where: { id },
      data: { status: 'SENT', sentAt: new Date() },
    });

    return { queued: campaign.recipients.length * channels.length };
  }

  async trackClick(recipientId: string): Promise<string> {
    const recipient = await this.prisma.campaignRecipient.findUnique({
      where: { id: recipientId },
      include: { campaign: true },
    });
    if (!recipient) {
      throw new NotFoundException('Link de campanha inválido');
    }

    if (recipient.status !== 'CLICKED') {
      await this.prisma.campaignRecipient.update({
        where: { id: recipientId },
        data: { status: 'CLICKED', clickedAt: new Date() },
      });
    }

    return recipient.campaign.linkUrl;
  }

  stats(id: string) {
    return this.prisma.campaignRecipient.groupBy({
      by: ['status'],
      where: { campaignId: id },
      _count: { _all: true },
    });
  }
}
