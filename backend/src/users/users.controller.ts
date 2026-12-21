import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/current-user.decorator';
import { Roles } from '../common/roles.decorator';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { ListCustomersDto } from './dto/list-customers.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles(Role.ADMIN, Role.AGENT)
  findCustomers(@Query() query: ListCustomersDto) {
    return this.users.findCustomers(query);
  }

  @Post()
  @Roles(Role.ADMIN, Role.AGENT)
  createCustomer(@Body() dto: CreateCustomerDto) {
    return this.users.createCustomer(dto);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateUserDto) {
    return this.users.update(user.id, dto);
  }

  @Patch('me/password')
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.users.changePassword(user.id, dto);
  }

  // Rotas com :id vêm depois das rotas estáticas ("me") para não capturá-las.

  @Get(':id')
  @Roles(Role.ADMIN, Role.AGENT)
  findCustomer(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.users.findCustomer(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.AGENT)
  updateCustomer(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.users.updateCustomer(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.AGENT)
  deactivateCustomer(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.users.deactivateCustomer(id, user.id);
  }
}
