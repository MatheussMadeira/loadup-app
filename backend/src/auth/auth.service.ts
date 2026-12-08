import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { TokenService, TokenSubject } from './tokens/token.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly tokenService: TokenService,
  ) {}

  async register(name: string, email: string, password: string) {
    const user = await this.usersService.create(name, email, password);
    return this.createAuthResponse(user._id.toString(), user.name, user.email, user.createdAt);
  }

  async login(email: string, password: string) {
    const user = await this.usersService.findByEmailWithPassword(email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.createAuthResponse(user._id.toString(), user.name, user.email, user.createdAt);
  }

  /** Troca o refresh token por um par novo (ver TokenService.rotate). */
  async refresh(refreshToken: string) {
    return this.tokenService.rotate(refreshToken, async (userId): Promise<TokenSubject | null> => {
      try {
        const user = await this.usersService.findById(userId);
        return { id: user._id.toString(), email: user.email, name: user.name };
      } catch {
        return null; // usuário apagado: a família de tokens é revogada
      }
    });
  }

  async logout(refreshToken: string) {
    await this.tokenService.revoke(refreshToken, 'app');
  }

  private async createAuthResponse(id: string, name: string, email: string, createdAt: Date) {
    const tokens = await this.tokenService.issueTokens({ id, email, name });
    return { id, name, email, createdAt, ...tokens };
  }
}
