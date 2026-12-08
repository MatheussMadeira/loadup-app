import { BadRequestException } from '@nestjs/common';
import {
  addSaoPauloDays,
  convertToSaoPauloISOString,
  getDayOfWeek,
  parseSaoPauloDay,
  saoPauloDayKey,
  saoPauloMonthDays,
} from '../src/common/utils/timezone.util';

/**
 * Os helpers de dia de SP não podem depender do fuso do processo. Roda o
 * mesmo conjunto em UTC (Render), em SP, a oeste de SP e bem a leste.
 */
describe.each(['UTC', 'America/Sao_Paulo', 'America/Manaus', 'Asia/Tokyo'])(
  'datas de SP com o processo em %s',
  (tz) => {
    const original = process.env.TZ;
    beforeAll(() => {
      process.env.TZ = tz;
    });
    afterAll(() => {
      process.env.TZ = original;
    });

    it('YYYY-MM-DD vira a meia-noite de SP daquele dia, não a véspera', () => {
      const day = parseSaoPauloDay('2026-12-01');
      expect(day.toISOString()).toBe('2026-12-01T03:00:00.000Z');
      expect(saoPauloDayKey(day)).toBe('2026-12-01');
      expect(getDayOfWeek(day)).toBe('tuesday');
    });

    it('data-hora ISO vira o dia de SP que contém o instante', () => {
      // 01:30 UTC do dia 2 ainda é 22:30 do dia 1 em SP
      expect(parseSaoPauloDay('2026-12-02T01:30:00Z').toISOString()).toBe(
        '2026-12-01T03:00:00.000Z',
      );
      expect(parseSaoPauloDay('2026-12-01T23:59:00-03:00').toISOString()).toBe(
        '2026-12-01T03:00:00.000Z',
      );
    });

    it.each([['ontem'], ['2026-02-30'], ['2026-13-01'], ['01/12/2026'], ['2026-12-1'], ['']])(
      'rejeita %p com 400',
      (value) => {
        expect(() => parseSaoPauloDay(value, 'dateFrom')).toThrow(BadRequestException);
        expect(() => parseSaoPauloDay(value, 'dateFrom')).toThrow('dateFrom inválida');
      },
    );

    it('rejeita valor que não é texto (query repetida vira array)', () => {
      expect(() => parseSaoPauloDay(['2026-12-01'] as unknown as string)).toThrow(
        BadRequestException,
      );
    });

    it('mês de SP tem os dias certos, começando no dia 1', () => {
      const dec = saoPauloMonthDays(2026, 12);
      expect(dec).toHaveLength(31);
      expect(saoPauloDayKey(dec[0])).toBe('2026-12-01');
      expect(saoPauloDayKey(dec[30])).toBe('2026-12-31');
      expect(getDayOfWeek(dec[0])).toBe('tuesday');
      expect(saoPauloMonthDays(2028, 2)).toHaveLength(29);
      expect(saoPauloMonthDays(2026, 2)).toHaveLength(28);
    });

    it.each([
      [2026, 0],
      [2026, 13],
      [Number.NaN, 5],
      [1999, 1],
    ])('mês inválido (%p, %p) é 400', (year, month) => {
      expect(() => saoPauloMonthDays(year, month)).toThrow(BadRequestException);
    });

    it('soma dias atravessando mês e ano', () => {
      const dec31 = parseSaoPauloDay('2026-12-31');
      expect(saoPauloDayKey(addSaoPauloDays(dec31, 1))).toBe('2027-01-01');
      expect(saoPauloDayKey(addSaoPauloDays(parseSaoPauloDay('2026-03-01'), -1))).toBe(
        '2026-02-28',
      );
    });

    it('a saída leva o deslocamento de SP, não o do processo', () => {
      const day = parseSaoPauloDay('2026-12-01');
      expect(convertToSaoPauloISOString(day)).toBe('2026-12-01T00:00:00-03:00');
      // o texto devolvido é o mesmo instante gravado
      expect(new Date(convertToSaoPauloISOString(day)).getTime()).toBe(day.getTime());
    });

    it('datas antigas com horário de verão saem com -02:00', () => {
      const day = parseSaoPauloDay('2018-12-01');
      expect(day.toISOString()).toBe('2018-12-01T02:00:00.000Z');
      expect(convertToSaoPauloISOString(day)).toBe('2018-12-01T00:00:00-02:00');
    });
  },
);
