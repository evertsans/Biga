import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { normalizeEmail, trim } from '../../common/transforms';

/**
 * DTO base para cadastro de clientes. Usado tanto pelo cadastro público
 * (/auth/register) quanto pela criação feita por atendentes (/users).
 */
export class CreateCustomerDto {
  @IsEmail({}, { message: 'E-mail inválido' })
  @Transform(normalizeEmail)
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @Transform(trim)
  name: string;

  @IsString()
  @MinLength(8, { message: 'A senha deve ter no mínimo 8 caracteres' })
  @MaxLength(72)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'A senha deve conter letras e números',
  })
  password: string;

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
}
