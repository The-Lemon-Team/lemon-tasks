import { TaskBoardView } from '@lemon/tasks-sdk';

export type BoardPatternId =
  | 'COZY_VALLEY'
  | 'URBAN_MINIMAL'
  | 'MOUNTAIN_PEAKS'
  | 'CYBER_METROPOLIS'
  | 'PIXELART_URBAN'
  | 'COASTAL_HARBOR'
  | 'GEOMETRIC_GRID'
  | 'NONE';

export type BoardPatternTextureId = 'dots' | 'grid' | 'diagonal' | 'none';

export type BoardBackgroundMoodId =
  | 'THEME_NATIVE'
  | 'CHRONO_DAYFLOW'
  | 'COZY_CHILL'
  | 'NATURE_ZEN'
  | 'SYNTHWAVE';

export interface BoardBackgroundConfig {
  enabled: boolean;
  patternId: BoardPatternId;
  texture: BoardPatternTextureId;
  moodId: BoardBackgroundMoodId;
  lightsEnabled: boolean;
}

export interface BoardBackgroundLightSpec {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  tone?: 'warm' | 'cyan' | 'rose';
}

export interface BoardBackgroundPatternOption {
  id: BoardPatternId;
  name: string;
  shortName: string;
  icon: string;
  badge: string;
  description: string;
  defaultTexture: BoardPatternTextureId;
  defaultMoodId: BoardBackgroundMoodId;
  /** Distant horizon silhouette SVG path in viewBox 0 0 1200 140 */
  backLayerPath: string;
  /** Optional mid-ground silhouette SVG path in viewBox 0 0 1200 140 */
  midLayerPath?: string;
  /** Foreground main architectural/natural silhouette SVG path in viewBox 0 0 1200 140 */
  frontLayerPath: string;
  /** Optional stroke accent path (bridge cables, spires, snow ridges, sails, monorail) */
  accentStrokePath?: string;
  /** Optional filled accent path (snow caps, sailboat sails, pixel motifs) */
  accentFillPath?: string;
  /** Minimalist glowing windows / beacons in viewBox 0 0 1200 140 */
  lights: BoardBackgroundLightSpec[];
}

export interface BoardBackgroundMoodOption {
  id: BoardBackgroundMoodId;
  name: string;
  shortName: string;
  icon: string;
  description: string;
  cssClass: string;
}

export interface BoardPatternTextureOption {
  id: BoardPatternTextureId;
  label: string;
  cssClass: string;
}

export const DEFAULT_BOARD_PATTERN_ID: BoardPatternId = 'COZY_VALLEY';

export const BOARD_PATTERN_TEXTURES: BoardPatternTextureOption[] = [
  { id: 'dots', label: 'Точки', cssClass: 'lemon-board-pattern-dots' },
  { id: 'grid', label: 'Сетка', cssClass: 'lemon-board-pattern-grid' },
  { id: 'diagonal', label: 'Штриховка', cssClass: 'lemon-board-pattern-diagonal' },
  { id: 'none', label: 'Чисто', cssClass: '' },
];

export const BOARD_BACKGROUND_MOODS: BoardBackgroundMoodOption[] = [
  {
    id: 'THEME_NATIVE',
    name: 'В тон темы доски',
    shortName: 'Тема',
    icon: '🎨',
    description: 'Адаптивная палитра под активную тему (Atom / Slate, Light / Dark).',
    cssClass: 'lemon-board-mood-theme',
  },
  {
    id: 'CHRONO_DAYFLOW',
    name: 'Хроно-День (Рассвет → Ночь)',
    shortName: 'Хроно-День',
    icon: '🌅',
    description: 'Плавный переход от утренней зари к полудню, закату и ночному небу из TimeLines.',
    cssClass: 'lemon-board-mood-chrono',
  },
  {
    id: 'COZY_CHILL',
    name: 'Тёплый уют и рассвет',
    shortName: 'Уют',
    icon: '☕',
    description: 'Мягкие янтарные и персиковые оттенки для спокойного потока задач.',
    cssClass: 'lemon-board-mood-cozy',
  },
  {
    id: 'NATURE_ZEN',
    name: 'Горный дзен',
    shortName: 'Дзен',
    icon: '🌲',
    description: 'Свежие изумрудные и небесные тона для ясного фокуса.',
    cssClass: 'lemon-board-mood-nature',
  },
  {
    id: 'SYNTHWAVE',
    name: 'Неоновый космос',
    shortName: 'Неон',
    icon: '🌌',
    description: 'Вечерний индиго, фиолетовые сумерки и неоновые акценты.',
    cssClass: 'lemon-board-mood-synthwave',
  },
];

export const BOARD_BACKGROUND_PATTERNS: BoardBackgroundPatternOption[] = [
  {
    id: 'COZY_VALLEY',
    name: 'Холмы и уютная долина',
    shortName: 'Холмы',
    icon: '🏡',
    badge: 'Hills & Valley',
    description:
      'Плавные многослойные холмы на горизонте, силуэты домиков с тёплыми окнами и ветряная мельница.',
    defaultTexture: 'dots',
    defaultMoodId: 'COZY_CHILL',
    backLayerPath:
      'M 0 140 L 0 96 Q 150 58 320 88 Q 490 116 660 78 Q 830 42 1010 82 Q 1115 104 1200 86 L 1200 140 Z',
    midLayerPath:
      'M 0 140 L 0 106 Q 210 82 410 102 Q 610 120 810 92 Q 1010 66 1200 98 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 112 Q 90 94 175 104 L 175 86 L 198 70 L 221 86 L 221 106 Q 360 118 510 102 L 510 84 L 535 66 L 560 84 L 560 100 Q 635 94 700 96 L 706 58 L 722 58 L 728 96 Q 805 100 885 106 L 885 88 L 908 72 L 931 88 L 931 106 Q 1065 114 1200 100 L 1200 140 Z',
    accentStrokePath: 'M 690 36 L 738 84 M 738 36 L 690 84',
    lights: [
      { id: 'v-1', x: 190, y: 88, width: 7, height: 7, rx: 1, tone: 'warm' },
      { id: 'v-2', x: 201, y: 88, width: 7, height: 7, rx: 1, tone: 'warm' },
      { id: 'v-3', x: 526, y: 86, width: 8, height: 8, rx: 1, tone: 'warm' },
      { id: 'v-4', x: 538, y: 86, width: 8, height: 8, rx: 1, tone: 'warm' },
      { id: 'v-5', x: 711, y: 68, width: 6, height: 8, rx: 1, tone: 'warm' },
      { id: 'v-6', x: 900, y: 90, width: 7, height: 7, rx: 1, tone: 'warm' },
      { id: 'v-7', x: 911, y: 90, width: 7, height: 7, rx: 1, tone: 'warm' },
    ],
  },
  {
    id: 'URBAN_MINIMAL',
    name: 'Городской минимализм',
    shortName: 'Город',
    icon: '🏙️',
    badge: 'City Skyline',
    description:
      'Чистый геометрический силуэт современного города: башни, телебашня, арочный мост и мягкие огни окон.',
    defaultTexture: 'grid',
    defaultMoodId: 'CHRONO_DAYFLOW',
    backLayerPath:
      'M 0 140 L 0 98 L 42 98 L 42 74 L 88 74 L 88 92 L 135 92 L 135 58 L 190 58 L 190 86 L 245 86 L 245 64 L 295 64 L 295 96 L 360 96 L 360 70 L 420 70 L 420 48 L 475 48 L 475 88 L 535 88 L 535 106 L 665 106 L 665 76 L 720 76 L 720 52 L 780 52 L 780 84 L 840 84 L 840 62 L 905 62 L 905 90 L 960 90 L 960 44 L 1020 44 L 1020 80 L 1085 80 L 1085 66 L 1145 66 L 1145 94 L 1200 94 L 1200 140 Z',
    midLayerPath:
      'M 0 140 L 0 104 L 55 104 L 55 82 L 118 82 L 118 102 L 175 102 L 175 74 L 225 74 L 225 104 L 340 104 L 340 68 L 390 68 L 390 104 L 450 104 L 450 62 L 495 62 L 495 104 L 620 104 L 620 70 L 675 70 L 675 104 L 810 104 L 810 74 L 870 74 L 870 104 L 940 104 L 940 58 L 995 58 L 995 104 L 1050 104 L 1050 72 L 1110 72 L 1110 104 L 1200 104 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 114 L 28 114 L 28 88 L 74 88 L 74 110 L 105 110 L 105 68 L 158 68 L 158 106 L 182 106 L 182 78 L 232 78 L 232 114 L 268 114 L 268 54 L 284 42 L 300 54 L 300 112 L 318 112 L 318 62 L 325 62 L 325 22 L 329 22 L 329 62 L 336 62 L 336 112 L 374 112 L 374 76 L 434 76 L 434 108 L 462 108 L 462 84 L 504 84 L 504 116 L 520 116 L 520 88 L 528 88 L 528 116 Q 590 92 652 116 L 652 88 L 660 88 L 660 116 L 685 116 L 685 72 L 742 72 L 742 108 L 768 108 L 768 58 L 822 58 L 822 108 L 854 108 L 854 64 L 912 46 L 912 110 L 944 110 L 944 74 L 998 74 L 998 106 L 1028 106 L 1028 56 L 1082 56 L 1082 112 L 1114 112 L 1114 82 L 1164 82 L 1164 110 L 1200 110 L 1200 140 Z',
    accentStrokePath:
      'M 524 90 Q 590 122 656 90 M 528 116 Q 590 78 652 116 M 558 103 V 115 M 590 97 V 115 M 622 103 V 115 M 319 52 H 335 M 795 36 V 58 M 1055 38 V 56',
    lights: [
      { id: 'u-1', x: 116, y: 78, width: 6, height: 10, rx: 1, tone: 'warm' },
      { id: 'u-2', x: 128, y: 78, width: 6, height: 10, rx: 1, tone: 'warm' },
      { id: 'u-3', x: 140, y: 92, width: 6, height: 10, rx: 1, tone: 'warm' },
      { id: 'u-4', x: 278, y: 62, width: 12, height: 4, rx: 1, tone: 'cyan' },
      { id: 'u-5', x: 278, y: 72, width: 12, height: 4, rx: 1, tone: 'warm' },
      { id: 'u-6', x: 324, y: 18, width: 6, height: 6, rx: 3, tone: 'rose' },
      { id: 'u-7', x: 388, y: 86, width: 8, height: 12, rx: 1, tone: 'warm' },
      { id: 'u-8', x: 404, y: 86, width: 8, height: 12, rx: 1, tone: 'warm' },
      { id: 'u-9', x: 700, y: 82, width: 7, height: 12, rx: 1, tone: 'warm' },
      { id: 'u-10', x: 716, y: 82, width: 7, height: 12, rx: 1, tone: 'cyan' },
      { id: 'u-11', x: 780, y: 68, width: 8, height: 14, rx: 1, tone: 'warm' },
      { id: 'u-12', x: 796, y: 68, width: 8, height: 14, rx: 1, tone: 'warm' },
      { id: 'u-13', x: 780, y: 88, width: 8, height: 12, rx: 1, tone: 'cyan' },
      { id: 'u-14', x: 870, y: 68, width: 18, height: 4, rx: 1, tone: 'warm' },
      { id: 'u-15', x: 870, y: 78, width: 18, height: 4, rx: 1, tone: 'warm' },
      { id: 'u-16', x: 870, y: 88, width: 18, height: 4, rx: 1, tone: 'cyan' },
      { id: 'u-17', x: 958, y: 84, width: 7, height: 12, rx: 1, tone: 'warm' },
      { id: 'u-18', x: 974, y: 84, width: 7, height: 12, rx: 1, tone: 'warm' },
      { id: 'u-19', x: 1042, y: 68, width: 8, height: 14, rx: 1, tone: 'warm' },
      { id: 'u-20', x: 1058, y: 68, width: 8, height: 14, rx: 1, tone: 'warm' },
      { id: 'u-21', x: 1042, y: 88, width: 8, height: 12, rx: 1, tone: 'cyan' },
      { id: 'u-22', x: 1130, y: 92, width: 10, height: 10, rx: 1, tone: 'warm' },
    ],
  },
  {
    id: 'MOUNTAIN_PEAKS',
    name: 'Горная гряда и пики',
    shortName: 'Горы',
    icon: '🏔️',
    badge: 'Nordic Peaks',
    description:
      'Многослойные вершины горного хребта, геометрические снежные шапки и тёплые огни домиков в долине.',
    defaultTexture: 'diagonal',
    defaultMoodId: 'NATURE_ZEN',
    backLayerPath:
      'M 0 140 L 0 96 L 95 52 L 185 88 L 310 34 L 430 84 L 545 46 L 670 92 L 790 38 L 915 82 L 1040 42 L 1140 78 L 1200 64 L 1200 140 Z',
    midLayerPath:
      'M 0 140 L 0 106 L 130 68 L 250 102 L 385 56 L 510 100 L 625 66 L 745 104 L 875 58 L 995 98 L 1110 64 L 1200 94 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 112 L 65 74 L 140 108 L 235 58 L 345 112 L 455 62 L 560 110 L 645 78 L 740 112 L 855 54 L 965 108 L 1075 68 L 1160 106 L 1200 92 L 1200 140 Z',
    accentFillPath:
      'M 310 34 L 342 56 L 314 50 L 296 58 L 282 52 Z M 790 38 L 820 58 L 794 52 L 776 60 L 762 54 Z M 235 58 L 262 76 L 238 70 L 214 78 Z M 855 54 L 884 74 L 858 68 L 832 76 Z',
    accentStrokePath:
      'M 310 34 L 328 84 M 790 38 L 808 86 M 235 58 L 248 96 M 855 54 L 870 94',
    lights: [
      { id: 'm-1', x: 152, y: 108, width: 8, height: 6, rx: 1, tone: 'warm' },
      { id: 'm-2', x: 568, y: 108, width: 10, height: 6, rx: 1, tone: 'warm' },
      { id: 'm-3', x: 748, y: 110, width: 8, height: 6, rx: 1, tone: 'warm' },
      { id: 'm-4', x: 974, y: 106, width: 10, height: 6, rx: 1, tone: 'warm' },
    ],
  },
  {
    id: 'CYBER_METROPOLIS',
    name: 'Неоновый мегаполис',
    shortName: 'Кибер-Сити',
    icon: '🌃',
    badge: 'Cyber City',
    description:
      'Футуристичный силуэт смарт-сити с куполами технопарков, линией монорельса и неоновыми маяками.',
    defaultTexture: 'grid',
    defaultMoodId: 'SYNTHWAVE',
    backLayerPath:
      'M 0 140 L 0 92 L 60 92 L 85 54 L 145 54 L 145 88 L 210 88 A 55 55 0 0 1 320 88 L 380 88 L 380 42 L 450 28 L 450 86 L 540 86 L 565 50 L 635 50 L 660 86 L 730 86 A 48 48 0 0 1 826 86 L 890 86 L 890 36 L 960 52 L 960 88 L 1040 88 L 1065 48 L 1135 48 L 1135 92 L 1200 92 L 1200 140 Z',
    midLayerPath:
      'M 0 140 L 0 104 L 110 104 L 110 68 L 175 68 L 175 102 L 310 102 L 310 62 L 365 62 L 365 102 L 510 102 L 510 64 L 580 64 L 580 104 L 780 104 L 780 58 L 845 58 L 845 104 L 1060 104 L 1060 66 L 1125 66 L 1125 104 L 1200 104 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 108 L 45 108 L 45 72 L 95 58 L 95 108 L 160 108 L 160 64 L 215 64 L 215 110 L 340 110 L 340 52 L 395 36 L 395 110 L 480 110 L 480 68 L 545 68 L 545 110 L 675 110 L 675 44 L 710 28 L 745 44 L 745 110 L 840 110 L 840 62 L 905 62 L 905 110 L 985 110 L 985 54 L 1045 40 L 1045 110 L 1120 110 L 1120 74 L 1175 74 L 1175 110 L 1200 110 L 1200 140 Z',
    accentStrokePath: 'M 0 98 H 1200 M 115 28 V 54 M 368 16 V 40 M 710 10 V 28 M 1015 18 V 42',
    lights: [
      { id: 'cy-1', x: 64, y: 70, width: 4, height: 28, rx: 1, tone: 'cyan' },
      { id: 'cy-2', x: 176, y: 74, width: 22, height: 4, rx: 1, tone: 'rose' },
      { id: 'cy-3', x: 176, y: 84, width: 22, height: 4, rx: 1, tone: 'cyan' },
      { id: 'cy-4', x: 362, y: 52, width: 4, height: 42, rx: 1, tone: 'cyan' },
      { id: 'cy-5', x: 374, y: 58, width: 4, height: 36, rx: 1, tone: 'rose' },
      { id: 'cy-6', x: 500, y: 78, width: 24, height: 4, rx: 1, tone: 'cyan' },
      { id: 'cy-7', x: 706, y: 42, width: 8, height: 52, rx: 2, tone: 'rose' },
      { id: 'cy-8', x: 860, y: 74, width: 24, height: 4, rx: 1, tone: 'cyan' },
      { id: 'cy-9', x: 860, y: 84, width: 24, height: 4, rx: 1, tone: 'warm' },
      { id: 'cy-10', x: 1008, y: 56, width: 4, height: 40, rx: 1, tone: 'cyan' },
      { id: 'cy-11', x: 1020, y: 62, width: 4, height: 34, rx: 1, tone: 'rose' },
      { id: 'cy-12', x: 580, y: 95, width: 44, height: 3, rx: 1.5, tone: 'warm' },
    ],
  },
  {
    id: 'PIXELART_URBAN',
    name: 'Городской пиксельарт',
    shortName: 'Пиксель-Сити',
    icon: '👾',
    badge: '16-bit Retro',
    description:
      'Ретро-город в пиксельном стиле: ступенчатые небоскрёбы, антенны, монорельс и светящиеся пиксельные окна.',
    defaultTexture: 'dots',
    defaultMoodId: 'SYNTHWAVE',
    backLayerPath:
      'M 0 140 L 0 94 H 48 V 78 H 72 V 62 H 96 V 82 H 116 V 68 H 124 V 46 H 132 V 46 H 140 V 68 H 160 V 86 H 180 V 74 H 204 V 58 H 220 V 88 H 240 V 70 H 252 V 54 H 260 V 38 H 270 V 38 H 278 V 54 H 290 V 70 H 310 V 90 H 336 V 76 H 356 V 64 H 380 V 84 H 400 V 58 H 416 V 46 H 424 V 58 H 440 V 46 H 448 V 58 H 460 V 88 H 484 V 74 H 512 V 58 H 524 V 48 H 540 V 92 H 568 V 70 H 576 V 42 H 584 V 70 H 624 V 70 H 632 V 42 H 640 V 70 H 660 V 90 H 680 V 66 H 692 V 48 H 704 V 34 H 712 V 34 H 724 V 48 H 736 V 66 H 750 V 86 H 772 V 72 H 788 V 54 H 796 V 40 H 804 V 54 H 820 V 72 H 830 V 88 H 850 V 68 H 868 V 50 H 888 V 50 H 898 V 68 H 910 V 86 H 930 V 70 H 942 V 52 H 950 V 36 H 956 V 36 H 964 V 52 H 976 V 70 H 990 V 88 H 1014 V 72 H 1038 V 56 H 1060 V 72 H 1080 V 84 H 1104 V 68 H 1124 V 50 H 1136 V 50 H 1150 V 78 H 1176 V 86 H 1200 V 86 L 1200 140 Z',
    midLayerPath:
      'M 0 140 L 0 102 H 32 V 86 H 60 V 102 H 84 V 80 H 92 V 70 H 104 V 70 H 108 V 80 H 116 V 80 H 130 V 104 H 150 V 88 H 164 V 74 H 190 V 74 H 198 V 88 H 210 V 102 H 230 V 84 H 244 V 66 H 272 V 66 H 280 V 84 H 290 V 104 H 312 V 88 H 324 V 76 H 350 V 76 H 360 V 88 H 370 V 102 H 390 V 82 H 406 V 68 H 430 V 68 H 442 V 82 H 450 V 104 H 474 V 90 H 482 V 82 H 494 V 82 H 500 V 90 H 514 V 90 H 530 V 106 H 554 V 94 H 570 V 80 H 596 V 80 H 608 V 94 H 620 V 106 H 640 V 86 H 654 V 70 H 682 V 70 H 696 V 86 H 710 V 102 H 730 V 80 H 746 V 64 H 770 V 64 H 782 V 80 H 790 V 104 H 810 V 84 H 826 V 68 H 852 V 68 H 862 V 84 H 870 V 102 H 892 V 88 H 902 V 78 H 914 V 78 H 920 V 88 H 934 V 88 H 950 V 104 H 970 V 82 H 986 V 66 H 1010 V 66 H 1022 V 82 H 1030 V 102 H 1050 V 86 H 1066 V 72 H 1092 V 72 H 1102 V 86 H 1110 V 104 H 1134 V 90 H 1160 V 78 H 1184 V 90 H 1200 V 90 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 114 H 28 V 98 H 52 V 98 H 70 V 114 H 90 V 104 H 96 V 92 H 118 V 92 H 124 V 104 H 140 V 114 H 160 V 100 H 172 V 84 H 180 V 78 H 192 V 78 H 198 V 84 H 208 V 100 H 220 V 116 H 240 V 102 H 250 V 88 H 280 V 88 H 290 V 102 H 310 V 114 H 330 V 104 H 340 V 92 H 368 V 92 H 378 V 104 H 390 V 114 H 410 V 98 H 422 V 82 H 430 V 72 H 436 V 72 H 442 V 82 H 454 V 98 H 470 V 116 H 490 V 106 H 500 V 96 H 530 V 96 H 540 V 106 H 550 V 114 H 568 V 100 H 574 V 86 H 582 V 86 H 588 V 100 H 620 V 100 H 626 V 86 H 634 V 86 H 640 V 100 H 650 V 114 H 670 V 102 H 682 V 88 H 710 V 88 H 720 V 102 H 730 V 114 H 750 V 100 H 760 V 84 H 788 V 84 H 798 V 100 H 810 V 116 H 830 V 104 H 842 V 90 H 870 V 90 H 880 V 104 H 890 V 114 H 910 V 102 H 920 V 86 H 948 V 86 H 958 V 102 H 970 V 114 H 990 V 98 H 1002 V 82 H 1028 V 82 H 1038 V 98 H 1050 V 116 H 1070 V 104 H 1080 V 92 H 1110 V 92 H 1120 V 104 H 1130 V 114 H 1150 V 100 H 1170 V 88 H 1190 V 100 H 1200 V 114 L 1200 140 Z',
    accentStrokePath:
      'M 0 106 H 1200 M 0 109 H 1200 M 128 46 V 26 M 124 34 H 132 M 126 30 H 130 M 265 38 V 16 M 260 26 H 270 M 262 22 H 268 M 433 72 V 54 M 429 62 H 437 M 580 42 L 568 70 M 580 42 L 604 70 M 632 42 L 608 70 M 632 42 L 644 70 M 708 34 V 14 M 702 24 H 714 M 704 20 H 712 M 758 64 V 42 M 758 46 H 796 M 758 42 L 788 46 M 758 46 H 742 M 742 46 V 52 M 953 36 V 18 M 948 28 H 958 M 950 24 H 956',
    accentFillPath:
      'M 1084 16 H 1096 V 18 H 1100 V 22 H 1104 V 30 H 1100 V 34 H 1096 V 36 H 1084 V 34 H 1080 V 30 H 1076 V 22 H 1080 V 18 H 1084 V 16 Z M 1090 18 H 1086 V 20 H 1082 V 28 H 1086 V 32 H 1090 V 34 H 1094 V 30 H 1092 V 22 H 1094 V 20 H 1090 V 18 Z',
    lights: [
      { id: 'px-b1', x: 126, y: 24, width: 4, height: 4, rx: 0, tone: 'rose' },
      { id: 'px-b2', x: 263, y: 14, width: 4, height: 4, rx: 0, tone: 'rose' },
      { id: 'px-b3', x: 431, y: 52, width: 4, height: 4, rx: 0, tone: 'cyan' },
      { id: 'px-b4', x: 574, y: 40, width: 4, height: 4, rx: 0, tone: 'rose' },
      { id: 'px-b5', x: 630, y: 40, width: 4, height: 4, rx: 0, tone: 'rose' },
      { id: 'px-b6', x: 706, y: 12, width: 4, height: 4, rx: 0, tone: 'rose' },
      { id: 'px-b7', x: 792, y: 44, width: 4, height: 4, rx: 0, tone: 'cyan' },
      { id: 'px-b8', x: 951, y: 16, width: 4, height: 4, rx: 0, tone: 'rose' },
      { id: 'px-w1', x: 102, y: 94, width: 5, height: 5, rx: 0, tone: 'warm' },
      { id: 'px-w2', x: 110, y: 94, width: 5, height: 5, rx: 0, tone: 'warm' },
      { id: 'px-w3', x: 102, y: 102, width: 5, height: 5, rx: 0, tone: 'cyan' },
      { id: 'px-w4', x: 110, y: 102, width: 5, height: 5, rx: 0, tone: 'warm' },
      { id: 'px-w5', x: 262, y: 58, width: 6, height: 6, rx: 0, tone: 'cyan' },
      { id: 'px-w6', x: 270, y: 58, width: 6, height: 6, rx: 0, tone: 'cyan' },
      { id: 'px-w7', x: 254, y: 74, width: 6, height: 6, rx: 0, tone: 'warm' },
      { id: 'px-w8', x: 274, y: 74, width: 6, height: 6, rx: 0, tone: 'rose' },
      { id: 'px-w9', x: 686, y: 74, width: 6, height: 6, rx: 0, tone: 'rose' },
      { id: 'px-w10', x: 706, y: 52, width: 6, height: 6, rx: 0, tone: 'cyan' },
      { id: 'px-w11', x: 854, y: 72, width: 6, height: 6, rx: 0, tone: 'warm' },
      { id: 'px-w12', x: 864, y: 72, width: 6, height: 6, rx: 0, tone: 'warm' },
      { id: 'px-w13', x: 1058, y: 76, width: 6, height: 6, rx: 0, tone: 'warm' },
      { id: 'px-w14', x: 1068, y: 76, width: 6, height: 6, rx: 0, tone: 'cyan' },
    ],
  },
  {
    id: 'COASTAL_HARBOR',
    name: 'Морской берег и маяк',
    shortName: 'Маяк',
    icon: '🌊',
    badge: 'Sea Horizon',
    description:
      'Спокойная береговая линия с маяком на мысе, силуэтами парусов на воде и мягкими волнами.',
    defaultTexture: 'dots',
    defaultMoodId: 'NATURE_ZEN',
    backLayerPath:
      'M 0 140 L 0 88 Q 110 66 230 94 Q 330 112 450 110 Q 760 106 1200 110 L 1200 140 Z',
    midLayerPath:
      'M 0 140 L 0 98 Q 95 82 210 104 Q 390 118 590 112 Q 820 106 1020 114 Q 1120 118 1200 112 L 1200 140 Z',
    frontLayerPath:
      'M 0 140 L 0 104 Q 70 86 135 92 L 146 92 L 150 42 L 162 42 L 166 92 L 185 95 Q 240 104 290 118 Q 410 112 530 118 Q 650 124 770 118 Q 890 112 1010 118 Q 1110 122 1200 116 L 1200 140 Z',
    accentFillPath:
      'M 148 42 H 164 L 156 30 Z M 480 112 L 480 80 L 502 108 Z M 476 112 L 476 86 L 460 108 Z M 760 112 L 760 74 L 786 106 Z M 756 112 L 756 82 L 738 106 Z M 1010 112 L 1010 84 L 1030 108 Z',
    accentStrokePath:
      'M 164 38 L 310 18 M 164 38 L 310 54 M 340 124 Q 400 118 460 124 M 620 126 Q 685 120 750 126 M 900 124 Q 960 118 1020 124',
    lights: [
      { id: 'c-1', x: 152, y: 34, width: 8, height: 8, rx: 4, tone: 'warm' },
      { id: 'c-2', x: 153, y: 56, width: 6, height: 8, rx: 1, tone: 'warm' },
      { id: 'c-3', x: 153, y: 72, width: 6, height: 8, rx: 1, tone: 'warm' },
      { id: 'c-4', x: 86, y: 96, width: 10, height: 6, rx: 1, tone: 'warm' },
      { id: 'c-5', x: 104, y: 98, width: 8, height: 6, rx: 1, tone: 'warm' },
    ],
  },
  {
    id: 'GEOMETRIC_GRID',
    name: 'Геометрический паттерн',
    shortName: 'Паттерн',
    icon: '❖',
    badge: 'CSS Pattern',
    description:
      'Чистый паттерн-режим без силуэта горизонта — только аккуратная матрица точек, сетка или диагональ.',
    defaultTexture: 'grid',
    defaultMoodId: 'THEME_NATIVE',
    backLayerPath: '',
    frontLayerPath: '',
    lights: [],
  },
  {
    id: 'NONE',
    name: 'Без фона (Минимал)',
    shortName: 'Без фона',
    icon: '☁️',
    badge: 'Plain',
    description: 'Стандартный ровный фон рабочего пространства без паттернов и силуэтов.',
    defaultTexture: 'none',
    defaultMoodId: 'THEME_NATIVE',
    backLayerPath: '',
    frontLayerPath: '',
    lights: [],
  },
];

export function getBoardBackgroundPattern(
  id: BoardPatternId | string | null | undefined,
): BoardBackgroundPatternOption {
  return BOARD_BACKGROUND_PATTERNS.find((p) => p.id === id) ?? BOARD_BACKGROUND_PATTERNS[0];
}

export function getBoardBackgroundMood(
  id: BoardBackgroundMoodId | string | null | undefined,
): BoardBackgroundMoodOption {
  return BOARD_BACKGROUND_MOODS.find((m) => m.id === id) ?? BOARD_BACKGROUND_MOODS[0];
}

export function getBoardPatternTexture(
  id: BoardPatternTextureId | string | null | undefined,
): BoardPatternTextureOption {
  return BOARD_PATTERN_TEXTURES.find((t) => t.id === id) ?? BOARD_PATTERN_TEXTURES[0];
}

export function isBoardBackgroundActive(config: BoardBackgroundConfig | null | undefined): boolean {
  if (!config || !config.enabled) return false;
  return config.patternId !== 'NONE' || config.texture !== 'none';
}

export function resolveDefaultBoardBackground(
  board: Pick<TaskBoardView, 'id' | 'slug' | 'keyPrefix' | 'towerElement'>,
): BoardBackgroundConfig {
  const key = `${board.slug} ${board.keyPrefix} ${board.towerElement ?? ''}`.toLowerCase();
  let patternId: BoardPatternId = DEFAULT_BOARD_PATTERN_ID;
  if (key.includes('vibe') || key.includes('vr') || key.includes('air') || key.includes('wind') || key.includes('cyber')) {
    patternId = 'CYBER_METROPOLIS';
  } else if (key.includes('water') || key.includes('wtr')) {
    patternId = 'COASTAL_HARBOR';
  } else if (key.includes('earth') || key.includes('erth') || key.includes('green') || key.includes('zen')) {
    patternId = 'MOUNTAIN_PEAKS';
  } else if (key.includes('genesis') || key.includes('city') || key.includes('urban') || key.includes('core')) {
    patternId = 'URBAN_MINIMAL';
  } else if (key.includes('lemon') || key.includes('lt') || key.includes('fire')) {
    patternId = 'COZY_VALLEY';
  } else {
    const rotating: BoardPatternId[] = [
      'COZY_VALLEY',
      'URBAN_MINIMAL',
      'MOUNTAIN_PEAKS',
      'COASTAL_HARBOR',
    ];
    let hash = 0;
    for (let i = 0; i < board.id.length; i++) {
      hash = (hash * 31 + board.id.charCodeAt(i)) >>> 0;
    }
    patternId = rotating[hash % rotating.length];
  }

  const preset = getBoardBackgroundPattern(patternId);
  return {
    enabled: true,
    patternId,
    texture: preset.defaultTexture,
    moodId: preset.defaultMoodId,
    lightsEnabled: true,
  };
}
