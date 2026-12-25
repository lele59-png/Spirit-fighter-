import { SpiritId } from '../types/game.ts';

export type FaceVisualTier = 'asal' | 'bangkit' | 'agung';

export interface SpiritFaceForm {
  level: number;
  tier: FaceVisualTier;
  tierLabel: string;
  faceName: string;
  trait: string;
  portraitUrl: string;
  accentHex: string;
  secondaryHex: string;
  glowHex: string;
  filterCss: string;
  frameBorderHex: string;
}

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function getAgeByYear(birthYear?: number | null): number | null {
  if (!birthYear || !Number.isFinite(birthYear)) return null;
  const age = getCurrentYear() - Math.floor(birthYear);
  if (age < 0 || age > 120) return null;
  return age;
}

const SPIRIT_ART_TIERS: Record<SpiritId, { base: string; awakened: string; supreme: string }> = {
  guruh: {
    base: '/src/assets/images/spirit_face_guruh_1798201751301.jpg',
    awakened: '/src/assets/images/spirit_guruh_awakened_1798207874159.jpg',
    supreme: '/src/assets/images/spirit_guruh_supreme_1798207901020.jpg',
  },
  bayang: {
    base: '/src/assets/images/spirit_face_bayang_1798201753801.jpg',
    awakened: '/src/assets/images/spirit_bayang_awakened_1798207876854.jpg',
    supreme: '/src/assets/images/spirit_bayang_supreme_1798207902858.jpg',
  },
  bara: {
    base: '/src/assets/images/spirit_face_bara_1798201753207.jpg',
    awakened: '/src/assets/images/spirit_bara_awakened_1798207876904.jpg',
    supreme: '/src/assets/images/spirit_bara_supreme_1798207902805.jpg',
  },
  benteng: {
    base: '/src/assets/images/spirit_face_benteng_1798201754125.jpg',
    awakened: '/src/assets/images/spirit_benteng_awakened_1798207876550.jpg',
    supreme: '/src/assets/images/spirit_benteng_supreme_1798207903156.jpg',
  },
  panah: {
    base: '/src/assets/images/spirit_face_panah_1798201753635.jpg',
    awakened: '/src/assets/images/spirit_panah_awakened_1798207878391.jpg',
    supreme: '/src/assets/images/spirit_panah_supreme_1798207903114.jpg',
  },
};

interface PaletteTier {
  accentHex: string;
  secondaryHex: string;
  glowRgb: string;
  frameHex: string;
}

const SPIRIT_PALETTES: Record<SpiritId, { base: PaletteTier; awakened: PaletteTier; supreme: PaletteTier }> = {
  guruh: {
    base: { accentHex: '#a855f7', secondaryHex: '#f59e0b', glowRgb: '168,85,247', frameHex: '#7e22ce' },
    awakened: { accentHex: '#c084fc', secondaryHex: '#facc15', glowRgb: '192,132,252', frameHex: '#a855f7' },
    supreme: { accentHex: '#facc15', secondaryHex: '#ef4444', glowRgb: '250,204,21', frameHex: '#eab308' },
  },
  bayang: {
    base: { accentHex: '#ef4444', secondaryHex: '#94a3b8', glowRgb: '239,68,68', frameHex: '#991b1b' },
    awakened: { accentHex: '#f43f5e', secondaryHex: '#fda4af', glowRgb: '244,63,94', frameHex: '#dc2626' },
    supreme: { accentHex: '#fb7185', secondaryHex: '#fde047', glowRgb: '220,38,38', frameHex: '#f43f5e' },
  },
  bara: {
    base: { accentHex: '#f59e0b', secondaryHex: '#38bdf8', glowRgb: '245,158,11', frameHex: '#b45309' },
    awakened: { accentHex: '#fb923c', secondaryHex: '#7dd3fc', glowRgb: '251,146,60', frameHex: '#ea580c' },
    supreme: { accentHex: '#fde047', secondaryHex: '#f97316', glowRgb: '253,224,71', frameHex: '#facc15' },
  },
  benteng: {
    base: { accentHex: '#10b981', secondaryHex: '#d97706', glowRgb: '16,185,129', frameHex: '#047857' },
    awakened: { accentHex: '#34d399', secondaryHex: '#facc15', glowRgb: '52,211,153', frameHex: '#10b981' },
    supreme: { accentHex: '#fde047', secondaryHex: '#2dd4bf', glowRgb: '250,204,21', frameHex: '#d97706' },
  },
  panah: {
    base: { accentHex: '#22d3ee', secondaryHex: '#e2e8f0', glowRgb: '34,211,238', frameHex: '#0e7490' },
    awakened: { accentHex: '#67e8f9', secondaryHex: '#a5f3fc', glowRgb: '103,232,249', frameHex: '#06b6d4' },
    supreme: { accentHex: '#fde047', secondaryHex: '#67e8f9', glowRgb: '250,204,21', frameHex: '#38bdf8' },
  },
};

const LEVEL_FILTERS: string[] = [
  'contrast(1.02) saturate(1.0)',
  'contrast(1.06) saturate(1.06) brightness(1.02)',
  'contrast(1.1) saturate(1.1) brightness(1.03)',
  'contrast(1.04) saturate(1.04)',
  'contrast(1.08) saturate(1.1) brightness(1.02)',
  'contrast(1.12) saturate(1.14) brightness(1.03)',
  'contrast(1.05) saturate(1.06)',
  'contrast(1.08) saturate(1.1) brightness(1.02)',
  'contrast(1.12) saturate(1.15) brightness(1.04)',
  'contrast(1.15) saturate(1.18) brightness(1.06)',
];

const SPIRIT_FACE_NAMES: Record<SpiritId, { name: string; trait: string }[]> = {
  guruh: [
    { name: 'Wajah Pemuda Petir', trait: 'Rupa asal Sang Guruh dengan aura ungu-emas petir astral.' },
    { name: 'Sorotan Kilat Ungu', trait: 'Pancaran mata astral semakin tajam bersedia menghentam.' },
    { name: 'Sinar Halilintar', trait: 'Tenaga guruh berdenyut kuat di sekitar mahkota asal.' },
    { name: 'Guruh Bangkit', trait: 'Wajah baru berevolusi dengan jalur kilat dan zirah baharu.' },
    { name: 'Guruh Ribut Astral', trait: 'Aura petir ungu-emas menyelimuti seluruh raut wajah.' },
    { name: 'Panglima Halilintar', trait: 'Tatapan perang sang pahlawan petir mencapai kemuncak awal.' },
    { name: 'Maharaja Guruh', trait: 'Wujud agung bermahkota petir emas yang membelah langit.' },
    { name: 'Guruh Gerhana', trait: 'Pancaran emas dan ungu bergabung dalam aura gerhana.' },
    { name: 'Penakluk Badai', trait: 'Wajah diraja bersinar megah menundukkan seluruh arena.' },
    { name: 'Sang Guruh Requiem', trait: 'Bentuk muktamad tuhan petir astral bertaraf mitos.' },
  ],
  bayang: [
    { name: 'Topeng Sabit Asal', trait: 'Rupa asal Bayang Keris bertopeng separuh dengan tanduk sabit.' },
    { name: 'Renungan Merah Gelap', trait: 'Sorotan mata crimson tajam menembusi kabus malam.' },
    { name: 'Aura Malam Berdarah', trait: 'Tenaga bayang menyala di tepi topeng pembunuh.' },
    { name: 'Siluman Bangkit', trait: 'Wajah baharu lebih bengis dengan nyalaan sabit bayang.' },
    { name: 'Sabit Bayang Membara', trait: 'Api merah-hitam menyelubungi tanduk sabit asal.' },
    { name: 'Pembunuh Gerhana', trait: 'Aura gelap semakin pekat mencengkam musuh di hadapan.' },
    { name: 'Raja Sabit Agung', trait: 'Wujud agung penuai roh bermahkota sabit berdarah.' },
    { name: 'Bulan Merah Bayang', trait: 'Cahaya bulan gerhana membingkai topeng perang.' },
    { name: 'Maharaja Siluman', trait: 'Wajah perang berkilau emas-crimson penuh kewibawaan.' },
    { name: 'Bayang Keris Abadi', trait: 'Bentuk muktamad penuai bayang bertaraf mitos.' },
  ],
  bara: [
    { name: 'Penyihir Suria Asal', trait: 'Rupa asal Bara Langit bersama halo rune matahari biru-emas.' },
    { name: 'Cahaya Rune Api', trait: 'Simbol matahari di sekeliling wajah bersinar lebih terang.' },
    { name: 'Nyalaan Suria Awal', trait: 'Bara biru-emas mula memancar daripada mata sang penyihir.' },
    { name: 'Bara Bangkit', trait: 'Wajah baharu bermahkota api suria dan rune bercahaya.' },
    { name: 'Komet Rune Biru', trait: 'Lingkaran sihir berapi berputar laju di sekeliling kepala.' },
    { name: 'Surya Membara', trait: 'Panas matahari menyalakan setiap urat rune di wajah.' },
    { name: 'Maharaja Suria', trait: 'Wujud agung bersinar keemasan dengan halo suria berganda.' },
    { name: 'Supernova Suria', trait: 'Aura bintang menyala hebat memancar di belakang wajah.' },
    { name: 'Penguasa Komet', trait: 'Rupa diraja penyihir matahari berkuasa penuh.' },
    { name: 'Bara Langit Requiem', trait: 'Bentuk muktamad dewa bintang suria bertaraf mitos.' },
  ],
  benteng: [
    { name: 'Kolosus Zamrud Asal', trait: 'Rupa asal Benteng Besi bermahkota ukiran emas zamrud.' },
    { name: 'Sinar Batu Zamrud', trait: 'Ukiran purba di dahi zamrud mula memancarkan cahaya.' },
    { name: 'Perisai Zamrud Hidup', trait: 'Aura batu kuno semakin kukuh dan menyilaukan.' },
    { name: 'Benteng Bangkit', trait: 'Wajah baharu berukir rune zamrud dan perisai emas.' },
    { name: 'Kolosus Rune Hijau', trait: 'Tenaga bumi mengalir terang di retakan wajah batu.' },
    { name: 'Titan Pelindung', trait: 'Raut gergasi semakin megah menahan sebarang serangan.' },
    { name: 'Maharaja Bastion', trait: 'Wujud agung kolosus zamrud-emas bertajuk diraja.' },
    { name: 'Kubu Emas Abadi', trait: 'Aura perisai emas membingkai wajah batu kebal.' },
    { name: 'Benteng Legenda', trait: 'Rupa perang purba yang tidak mampu dipecahkan.' },
    { name: 'Benteng Besi Mitos', trait: 'Bentuk muktamad penjaga kubu agung bertaraf mitos.' },
  ],
  panah: [
    { name: 'Pemanah Sian Asal', trait: 'Rupa asal Panah Roh bersayap perak dan monokel sasaran.' },
    { name: 'Kunci Bidikan Sian', trait: 'Lensa sasaran mata kanan menyala mengunci musuh.' },
    { name: 'Sayap Bintang Awal', trait: 'Cahaya perak-sian menajamkan raut pemanah.' },
    { name: 'Panah Bangkit', trait: 'Wajah baharu bersayap cahaya astral dan bidikan cakerawala.' },
    { name: 'Retikel Bintang', trait: 'Pancaran laser sian menghiasi lensa pemanah.' },
    { name: 'Pemanah Astral', trait: 'Fokus tajam dengan aura bintang mengelilingi kepala.' },
    { name: 'Maharaja Cakerawala', trait: 'Wujud agung bersayap emas-sian bak penguasa langit.' },
    { name: 'Nova Bidikan Emas', trait: 'Aura kosmik emas membingkai topeng pemanah.' },
    { name: 'Penakluk Bintang', trait: 'Rupa diraja penembak laser dengan kilauan angkasa.' },
    { name: 'Panah Roh Sovereign', trait: 'Bentuk muktamad pemanah cakerawala bertaraf mitos.' },
  ],
};

export function getSpiritFaceForm(spiritId: SpiritId, rawLevel = 1): SpiritFaceForm {
  const level = Math.max(1, Math.min(10, Math.floor(rawLevel || 1)));
  const idx = level - 1;
  const info = SPIRIT_FACE_NAMES[spiritId][idx];
  const arts = SPIRIT_ART_TIERS[spiritId];
  const palettes = SPIRIT_PALETTES[spiritId];

  const tier: FaceVisualTier = level >= 7 ? 'agung' : level >= 4 ? 'bangkit' : 'asal';
  const tierLabel = tier === 'agung' ? 'Agung' : tier === 'bangkit' ? 'Bangkit' : 'Asal';
  const portraitUrl =
    tier === 'agung' ? arts.supreme : tier === 'bangkit' ? arts.awakened : arts.base;
  const pal =
    tier === 'agung' ? palettes.supreme : tier === 'bangkit' ? palettes.awakened : palettes.base;

  const glowAlpha = 0.16 + ((level - 1) % 3) * 0.12 + (tier === 'agung' ? 0.16 : tier === 'bangkit' ? 0.08 : 0);

  return {
    level,
    tier,
    tierLabel,
    faceName: info.name,
    trait: info.trait,
    portraitUrl,
    accentHex: pal.accentHex,
    secondaryHex: pal.secondaryHex,
    glowHex: `rgba(${pal.glowRgb},${glowAlpha.toFixed(2)})`,
    filterCss: LEVEL_FILTERS[idx],
    frameBorderHex: pal.frameHex,
  };
}
