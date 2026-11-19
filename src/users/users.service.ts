import {
  ConflictException,
  Injectable,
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

  findById(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }
}
