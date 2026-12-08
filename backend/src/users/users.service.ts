import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { ThemePreference, User, UserDocument } from './schemas/user.schema';
import { escapeRegex } from '../common/utils/regex.util';

/** Campos de User que podem sair numa resposta da API. */
export const PUBLIC_USER_FIELDS = '_id name isPublic createdAt';
/** O próprio perfil: os públicos mais email e preferências. */
export const OWN_USER_FIELDS = `${PUBLIC_USER_FIELDS} email themePreference`;

export { escapeRegex };

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) {}

  async create(name: string, email: string, password: string) {
    const existing = await this.userModel.findOne({ email }).exec();
    if (existing) throw new ConflictException('Email already registered');
    const passwordHash = await bcrypt.hash(password, 12);
    const user = new this.userModel({ name, email, passwordHash });
    return user.save();
  }

  /** Único ponto que lê o passwordHash (select: false no schema). Uso exclusivo do login. */
  async findByEmailWithPassword(email: string) {
    return this.userModel.findOne({ email }).select('+passwordHash').exec();
  }

  async findById(id: string) {
    const user = await this.userModel.findById(id).exec();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async searchByName(name: string, excludeUserId: string) {
    return this.userModel
      .find({
        // Texto do usuário escapado: busca literal, sem injeção de regex/ReDoS.
        name: { $regex: escapeRegex(name), $options: 'i' },
        _id: { $ne: excludeUserId },
      })
      .select('_id name isPublic')
      .limit(20)
      .exec();
  }

  async getOwnProfile(userId: string) {
    const user = await this.userModel.findById(userId).select(OWN_USER_FIELDS).exec();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(
    userId: string,
    data: { name?: string; isPublic?: boolean; themePreference?: ThemePreference },
  ) {
    // Monta o $set campo a campo: mesmo que um campo extra passe pelo DTO no
    // futuro, ele não chega ao banco.
    const update: { name?: string; isPublic?: boolean; themePreference?: ThemePreference } = {};
    if (data.name !== undefined) update.name = data.name;
    if (data.isPublic !== undefined) update.isPublic = data.isPublic;
    if (data.themePreference !== undefined) update.themePreference = data.themePreference;

    const user = await this.userModel
      .findByIdAndUpdate(userId, { $set: update }, { new: true, runValidators: true })
      .select(OWN_USER_FIELDS)
      .exec();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async getPublicProfile(userId: string) {
    const user = await this.userModel.findById(userId).select(PUBLIC_USER_FIELDS).exec();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }
}
