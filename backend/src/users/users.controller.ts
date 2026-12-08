import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

const MAX_SEARCH_LENGTH = 50;

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @UseGuards(JwtAuthGuard)
  @Get('search')
  async search(@Query('name') name: unknown, @CurrentUser('id') userId: string) {
    // ?name=a&name=b chega como array: antes estourava em name.trim() (500).
    if (typeof name !== 'string') return [];
    const term = name.trim();
    if (term.length < 2) return [];
    if (term.length > MAX_SEARCH_LENGTH) {
      throw new BadRequestException(`Busca com no máximo ${MAX_SEARCH_LENGTH} caracteres`);
    }
    return this.usersService.searchByName(term, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async getMe(@CurrentUser('id') userId: string) {
    return this.usersService.getOwnProfile(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me')
  async updateProfile(@CurrentUser('id') userId: string, @Body() body: UpdateProfileDto) {
    return this.usersService.updateProfile(userId, body);
  }

  // M11: era público, sem login (dava para enumerar usuários por id).
  @UseGuards(JwtAuthGuard)
  @Get(':id/profile')
  async getProfile(@Param('id', ParseObjectIdPipe) userId: string) {
    return this.usersService.getPublicProfile(userId);
  }
}
