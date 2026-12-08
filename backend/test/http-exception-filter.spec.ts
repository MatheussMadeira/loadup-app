import { BadRequestException, Logger } from '@nestjs/common';
import { Error as MongooseError } from 'mongoose';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

/** I3: entrada inválida que escapa dos DTOs não pode virar 500. */
describe('HttpExceptionFilter: erros do Mongoose', () => {
  function run(exception: unknown) {
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const host = { switchToHttp: () => ({ getResponse: () => ({ status }) }) };
    new HttpExceptionFilter().catch(exception, host as never);
    return { status: (status.mock.calls[0] as unknown[])[0], body: json.mock.calls[0][0] };
  }

  it('CastError vira 400', () => {
    const err = new MongooseError.CastError('ObjectId', 'abc', '_id');
    expect(run(err).status).toBe(400);
  });

  it('BSONError vira 400', () => {
    const err = Object.assign(new Error('input must be a 24 character hex string'), { name: 'BSONError' });
    expect(run(err).status).toBe(400);
  });

  it('ValidationError vira 400 com o detalhe do campo', () => {
    const err = new MongooseError.ValidationError();
    err.addError('weight', new MongooseError.ValidatorError({ message: 'weight acima do máximo', path: 'weight' }));
    const { status, body } = run(err);
    expect(status).toBe(400);
    expect(body.message).toContain('weight acima do máximo');
  });

  it('erro desconhecido continua 500', () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    expect(run(new Error('boom')).status).toBe(500);
    log.mockRestore();
  });
});

/** M1: erros de validação chegam legíveis ao front. */
describe('HttpExceptionFilter: lista de erros de validação', () => {
  function run(exception: unknown) {
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const host = { switchToHttp: () => ({ getResponse: () => ({ status }) }) };
    new HttpExceptionFilter().catch(exception, host as never);
    return { status: (status.mock.calls[0] as unknown[])[0], body: json.mock.calls[0][0] };
  }

  it('message é o primeiro erro e errors traz todos', () => {
    const err = new BadRequestException(['weight must not be greater than 500', 'repsCompleted must be an integer number']);
    const { status, body } = run(err);
    expect(status).toBe(400);
    expect(body.message).toBe('weight must not be greater than 500');
    expect(body.errors).toEqual(['weight must not be greater than 500', 'repsCompleted must be an integer number']);
  });

  it('mensagem simples continua igual e sem errors', () => {
    const { body } = run(new BadRequestException('data inválida'));
    expect(body.message).toBe('data inválida');
    expect(body).not.toHaveProperty('errors');
  });
});
