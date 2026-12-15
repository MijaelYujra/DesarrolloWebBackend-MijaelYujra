import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService, ClientMeta } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateProfileDto,
} from './dto/auth.dto';
import { JwtAuthGuard, RolesGuard } from './guards';
import { JwtPayload } from './jwt.strategy';
import { Roles } from './roles.decorator';

function extractClientMeta(req: Request): ClientMeta {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.ip || req.socket?.remoteAddress || '127.0.0.1';
  const ip = rawIp === '::1' || rawIp === '::ffff:127.0.0.1' ? '127.0.0.1' : rawIp;
  const userAgent = String(req.headers['user-agent'] || '');
  return { ip, userAgent };
}

@ApiTags('Autenticación y Seguridad')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiOperation({ summary: 'Generar desafío CAPTCHA SVG' })
  @Get('captcha')
  getCaptcha() {
    return this.authService.generateCaptcha();
  }

  @ApiOperation({ summary: 'Registrar nuevo usuario validando fuerza de contraseña y CAPTCHA' })
  @Post('register')
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.authService.register(dto, extractClientMeta(req));
  }

  @ApiOperation({ summary: 'Iniciar sesión con CAPTCHA, límite de 3 intentos y log de acceso' })
  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, extractClientMeta(req));
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cerrar sesión y registrar evento SALIDA en log de acceso' })
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  logout(@Req() req: Request & { user: JwtPayload }) {
    return this.authService.logout(req.user, extractClientMeta(req));
  }

  @ApiOperation({ summary: 'Solicitar código de recuperación de contraseña' })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto);
  }

  @ApiOperation({ summary: 'Restablecer contraseña con código de recuperación' })
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener perfil del usuario autenticado' })
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: { user: JwtPayload }) {
    return this.authService.getProfile(req.user.sub);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar datos de contacto y dirección del perfil' })
  @UseGuards(JwtAuthGuard)
  @Patch('profile')
  updateProfile(
    @Req() req: { user: JwtPayload },
    @Body() dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(req.user.sub, dto);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consultar logs de acceso (solo ADMIN)' })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get('access-logs')
  accessLogs(@Query('limit') limit?: string) {
    const parsed = Number(limit || 100);
    return this.authService.getAccessLogs(
      Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 500) : 100,
    );
  }
}
