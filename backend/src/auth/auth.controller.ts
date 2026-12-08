import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { RateLimit, RateLimitGuard } from '../common/rate-limit/rate-limit.guard';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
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

  /** Troca o refresh token por um par novo. 401: entrar de novo. Reenvio em até 30 s (retry, outra aba): par novo da mesma família. */
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  @RateLimit({ name: 'refresh:ip', limit: 60, windowMs: MINUTE, by: 'ip' })
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  async logout(@Body() dto: RefreshTokenDto) {
    await this.authService.logout(dto.refreshToken);
  }
}
