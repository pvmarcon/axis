export type AtmosphereKey =
  | 'night-clear'
  | 'night-rain'
  | 'afternoon-rain'
  | 'morning-sun'
  | 'morning-rain'
  | 'dusk-warm'
  | 'dusk-rain'
  | 'dawn-aurora'
  | 'dawn-rain';

export interface AtmosphereDef {
  key: AtmosphereKey;
  shortLabel: string;
  label: string;
  phrases: string[];
}

export const ATMOSPHERES: Record<AtmosphereKey, AtmosphereDef> = {
  'night-clear': {
    key: 'night-clear',
    shortLabel: 'Noite · Estrelas',
    label: 'Noite · Céu estrelado',
    phrases: [
      'A noite silencia o resto.',
      'Boa noite. Vamos aprofundar.',
      'O melhor foco nasce no escuro.',
      'Calma noturna para pensar claro.',
    ],
  },
  'night-rain': {
    key: 'night-rain',
    shortLabel: 'Noite · Chuva',
    label: 'Noite · Chuva',
    phrases: [
      'Noite de chuva, ritmo calmo.',
      'Chuva lá fora, clareza aqui.',
      'Boa noite. A chuva embala o foco.',
      'Noite chuvosa pede estudo sem pressa.',
    ],
  },
  'afternoon-rain': {
    key: 'afternoon-rain',
    shortLabel: 'Tarde · Chuva',
    label: 'Tarde · Chuva leve',
    phrases: [
      'Chuva lá fora, clareza aqui.',
      'Tarde de chuva pede leitura longa.',
      'Ritmo calmo para uma tarde cinza.',
      'O som da chuva favorece o foco.',
    ],
  },
  'morning-sun': {
    key: 'morning-sun',
    shortLabel: 'Manhã · Sol',
    label: 'Manhã · Céu aberto',
    phrases: [
      'Manhã clara, mente leve.',
      'Café pronto, eixo alinhado.',
      'Luz da manhã para ideias novas.',
      'Um bom começo rende o dia todo.',
    ],
  },
  'morning-rain': {
    key: 'morning-rain',
    shortLabel: 'Manhã · Chuva',
    label: 'Manhã · Chuva',
    phrases: [
      'Manhã chuvosa, café quente e foco.',
      'Chuva cedo deixa o ritmo calmo.',
      'Céu fechado, mente bem aberta.',
      'Bom dia. Chuva boa para aprofundar.',
    ],
  },
  'dusk-warm': {
    key: 'dusk-warm',
    shortLabel: 'Entardecer',
    label: 'Entardecer · Crepúsculo',
    phrases: [
      'Luz baixa para fechar o ciclo.',
      'O dia esfria, a memória fixa.',
      'Fim de tarde, foco sereno.',
      'Hora de consolidar o essencial.',
    ],
  },
  'dusk-rain': {
    key: 'dusk-rain',
    shortLabel: 'Entardecer · Chuva',
    label: 'Entardecer · Chuva',
    phrases: [
      'Chuva ao cair da tarde, mente serena.',
      'Fim de tarde chuvoso para revisar.',
      'O dia fecha com chuva e silêncio.',
      'Chuva no crepúsculo fixa o que importa.',
    ],
  },
  'dawn-aurora': {
    key: 'dawn-aurora',
    shortLabel: 'Madrugada',
    label: 'Madrugada · Silêncio',
    phrases: [
      'Mundo dormindo, mente desperta.',
      'Silêncio inteiro de madrugada.',
      'Poucos acordados, foco limpo.',
      'Na madrugada, tudo fica nítido.',
    ],
  },
  'dawn-rain': {
    key: 'dawn-rain',
    shortLabel: 'Madrugada · Chuva',
    label: 'Madrugada · Chuva',
    phrases: [
      'Chuva na madrugada, silêncio dobrado.',
      'Madrugada chuvosa, foco inteiro.',
      'Só a chuva lá fora e o estudo aqui.',
      'Na madrugada chuvosa, tudo desacelera.',
    ],
  },
};

export function isRainAtmosphere(key: AtmosphereKey): boolean {
  return (
    key === 'dawn-rain' ||
    key === 'morning-rain' ||
    key === 'afternoon-rain' ||
    key === 'dusk-rain' ||
    key === 'night-rain'
  );
}

export function detectDefaultAtmosphere(): AtmosphereKey {
  const hour = new Date().getHours();
  if (hour >= 0 && hour < 5) return 'dawn-aurora';
  if (hour >= 5 && hour < 12) return 'morning-sun';
  if (hour >= 12 && hour < 17) return 'morning-sun';
  if (hour >= 17 && hour < 20) return 'dusk-warm';
  return 'night-clear';
}

export function getPhrase(key: AtmosphereKey, seedIndex: number): string {
  const list = ATMOSPHERES[key].phrases;
  return list[seedIndex % list.length];
}

export function formatWeekdayPtBR(): string {
  const raw = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatMins(mins: number): string {
  if (mins <= 0) return '0 min';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1 << 20) return `${(bytes / (1 << 20)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}
