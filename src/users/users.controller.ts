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
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { UsersService } from './users.service.js';

@Controller('/api/users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Post('register')
  async register(@Body() dto: UserRegisterDto) {
    return this.usersService.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: UserLoginDto) {
    return this.usersService.login(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  profile(@CurrentUser() user: unknown) {
    return user;
  }

  /** Sets the BMKG region code the recommendation pipeline depends on. */
  @UseGuards(JwtAuthGuard)
  @Patch('profile')
  updateProfile(
    @CurrentUser() user: { id: number },
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(user.id, dto);
  }
}
