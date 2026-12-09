import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import type { SignOptions } from 'jsonwebtoken';
import { PrismaService } from '../prisma/prisma.service.js';
import { UserLoginDto } from './dto/user_login.dto.js';
import { UserRegisterDto } from './dto/user_register.dto.js';
import type { JwtPayload } from './jwt-payload.js';
import { UpdateUserDto } from './dto/user_update.dto.js';
import { Prisma } from '../generated/prisma/client.js';
import { UpdatePasswordDto } from './dto/update_password.dto.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    console.info('Create Users Service');
  }

  async register(dto: UserRegisterDto) {
    const _bycrypt_salt = 12;
    const _exist = await this.prisma.user.findFirst({
      where: {
        email: dto.email,
      },
    });

    if (_exist) {
      throw new ConflictException('User already exists');
    }

    const _hashed_password = await bcrypt.hash(dto.password, _bycrypt_salt);

    const _user = await this.prisma.user.create({
      data: {
        username: dto.username,
        email: dto.email,
        password: _hashed_password,
        province_id: dto.province_id,
        regency_id: dto.regency_id,
        district_id: dto.district_id,
        village_id: dto.village_id,
        adm4: dto.adm4,
        address: dto.address,
      },
    });

    const { password: _password, ..._safeuser } = _user;
    return {
      _safeuser,
      message: 'User registered successfully!',
    };
  }

  async login(dto: UserLoginDto) {
    const user = await this.findByUsernameOrEmail(dto.email ?? dto.username);
    const passwordMatches =
      user !== null && (await bcrypt.compare(dto.password, user.password));

    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Invalid username/email or password');
    }

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      username: user.username,
      province_id: user.province_id,
      regency_id: user.regency_id,
      district_id: user.district_id,
      village_id: user.village_id,
      adm4: user.adm4,
      address: user.address ?? '',
    };
    const expiresIn = this.configService.get<string>(
      'JWT_EXPIRES_IN',
      '7d',
    ) as SignOptions['expiresIn'];
    const access_token = await this.jwtService.signAsync(payload, {
      expiresIn,
    });

    const { password: _password, ...safeUser } = user;
    return {
      access_token,
      token_type: 'Bearer',
      expires_in: expiresIn,
      user: safeUser,
      message: 'Login successful!',
    };
  }

  private findByUsernameOrEmail(identifier?: string) {
    if (!identifier) {
      return null;
    }

    return this.prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
    });
  }

  async updateProfile(userId: number, dto: UpdateUserDto) {
    const data: Prisma.UserUpdateInput = {};

    if (dto.username !== undefined) data.username = dto.username;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.province_id !== undefined) data.province_id = dto.province_id;
    if (dto.regency_id !== undefined) data.regency_id = dto.regency_id;
    if (dto.district_id !== undefined) data.district_id = dto.district_id;
    if (dto.village_id !== undefined) data.village_id = dto.village_id;
    if (dto.adm4 !== undefined) data.adm4 = dto.adm4;
    if (dto.address !== undefined) data.address = dto.address;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Tidak ada data yang diubah');
    }

    const locationFields = [
      dto.province_id,
      dto.regency_id,
      dto.district_id,
      dto.village_id,
      dto.adm4,
    ].filter((value) => value !== undefined);

    if (locationFields.length > 0 && locationFields.length < 5) {
      throw new BadRequestException(
        'Kirim province_id, regency_id, district_id, village_id, dan adm4 sekaligus',
      );
    }

    const conflicts: Prisma.UserWhereInput[] = [];
    if (dto.username !== undefined) conflicts.push({ username: dto.username });
    if (dto.email !== undefined) conflicts.push({ email: dto.email });

    if (conflicts.length > 0) {
      const existing = await this.prisma.user.findFirst({
        where: {
          AND: [{ id: { not: userId } }, { OR: conflicts }],
        },
      });

      if (existing) {
        throw new ConflictException('Username atau email sudah dipakai');
      }
    }

    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data,
      });

      const { password: _password, ...safeUser } = user;
      return {
        user: safeUser,
        message: 'Profile berhasil diupdate!',
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Username atau email sudah dipakai');
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Pengguna tidak ditemukan');
      }
      throw error;
    }
  }

  async updatePassword(userId: number, dto: UpdatePasswordDto) {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan');
    }

    const matches = await bcrypt.compare(dto.current_password, user.password);
    if (!matches) {
      throw new UnauthorizedException('Password saat ini salah');
    }

    const password = await bcrypt.hash(dto.new_password, 12);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password },
    });

    return { message: 'Password berhasil diupdate!' };
  }

  findById(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }
}
