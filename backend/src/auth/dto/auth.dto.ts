import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'Laura Gómez' })
  @IsString()
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres' })
  @MaxLength(80)
  name!: string;

  @ApiProperty({ example: 'laura@pinguicomidas.com' })
  @IsEmail({}, { message: 'Ingresa un correo electrónico válido' })
  email!: string;

  @ApiProperty({ example: 'Pingui2026!' })
  @IsString()
  @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres' })
  password!: string;

  @ApiPropertyOptional({ example: '+591 71234567' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: 'Av. 6 de Agosto # 2450, Sopocachi' })
  @IsOptional()
  @IsString()
  @MaxLength(180)
  defaultAddress?: string;

  @ApiProperty({ description: 'Identificador del CAPTCHA generado' })
  @IsString()
  @MinLength(1, { message: 'Debes completar el CAPTCHA' })
  captchaId!: string;

  @ApiProperty({ description: 'Respuesta ingresada del CAPTCHA' })
  @IsString()
  @MinLength(1, { message: 'Ingresa el texto del CAPTCHA' })
  captchaAnswer!: string;
}

export class LoginDto {
  @ApiProperty({ example: 'cliente@pinguicomidas.com' })
  @IsEmail({}, { message: 'Ingresa un correo electrónico válido' })
  email!: string;

  @ApiProperty({ example: 'Pingui123!' })
  @IsString()
  @MinLength(1, { message: 'Ingresa tu contraseña' })
  password!: string;

  @ApiProperty({ description: 'Identificador del CAPTCHA generado' })
  @IsString()
  @MinLength(1, { message: 'Debes completar el CAPTCHA' })
  captchaId!: string;

  @ApiProperty({ description: 'Respuesta ingresada del CAPTCHA' })
  @IsString()
  @MinLength(1, { message: 'Ingresa el texto del CAPTCHA' })
  captchaAnswer!: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Camila Mendoza' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ example: '+591 71234567' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ example: 'Av. 6 de Agosto # 2450, Sopocachi' })
  @IsOptional()
  @IsString()
  @MaxLength(180)
  defaultAddress?: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'cliente@pinguicomidas.com' })
  @IsEmail({}, { message: 'Ingresa un correo electrónico válido' })
  email!: string;

  @ApiProperty({ description: 'Identificador del CAPTCHA generado' })
  @IsString()
  @MinLength(1, { message: 'Debes completar el CAPTCHA' })
  captchaId!: string;

  @ApiProperty({ description: 'Respuesta ingresada del CAPTCHA' })
  @IsString()
  @MinLength(1, { message: 'Ingresa el texto del CAPTCHA' })
  captchaAnswer!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'cliente@pinguicomidas.com' })
  @IsEmail({}, { message: 'Ingresa un correo electrónico válido' })
  email!: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @MinLength(4, { message: 'Ingresa el código de recuperación' })
  code!: string;

  @ApiProperty({ example: 'NuevaClave2026!' })
  @IsString()
  @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres' })
  newPassword!: string;
}
