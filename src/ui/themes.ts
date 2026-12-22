// The four personality themes. Each sets colours for light and dark mode, its fonts, how
// rounded and outlined things are, and a set of subject colours so subjects tell apart.
// Text and controls meet WCAG AA contrast against the grounds they sit on.
import type { FontFamilyDefinition } from 'expo-font';

export type ThemeId = 'iyal' | 'seyal' | 'magil' | 'muthal';

/** Colours for one subject: a soft ground, text on it, and a bar or dot. */
export interface SubjectTint {
  bg: string;
  fg: string;
  bar: string;
}

export interface Palette {
  theme: ThemeId;
  dark: boolean;
  bg: string;
  card: string;
  subtle: string;
  text: string;
  muted: string;
  border: string;
  /** Links, selected chips and icons. Also fills; text on it is onPrimary. */
  primary: string;
  onPrimary: string;
  primarySoft: string;
  /** The main button. */
  cta: string;
  onCta: string;
  /** The darker edge under a pressable button, where the theme gives buttons depth. */
  ctaEdge: string;
  /** A second accent: XP and stars in Seyal, gold in Muthal, sunshine in Magil. */
  accent: string;
  onAccent: string;
  highlight: string;
  scrim: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warn: string;
  warnSoft: string;
  subjects: SubjectTint[];
  /** Body and heading fonts, as registered in the root layout. */
  font: string;
  fontDisplay: string;
  /** Corner radius of cards; buttons and chips follow from it. */
  radius: number;
  /** Width and colour of card outlines. Magil draws them in ink. */
  line: number;
  lineColor: string;
  /** How far pressable buttons stand up from the page, in points; 0 is flat. */
  depth: number;
}

const status = {
  light: { highlight: '#FFE08A', scrim: 'rgba(20, 16, 18, 0.45)', success: '#18794E', successSoft: '#E3F5EA', danger: '#B3261E', dangerSoft: '#FDECEA', warn: '#8F5300', warnSoft: '#FFF3D6' },
  dark: { highlight: '#7A5A00', scrim: 'rgba(0, 0, 0, 0.6)', success: '#6FCF97', successSoft: '#173326', danger: '#FF8A80', dangerSoft: '#3D1A1A', warn: '#F2C25B', warnSoft: '#3A2C10' },
};

// ---------- இயல் · Iyal: natural and calm, a soft colour per subject ----------

const iyalLight: Palette = {
  theme: 'iyal', dark: false, ...status.light,
  bg: '#FAF8F6', card: '#FFFFFF', subtle: '#F4EFF1', text: '#1F1A1D', muted: '#6B6168', border: '#ECE6E9',
  primary: '#B0164F', onPrimary: '#FFFFFF', primarySoft: '#FCE8EF',
  cta: '#B0164F', onCta: '#FFFFFF', ctaEdge: '#B0164F', accent: '#C98A1A', onAccent: '#1F1A1D',
  subjects: [
    { bg: '#FCE8EF', fg: '#9C2650', bar: '#C23A66' },
    { bg: '#E3F0FB', fg: '#1F5F99', bar: '#2F7BC0' },
    { bg: '#E2F4EA', fg: '#1E7A4C', bar: '#2E9A62' },
    { bg: '#EEE9FB', fg: '#5B47B0', bar: '#6E59C9' },
    { bg: '#FBF1DF', fg: '#8A5A00', bar: '#C98A1A' },
  ],
  font: 'Atkinson', fontDisplay: 'Atkinson', radius: 18, line: 1, lineColor: '#ECE6E9', depth: 0,
};
const iyalDark: Palette = {
  ...iyalLight, dark: true, ...status.dark,
  bg: '#151013', card: '#1F181C', subtle: '#2B2227', text: '#F5EEF2', muted: '#B9A9B2', border: '#3A2E35',
  primary: '#F48FB1', onPrimary: '#2A0A17', primarySoft: '#43202F', cta: '#F48FB1', onCta: '#2A0A17', ctaEdge: '#F48FB1', accent: '#E0B04A', onAccent: '#1F1A1D',
  subjects: [
    { bg: '#3A1D28', fg: '#F6B3C8', bar: '#E8879F' },
    { bg: '#172A3B', fg: '#A8CFF2', bar: '#7FB5E6' },
    { bg: '#15301F', fg: '#A6E3BF', bar: '#7CCB9C' },
    { bg: '#26203F', fg: '#CBBEF5', bar: '#A897E6' },
    { bg: '#33270F', fg: '#F2D08A', bar: '#E0B04A' },
  ],
  lineColor: '#3A2E35',
};

// ---------- செயல் · Seyal: action. Levels, XP and quests in violet, gold and green ----------

const seyalLight: Palette = {
  theme: 'seyal', dark: false, ...status.light,
  bg: '#F4F1FF', card: '#FFFFFF', subtle: '#EEEAFB', text: '#1B1740', muted: '#5D5880', border: '#E4DFF7',
  primary: '#5B3BF0', onPrimary: '#FFFFFF', primarySoft: '#E9E3FF',
  cta: '#22B573', onCta: '#FFFFFF', ctaEdge: '#178A55', accent: '#FFC93C', onAccent: '#3B2A00',
  success: '#178A55', successSoft: '#DDF6EA',
  subjects: [
    { bg: '#E6F0FF', fg: '#1F5FB8', bar: '#2F9BFF' },
    { bg: '#FFE3EC', fg: '#A3204C', bar: '#FF5C8A' },
    { bg: '#DDF6EA', fg: '#12683F', bar: '#22B573' },
    { bg: '#FFE8D6', fg: '#A33F00', bar: '#FF7A1A' },
    { bg: '#FFF3CC', fg: '#6B4A00', bar: '#E0A500' },
  ],
  font: 'Baloo', fontDisplay: 'Baloo', radius: 20, line: 0, lineColor: '#E4DFF7', depth: 4,
};
const seyalDark: Palette = {
  ...seyalLight, dark: true, ...status.dark,
  bg: '#120F24', card: '#1C1836', subtle: '#26214A', text: '#F1EEFF', muted: '#ADA7D3', border: '#332D5C',
  primary: '#A08BFF', onPrimary: '#140F33', primarySoft: '#2E2766', cta: '#2FD08A', onCta: '#062616', ctaEdge: '#1C9A63', accent: '#FFC93C', onAccent: '#3B2A00',
  success: '#5BE0A2', successSoft: '#123326',
  subjects: [
    { bg: '#172A47', fg: '#A9CCFF', bar: '#4DA8FF' },
    { bg: '#3D1626', fg: '#FFB3C9', bar: '#FF6E98' },
    { bg: '#123326', fg: '#9BEBC5', bar: '#2FD08A' },
    { bg: '#3D2410', fg: '#FFC59A', bar: '#FF8A3D' },
    { bg: '#3A2E0A', fg: '#FFE08A', bar: '#FFC93C' },
  ],
  lineColor: '#332D5C',
};

// ---------- மகிழ் · Magil: joy. Bright colours with ink outlines ----------

const magilLight: Palette = {
  theme: 'magil', dark: false, ...status.light,
  bg: '#FFF7E8', card: '#FFFFFF', subtle: '#FFEFD2', text: '#2B2233', muted: '#6A5A66', border: '#E9D9BF',
  primary: '#C42A63', onPrimary: '#FFFFFF', primarySoft: '#FFE0EA',
  cta: '#FFD23F', onCta: '#2B2233', ctaEdge: '#2B2233', accent: '#12B5A5', onAccent: '#082B27',
  subjects: [
    { bg: '#FFD9D4', fg: '#9A2A22', bar: '#FF6B6B' },
    { bg: '#CFF3EE', fg: '#0B6E64', bar: '#12B5A5' },
    { bg: '#DCEBFF', fg: '#1D5BB8', bar: '#4D9DFF' },
    { bg: '#EBDDFF', fg: '#5B2DB8', bar: '#8E5CF7' },
    { bg: '#FFF1B8', fg: '#6B4A00', bar: '#FFC400' },
  ],
  font: 'Fredoka', fontDisplay: 'Fredoka', radius: 22, line: 2, lineColor: '#2B2233', depth: 3,
};
const magilDark: Palette = {
  ...magilLight, dark: true, ...status.dark,
  bg: '#1E1824', card: '#2A2232', subtle: '#352B3F', text: '#FFF5E8', muted: '#CBB9C6', border: '#4A3D55',
  primary: '#FF8FB1', onPrimary: '#2B0F1A', primarySoft: '#4A2235', cta: '#FFD23F', onCta: '#2B2233', ctaEdge: '#B8901A', accent: '#5FD6C8', onAccent: '#082B27',
  subjects: [
    { bg: '#43201E', fg: '#FFB8B0', bar: '#FF8A80' },
    { bg: '#123B37', fg: '#8EEBDF', bar: '#5FD6C8' },
    { bg: '#192D4A', fg: '#A9CBFF', bar: '#8DBEFF' },
    { bg: '#2E2148', fg: '#D5C0FF', bar: '#C3A6FF' },
    { bg: '#3D3110', fg: '#FFE48A', bar: '#FFD23F' },
  ],
  lineColor: '#FFF5E8',
};

// ---------- முதல் · Muthal: first place. Ink and gold, precise ----------

const muthalDark: Palette = {
  theme: 'muthal', dark: true, ...status.dark,
  bg: '#0B0F17', card: '#131A26', subtle: '#1A2232', text: '#EEF1F6', muted: '#A9B2C2', border: '#232C3B',
  primary: '#D9B25F', onPrimary: '#1A1406', primarySoft: '#2A2414',
  cta: '#D9B25F', onCta: '#1A1406', ctaEdge: '#D9B25F', accent: '#3CCB98', onAccent: '#06241A',
  success: '#3CCB98', successSoft: '#0F241D', danger: '#E0607E', dangerSoft: '#2A1219', warn: '#E0B04A', warnSoft: '#2A2210',
  subjects: [
    { bg: '#0F241D', fg: '#7FE3C0', bar: '#3CCB98' },
    { bg: '#2A2414', fg: '#F0D48F', bar: '#D9B25F' },
    { bg: '#162033', fg: '#A9C4EE', bar: '#6E9BE0' },
    { bg: '#2A1219', fg: '#F0A3B6', bar: '#E0607E' },
    { bg: '#1E2230', fg: '#E6E1D3', bar: '#BFB8A6' },
  ],
  font: 'Inter', fontDisplay: 'Fraunces', radius: 14, line: 1, lineColor: '#232C3B', depth: 0,
};
const muthalLight: Palette = {
  ...muthalDark, dark: false, ...status.light,
  bg: '#F7F4EC', card: '#FFFFFF', subtle: '#EFEBE0', text: '#111827', muted: '#5B6270', border: '#E2DCCB',
  primary: '#7A5C14', onPrimary: '#FFFFFF', primarySoft: '#F3EAD2', cta: '#111827', onCta: '#F3E6C4', ctaEdge: '#111827', accent: '#1E7A5A', onAccent: '#FFFFFF',
  subjects: [
    { bg: '#E2F2EA', fg: '#17664A', bar: '#1E9A6E' },
    { bg: '#F3EAD2', fg: '#6B5112', bar: '#B08A2E' },
    { bg: '#E3EAF5', fg: '#2C4E86', bar: '#4A74B8' },
    { bg: '#F8E3E8', fg: '#8E2A43', bar: '#C24A68' },
    { bg: '#ECEAE4', fg: '#4A4636', bar: '#8F8873' },
  ],
  lineColor: '#E2DCCB',
};

export const THEMES: { id: ThemeId; tamil: string; name: string; about: string; light: Palette; dark: Palette }[] = [
  { id: 'iyal', tamil: 'இயல்', name: 'Iyal', about: 'Natural and calm. A soft colour for each subject.', light: iyalLight, dark: iyalDark },
  { id: 'seyal', tamil: 'செயல்', name: 'Seyal', about: 'Action. Levels, XP, streaks and daily quests.', light: seyalLight, dark: seyalDark },
  { id: 'magil', tamil: 'மகிழ்', name: 'Magil', about: 'Joy. Bright colours and Kuri, your study buddy.', light: magilLight, dark: magilDark },
  { id: 'muthal', tamil: 'முதல்', name: 'Muthal', about: 'First place. Scores, speed and the cut-off.', light: muthalLight, dark: muthalDark },
];

export const paletteFor = (id: ThemeId | undefined, dark: boolean): Palette => {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0];
  return dark ? t.dark : t.light;
};

/** A subject's colours, the same every time for the same name. */
export function subjectTint(c: Palette, subject: string): SubjectTint {
  let h = 0;
  for (const ch of subject) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return c.subjects[h % c.subjects.length];
}

/** Every theme's fonts, loaded once at start. Each family has a regular and a bold face. */
export const FONT_FAMILIES: FontFamilyDefinition[] = [
  {
    fontFamily: 'Atkinson',
    fontDefinitions: [
      { path: require('@expo-google-fonts/atkinson-hyperlegible/400Regular/AtkinsonHyperlegible_400Regular.ttf'), weight: 400 },
      { path: require('@expo-google-fonts/atkinson-hyperlegible/700Bold/AtkinsonHyperlegible_700Bold.ttf'), weight: 700 },
    ],
  },
  {
    fontFamily: 'Baloo',
    fontDefinitions: [
      { path: require('@expo-google-fonts/baloo-thambi-2/500Medium/BalooThambi2_500Medium.ttf'), weight: 400 },
      { path: require('@expo-google-fonts/baloo-thambi-2/800ExtraBold/BalooThambi2_800ExtraBold.ttf'), weight: 700 },
    ],
  },
  {
    fontFamily: 'Fredoka',
    fontDefinitions: [
      { path: require('@expo-google-fonts/fredoka/500Medium/Fredoka_500Medium.ttf'), weight: 400 },
      { path: require('@expo-google-fonts/fredoka/700Bold/Fredoka_700Bold.ttf'), weight: 700 },
    ],
  },
  {
    fontFamily: 'Inter',
    fontDefinitions: [
      { path: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'), weight: 400 },
      { path: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'), weight: 700 },
    ],
  },
  {
    fontFamily: 'Fraunces',
    fontDefinitions: [
      { path: require('@expo-google-fonts/fraunces/500Medium/Fraunces_500Medium.ttf'), weight: 400 },
      { path: require('@expo-google-fonts/fraunces/600SemiBold/Fraunces_600SemiBold.ttf'), weight: 700 },
    ],
  },
];
