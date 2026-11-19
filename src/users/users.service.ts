import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import type { SignOptions } from 'jsonwebtoken';
import { PrismaService } from '../prisma/prisma.service.js';
import { WeatherService } from '../weather/weather.service.js';
import { UserLoginDto } from './dto/user_login.dto.js';
import { UserRegisterDto } from './dto/user_register.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import type { JwtPayload } from './jwt-payload.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly weatherService: WeatherService,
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

  /**
   * Stores the farmer's location. The adm4 is validated against BMKG itself —
   * the forecast payload carries desa/kecamatan/kotkab/provinsi — which avoids
   * shipping and maintaining a copy of the Kemendagri region dataset.
   */
  async updateProfile(userId: number, dto: UpdateProfileDto) {
    const region = await this.weatherService.resolveRegion(dto.adm4);

    if (!region) {
      throw new BadRequestException(
        `Kode wilayah BMKG "${dto.adm4}" tidak dikenali.`,
      );
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        adm4: dto.adm4,
        region_desa: region.desa ?? null,
        region_kecamatan: region.kecamatan ?? null,
        region_kotkab: region.kotkab ?? null,
        region_provinsi: region.provinsi ?? null,
        ...(dto.soilPh !== undefined ? { soil_ph: dto.soilPh } : {}),
        ...(dto.soilType !== undefined ? { soil_type: dto.soilType } : {}),
      },
    });

    const { password: _password, ...safeUser } = updated;
    return {
      user: safeUser,
      message: 'Profil dan lokasi berhasil diperbarui.',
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

  findById(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }
}
