import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/postgres-database.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateProfileDto,
} from './dto/auth.dto';
import { JwtPayload } from './jwt.strategy';
import { evaluatePasswordStrength } from './password-strength';

interface UserRow {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  defaultAddress: string;
  role: 'CUSTOMER' | 'ADMIN';
  failedLoginAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
}

export interface SafeUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  defaultAddress: string;
  role: 'CUSTOMER' | 'ADMIN';
  createdAt: string;
}

export interface ClientMeta {
  ip: string;
  userAgent: string;
}

const MAX_LOGIN_ATTEMPTS = 3;
const DEFAULT_LOCK_SECONDS = 120;

@Injectable()
export class AuthService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  private getLockSeconds(): number {
    const raw = Number(process.env.LOGIN_LOCK_SECONDS || DEFAULT_LOCK_SECONDS);
    return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_LOCK_SECONDS;
  }

  private toSafeUser(row: UserRow): SafeUser {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      defaultAddress: row.defaultAddress,
      role: row.role,
      createdAt: row.createdAt,
    };
  }

  private signToken(user: SafeUser): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    };
    return this.jwtService.sign(payload);
  }

  parseBrowser(userAgent: string): string {
    const ua = userAgent || '';
    let browser = 'Desconocido';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/OPR\//i.test(ua)) browser = 'Opera';
    else if (/Chrome\//i.test(ua)) browser = 'Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua)) browser = 'Safari';
    else if (/supertest|node/i.test(ua)) browser = 'API Client';

    let os = 'Web';
    if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
    else if (/Mac OS/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    return `${browser} / ${os}`;
  }

  private recordAccessLog(params: {
    userId: number | null;
    userEmail: string;
    userName: string;
    ip: string;
    event: 'INGRESO' | 'SALIDA' | 'INTENTO_FALLIDO' | 'BLOQUEO';
    userAgent: string;
  }): Promise<void> {
    return this.dbService
      .execute(
        `INSERT INTO access_logs (userId, userEmail, userName, ip, event, browser, userAgent)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          params.userId,
          params.userEmail,
          params.userName,
          params.ip || '127.0.0.1',
          params.event,
          this.parseBrowser(params.userAgent),
          params.userAgent || '',
        ],
      )
      .then(() => undefined);
  }

  async generateCaptcha(): Promise<{
    captchaId: string;
    dataUrl: string;
    expiresInSeconds: number;
  }> {
    await this.dbService.execute('DELETE FROM captchas WHERE expiresAt < ?', [
      Date.now(),
    ]);

    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let answer = '';
    for (let i = 0; i < 5; i += 1) {
      answer += alphabet[crypto.randomInt(0, alphabet.length)];
    }

    const captchaId = crypto.randomUUID();
    const expiresAt = Date.now() + 5 * 60 * 1000;

    await this.dbService.execute(
      'INSERT INTO captchas (id, answer, expiresAt) VALUES (?, ?, ?)',
      [captchaId, answer, expiresAt],
    );

    const colors = ['#0e2a47', '#fd651e', '#009bd1', '#133d5d', '#b42318'];
    const charsSvg = answer
      .split('')
      .map((ch, idx) => {
        const x = 24 + idx * 32 + crypto.randomInt(-3, 4);
        const y = 37 + crypto.randomInt(-5, 6);
        const rotate = crypto.randomInt(-18, 19);
        const color = colors[idx % colors.length];
        return `<text x="${x}" y="${y}" fill="${color}" font-family="monospace" font-size="28" font-weight="800" transform="rotate(${rotate} ${x} ${y})">${ch}</text>`;
      })
      .join('');

    const linesSvg = Array.from({ length: 4 })
      .map(() => {
        const x1 = crypto.randomInt(0, 40);
        const y1 = crypto.randomInt(8, 48);
        const x2 = crypto.randomInt(140, 190);
        const y2 = crypto.randomInt(8, 48);
        const color = colors[crypto.randomInt(0, colors.length)];
        return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-opacity="0.35" stroke-width="1.6" />`;
      })
      .join('');

    const dotsSvg = Array.from({ length: 14 })
      .map(() => {
        const cx = crypto.randomInt(8, 182);
        const cy = crypto.randomInt(6, 50);
        return `<circle cx="${cx}" cy="${cy}" r="1.4" fill="#0e2a47" fill-opacity="0.25" />`;
      })
      .join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="190" height="56" viewBox="0 0 190 56"><rect width="190" height="56" rx="12" fill="#f2f4f6"/>${linesSvg}${dotsSvg}${charsSvg}</svg>`;
    const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

    return {
      captchaId,
      dataUrl,
      expiresInSeconds: 300,
    };
  }

  private async verifyCaptcha(
    captchaId: string,
    captchaAnswer: string,
  ): Promise<void> {
    const row = await this.dbService.queryOne<{
      id: string;
      answer: string;
      expiresAt: number;
    }>('SELECT id, answer, expiresAt FROM captchas WHERE id = ?', [
      captchaId.trim(),
    ]);

    if (row) {
      await this.dbService.execute('DELETE FROM captchas WHERE id = ?', [
        row.id,
      ]);
    }

    if (!row || row.expiresAt < Date.now()) {
      throw new BadRequestException(
        'El CAPTCHA ha expirado. Actualiza e intenta de nuevo.',
      );
    }

    if (row.answer.toUpperCase() !== captchaAnswer.trim().toUpperCase()) {
      throw new BadRequestException('El código CAPTCHA ingresado es incorrecto.');
    }
  }

  async register(
    dto: RegisterDto,
    meta: ClientMeta = { ip: '127.0.0.1', userAgent: '' },
  ): Promise<{
    accessToken: string;
    user: SafeUser;
    passwordStrength: ReturnType<typeof evaluatePasswordStrength>;
  }> {
    await this.verifyCaptcha(dto.captchaId, dto.captchaAnswer);

    const strength = evaluatePasswordStrength(dto.password);
    if (strength.level === 'DEBIL') {
      throw new BadRequestException(strength.message);
    }

    const normalizedEmail = dto.email.trim().toLowerCase();

    const existing = await this.dbService.queryOne<{ id: number }>(
      'SELECT id FROM users WHERE email = ?',
      [normalizedEmail],
    );

    if (existing) {
      throw new ConflictException('Ya existe una cuenta con este correo');
    }

    const passwordHash = bcrypt.hashSync(dto.password, 10);
    const created = await this.dbService.queryOne<{ id: number }>(
      `INSERT INTO users (name, email, passwordHash, phone, defaultAddress, role)
       VALUES (?, ?, ?, ?, ?, 'CUSTOMER')
       RETURNING id`,
      [
        dto.name.trim(),
        normalizedEmail,
        passwordHash,
        (dto.phone || '').trim(),
        (dto.defaultAddress || '').trim(),
      ],
    );
    if (!created) {
      throw new Error('PostgreSQL did not return the registered user ID');
    }

    const createdUser = await this.dbService.queryOne<UserRow>(
      'SELECT * FROM users WHERE id = ?',
      [created.id],
    );
    if (!createdUser) {
      throw new NotFoundException('Usuario registrado no encontrado');
    }

    const user = this.toSafeUser(createdUser);
    await this.recordAccessLog({
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      ip: meta.ip,
      event: 'INGRESO',
      userAgent: meta.userAgent,
    });

    return {
      accessToken: this.signToken(user),
      user,
      passwordStrength: strength,
    };
  }

  async login(
    dto: LoginDto,
    meta: ClientMeta = { ip: '127.0.0.1', userAgent: '' },
  ): Promise<{ accessToken: string; user: SafeUser }> {
    await this.verifyCaptcha(dto.captchaId, dto.captchaAnswer);

    const normalizedEmail = dto.email.trim().toLowerCase();

    const row = await this.dbService.queryOne<UserRow>(
      'SELECT * FROM users WHERE email = ?',
      [normalizedEmail],
    );

    if (!row) {
      await this.recordAccessLog({
        userId: null,
        userEmail: normalizedEmail,
        userName: 'Usuario desconocido',
        ip: meta.ip,
        event: 'INTENTO_FALLIDO',
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }

    if (row.lockedUntil) {
      const lockedUntilMs = new Date(row.lockedUntil).getTime();
      const now = Date.now();
      if (now < lockedUntilMs) {
        const remainingSeconds = Math.ceil((lockedUntilMs - now) / 1000);
        await this.recordAccessLog({
          userId: row.id,
          userEmail: row.email,
          userName: row.name,
          ip: meta.ip,
          event: 'BLOQUEO',
          userAgent: meta.userAgent,
        });
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: `Cuenta bloqueada tras 3 intentos fallidos. Intenta de nuevo en ${remainingSeconds}s.`,
            lockedUntil: row.lockedUntil,
            remainingSeconds,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      await this.dbService.execute(
        'UPDATE users SET failedLoginAttempts = 0, lockedUntil = NULL WHERE id = ?',
        [row.id],
      );
      row.failedLoginAttempts = 0;
      row.lockedUntil = null;
    }

    if (!bcrypt.compareSync(dto.password, row.passwordHash)) {
      const nextAttempts = (row.failedLoginAttempts || 0) + 1;

      if (nextAttempts >= MAX_LOGIN_ATTEMPTS) {
        const lockSeconds = this.getLockSeconds();
        const lockedUntil = new Date(
          Date.now() + lockSeconds * 1000,
        ).toISOString();

        await this.dbService.execute(
          'UPDATE users SET failedLoginAttempts = ?, lockedUntil = ? WHERE id = ?',
          [nextAttempts, lockedUntil, row.id],
        );

        await this.recordAccessLog({
          userId: row.id,
          userEmail: row.email,
          userName: row.name,
          ip: meta.ip,
          event: 'BLOQUEO',
          userAgent: meta.userAgent,
        });

        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: `Has alcanzado 3 intentos fallidos. Ingreso bloqueado por ${lockSeconds} segundos.`,
            lockedUntil,
            remainingSeconds: lockSeconds,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      await this.dbService.execute(
        'UPDATE users SET failedLoginAttempts = ? WHERE id = ?',
        [nextAttempts, row.id],
      );

      await this.recordAccessLog({
        userId: row.id,
        userEmail: row.email,
        userName: row.name,
        ip: meta.ip,
        event: 'INTENTO_FALLIDO',
        userAgent: meta.userAgent,
      });

      const remainingAttempts = MAX_LOGIN_ATTEMPTS - nextAttempts;
      throw new UnauthorizedException({
        statusCode: HttpStatus.UNAUTHORIZED,
        message: `Correo o contraseña incorrectos. Te quedan ${remainingAttempts} ${remainingAttempts === 1 ? 'intento' : 'intentos'}.`,
        remainingAttempts,
      });
    }

    await this.dbService.execute(
      'UPDATE users SET failedLoginAttempts = 0, lockedUntil = NULL WHERE id = ?',
      [row.id],
    );

    const user = this.toSafeUser(row);
    await this.recordAccessLog({
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      ip: meta.ip,
      event: 'INGRESO',
      userAgent: meta.userAgent,
    });

    return {
      accessToken: this.signToken(user),
      user,
    };
  }

  async logout(
    user: JwtPayload,
    meta: ClientMeta = { ip: '127.0.0.1', userAgent: '' },
  ): Promise<{ loggedOut: boolean }> {
    await this.recordAccessLog({
      userId: user.sub,
      userEmail: user.email,
      userName: user.name,
      ip: meta.ip,
      event: 'SALIDA',
      userAgent: meta.userAgent,
    });
    return { loggedOut: true };
  }

  async requestPasswordReset(dto: ForgotPasswordDto): Promise<{
    message: string;
    demoCode?: string;
  }> {
    await this.verifyCaptcha(dto.captchaId, dto.captchaAnswer);

    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.dbService.queryOne<{
      id: number;
      email: string;
      name: string;
    }>('SELECT id, email, name FROM users WHERE email = ?', [normalizedEmail]);

    if (!user) {
      return {
        message:
          'Si el correo está registrado, recibirás un código de recuperación válido por 15 minutos.',
      };
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expiresAt = Date.now() + 15 * 60 * 1000;

    await this.dbService.execute(
      'UPDATE password_resets SET used = 1 WHERE userId = ?',
      [user.id],
    );
    await this.dbService.execute(
      'INSERT INTO password_resets (userId, code, expiresAt) VALUES (?, ?, ?)',
      [user.id, code, expiresAt],
    );

    return {
      message:
        'Código de recuperación generado. Válido por 15 minutos para restablecer tu contraseña.',
      ...(process.env.NODE_ENV !== 'production' ? { demoCode: code } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{
    reset: boolean;
    message: string;
    passwordStrength: ReturnType<typeof evaluatePasswordStrength>;
  }> {
    const strength = evaluatePasswordStrength(dto.newPassword);
    if (strength.level === 'DEBIL') {
      throw new BadRequestException(strength.message);
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.dbService.queryOne<{ id: number }>(
      'SELECT id FROM users WHERE email = ?',
      [normalizedEmail],
    );

    if (!user) {
      throw new BadRequestException('Código o correo inválido');
    }

    const resetRow = await this.dbService.queryOne<{
      id: number;
      code: string;
      expiresAt: number;
      used: number;
    }>(
      `SELECT id, code, expiresAt, used
       FROM password_resets
       WHERE userId = ? AND used = 0
       ORDER BY id DESC
       LIMIT 1`,
      [user.id],
    );

    if (
      !resetRow ||
      resetRow.expiresAt < Date.now() ||
      resetRow.code !== dto.code.trim()
    ) {
      throw new BadRequestException(
        'Código de recuperación inválido o expirado',
      );
    }

    const newHash = bcrypt.hashSync(dto.newPassword, 10);
    await this.dbService.withTransaction(async (client) => {
      await this.dbService.execute(
        `UPDATE users SET passwordHash = ?, failedLoginAttempts = 0, lockedUntil = NULL WHERE id = ?`,
        [newHash, user.id],
        client,
      );
      await this.dbService.execute(
        'UPDATE password_resets SET used = 1 WHERE id = ?',
        [resetRow.id],
        client,
      );
    });

    return {
      reset: true,
      message:
        'Contraseña actualizada correctamente. Ya puedes iniciar sesión.',
      passwordStrength: strength,
    };
  }

  getAccessLogs(limit = 100) {
    return this.dbService.query(
      `SELECT id, userId, userEmail, userName, ip, event, browser, createdAt
       FROM access_logs
       ORDER BY id DESC
       LIMIT ?`,
      [limit],
    );
  }

  async getProfile(userId: number): Promise<SafeUser> {
    const row = await this.dbService.queryOne<UserRow>(
      'SELECT * FROM users WHERE id = ?',
      [userId],
    );

    if (!row) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return this.toSafeUser(row);
  }

  async updateProfile(
    userId: number,
    dto: UpdateProfileDto,
  ): Promise<SafeUser> {
    const current = await this.dbService.queryOne<UserRow>(
      'SELECT * FROM users WHERE id = ?',
      [userId],
    );

    if (!current) {
      throw new NotFoundException('Usuario no encontrado');
    }

    await this.dbService.execute(
      `UPDATE users
       SET name = ?, phone = ?, defaultAddress = ?
       WHERE id = ?`,
      [
        dto.name !== undefined ? dto.name.trim() : current.name,
        dto.phone !== undefined ? dto.phone.trim() : current.phone,
        dto.defaultAddress !== undefined
          ? dto.defaultAddress.trim()
          : current.defaultAddress,
        userId,
      ],
    );

    const updated = await this.dbService.queryOne<UserRow>(
      'SELECT * FROM users WHERE id = ?',
      [userId],
    );
    if (!updated) {
      throw new NotFoundException('Usuario actualizado no encontrado');
    }

    return this.toSafeUser(updated);
  }
}
