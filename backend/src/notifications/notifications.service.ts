import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeliveryStatus } from '@prisma/client';
import PgBoss from 'pg-boss';
import * as admin from 'firebase-admin';
import * as nodemailer from 'nodemailer';
import { existsSync } from 'fs';
import webpush from 'web-push';
import { PrismaService } from '../prisma/prisma.service';
import {
  NOTIFICATION_QUEUE,
  NotificationChannel,
  NotificationJob,
  NotificationResult,
} from './notifications.types';

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private boss: PgBoss | null = null;
  private mailer: nodemailer.Transporter;
  private fcmReady = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    const dbUrl = this.config.get<string>('DATABASE_URL');
    if (!dbUrl) {
      throw new Error('DATABASE_URL não definido (necessário para a fila pg-boss)');
    }

    this.boss = new PgBoss({
      connectionString: dbUrl,
    });
    this.boss.on('error', (err) => this.logger.error(`pg-boss: ${err.message}`));
    await this.boss.start();
    await this.boss.createQueue(NOTIFICATION_QUEUE);
    await this.boss.work<NotificationJob>(NOTIFICATION_QUEUE, async (jobs) => {
      const batch = Array.isArray(jobs) ? jobs : [jobs];
      for (const job of batch) {
        await this.deliver(job.data as NotificationJob);
      }
    });

    this.mailer = nodemailer.createTransport({
      host: this.config.get<string>('SMTP_HOST') ?? 'localhost',
      port: Number(this.config.get<string>('SMTP_PORT') ?? 1025),
      secure: this.config.get<string>('SMTP_SECURE') === 'true',
      auth: this.config.get<string>('SMTP_USER')
        ? {
            user: this.config.get<string>('SMTP_USER'),
            pass: this.config.get<string>('SMTP_PASS'),
          }
        : undefined,
    });

    const publicKey = this.config.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = this.config.get<string>('VAPID_PRIVATE_KEY');
    if (publicKey && privateKey) {
      webpush.setVapidDetails(
        this.config.get<string>('VAPID_SUBJECT') ?? 'mailto:admin@bigasup.local',
        publicKey,
        privateKey,
      );
    } else {
      this.logger.warn('VAPID não configurado — Web Push ficará desativado');
    }

    const serviceAccount = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_PATH');
    if (serviceAccount && existsSync(serviceAccount) && !admin.apps.length) {
      admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
      this.fcmReady = true;
      this.logger.log('Firebase Admin (FCM) inicializado');
    } else {
      this.logger.warn('Firebase não configurado — FCM ficará desativado');
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.boss) {
      await this.boss.stop();
      this.boss = null;
    }
  }

  async enqueue(data: NotificationJob): Promise<void> {
    if (!this.boss) {
      this.logger.error('Fila pg-boss não inicializada; notificação descartada');
      return;
    }
    await this.boss.send(NOTIFICATION_QUEUE, data, {
      retryLimit: 3,
      retryBackoff: true,
      retryDelay: 5, // segundos; backoff exponencial
      expireInSeconds: 60 * 30,
    });

    await this.prisma.notificationLog.create({
      data: {
        userId: data.userId,
        ticketId: data.ticketId,
        campaignId: data.campaignId,
        channel: data.channel as any,
        event: data.event,
        title: data.title,
        body: data.body,
        url: data.url,
      },
    });
  }

  async deliver(data: NotificationJob): Promise<void> {
    let result: NotificationResult;
    try {
      switch (data.channel) {
        case 'EMAIL':
          result = await this.sendEmail(data);
          break;
        case 'WEB_PUSH':
          result = await this.sendWebPush(data);
          break;
        case 'FCM':
          result = await this.sendFcm(data);
          break;
        default:
          result = { status: DeliveryStatus.SKIPPED, error: 'Canal desconhecido' };
      }
    } catch (error) {
      result = { status: DeliveryStatus.FAILED, error: (error as Error).message };
    }

    await this.prisma.notificationLog.create({
      data: {
        userId: data.userId,
        ticketId: data.ticketId,
        campaignId: data.campaignId,
        channel: data.channel as any,
        event: data.event,
        title: data.title,
        body: data.body,
        url: data.url,
        status: result.status,
        error: result.error,
        sentAt: result.status === DeliveryStatus.SENT ? new Date() : null,
      },
    });

    if (data.campaignRecipientId) {
      await this.prisma.campaignRecipient.updateMany({
        where: {
          id: data.campaignRecipientId,
          status: { not: 'CLICKED' },
        },
        data: {
          status: result.status === DeliveryStatus.SENT ? 'SENT' : 'FAILED',
          error: result.error,
          sentAt: result.status === DeliveryStatus.SENT ? new Date() : null,
        },
      });
    }
  }

  private async sendEmail(data: NotificationJob): Promise<NotificationResult> {
    const user = await this.prisma.user.findUnique({ where: { id: data.userId } });
    if (!user || !user.active || !user.email) {
      return { status: DeliveryStatus.SKIPPED, error: 'Usuário sem e-mail' };
    }

    let subject = data.title;
    let html = `<div style="font-family:Arial,sans-serif;max-width:600px">
      <h2>${escapeHtml(data.title)}</h2>
      <p>${escapeHtml(data.body)}</p>
      ${data.url ? `<p><a href="${escapeHtml(data.url)}">Clique aqui para abrir</a></p>` : ''}
      <hr/><small>Notificação automática — BigaSup</small>
    </div>`;

    if (data.campaignRecipientId) {
      const recipient = await this.prisma.campaignRecipient.findUnique({
        where: { id: data.campaignRecipientId },
        include: { campaign: true },
      });
      if (!recipient) return { status: DeliveryStatus.SKIPPED, error: 'Campanha não encontrada' };
      subject = recipient.campaign.subject;
      const link = `${this.config.get<string>('BACKEND_URL') ?? 'http://localhost:3000'}/api/campaigns/click/${recipient.id}`;
      html = `<div style="font-family:Arial,sans-serif;max-width:600px">
        <p>Olá, ${escapeHtml(user.name)}!</p>
        ${recipient.campaign.bodyHtml}
        <p><a href="${link}" style="display:inline-block;padding:12px 18px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none">Acessar conteúdo útil</a></p>
        <hr/><small>Você recebeu este e-mail por estar cadastrado no BigaSup.</small>
      </div>`;
    }

    try {
      await this.mailer.sendMail({
        from: this.config.get<string>('MAIL_FROM') ?? 'BigaSup <no-reply@bigasup.local>',
        to: user.email,
        subject,
        html,
      });
      return { status: DeliveryStatus.SENT };
    } catch (error) {
      this.logger.error(`Falha ao enviar e-mail: ${(error as Error).message}`);
      return { status: DeliveryStatus.FAILED, error: (error as Error).message };
    }
  }

  private async sendWebPush(data: NotificationJob): Promise<NotificationResult> {
    const subscriptions = await this.prisma.webPushSubscription.findMany({
      where: { userId: data.userId },
    });
    if (subscriptions.length === 0) return { status: DeliveryStatus.SKIPPED };
    if (!this.config.get<string>('VAPID_PUBLIC_KEY')) {
      return { status: DeliveryStatus.SKIPPED, error: 'VAPID não configurado' };
    }

    const payload = JSON.stringify({
      title: data.title,
      body: data.body,
      url: data.url ?? '/',
      tag: data.event,
    });

    const results = await Promise.allSettled(
      subscriptions.map((sub) =>
        webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
        ),
      ),
    );

    const deadEndpoints: string[] = [];
    let sent = 0;
    const errors: string[] = [];

    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        sent++;
        return;
      }
      const statusCode = (result.reason as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        deadEndpoints.push(subscriptions[index].endpoint);
      }
      errors.push((result.reason as Error).message ?? 'erro desconhecido');
    });

    if (deadEndpoints.length) {
      await this.prisma.webPushSubscription.deleteMany({
        where: { endpoint: { in: deadEndpoints } },
      });
    }

    return sent > 0
      ? { status: DeliveryStatus.SENT }
      : { status: DeliveryStatus.FAILED, error: errors.join('; ') };
  }

  private async sendFcm(data: NotificationJob): Promise<NotificationResult> {
    const tokens = await this.prisma.fcmToken.findMany({ where: { userId: data.userId } });
    if (tokens.length === 0) return { status: DeliveryStatus.SKIPPED };
    if (!this.fcmReady) return { status: DeliveryStatus.SKIPPED, error: 'FCM não configurado' };

    const response = await admin.messaging().sendEachForMulticast({
      tokens: tokens.map((t) => t.token),
      notification: { title: data.title, body: data.body },
      webpush: data.url ? { notification: { clickAction: data.url } } : undefined,
      data: { event: data.event, url: data.url ?? '/' },
    });

    const invalid = response.responses
      .map((r, i) => ({ r, token: tokens[i].token }))
      .filter(({ r }) =>
        ['messaging/invalid-registration-token', 'messaging/registration-token-not-registered'].includes(
          r.error?.code ?? '',
        ),
      )
      .map(({ token }) => token);

    if (invalid.length) {
      await this.prisma.fcmToken.deleteMany({ where: { token: { in: invalid } } });
    }

    return response.successCount > 0
      ? { status: DeliveryStatus.SENT }
      : { status: DeliveryStatus.FAILED, error: 'Nenhum token FCM válido' };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
