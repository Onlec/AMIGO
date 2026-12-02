import { TOOLS } from '../tools.js';

// The homepage can preview planned tools without registering working routes or storage.
export const HOME_TOOLS = [
  ...['planner', 'group-vote', 'draw', 'quiz', 'bring', 'carpool', 'wishlist', 'rsvp', 'packing', 'stay', 'itinerary', 'fund', 'expenses', 'groceries', 'rota'].map(id =>
    TOOLS.find(tool => tool.id === id) || { id, name: `home.tools.${id}.name`, description: `home.tools.${id}.description` }),
];
