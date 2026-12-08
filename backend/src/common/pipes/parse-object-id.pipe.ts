import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { isValidObjectIdString } from '../utils/object-id.util';

/**
 * Valida parâmetros de rota que são ObjectId do Mongo. Sem isso, um id
 * malformado estoura BSONError/CastError e vira 500.
 */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<unknown, string> {
  transform(value: unknown, metadata: ArgumentMetadata): string {
    if (typeof value === 'string' && isValidObjectIdString(value)) return value;
    throw new BadRequestException(`${metadata.data ?? 'id'} inválido`);
  }
}
