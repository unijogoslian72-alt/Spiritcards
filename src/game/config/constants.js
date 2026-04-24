export const VIEW_W = 360;
export const VIEW_H = 780;
export const MAP_W = 1200;
export const MAP_H = 1200;

export const TREES = [
  { x: 780, y: 180, r: 22 },
  { x: 900, y: 280, r: 22 },
  { x: 1050, y: 220, r: 22 },
  { x: 850, y: 420, r: 22 },
  { x: 980, y: 520, r: 22 },
  { x: 1120, y: 420, r: 22 },
  { x: 780, y: 620, r: 22 },
  { x: 1040, y: 700, r: 22 },
];

export const BUTTONS = {
  target: { x: VIEW_W - 54, y: VIEW_H - 560, r: 34, label: 'Target', color: '#6271ff' },
  creator: { x: VIEW_W - 58, y: VIEW_H - 475, r: 37, label: 'Use\nCreator', color: '#9368ff' },
  overcome: { x: VIEW_W - 130, y: VIEW_H - 375, r: 36, label: 'Overcome', color: '#39b7ff' },
  relentless: { x: VIEW_W - 58, y: VIEW_H - 370, r: 36, label: 'Relentless', color: '#ff9d32' },
  punch: { x: VIEW_W - 66, y: VIEW_H - 265, r: 42, label: 'Punch', color: '#ff4545' },
};

export const ABILITY_MAX_CD = {
  punch: 0.3,
  relentless: 0.8,
  creator: 1.6,
  overcome: 0.6,
};
