import { Transform } from 'class-transformer';

/**
 * Lê o valor como veio no JSON. Com enableImplicitConversion ligado, o
 * class-transformer converteria "sim" em true e 123 em "123" antes da
 * validação, e o tipo errado passaria.
 */
export const RawValue = () => Transform(({ obj, key }) => obj[key]);
