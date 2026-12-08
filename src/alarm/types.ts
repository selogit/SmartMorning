import type { ChallengeConfig } from '../challenges/challenges';

export interface Alarm {
  id: string;
  time: string;
  enabled: boolean;
  label: string;
  challenge?: ChallengeConfig;
  days?: number[];
}

export interface AlarmDraft {
  time: string;
  label: string;
  challenge: ChallengeConfig;
  days: number[];
}
