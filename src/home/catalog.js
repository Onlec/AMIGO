import { TOOLS } from '../tools.js';

// The homepage can preview planned tools without registering working routes or storage.
export const HOME_TOOLS = [
  ...TOOLS.map(tool => ({ ...tool, category: 'event', indexCategory: 'planning' })),
  ...['bring', 'carpool', 'wishlist', 'rsvp', 'draw', 'packing', 'stay', 'itinerary', 'fund', 'quiz'].map(id => ({
    id, name: `home.tools.${id}.name`, description: `home.tools.${id}.description`, category: 'event', indexCategory: ['draw', 'quiz'].includes(id) ? 'planning' : 'event',
  })),
  ...['expenses', 'groceries', 'rota'].map(id => ({
    id, name: `home.tools.${id}.name`, description: `home.tools.${id}.description`, category: 'ongoing', indexCategory: 'ongoing',
  })),
];
