import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { ListCustomersDto } from './dto/list-customers.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const customerSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  company: true,
  role: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { ownedTickets: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Cria cliente — usado pelo cadastro público e pelo painel de atendimento. */
  async createCustomer(dto: CreateCustomerDto) {
    const email = dto.email.trim().toLowerCase();
    await this.ensureEmailFree(email);

    try {
      return await this.prisma.user.create({
        data: {
          email,
          name: dto.name.trim(),
          passwordHash: await bcrypt.hash(dto.password, 10),
          role: Role.CUSTOMER,
          phone: dto.phone || null,
          company: dto.company || null,
        },
        select: customerSelect,
      });
    } catch (err) {
      if (this.isUniqueViolation(err)) throw new ConflictException('E-mail já cadastrado');
      throw err;
    }
  }

  /** Lista clientes com busca, filtro de situação e paginação. */
  async findCustomers(query: ListCustomersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.UserWhereInput = {
      role: Role.CUSTOMER,
      ...(query.active !== undefined ? { active: query.active === 'true' } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { company: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ name: 'asc' }, { createdAt: 'desc' }],
        select: customerSelect,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /** Detalhe de um cliente (somente role CUSTOMER). */
  async findCustomer(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, role: Role.CUSTOMER },
      select: customerSelect,
    });
    if (!user) throw new NotFoundException('Cliente não encontrado');
    return user;
  }

  /** Atualiza dados cadastrais do cliente, inclusive reativação. */
  async updateCustomer(id: string, dto: UpdateCustomerDto) {
    await this.findCustomer(id);

    const data: Prisma.UserUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.email !== undefined) {
      const email = dto.email.trim().toLowerCase();
      await this.ensureEmailFree(email, id);
      data.email = email;
    }
    if (dto.phone !== undefined) data.phone = dto.phone || null;
    if (dto.company !== undefined) data.company = dto.company || null;
    if (dto.active !== undefined) data.active = dto.active;

    try {
      return await this.prisma.user.update({
        where: { id },
        data,
        select: customerSelect,
      });
    } catch (err) {
      if (this.isUniqueViolation(err)) throw new ConflictException('E-mail já cadastrado');
      throw err;
    }
  }

  /** Soft delete: preserva chamados e histórico de notificações. */
  async deactivateCustomer(id: string, currentUserId: string) {
    if (id === currentUserId) {
      throw new BadRequestException('Você não pode desativar a si mesmo');
    }
    await this.findCustomer(id);
    return this.prisma.user.update({
      where: { id },
      data: { active: false },
      select: customerSelect,
    });
  }

  /** Atualização do próprio perfil pelo usuário autenticado. */
  update(userId: string, dto: UpdateUserDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        company: true,
        role: true,
        active: true,
      },
    });
  }

  /** Troca de senha do próprio usuário. */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Senha atual inválida');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, 10) },
    });
    return { message: 'Senha alterada com sucesso' };
  }

  private async ensureEmailFree(email: string, exceptId?: string): Promise<void> {
    const found = await this.prisma.user.findUnique({ where: { email } });
    if (found && found.id !== exceptId) {
      throw new ConflictException('E-mail já cadastrado');
    }
  }

  private isUniqueViolation(err: unknown): boolean {
    return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
  }
}
