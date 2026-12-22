import { locationInfo, locationLabel } from '../src/services/store.js';
import { check } from './access.js';
export function botShop(value) {
  const choices = [String(locationInfo.id), locationInfo.name, locationInfo.address, locationLabel];
  check(
    value == null ||
      (['number', 'string'].includes(typeof value) &&
        choices.some((x) => x.toLowerCase() === String(value).trim().toLowerCase())),
    'La única ubicación disponible es ' + locationLabel + '.',
  );
  return locationInfo.id;
}
