import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { DatabaseService } from '../database/database.service';
import { LoginDto, RegisterDto, UpdateProfileDto } from './dto/auth.dto';
import { JwtPayload } from './jwt.strategy';

interface UserRow {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  defaultAddress: string;
  role: 'CUSTOMER' | 'ADMIN';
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

@Injectable()
export class AuthService {
  constructor(
    private readonly dbService: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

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

  register(dto: RegisterDto): { accessToken: string; user: SafeUser } {
    const db = this.dbService.getConnection();
    const normalizedEmail = dto.email.trim().toLowerCase();

    const existing = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(normalizedEmail) as { id: number } | undefined;

    if (existing) {
      throw new ConflictException('Ya existe una cuenta con este correo');
    }

    const passwordHash = bcrypt.hashSync(dto.password, 10);
    const result = db
      .prepare(
        `INSERT INTO users (name, email, passwordHash, phone, defaultAddress, role)
         VALUES (?, ?, ?, ?, ?, 'CUSTOMER')`,
      )
      .run(
        dto.name.trim(),
        normalizedEmail,
        passwordHash,
        (dto.phone || '').trim(),
        (dto.defaultAddress || '').trim(),
      );

    const created = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as UserRow;

    const user = this.toSafeUser(created);
    return {
      accessToken: this.signToken(user),
      user,
    };
  }

  login(dto: LoginDto): { accessToken: string; user: SafeUser } {
    const db = this.dbService.getConnection();
    const normalizedEmail = dto.email.trim().toLowerCase();

    const row = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(normalizedEmail) as unknown as UserRow | undefined;

    if (!row || !bcrypt.compareSync(dto.password, row.passwordHash)) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }

    const user = this.toSafeUser(row);
    return {
      accessToken: this.signToken(user),
      user,
    };
  }

  getProfile(userId: number): SafeUser {
    const db = this.dbService.getConnection();
    const row = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as UserRow | undefined;

    if (!row) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return this.toSafeUser(row);
  }

  updateProfile(userId: number, dto: UpdateProfileDto): SafeUser {
    const db = this.dbService.getConnection();
    const current = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as UserRow | undefined;

    if (!current) {
      throw new NotFoundException('Usuario no encontrado');
    }

    db.prepare(
      `UPDATE users
       SET name = ?, phone = ?, defaultAddress = ?
       WHERE id = ?`,
    ).run(
      dto.name !== undefined ? dto.name.trim() : current.name,
      dto.phone !== undefined ? dto.phone.trim() : current.phone,
      dto.defaultAddress !== undefined
        ? dto.defaultAddress.trim()
        : current.defaultAddress,
      userId,
    );

    const updated = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as UserRow;

    return this.toSafeUser(updated);
  }
}
