import { IsIn, IsOptional, IsString } from 'class-validator';

export class RegisterFcmDto {
  @IsString()
  token: string;

  @IsOptional()
  @IsIn(['android', 'ios', 'web'])
  platform?: string;
}

export class RegisterWebPushDto {
  @IsString()
  endpoint: string;

  @IsString()
  p256dh: string;

  @IsString()
  auth: string;
}

export class RemoveWebPushDto {
  @IsString()
  endpoint: string;
}
