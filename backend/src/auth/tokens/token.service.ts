import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { Model, Types } from 'mongoose';
import { RefreshToken, RefreshTokenDocument } from './refresh-token.schema';

/**
 * ÚNICO lugar onde tokens são emitidos, validados, rotacionados e revogados.
 *
 * - Access token: JWT HS256 curto (JWT_EXPIRES_IN, padrão 1h), validado pelo
 *   JwtStrategy em cada requisição.
 * - Refresh token: valor opaco aleatório (48 bytes, base64url), guardado só
 *   como SHA-256 na coleção refreshtokens, válido por REFRESH_TOKEN_TTL_DAYS
 *   (padrão 60). Cada uso em /auth/refresh troca o par (rotação).
 *
 * Fase 3 (OAuth do conector MCP): o endpoint /token do OAuth deve chamar
 * issueTokens/rotate daqui, passando `client: 'mcp:<client_id>'`, em vez de
 * reimplementar emissão de token.
 */
export interface TokenPair {
  token: string;
  refreshToken: string;
  /** Segundos de vida do access token. */
  expiresIn: number;
}

export interface TokenSubject {
  id: string;
  email: string;
  name: string;
}

/**
 * Se o mesmo refresh token chegar de novo até X ms depois de ser trocado, não
 * é tratado como vazamento:
 * - se o token emitido na troca nunca foi usado, a resposta se perdeu (caso
 *   típico: cold start do Render, o cliente desiste antes de o servidor
 *   responder). Sai um par novo da mesma família e o token órfão é revogado;
 * - se ele já foi usado, foi outra aba: 409, e o cliente relê o par que ela
 *   gravou no localStorage.
 * Fora da janela, o reuso revoga a família.
 */
const ROTATION_GRACE_MS = 30_000;
const DEFAULT_REFRESH_TTL_DAYS = 60;

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    @InjectModel(RefreshToken.name)
    private readonly refreshTokenModel: Model<RefreshTokenDocument>,
  ) {}

  /** Login/cadastro: abre uma família nova de refresh tokens. */
  async issueTokens(subject: TokenSubject, client = 'app'): Promise<TokenPair> {
    return (await this.issue(subject, randomUUID(), client)).pair;
  }

  /**
   * Troca um refresh token válido por um par novo.
   * 401: inexistente, vencido, revogado ou reuso fora da tolerância.
   * Reapresentado até ROTATION_GRACE_MS depois da troca: par novo se o token
   * da troca nunca foi usado (resposta perdida); 409 se já foi (outra aba).
   */
  async rotate(
    refreshToken: string,
    loadSubject: (userId: string) => Promise<TokenSubject | null>,
    /** Só aceita tokens deste cliente (o OAuth do MCP passa 'mcp:<clientId>'; o app, 'app'). */
    expectedClient = 'app',
  ): Promise<TokenPair> {
    const now = new Date();
    const tokenHash = this.hash(refreshToken);

    // Marca como rotacionado de forma atômica: das chamadas simultâneas com o
    // mesmo token, só uma passa daqui.
    const current = await this.refreshTokenModel
      .findOneAndUpdate(
        { tokenHash, client: expectedClient, rotatedAt: null, revokedAt: null, expiresAt: { $gt: now } },
        { $set: { rotatedAt: now } },
        { new: true },
      )
      .exec();

    const source = current ?? (await this.withinGrace(tokenHash, now, expectedClient));
    if (!source) throw new UnauthorizedException('Sessão expirada. Entre de novo.');

    const subject = await loadSubject(source.userId.toString());
    if (!subject) {
      await this.revokeFamily(source.familyId, now);
      throw new UnauthorizedException('Sessão expirada. Entre de novo.');
    }
    const { pair, id } = await this.issue(subject, source.familyId, source.client);
    await this.refreshTokenModel.updateOne({ _id: source._id }, { $set: { replacedById: id } }).exec();
    return pair;
  }

  /** Logout: revoga a família do token. Token desconhecido (ou de outro cliente) é ignorado. */
  async revoke(refreshToken: string, client?: string): Promise<void> {
    const doc = await this.refreshTokenModel
      .findOne({ tokenHash: this.hash(refreshToken), ...(client && { client }) })
      .exec();
    if (doc) await this.revokeFamily(doc.familyId, new Date());
  }

  private async issue(
    subject: TokenSubject,
    familyId: string,
    client: string,
  ): Promise<{ pair: TokenPair; id: Types.ObjectId }> {
    // Token do conector MCP leva o cliente: a API REST recusa (JwtStrategy) e o /mcp só aceita esses.
    const token = this.jwtService.sign({
      sub: subject.id,
      email: subject.email,
      name: subject.name,
      ...(client !== 'app' && { client }),
    });
    const { exp, iat } = this.jwtService.decode(token) as { exp: number; iat: number };

    const refreshToken = randomBytes(48).toString('base64url');
    const ttlDays = Number(this.config.get('REFRESH_TOKEN_TTL_DAYS')) || DEFAULT_REFRESH_TTL_DAYS;
    const doc = await this.refreshTokenModel.create({
      userId: new Types.ObjectId(subject.id),
      tokenHash: this.hash(refreshToken),
      familyId,
      client,
      expiresAt: new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000),
    });

    return { pair: { token, refreshToken, expiresIn: exp - iat }, id: doc._id as Types.ObjectId };
  }

  /**
   * Token que não pôde ser trocado.
   * - Trocado há menos de ROTATION_GRACE_MS e o token da troca nunca foi
   *   usado: devolve o documento para emitir um par novo (e revoga o órfão).
   *   Só uma retentativa por token: a segunda na janela recebe 409, mesmo
   *   que chegue depois de a primeira terminar.
   * - Trocado há menos de ROTATION_GRACE_MS e o token da troca já foi usado
   *   (ou a troca ainda está em andamento): 409.
   * - Trocado há mais tempo: vazamento, revoga a família.
   */
  private async withinGrace(tokenHash: string, now: Date, client: string): Promise<RefreshTokenDocument | null> {
    // Token de outro cliente nem conta como reuso: só não serve aqui.
    const existing = await this.refreshTokenModel.findOne({ tokenHash, client }).exec();
    if (!existing || existing.revokedAt || existing.expiresAt <= now) return null;
    if (!existing.rotatedAt || now.getTime() - existing.rotatedAt.getTime() > ROTATION_GRACE_MS) {
      await this.revokeFamily(existing.familyId, now);
      return null;
    }

    // Atômico: das retentativas, só uma reserva a vez. Sem isso, uma segunda
    // que chegasse logo depois de a primeira gravar o token novo revogaria
    // esse token (já entregue) e também receberia um par.
    const claimed = await this.refreshTokenModel
      .findOneAndUpdate({ _id: existing._id, graceRetriedAt: null }, { $set: { graceRetriedAt: now } })
      .exec();
    if (!claimed) {
      throw new ConflictException('Sessão já renovada por outra requisição.');
    }

    // E se o órfão estiver sendo usado agora, só um dos lados vence.
    const orphan = existing.replacedById
      ? await this.refreshTokenModel
          .findOneAndUpdate(
            { _id: existing.replacedById, rotatedAt: null, revokedAt: null },
            { $set: { revokedAt: now, expiresAt: now } },
          )
          .exec()
      : null;
    if (!orphan) {
      throw new ConflictException('Sessão já renovada por outra requisição.');
    }
    return existing;
  }

  /**
   * Revoga a família e antecipa o expiresAt para agora: o índice TTL apaga os
   * documentos na próxima passada do Mongo (~60 s). Token apagado e token
   * revogado dão o mesmo resultado em rotate() (401), então não há motivo
   * para guardar. Já os rotacionados e ainda válidos ficam até vencer: são
   * eles que permitem detectar o reuso de um token vazado.
   */
  private async revokeFamily(familyId: string, now: Date) {
    await this.refreshTokenModel
      .updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: now, expiresAt: now } })
      .exec();
  }

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
