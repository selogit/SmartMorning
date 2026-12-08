export interface TrainTrip {
  id: string;
  kind: 'train';
  fromId: number;
  fromName: string;
  toId: number;
  toName: string;
  time: string;
  label?: string;
}

export interface ZtmTrip {
  id: string;
  kind: 'ztm';
  stopId: string;
  stopNr: string;
  stopName: string;
  stopDir?: string;
  lat?: number;
  lon?: number;
  line: string;
  time?: string;
  label?: string;
}

export type Trip = TrainTrip | ZtmTrip;

export interface TransitSettings {
  trips: Trip[];
}

export type StatusTone = 'ok' | 'late' | 'bad' | 'unknown';

export interface TripStatus {
  tripId: string;
  headline: string;
  tone: StatusTone;
  detail: string;
  extra?: string[];
  alerts?: string[];
  checkedAt: number;
  error?: string;
}
