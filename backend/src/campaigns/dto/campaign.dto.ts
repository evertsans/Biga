import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  MinLength,
} from 'class-validator';
import { CampaignChannel } from '@prisma/client';

export class CreateCampaignDto {
  @IsString()
  @MinLength(3)
  name: string;

  @IsString()
  @MinLength(3)
  subject: string;

  @IsString()
  @MinLength(5)
  bodyHtml: string;

  @IsUrl()
  linkUrl: string;

  @IsOptional()
  @IsEnum(CampaignChannel)
  channel?: CampaignChannel;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  userIds?: string[];
}
