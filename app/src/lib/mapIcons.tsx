import React from 'react';

export type IconKind = 'hospital' | 'school' | 'airport' | 'bridge' | 'stadium' | 'collapse' | 'station' | 'news' | 'shelter';

const PATHS: Record<IconKind, string> = {
  hospital: 'M12 5v14M5 12h14',
  school: 'M21.4 10.9a1 1 0 0 0 0-1.8l-8.6-3.9a2 2 0 0 0-1.6 0L2.6 9.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5',
  airport:
    'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z',
  bridge: 'M2 17h20M7 5v15M17 5v15M2 14q5-2 5-9q5 11 10 0q0 7 5 9',
  stadium: 'M3 10a9 4 0 1 0 18 0a9 4 0 1 0-18 0M3 10v5a9 4 0 0 0 18 0v-5',
  collapse: 'M3 11l9-7l9 7M5 10v10h14v-10M13 7l-3 5l4 2l-3 6',
  station: 'M2 12h4l2-6l4 13l3-10l2 3h5',
  shelter: 'M12 5L3 20h18zM12 11l-4 9M12 11l4 9M12 5l2-2M12 5l-2-2',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2h-1M7.5 9h6M7.5 12.5h6M7.5 16h6',
};
export const ICON_COLOR: Record<IconKind, string> = {
  hospital: '#0F766E',
  school: '#A65F00',
  airport: '#0E6BA8',
  bridge: '#3E4A59',
  stadium: '#3E4A59',
  collapse: '#9B2819',
  station: '#4A3AA7',
  news: '#8A2F6B',
  shelter: '#1F6F43',
};

export function iconFor(p: Record<string, unknown>): { kind: IconKind; hollow: boolean } {
  if (p.category === 'news_report') return { kind: 'news', hollow: true };
  if (p.category === 'planned_shelter') return { kind: 'shelter', hollow: false };
  if (p.dataset === 'landmark_incident') return { kind: 'collapse', hollow: p.geometry_precision === 'comuna_approx' };
  const t = p.infra_type === 'university' ? 'school' : p.infra_type;
  return t && String(t) in PATHS ? { kind: t as IconKind, hollow: false } : { kind: 'station', hollow: p.flagged_in_shakemap === true };
}

export const iconId = (p: Record<string, unknown>) => {
  const { kind, hollow } = iconFor(p);
  return `pin-${kind}${hollow ? '-hollow' : ''}`;
};

/** Draws one round pin on a canvas; both map engines use the same picture. */
export function drawIcon(ctx: CanvasRenderingContext2D, kind: IconKind, hollow: boolean, cx: number, cy: number, size: number): void {
  const color = ICON_COLOR[kind];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.arc(0, 0, size / 2 - 1, 0, Math.PI * 2);
  ctx.fillStyle = hollow ? '#FFFFFF' : color;
  ctx.fill();
  ctx.lineWidth = size / 13;
  ctx.strokeStyle = hollow ? color : '#FFFFFF';
  ctx.stroke();
  const s = (size * 0.56) / 24;
  ctx.scale(s, s);
  ctx.translate(-12, -12);
  ctx.lineWidth = kind === 'hospital' ? 4.4 : 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = hollow ? color : '#FFFFFF';
  ctx.stroke(new Path2D(PATHS[kind]));
  ctx.restore();
}

export function iconImage(kind: IconKind, hollow: boolean): ImageData {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  drawIcon(ctx, kind, hollow, 32, 32, 62);
  return ctx.getImageData(0, 0, 64, 64);
}

export const ALL_ICONS = (Object.keys(PATHS) as IconKind[]).flatMap((kind) => [{ kind, hollow: false }, { kind, hollow: true }]);

export const PinIcon: React.FC<{ kind: IconKind; hollow?: boolean; size?: number }> = ({ kind, hollow = false, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ flexShrink: 0 }}>
    <circle cx="20" cy="20" r="18" fill={hollow ? '#fff' : ICON_COLOR[kind]} stroke={ICON_COLOR[kind]} strokeWidth="3" />
    <g transform="translate(8.6 8.6) scale(.95)" fill="none" stroke={hollow ? ICON_COLOR[kind] : '#fff'} strokeWidth={kind === 'hospital' ? 4.4 : 2.5} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[kind]} />
    </g>
  </svg>
);
