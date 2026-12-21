import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { normalizeEmail, toBoolean, trim } from '../../common/transforms';

/** Atualização de cliente feita por administrador/atendente. */
export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @Transform(trim)
  name?: string;

  @IsOptional()
  @IsEmail({}, { message: 'E-mail inválido' })
  @Transform(normalizeEmail)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Transform(trim)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(trim)
  company?: string;

  /** false desativa o cliente (soft delete); true reativa. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  active?: boolean;
}
