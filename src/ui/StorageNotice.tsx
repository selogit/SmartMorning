import { useEffect } from 'react';
import { Alert } from 'react-native';
import { StoreProblem, onStoreProblem } from '../shared/store';

const MESSAGES: Record<StoreProblem['kind'], (label: string) => string> = {
  unavailable: label =>
    `Nie udało się odczytać: ${label}. Zapisane dane są bezpieczne, ale zmiany z tej sesji mogą się nie zapisać. Uruchom aplikację ponownie.`,
  corrupted: label => `Zapisane dane są uszkodzone: ${label}. Zachowano ich kopię, a aplikacja zaczyna od pustej wersji.`,
};

export default function StorageNotice() {
  useEffect(() => onStoreProblem(({ label, kind }) => Alert.alert('Problem z danymi', MESSAGES[kind](label))), []);
  return null;
}
