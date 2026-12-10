import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from './current-user.decorator.js';
import { UserLoginDto } from './dto/user_login.dto.js';
import { UserRegisterDto } from './dto/user_register.dto.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { UsersService } from './users.service.js';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UpdateUserDto } from './dto/user_update.dto.js';
import { UpdatePasswordDto } from './dto/update_password.dto.js';
import { Throttle } from '@nestjs/throttler';

@ApiTags('users')
@Controller('/api/users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Post('register')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a new user' })
  async register(@Body() dto: UserRegisterDto) {
    return this.usersService.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Login a user' })
  async login(@Body() dto: UserLoginDto) {
    return this.usersService.login(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  profile(@CurrentUser() user: unknown) {
    return user;
  }

  @UseGuards(JwtAuthGuard)
  @Patch('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update current user profile' })
  updateProfile(
    @CurrentUser() user: { id: number },
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.updateProfile(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('password')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change current user password' })
  @HttpCode(200)
  updatePassword(
    @CurrentUser() user: { id: number },
    @Body() dto: UpdatePasswordDto,
  ) {
    return this.usersService.updatePassword(user.id, dto);
  }
}
