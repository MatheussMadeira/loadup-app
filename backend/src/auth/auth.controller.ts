import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { RateLimit, RateLimitGuard } from '../common/rate-limit/rate-limit.guard';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const MINUTE = 60_000;

@Controller('auth')
@UseGuards(RateLimitGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @RateLimit({ name: 'register:ip', limit: 10, windowMs: MINUTE, by: 'ip' })
  async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(
      registerDto.name,
      registerDto.email.toLowerCase(),
      registerDto.password,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  @RateLimit(
    { name: 'login:ip', limit: 10, windowMs: MINUTE, by: 'ip' },
    // Protege a conta mesmo se o ataque trocar de IP.
    { name: 'login:email', limit: 5, windowMs: MINUTE, by: 'email' },
  )
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto.email.toLowerCase(), loginDto.password);
  }
}
