import { TaskBoardView } from '@lemon/tasks-sdk';

export interface BoardCoverTheme {
  id: string;
  gradient: string;
  accentSvg: 'lemon' | 'mountains' | 'canopy' | 'sunset';
}

const COVER_PRESETS: BoardCoverTheme[] = [
  {
    id: 'lemon-yellow',
    gradient: 'linear-gradient(135deg, #facc15 0%, #eab308 60%, #ca8a04 100%)',
    accentSvg: 'lemon',
  },
  {
    id: 'sunset-peaks',
    gradient: 'linear-gradient(135deg, #1e1b4b 0%, #7c2d12 52%, #f59e0b 100%)',
    accentSvg: 'sunset',
  },
  {
    id: 'alpine-mist',
    gradient: 'linear-gradient(135deg, #0f172a 0%, #334155 55%, #94a3b8 100%)',
    accentSvg: 'mountains',
  },
  {
    id: 'emerald-river',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #0f766e 55%, #10b981 100%)',
    accentSvg: 'canopy',
  },
  {
    id: 'water-ocean',
    gradient: 'linear-gradient(135deg, #082f49 0%, #0284c7 55%, #22d3ee 100%)',
    accentSvg: 'canopy',
  },
  {
    id: 'fire-ember',
    gradient: 'linear-gradient(135deg, #450a0a 0%, #dc2626 52%, #f97316 100%)',
    accentSvg: 'sunset',
  },
];

export function resolveBoardCover(board: TaskBoardView): BoardCoverTheme {
  const key = `${board.slug} ${board.keyPrefix} ${board.towerElement ?? ''}`.toLowerCase();
  if (key.includes('fire')) {
    return COVER_PRESETS[5];
  }
  if (key.includes('water') || key.includes('wtr')) {
    return COVER_PRESETS[4];
  }
  if (key.includes('genesis') || key.includes('lemon') || key.includes('lt')) {
    return COVER_PRESETS[0];
  }
  if (key.includes('vibe') || key.includes('vr') || key.includes('air') || key.includes('wind')) {
    return COVER_PRESETS[1];
  }
  if (key.includes('earth') || key.includes('erth') || key.includes('green')) {
    return COVER_PRESETS[3];
  }
  let hash = 0;
  for (let i = 0; i < board.id.length; i++) {
    hash = (hash * 31 + board.id.charCodeAt(i)) >>> 0;
  }
  return COVER_PRESETS[hash % COVER_PRESETS.length];
}
