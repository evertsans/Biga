import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { Role } from '@prisma/client';
import { CampaignsService } from './campaigns.service';
import { AuthUser, CurrentUser } from '../common/current-user.decorator';
import { Roles } from '../common/roles.decorator';
import { Public } from '../common/public.decorator';
import { CreateCampaignDto } from './dto/campaign.dto';

@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Roles(Role.ADMIN, Role.AGENT)
  @Post()
  create(@Body() dto: CreateCampaignDto, @CurrentUser() user: AuthUser) {
    return this.campaigns.create(dto, user);
  }

  @Get()
  findAll() {
    return this.campaigns.findAll();
  }

  @Get(':id/stats')
  stats(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.stats(id);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.findOne(id);
  }

  @Roles(Role.ADMIN, Role.AGENT)
  @Post(':id/send')
  send(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.send(id);
  }

  @Public()
  @Get('click/:recipientId')
  async click(@Param('recipientId', ParseUUIDPipe) recipientId: string, @Res() res: Response) {
    const url = await this.campaigns.trackClick(recipientId);
    return res.redirect(302, url);
  }
}
