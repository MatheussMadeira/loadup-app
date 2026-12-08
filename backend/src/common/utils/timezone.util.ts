import { BadRequestException } from '@nestjs/common';
import { startOfDay } from 'date-fns';
import { formatInTimeZone, utcToZonedTime, zonedTimeToUtc } from 'date-fns-tz';
import { SAO_PAULO_TIMEZONE } from '../../config/timezone.config';

/**
 * Instante no horário de SP com o deslocamento de SP ("...T00:00:00-03:00").
 * Antes usava formatISO sobre a data "zonada", que escreve o deslocamento do
 * processo: no Render (UTC) saía "...T00:00:00Z", um instante 3 h adiantado
 * que o front em SP lia como a véspera.
 */
export const convertToSaoPauloISOString = (value: Date | string): string => {
  const date = typeof value === 'string' ? new Date(value) : value;
  return formatInTimeZone(date, SAO_PAULO_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");
};

export const getSaoPauloStartOfDayUtc = (value?: Date | string): Date => {
  const date = value ? (typeof value === 'string' ? new Date(value) : value) : new Date();
  const zoned = utcToZonedTime(date, SAO_PAULO_TIMEZONE);
  const start = startOfDay(zoned);
  return zonedTimeToUtc(start, SAO_PAULO_TIMEZONE);
};

export const getDayOfWeek = (value?: Date | string): string => {
  const date = value ? (typeof value === 'string' ? new Date(value) : value) : new Date();
  const zoned = utcToZonedTime(date, SAO_PAULO_TIMEZONE);
  return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][
    zoned.getDay()
  ];
};

export const normalizeDateString = (value: Date | string): string =>
  convertToSaoPauloISOString(value);

/*
 * Datas de calendário em America/Sao_Paulo, sem depender do fuso do processo
 * (o Render roda em UTC; antes, `new Date('2026-12-07')` e
 * `new Date(ano, mês, 1)` caíam na véspera em SP). I15/I16.
 *
 * Convenção: um "dia de SP" é representado pelo instante UTC da meia-noite
 * daquele dia em SP (o mesmo que getSaoPauloStartOfDayUtc devolve e que fica
 * gravado em TrainingSession.date).
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** 'YYYY-MM-DD' do dia em SP que contém o instante. */
export function saoPauloDayKey(value: Date): string {
  return formatInTimeZone(value, SAO_PAULO_TIMEZONE, 'yyyy-MM-dd');
}

/**
 * Converte o que o cliente manda para o dia de SP:
 * - 'YYYY-MM-DD': aquele dia do calendário em SP (nunca a véspera);
 * - data-hora ISO: o dia de SP que contém aquele instante.
 * Qualquer outra coisa, ou data inexistente (2026-02-30), é 400.
 */
export function parseSaoPauloDay(value: string, field = 'data'): Date {
  if (typeof value !== 'string' || value.length > 40) {
    throw new BadRequestException(`${field} inválida`);
  }
  if (DATE_ONLY.test(value)) {
    const start = zonedTimeToUtc(`${value}T00:00:00`, SAO_PAULO_TIMEZONE);
    if (Number.isNaN(start.getTime()) || saoPauloDayKey(start) !== value) {
      throw new BadRequestException(`${field} inválida`);
    }
    return start;
  }
  const instant = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || Number.isNaN(instant.getTime())) {
    throw new BadRequestException(`${field} inválida`);
  }
  return getSaoPauloStartOfDayUtc(instant);
}

/** Todos os dias de um mês do calendário de SP, como início do dia (UTC). */
export function saoPauloMonthDays(year: number, month: number): Date[] {
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new BadRequestException('Mês inválido');
  }
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return Array.from({ length: daysInMonth }, (_, i) =>
    parseSaoPauloDay(`${year}-${pad(month)}-${pad(i + 1)}`),
  );
}

/** Soma dias de calendário a um início de dia de SP. */
export function addSaoPauloDays(day: Date, amount: number): Date {
  const [y, m, d] = saoPauloDayKey(day).split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1, d + amount));
  return parseSaoPauloDay(target.toISOString().slice(0, 10));
}

/** "dd/MM/yyyy" do dia em SP (rótulos para o usuário, M12). */
export function formatSaoPauloDate(value: Date = new Date()): string {
  return formatInTimeZone(value, SAO_PAULO_TIMEZONE, 'dd/MM/yyyy');
}
