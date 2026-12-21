import { Controller, Get, Query } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, CurrentUser } from '../common/current-user.decorator';
import { Roles } from '../common/roles.decorator';
import { Role } from '@prisma/client';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query('limit') limit?: string,
  ) {
    // ADMIN/AGENT enxergam todos os logs; CUSTOMER só os seus.
    const where = user.role === Role.CUSTOMER ? { userId: user.id } : {};
    return this.prisma.notificationLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit ?? 50), 200),
      include: { user: { select: { name: true, email: true } } },
    });
  }

  @Roles(Role.ADMIN, Role.AGENT)
  @Get('stats')
  async stats() {
    const grouped = await this.prisma.notificationLog.groupBy({
      by: ['channel', 'status'],
      _count: { _all: true },
    });
    return grouped.map((g) => ({ channel: g.channel, status: g.status, count: g._count._all }));
  }
}
