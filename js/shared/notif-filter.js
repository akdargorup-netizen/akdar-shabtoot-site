import { NOTIFICATION_TYPE_TO_SETTING } from '../data/local-data.js';
export const isMutedType = (type) => localStorage.getItem(NOTIFICATION_TYPE_TO_SETTING[type]) === 'false';
