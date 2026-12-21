import { Transform } from 'class-transformer';
import { IsEmail, IsString } from 'class-validator';
import { normalizeEmail } from '../../common/transforms';

export class LoginDto {
  @IsEmail()
  @Transform(normalizeEmail)
  email: string;

  @IsString()
  password: string;
}
