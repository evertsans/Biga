import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, CurrentUser } from '../common/current-user.decorator';
import { RegisterFcmDto, RegisterWebPushDto, RemoveWebPushDto } from './dto/device.dto';

@Controller('devices')
export class DevicesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const [fcm, webPush] = await Promise.all([
      this.prisma.fcmToken.findMany({
        where: { userId: user.id },
        select: { id: true, platform: true, createdAt: true },
      }),
      this.prisma.webPushSubscription.findMany({
        where: { userId: user.id },
        select: { id: true, endpoint: true, createdAt: true },
      }),
    ]);
    return { fcm, webPush };
  }

  @Post('fcm')
  async registerFcm(@CurrentUser() user: AuthUser, @Body() dto: RegisterFcmDto) {
    const existing = await this.prisma.fcmToken.findUnique({ where: { token: dto.token } });
    if (existing) {
      return this.prisma.fcmToken.update({
        where: { id: existing.id },
        data: { userId: user.id, platform: dto.platform },
      });
    }
    return this.prisma.fcmToken.create({
      data: { token: dto.token, platform: dto.platform, userId: user.id },
    });
  }

  @Delete('fcm/:token')
  removeFcm(@Param('token') token: string) {
    return this.prisma.fcmToken.deleteMany({ where: { token } });
  }

  @Post('web-push')
  async registerWebPush(@CurrentUser() user: AuthUser, @Body() dto: RegisterWebPushDto) {
    const existing = await this.prisma.webPushSubscription.findUnique({
      where: { endpoint: dto.endpoint },
    });
    if (existing) {
      return this.prisma.webPushSubscription.update({
        where: { id: existing.id },
        data: { userId: user.id, p256dh: dto.p256dh, auth: dto.auth },
      });
    }
    return this.prisma.webPushSubscription.create({
      data: {
        endpoint: dto.endpoint,
        p256dh: dto.p256dh,
        auth: dto.auth,
        userId: user.id,
      },
    });
  }

  @Delete('web-push')
  removeWebPush(@CurrentUser() user: AuthUser, @Body() dto: RemoveWebPushDto) {
    return this.prisma.webPushSubscription.deleteMany({
      where: { endpoint: dto.endpoint, userId: user.id },
    });
  }
}
