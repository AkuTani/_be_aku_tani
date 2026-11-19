import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';
import { WeatherService } from '../weather/weather.service.js';
import { UsersService } from './users.service.js';

vi.mock('bcrypt', () => ({
  compare: vi.fn(),
  hash: vi.fn(),
}));

describe('UsersService', () => {
  let service: UsersService;
  const prisma = {
    user: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  };
  const jwtService = {
    signAsync: vi.fn(),
  };
  const configService = {
    get: vi.fn().mockReturnValue('7d'),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
        {
          provide: WeatherService,
          useValue: { resolveRegion: vi.fn() },
        },
      ],
    }).compile();

    service = module.get(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns a token for valid credentials', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 1,
      username: 'andi',
      email: 'andi@example.com',
      password: 'hashed',
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    jwtService.signAsync.mockResolvedValue('token');

    await expect(
      service.login({ email: 'andi@example.com', password: 'secret12' }),
    ).resolves.toMatchObject({
      access_token: 'token',
      token_type: 'Bearer',
      user: { id: 1, email: 'andi@example.com', username: 'andi' },
    });
  });

  it('returns a token when logging in with username', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 1,
      username: 'andi',
      email: 'andi@example.com',
      password: 'hashed',
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    jwtService.signAsync.mockResolvedValue('token');

    await expect(
      service.login({ username: 'andi', password: 'secret12' }),
    ).resolves.toMatchObject({
      access_token: 'token',
      user: { username: 'andi' },
    });
  });

  it('rejects invalid credentials', async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      service.login({ email: 'andi@example.com', password: 'wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
