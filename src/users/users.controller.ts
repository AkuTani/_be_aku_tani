import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from './current-user.decorator.js';
import { UserLoginDto } from './dto/user_login.dto.js';
import { UserRegisterDto } from './dto/user_register.dto.js';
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
}
