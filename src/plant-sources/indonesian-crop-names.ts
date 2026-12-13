import { Injectable } from '@nestjs/common';
import { normalizeName } from './name.util.js';

export type IndonesianCropName = {
  scientific_name: string;
  aliases?: string[];
};

const CROPS: Record<string, IndonesianCropName> = {
  padi: {
    scientific_name: 'Oryza sativa',
    aliases: ['padi sawah', 'padi gogo'],
  },
  jagung: { scientific_name: 'Zea mays' },
  sorgum: { scientific_name: 'Sorghum bicolor' },
  gandum: { scientific_name: 'Triticum aestivum' },
  kedelai: { scientific_name: 'Glycine max' },
  'kacang tanah': { scientific_name: 'Arachis hypogaea' },
  'kacang hijau': { scientific_name: 'Vigna radiata' },
  'kacang panjang': { scientific_name: 'Vigna unguiculata' },
  buncis: { scientific_name: 'Phaseolus vulgaris' },
  kapri: { scientific_name: 'Pisum sativum' },
  'ubi jalar': { scientific_name: 'Ipomoea batatas' },
  singkong: { scientific_name: 'Manihot esculenta', aliases: ['ubi kayu'] },
  kentang: { scientific_name: 'Solanum tuberosum' },
  talas: { scientific_name: 'Colocasia esculenta' },
  ganyong: { scientific_name: 'Canna indica' },
  garut: { scientific_name: 'Maranta arundinacea' },
  sagu: { scientific_name: 'Metroxylon sagu' },
  'bawang merah': { scientific_name: 'Allium cepa' },
  'bawang bombai': { scientific_name: 'Allium cepa' },
  'bawang putih': { scientific_name: 'Allium sativum' },
  'bawang daun': { scientific_name: 'Allium fistulosum' },
  cabai: {
    scientific_name: 'Capsicum annuum',
    aliases: ['cabe', 'cabai merah'],
  },
  'cabai rawit': {
    scientific_name: 'Capsicum frutescens',
    aliases: ['cabe rawit'],
  },
  paprika: { scientific_name: 'Capsicum annuum' },
  tomat: { scientific_name: 'Solanum lycopersicum' },
  terong: { scientific_name: 'Solanum melongena', aliases: ['terung'] },
  mentimun: { scientific_name: 'Cucumis sativus', aliases: ['timun'] },
  semangka: { scientific_name: 'Citrullus lanatus' },
  melon: { scientific_name: 'Cucumis melo' },
  'labu siam': { scientific_name: 'Sechium edule' },
  'labu kuning': { scientific_name: 'Cucurbita moschata' },
  pare: { scientific_name: 'Momordica charantia' },
  oyong: { scientific_name: 'Luffa acutangula' },
  kangkung: { scientific_name: 'Ipomoea aquatica' },
  bayam: { scientific_name: 'Amaranthus tricolor' },
  sawi: { scientific_name: 'Brassica juncea', aliases: ['sawi hijau'] },
  'sawi putih': { scientific_name: 'Brassica chinensis' },
  kubis: {
    scientific_name: 'Brassica oleracea var. capitata',
    aliases: ['kol'],
  },
  brokoli: { scientific_name: 'Brassica oleracea var. italica' },
  'kembang kol': { scientific_name: 'Brassica oleracea var. botrytis' },
  wortel: { scientific_name: 'Daucus carota' },
  lobak: { scientific_name: 'Raphanus sativus' },
  seledri: { scientific_name: 'Apium graveolens' },
  selada: { scientific_name: 'Lactuca sativa var. capitata' },
  okra: { scientific_name: 'Abelmoschus esculentus' },
  kelapa: { scientific_name: 'Cocos nucifera' },
  'kelapa sawit': { scientific_name: 'Elaeis guineensis' },
  tebu: { scientific_name: 'Saccharum officinarum' },
  kopi: { scientific_name: 'Coffea arabica' },
  'kopi arabika': { scientific_name: 'Coffea arabica' },
  'kopi robusta': { scientific_name: 'Coffea canephora' },
  teh: { scientific_name: 'Camellia sinensis' },
  kakao: { scientific_name: 'Theobroma cacao' },
  cengkeh: { scientific_name: 'Syzygium aromaticum' },
  pala: { scientific_name: 'Myristica fragrans' },
  lada: { scientific_name: 'Piper nigrum', aliases: ['merica'] },
  vanili: { scientific_name: 'Vanilla planifolia' },
  'kayu manis': { scientific_name: 'Cinnamomum verum' },
  kunyit: { scientific_name: 'Curcuma longa' },
  jahe: { scientific_name: 'Zingiber officinale' },
  kencur: { scientific_name: 'Kaempferia galanga' },
  temulawak: { scientific_name: 'Curcuma zanthorrhiza' },
  sereh: {
    scientific_name: 'Cymbopogon citratus',
    aliases: ['serai'],
  },
  nilam: { scientific_name: 'Pogostemon cablin' },
  tembakau: { scientific_name: 'Nicotiana tabacum' },
  kapas: { scientific_name: 'Gossypium hirsutum' },
  pisang: { scientific_name: 'Musa acuminata' },
  mangga: { scientific_name: 'Mangifera indica' },
  durian: { scientific_name: 'Durio zibethinus' },
  jeruk: { scientific_name: 'Citrus sinensis' },
  'jeruk nipis': { scientific_name: 'Citrus aurantifolia' },
  alpukat: { scientific_name: 'Persea americana' },
  pepaya: { scientific_name: 'Carica papaya' },
  nanas: { scientific_name: 'Ananas comosus' },
  rambutan: { scientific_name: 'Nephelium lappaceum' },
  salak: { scientific_name: 'Salacca zalacca' },
  duku: { scientific_name: 'Lansium domesticum' },
  manggis: { scientific_name: 'Garcinia mangostana' },
  nangka: { scientific_name: 'Artocarpus heterophyllus' },
  sukun: { scientific_name: 'Artocarpus altilis' },
  'jambu biji': { scientific_name: 'Psidium guajava' },
  markisa: { scientific_name: 'Passiflora edulis' },
  stroberi: { scientific_name: 'Fragaria x ananassa' },
  anggur: { scientific_name: 'Vitis vinifera' },
  'rumput gajah': { scientific_name: 'Pennisetum purpureum' },
  alfalfa: { scientific_name: 'Medicago sativa' },
};

@Injectable()
export class IndonesianCropNames {
  private readonly index = new Map<string, IndonesianCropName>();

  constructor() {
    for (const [name, crop] of Object.entries(CROPS)) {
      this.index.set(normalizeName(name), crop);
      for (const alias of crop.aliases ?? []) {
        this.index.set(normalizeName(alias), crop);
      }
    }
  }

  find(name: string): IndonesianCropName | null {
    return this.index.get(normalizeName(name)) ?? null;
  }
}
