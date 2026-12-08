import { registerDecorator, ValidationArguments, ValidationOptions } from 'class-validator';

/**
 * M10: a faixa de repetições não pode ser invertida. Aplicado em repsMax,
 * compara com o repsMin do mesmo objeto (só quando os dois são números; o
 * tipo de cada um é checado pelos próprios validadores).
 */
export function IsAtLeastRepsMin(options?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isAtLeastRepsMin',
      target: object.constructor,
      propertyName,
      options: { message: 'repsMax deve ser maior ou igual a repsMin', ...options },
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const min = (args.object as { repsMin?: unknown }).repsMin;
          if (typeof value !== 'number' || typeof min !== 'number') return true;
          return value >= min;
        },
      },
    });
  };
}
