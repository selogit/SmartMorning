import { checkGeminiKey } from '../kitchen/gemini';
import { searchStations } from '../transit/plk';
import { vehicles } from '../transit/ztm';
import { searchPlaces } from '../weather/api';
import { ApiKeyId } from './keys';

export async function checkKey(id: ApiKeyId, key: string): Promise<string> {
  switch (id) {
    case 'gemini':
      return checkGeminiKey(key);
    case 'plk': {
      const found = await searchStations('Warszawa', key);
      return `Klucz działa — znaleziono ${found.length} stacji „Warszawa…”`;
    }
    case 'ztm': {
      const trams = await vehicles('17', key);
      return `Klucz działa — tramwaje linii 17 w trasie: ${trams.length}`;
    }
    case 'openMeteo': {
      const found = await searchPlaces('Warszawa', key);
      return `Klucz działa — wyszukiwarka miejsc zwróciła ${found.length} wyników`;
    }
  }
}
