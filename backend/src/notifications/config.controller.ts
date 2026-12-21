import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Public } from '../common/public.decorator';

@Controller('config')
export class ConfigController {
  constructor(private readonly config: ConfigService) {}

  @Public()
  @Get()
  get() {
    return {
      vapidPublicKey: this.config.get<string>('VAPID_PUBLIC_KEY') ?? null,
      firebase: {
        apiKey: this.config.get<string>('FIREBASE_API_KEY') ?? null,
        authDomain: this.config.get<string>('FIREBASE_AUTH_DOMAIN') ?? null,
        projectId: this.config.get<string>('FIREBASE_PROJECT_ID') ?? null,
        messagingSenderId: this.config.get<string>('FIREBASE_MESSAGING_SENDER_ID') ?? null,
        appId: this.config.get<string>('FIREBASE_APP_ID') ?? null,
      },
    };
  }
}
