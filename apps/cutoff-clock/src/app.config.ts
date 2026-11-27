/**
 * App configuration. JSX-free so tools/seed-fabric.mjs can load it in Node.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  { sub: 'demo-manager', name: 'Claire Novak', email: 'claire@example.com', isAdmin: true, role: 'Merchandising manager' },
  { sub: 'demo-planner', name: 'Liam Okafor', email: 'liam@example.com', isAdmin: false, role: 'Logistics planner' },
  { sub: 'demo-viewer', name: 'Nadia Sato', email: 'nadia@example.com', isAdmin: false, role: 'Viewer' },
];

export const config: AppConfig<Schema> = {
  appId: 'cutoff-clock',
  title: 'Cutoff Clock',
  tagline: 'Evidence-based carrier cutoffs & banner promise guard',
  accent: 'sky',
  // Custom 24x24 astronomical dial & compass hand logomark
  logoPaths: [
    'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9Z',
    'M12 6.5a5.5 5.5 0 1 0 5.5 5.5',
    'M12 12l4-4',
    'M12 12v4',
    'M12 2v2',
    'M20 12h2',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Dial', end: true },
    { to: '/winding-key', label: 'Winding key' },
    { to: '/escapement', label: 'Escapement' },
    { to: '/chime', label: 'Chime' },
    { to: '/almanac', label: 'Almanac' },
    { to: '/rewind', label: 'Rewind' },
    { to: '/about', label: 'About' },
  ],
};
