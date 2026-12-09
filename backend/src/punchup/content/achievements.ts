import type { AchievementContent } from './types';

/**
 * Conquistas do PunchUp. Nomes próprios do app; boxeadores só aparecem como
 * texto de homenagem (sem imagem, sem semelhança). Sequência em semanas,
 * como no Loadup (sem contador de dias seguidos).
 */
export const ACHIEVEMENTS: AchievementContent[] = [
  // Sequência: semanas seguidas com pelo menos 1 sessão do PunchUp ou boxe na academia.
  {
    id: 'streak-2',
    category: 'streak',
    name: 'Constância',
    goal: '2 semanas seguidas com boxe',
    rule: { type: 'weekStreak', weeks: 2 },
  },
  {
    id: 'streak-4',
    category: 'streak',
    name: 'Um mês no ringue',
    goal: '4 semanas seguidas com boxe',
    rule: { type: 'weekStreak', weeks: 4 },
  },
  {
    id: 'streak-8',
    category: 'streak',
    name: 'Galo de ouro',
    goal: '8 semanas seguidas com boxe',
    rule: { type: 'weekStreak', weeks: 8 },
    homage: 'Homenagem a Éder Jofre, o "Galinho de Ouro", campeão mundial.',
  },
  {
    id: 'streak-12',
    category: 'streak',
    name: 'Temporada inteira',
    goal: '12 semanas seguidas com boxe',
    rule: { type: 'weekStreak', weeks: 12 },
  },

  // Rounds: rounds de shadow concluídos no PunchUp.
  {
    id: 'rounds-10',
    category: 'rounds',
    name: 'Primeiros rounds',
    goal: '10 rounds de shadow',
    rule: { type: 'shadowRounds', total: 10 },
  },
  {
    id: 'rounds-50',
    category: 'rounds',
    name: 'Cinquenta',
    goal: '50 rounds de shadow',
    rule: { type: 'shadowRounds', total: 50 },
  },
  {
    id: 'rounds-100',
    category: 'rounds',
    name: 'Mão pesada',
    goal: '100 rounds de shadow',
    rule: { type: 'shadowRounds', total: 100 },
    homage: 'Homenagem a Adilson "Maguila" Rodrigues.',
  },
  {
    id: 'rounds-250',
    category: 'rounds',
    name: 'Quilometragem',
    goal: '250 rounds de shadow',
    rule: { type: 'shadowRounds', total: 250 },
  },
  {
    id: 'rounds-500',
    category: 'rounds',
    name: 'Mão de pedra',
    goal: '500 rounds de shadow',
    rule: { type: 'shadowRounds', total: 500 },
    homage: 'Homenagem a Acelino "Popó" Freitas.',
  },
  {
    id: 'sessions-1',
    category: 'rounds',
    name: 'Primeiro sino',
    goal: 'Concluir a primeira sessão',
    rule: { type: 'sessions', total: 1 },
  },
  {
    id: 'full-5',
    category: 'rounds',
    name: 'Sem pular nada',
    goal: '5 sessões completas seguidas',
    rule: { type: 'fullSessionsInRow', total: 5 },
  },
  {
    id: 'short-5',
    category: 'rounds',
    name: 'Dia corrido',
    goal: '5 sessões na versão curta',
    rule: { type: 'shortSessions', total: 5 },
  },

  // Níveis.
  {
    id: 'test-1',
    category: 'levels',
    name: 'Aprovado',
    goal: 'Passar na primeira prova',
    rule: { type: 'testPassed', total: 1 },
  },
  {
    id: 'level-beginner',
    category: 'levels',
    name: 'Fim do Iniciante',
    goal: 'Concluir o nível Iniciante',
    rule: { type: 'levelCompleted', level: 'beginner' },
  },
  {
    id: 'level-intermediate',
    category: 'levels',
    name: 'Fim do Intermediário',
    goal: 'Concluir o nível Intermediário',
    rule: { type: 'levelCompleted', level: 'intermediate' },
  },
  {
    id: 'level-advanced',
    category: 'levels',
    name: 'Ouro olímpico',
    goal: 'Concluir o nível Avançado',
    rule: { type: 'levelCompleted', level: 'advanced' },
    homage: 'Homenagem a Robson Conceição, ouro olímpico em 2016.',
  },

  // Academia: boxe na academia registrado.
  {
    id: 'gym-1',
    category: 'gym',
    name: 'Na academia',
    goal: 'Registrar o primeiro boxe na academia',
    rule: { type: 'gymLogs', total: 1 },
  },
  {
    id: 'gym-10',
    category: 'gym',
    name: 'Frequentador',
    goal: '10 boxes na academia',
    rule: { type: 'gymLogs', total: 10 },
  },
  {
    id: 'gym-25',
    category: 'gym',
    name: 'Rato de academia',
    goal: '25 boxes na academia',
    rule: { type: 'gymLogs', total: 25 },
    homage: 'Homenagem a Beatriz Ferreira, campeã mundial amadora.',
  },
  {
    id: 'gym-50',
    category: 'gym',
    name: 'Casa cheia',
    goal: '50 boxes na academia',
    rule: { type: 'gymLogs', total: 50 },
  },
  {
    id: 'gym-month',
    category: 'gym',
    name: 'Mês intenso',
    goal: '600 min de boxe na academia num mês',
    rule: { type: 'gymMinutesMonth', minutes: 600 },
  },
];
