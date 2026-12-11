// Exercise icons: a movement glyph (calisthenics patterns) or an equipment
// glyph, tinted by muscle group. Duo-tone: stroke + translucent fill.
import { P, equipOf } from './catalog';

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const fig = (body: string) => svg(body).replace('stroke-width="1.8"', 'stroke-width="2.2"');
const F = 'fill="currentColor" fill-opacity=".22"';

export const ICONS: Record<string, string> = {
  barbell: svg(`<path d="M1.5 12h21"/><rect x="3.4" y="5" width="2.6" height="14" rx=".9" ${F}/><rect x="18" y="5" width="2.6" height="14" rx=".9" ${F}/><rect x="6.6" y="7.8" width="1.6" height="8.4" rx=".6" ${F}/><rect x="15.8" y="7.8" width="1.6" height="8.4" rx=".6" ${F}/>`),
  dumbbell: svg(`<g transform="rotate(-45 12 12)"><path d="M8 12h8"/><rect x="3" y="7.5" width="5" height="9" rx="1.6" ${F}/><rect x="16" y="7.5" width="5" height="9" rx="1.6" ${F}/></g>`),
  kettlebell: svg(`<path d="M9 8.2V7a3 3 0 0 1 6 0v1.2"/><path d="M7.4 9.2C6 10.6 5.5 12.6 5.5 14.6A5 5 0 0 0 10.5 19.6h3a5 5 0 0 0 5-5c0-2-.5-4-1.9-5.4z" ${F}/>`),
  machine: svg(`<rect x="3" y="3" width="8" height="18" rx="1.6"/><rect x="5" y="11" width="4" height="2.2" rx=".5" ${F}/><rect x="5" y="14.4" width="4" height="2.2" rx=".5" ${F}/><rect x="5" y="17.8" width="4" height="1.6" rx=".5" ${F}/><circle cx="17.5" cy="5" r="2" ${F}/><path d="M11 5h4.5M17.5 7v9.5M14.5 18.5h6"/>`),
  band: svg(`<path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0"/><path d="M3 9v6M21 9v6"/>`),
  cardio: svg(`<path d="M12 20.5s-8-4.6-8-10.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8 2.6c0 6-8 10.6-8 10.6z" ${F}/><path d="M4.5 12.5h4l1.5-2.5 2.5 5 1.5-2.5h5"/>`),
  // calisthenics movement patterns (stick figures, heavier stroke)
  hang: fig(`<path d="M2.5 2.5h19" stroke-width="1.8"/><path d="M8 2.5 10 9h4l2-6.5"/><circle cx="12" cy="6.4" r="2.1" ${F}/><path d="M12 9v6.5M12 15.5l-1.6 6M12 15.5l1.6 6"/>`),
  dip: fig(`<path d="M2.5 12h5.5M16 12h5.5M4 12v9.5M20 12v9.5" stroke-width="1.8"/><circle cx="12" cy="4" r="2.1" ${F}/><path d="M7.5 12 9.5 7.6h5l2 4.4M12 7.6v7l-1.6 3.4 2.6 2.4"/>`),
  pushup: fig(`<path d="M2 21.2h20" stroke-width="1.6"/><circle cx="19.2" cy="9.6" r="2.1" ${F}/><path d="M16.8 12 3 18.6M16.8 12v9"/>`),
  core: fig(`<path d="M2 21.2h20" stroke-width="1.6"/><circle cx="19.4" cy="13.4" r="2.1" ${F}/><path d="M16.8 15.6 3 18.4M16.8 15.6v5.2h3"/>`),
  handstand: fig(`<path d="M2 21.5h17M20 2v19.5" stroke-width="1.6"/><path d="M8.5 21.5l1.8-7h3.4l1.8 7"/><circle cx="12" cy="17.6" r="2" ${F}/><path d="M12 14.5V8.5M12 8.5l-2 -6M12 8.5l2-6"/>`),
  invrow: fig(`<path d="M10 5.5h11.5M20 5.5v16M2 21.2h18" stroke-width="1.6"/><circle cx="16.4" cy="11" r="1.9" ${F}/><path d="M13.6 12.6 3 19M13.6 12.6l1.6-7.1"/>`),
  bodyweight: fig(`<circle cx="12" cy="4.6" r="2.1" ${F}/><path d="M12 7.6v6M6.5 9.6 12 11.6l5.5-2M12 13.6 9 20.8M12 13.6l3 7.2"/>`),
};

const PATTERN: Record<string, string> = {
  pullup: 'hang', chinup: 'hang', 'assisted-pullup': 'hang', 'hanging-leg-raise': 'hang', 'hanging-knee-raise': 'hang',
  dip: 'dip', pushup: 'pushup', 'pike-pushup': 'pushup', 'wall-handstand': 'handstand',
  plank: 'core', 'side-plank': 'core', 'hollow-hold': 'core', 'dead-bug': 'core', 'ab-wheel': 'core',
  'band-pull-apart': 'band', 'inverted-row': 'invrow',
};

export const GROUP_COLOR: Record<string, string> = {
  chest_triceps: '#ff8a65', shoulders: '#ffb020', back_biceps: '#5ea8ff',
  legs_glutes: '#7ce38b', core: '#c49bff', cardio: '#ff6b9a',
};

export function exIcon(id: string) {
  const kind = PATTERN[id] || equipOf(id);
  const group = P.exercises[id]?.group || (kind === 'cardio' ? 'cardio' : '');
  return { kind, svg: ICONS[kind] || ICONS.bodyweight, color: GROUP_COLOR[group] || 'var(--primary)' };
}
