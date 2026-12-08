import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';

/** 24 caracteres hex. Mais estrito que Types.ObjectId.isValid, que aceita qualquer string de 12 bytes. */
export function isValidObjectIdString(id: unknown): id is string {
  return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
}

/**
 * Converte para ObjectId. Id malformado vira 400 (antes: BSONError e 500),
 * inclusive quando ele vem no corpo, como `sourceUserId`.
 */
export function toObjectId(id: string): Types.ObjectId {
  if (!isValidObjectIdString(id)) throw new BadRequestException('ID inválido');
  return new Types.ObjectId(id);
}
