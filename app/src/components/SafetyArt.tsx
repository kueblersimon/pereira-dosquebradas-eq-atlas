import React from 'react';

/** Simple line drawings for the "Be ready" page. Green marks the better place or build, red the worse one. */
const INK = '#26313D';
const RED = '#C83E2B';
const GREEN = '#0F766E';
const WALL = '#E7DFD0';
const CONCRETE = '#A9B1BA';

export type Situation = 'inside' | 'bed' | 'street' | 'car' | 'seat' | 'wheels';

const Zone: React.FC<{ x: number; y: number; w: number; h: number; good?: boolean }> = ({ x, y, w, h, good }) => (
  <rect x={x} y={y} width={w} height={h} rx={8} fill={good ? GREEN : RED} opacity={0.15} stroke={good ? GREEN : RED} strokeOpacity={0.9} strokeWidth={2} strokeDasharray={good ? undefined : '6 5'} />
);
const Mark: React.FC<{ x: number; y: number; good?: boolean }> = ({ x, y, good }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={11} fill={good ? GREEN : RED} />
    <path d={good ? 'M-5 0l4 4 7-8' : 'M-4-4l8 8M4-4l-8 8'} stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);
/** Curled up on the floor, hands behind the neck */
const Curled: React.FC<{ x: number; y: number; children?: React.ReactNode }> = ({ x, y, children }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-34 0C-42-26-18-38 4-33C16-30 24-22 26-12L18-4L8-10L2 0Z" fill="#0E6BA8" />
    <circle cx={30} cy={-9} r={9.5} fill="#D9A77C" stroke={INK} strokeWidth={1.5} />
    {children}
    <path d="M6-26Q22-32 35-17" stroke="#D9A77C" strokeWidth={6.5} fill="none" strokeLinecap="round" />
  </g>
);

const SCENES: Record<Situation, React.ReactNode> = {
  inside: (
    <>
      <rect x={10} y={16} width={340} height={164} fill={WALL} />
      <Zone x={16} y={46} w={64} h={132} />
      <Zone x={272} y={30} w={72} h={148} />
      <Zone x={108} y={104} w={136} h={74} good />
      <path d="M28 60h40v118h-40zM28 90h40M28 120h40M28 150h40" fill="#C9A77A" stroke={INK} strokeWidth={2} />
      <path d="M34 78h6v12h-6zM44 74h7v16h-7zM36 104h14v16h-14z" fill="#8A6A44" />
      <path d="M284 44h48v62h-48zM308 44v62M284 75h48" fill="#CFE6F3" stroke={INK} strokeWidth={2.5} />
      <path d="M114 112h124v9h-124zM122 121h10v58h-10zM220 121h10v58h-10z" fill="#9A7447" stroke={INK} strokeWidth={2} />
      <Curled x={174} y={178} />
      <Mark x={48} y={46} /><Mark x={308} y={30} /><Mark x={176} y={96} good />
    </>
  ),
  bed: (
    <>
      <rect x={10} y={16} width={340} height={164} fill={WALL} />
      <Zone x={22} y={26} w={96} h={56} />
      <path d="M44 36h52v36h-52z" fill="#CFE6F3" stroke={INK} strokeWidth={2.5} />
      <path d="M24 98h12v82h-12zM36 128h140v34h-140zM168 162h8v18h-8z" fill="#9A7447" stroke={INK} strokeWidth={2} />
      <path d="M38 112h138q6 0 6 6v18h-144z" fill="#fff" stroke={INK} strokeWidth={2} />
      <Zone x={194} y={112} w={122} h={66} good />
      <Curled x={246} y={176}><rect x={14} y={-32} width={34} height={19} rx={9} fill="#fff" stroke={INK} strokeWidth={2} transform="rotate(20 30 -22)" /></Curled>
      <Mark x={114} y={28} /><Mark x={254} y={104} good />
    </>
  ),
  street: (
    <>
      <rect x={10} y={16} width={340} height={164} fill="#DDEBF3" />
      <rect x={112} y={150} width={148} height={30} fill="#B9D3A4" />
      <rect x={260} y={150} width={90} height={30} fill="#8C949D" />
      <path d="M272 165h16M298 165h16M324 165h16" stroke="#fff" strokeWidth={3} />
      <path d="M10 28h62v152h-62z" fill="#D8B49A" stroke={INK} strokeWidth={2} />
      <path d="M20 44h16v22h-16zM46 44h16v22h-16zM20 84h16v22h-16zM46 84h16v22h-16zM24 134h24v46h-24z" fill="#CFE6F3" stroke={INK} strokeWidth={1.6} />
      <path d="M80 72l10 4-3 9-10-3zM90 108l9-3 5 9-9 5zM78 134l12-2 1 11-11 1z" fill="#B0603F" stroke={INK} strokeWidth={1.4} />
      <Zone x={14} y={22} w={96} h={156} />
      <Zone x={264} y={98} w={82} h={80} />
      <path d="M276 156v-13l10-3 7-14h26l9 14 10 3v13z" fill={RED} stroke={INK} strokeWidth={2} />
      <circle cx={290} cy={157} r={7} fill={INK} /><circle cx={324} cy={157} r={7} fill={INK} />
      <Zone x={126} y={74} w={118} h={104} good />
      <path d="M176 166l6-32 10 0 8 32M187 134v-26" stroke="#0E6BA8" strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx={187} cy={92} r={10} fill="#D9A77C" stroke={INK} strokeWidth={1.5} />
      <path d="M182 110L171 96L184 83M192 110L203 96L190 83" stroke="#D9A77C" strokeWidth={5.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Mark x={108} y={26} /><Mark x={342} y={98} /><Mark x={185} y={62} good />
    </>
  ),
  car: (
    <>
      <rect x={10} y={16} width={340} height={164} fill="#DDEBF3" />
      <rect x={10} y={148} width={210} height={32} fill="#8C949D" />
      <path d="M22 164h22M60 164h22M98 164h22M136 164h22M174 164h22" stroke="#fff" strokeWidth={3} />
      <path d="M220 148h130v11h-130zM236 159h12v21h-12zM322 159h12v21h-12z" fill={CONCRETE} stroke={INK} strokeWidth={2} />
      <path d="M220 148v-14h130v14M246 134v14M272 134v14M298 134v14M324 134v14" stroke={INK} strokeWidth={2} fill="none" />
      <Zone x={226} y={84} w={120} h={94} />
      <Zone x={52} y={74} w={136} h={102} good />
      <path d="M66 148v-22l18-5 15-26h46l18 26 13 5v22z" fill="#0E6BA8" stroke={INK} strokeWidth={2} />
      <path d="M92 120l11-19h16v19zM125 101h17l13 19h-30z" fill="#E8F3FA" stroke={INK} strokeWidth={1.6} />
      <circle cx={90} cy={149} r={12} fill={INK} /><circle cx={153} cy={149} r={12} fill={INK} />
      <path d="M58 124l-9-4M58 131h-10M58 138l-9 4M184 124l9-4M184 131h10M184 138l9 4" stroke="#E09A1A" strokeWidth={3.5} strokeLinecap="round" />
      <Mark x={286} y={82} /><Mark x={120} y={72} good />
    </>
  ),
  seat: (
    <>
      <rect x={10} y={16} width={340} height={164} fill={WALL} />
      <Zone x={252} y={26} w={92} h={152} />
      <path d="M266 48h64v132h-64z" fill="#7A5B3A" stroke={INK} strokeWidth={2} /><path d="M274 118h10" stroke="#F3D28A" strokeWidth={4} />
      <Zone x={30} y={62} w={196} h={116} good />
      {[44, 106, 168].map((x) => <path key={x} d={`M${x} 100q0-10 10-10t10 10v48h22v12h-6v20h-6v-20h-20v20h-6v-20h-4z`} fill="#8B3B45" stroke={INK} strokeWidth={2} />)}
      {[44, 106, 168].map((x) => (
        <g key={x} transform={`translate(${x + 24} 146)`}>
          <path d="M-2 0V-22Q2-38 20-34M-2 0H16V24" stroke="#0E6BA8" strokeWidth={11} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={25} cy={-28} r={9} fill="#D9A77C" stroke={INK} strokeWidth={1.5} />
          <path d="M8-32Q18-48 32-36" stroke="#D9A77C" strokeWidth={5.5} fill="none" strokeLinecap="round" />
        </g>
      ))}
      <Mark x={298} y={26} /><Mark x={128} y={60} good />
    </>
  ),
  wheels: (
    <>
      <rect x={10} y={16} width={340} height={164} fill={WALL} />
      <path d="M60 16h30v164h-30z" fill={CONCRETE} stroke={INK} strokeWidth={2} />
      <Zone x={272} y={30} w={72} h={148} />
      <path d="M284 44h48v62h-48zM308 44v62M284 75h48" fill="#CFE6F3" stroke={INK} strokeWidth={2.5} />
      <Zone x={100} y={48} w={136} h={130} good />
      <circle cx={148} cy={148} r={29} fill="none" stroke={INK} strokeWidth={5} /><circle cx={204} cy={167} r={10} fill="none" stroke={INK} strokeWidth={4} />
      <path d="M126 84l8 42h52l14 38M134 126l-22-46" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M142 118Q144 84 176 88M142 120h42l8 36" stroke="#0E6BA8" strokeWidth={13} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={184} cy={94} r={10} fill="#D9A77C" stroke={INK} strokeWidth={1.5} />
      <path d="M160 88Q176 66 194 86" stroke="#D9A77C" strokeWidth={6} fill="none" strokeLinecap="round" />
      <path d="M170 134l12-16" stroke={RED} strokeWidth={6} strokeLinecap="round" />
      <Mark x={308} y={30} /><Mark x={168} y={46} good />
    </>
  ),
};

export const SituationArt: React.FC<{ id: Situation; label: string }> = ({ id, label }) => (
  <svg viewBox="8 2 344 182" className="safety-art" role="img" aria-label={label}>
    {SCENES[id]}
    <path d="M10 181h340" stroke={INK} strokeWidth={3} />
  </svg>
);

export type HouseCheck = 'ground' | 'frame' | 'top' | 'openings' | 'directions' | 'shape' | 'roof' | 'bricks' | 'slope';

const GROUND_LINE = <path d="M4 103h132" stroke={INK} strokeWidth={3} />;
const win = (x: number, y: number, w = 16, h = 16) => <rect key={`${x},${y}`} x={x} y={y} width={w} height={h} fill="#CFE6F3" stroke={INK} strokeWidth={1.6} />;
const wall = (x: number, y: number, w: number, h: number) => <rect x={x} y={y} width={w} height={h} fill="url(#brick)" stroke={INK} strokeWidth={2} />;
const beam = (d: string) => <path d={d} stroke={CONCRETE} strokeWidth={8} fill="none" strokeLinejoin="miter" />;
const pair: Record<HouseCheck, [React.ReactNode, React.ReactNode]> = {
  ground: [
    <>{GROUND_LINE}{wall(30, 16, 80, 40)}{win(42, 28)}{win(82, 28)}<path d="M34 56v46M70 56v46M106 56v46" stroke={CONCRETE} strokeWidth={6} /><path d="M26 56h88" stroke={CONCRETE} strokeWidth={6} /></>,
    <>{GROUND_LINE}{wall(30, 16, 80, 40)}{wall(30, 58, 80, 44)}{win(42, 28)}{win(82, 28)}{win(42, 70)}<path d="M84 72h14v30h-14z" fill="#8A6A44" stroke={INK} strokeWidth={1.6} /><path d="M26 57h88" stroke={CONCRETE} strokeWidth={6} /></>,
  ],
  frame: [
    <>{GROUND_LINE}{wall(24, 26, 92, 76)}<path d="M28 32L70 64L60 72L112 98" stroke={RED} strokeWidth={3} fill="none" /></>,
    <>{GROUND_LINE}{wall(24, 26, 92, 76)}{beam('M24 102V26H116V102M70 26V102')}</>,
  ],
  top: [
    <>{GROUND_LINE}{wall(30, 48, 80, 54)}<path d="M26 47h88" stroke={CONCRETE} strokeWidth={6} />{wall(30, 20, 80, 24)}<path d="M112 22q12 4 12 20M124 42l-5-5M124 42l5-6" stroke={RED} strokeWidth={3} fill="none" /></>,
    <>{GROUND_LINE}{wall(30, 48, 80, 54)}<path d="M26 47h88" stroke={CONCRETE} strokeWidth={6} />{wall(30, 22, 80, 22)}{beam('M34 47V20H106V47M70 20V47')}</>,
  ],
  openings: [
    <>{GROUND_LINE}{wall(24, 26, 92, 76)}{win(30, 38, 36, 46)}{win(73, 38, 36, 46)}</>,
    <>{GROUND_LINE}{wall(24, 26, 92, 76)}{win(46, 48, 18, 22)}{win(78, 48, 18, 22)}</>,
  ],
  directions: [
    <><path d="M26 22v76M56 22v76M86 22v76M114 22v76" stroke="#B0603F" strokeWidth={8} /><path d="M26 22h88M26 98h88" stroke={INK} strokeWidth={1.4} strokeDasharray="4 4" /></>,
    <><path d="M26 22v76M70 22v76M114 22v76M22 24h96M22 60h48M22 96h96" stroke="#B0603F" strokeWidth={8} /></>,
  ],
  shape: [
    <path d="M10 30H130V48H60V92H42V48H10Z" fill={WALL} stroke={INK} strokeWidth={3} />,
    <path d="M30 26H110V94H30Z" fill={WALL} stroke={INK} strokeWidth={3} />,
  ],
  roof: [
    <>{GROUND_LINE}{wall(34, 58, 72, 44)}<path d="M20 52L70 14L120 52Z" fill="#8D4A2F" stroke={INK} strokeWidth={2} /><path d="M34 40h72M46 30h48" stroke={INK} strokeWidth={1.4} /><path d="M126 34h-14M112 34l5-5M112 34l5 5" stroke={RED} strokeWidth={3} fill="none" /></>,
    <>{GROUND_LINE}{wall(34, 50, 72, 52)}<path d="M22 48L118 34" stroke="#7C97A8" strokeWidth={7} /><path d="M40 40v18M100 32v26" stroke={GREEN} strokeWidth={4} /><circle cx={40} cy={58} r={4} fill={GREEN} /><circle cx={100} cy={58} r={4} fill={GREEN} /></>,
  ],
  bricks: [
    <>{[0, 1, 2, 3].flatMap((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={25 + c * 31} y={16 + r * 21} width={28} height={18} fill="#C77B55" stroke={INK} strokeWidth={1.5} />))}<path d="M54.5 12v90M85.5 12v90" stroke={RED} strokeWidth={3} strokeDasharray="5 4" /></>,
    <>{[0, 1, 2, 3].flatMap((r) => (r % 2 ? [[25, 13], [41, 28], [72, 28], [103, 13]] : [[25, 28], [56, 28], [87, 29]]).map(([x, w]) => <rect key={`${r}${x}`} x={x} y={16 + r * 21} width={w} height={18} fill="#C77B55" stroke={INK} strokeWidth={1.5} />))}</>,
  ],
  slope: [
    <><path d="M4 103L136 103L136 26Z" fill="#B9D3A4" stroke={INK} strokeWidth={2} /><g transform="translate(66 64)">{wall(-22, -34, 44, 36)}{win(-8, -24, 14, 14)}</g></>,
    <><path d="M4 103V92L136 86V103Z" fill="#B9D3A4" stroke={INK} strokeWidth={2} /><g transform="translate(68 88)">{wall(-26, -44, 52, 44)}{win(-8, -30, 14, 14)}</g></>,
  ],
};

export const HousePair: React.FC<{ id: HouseCheck; worse: string; better: string }> = ({ id, worse, better }) => (
  <div className="house-pair">
    {[worse, better].map((name, i) => (
      <figure key={name} className={i ? 'better' : 'worse'}>
        <svg viewBox="0 0 140 108" aria-hidden="true">
          <defs>
            <pattern id="brick" width="16" height="12" patternUnits="userSpaceOnUse">
              <rect width="16" height="12" fill="#D9A184" />
              <path d="M0 0H16M0 6H16M4 0V6M12 6V12" stroke="#A7674A" strokeWidth="1" />
            </pattern>
          </defs>
          {pair[id][i]}
        </svg>
        <figcaption>{name}</figcaption>
      </figure>
    ))}
  </div>
);
