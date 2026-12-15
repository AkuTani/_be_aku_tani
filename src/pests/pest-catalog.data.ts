export interface PestCatalogSource {
  title: string;
  url: string;
}

export interface PestCatalogSeed {
  class_key: string;
  name_id: string;
  scientific_name: string | null;
  category: string;
  is_pest: boolean;
  symptoms: string;
  affected_plants: string;
  organic_solution: string;
  chemical_solution: string;
  prevention: string;
  sources: PestCatalogSource[];
  verified: boolean;
}

const DATASET_SOURCE: PestCatalogSource = {
  title: 'AgroPest-12: A 12-Class Image Dataset of Crop Insects and Pests',
  url: 'https://www.kaggle.com/datasets/rupankarmajumdar/crop-pests-dataset',
};

export const PEST_CATALOG_SEED: PestCatalogSeed[] = [
  {
    class_key: 'Ants',
    name_id: 'Semut',
    scientific_name: 'Formicidae',
    category: 'Serangga',
    is_pest: true,
    symptoms:
      'Kehadiran koloni atau jalur semut di batang, daun, dan sekitar akar. Beberapa spesies melindungi kutu daun dan kutu putih yang menghasilkan madu.',
    affected_plants:
      'Beragam tanaman pangan dan hortikultura. Kerusakan langsung umumnya terbatas, tetapi sering menjadi vektor tidak langsung bagi hama lain.',
    organic_solution:
      'Bersihkan sisa makanan dan gulma, gunakan perangkap manis, serta semprotkan larutan sabun insektisida atau minyak neem pada sarang dan jalur semut sesuai label.',
    chemical_solution:
      'Gunakan umpan atau insektisida yang terdaftar untuk semut sesuai label dan dosis. Hindari menyemprot langsung bagian tanaman yang akan dipanen.',
    prevention:
      'Simpan bahan organik dan pupuk dengan rapat, jaga kebersihan lahan, pangkas gulma, dan pantau koloni di sekitar tanaman.',
    sources: [
      {
        title: 'UC IPM Pest Notes: Ants',
        url: 'https://ipm.ucanr.edu/PMG/PESTNOTES/pn7411.html',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Bees',
    name_id: 'Lebah',
    scientific_name: 'Anthophila',
    category: 'Polinator',
    is_pest: false,
    symptoms:
      'Bukan hama. Lebah adalah polinator yang membantu penyerbukan; tidak ada gejala kerusakan tanaman akibat lebah dewasa.',
    affected_plants:
      'Tidak merusak tanaman. Berperan positif pada banyak tanaman berbunga dan tanaman pangan.',
    organic_solution:
      'Tidak perlu dikendalikan. Hindari insektisida saat tanaman berbunga dan sediakan tanaman bunga atau habitat bersarang di sekitar lahan.',
    chemical_solution:
      'Tidak dianjurkan. Jika terpaksa menggunakan insektisida untuk hama lain, pilih bahan aktif yang selektif dan aplikasikan di luar jam aktif lebah sesuai label.',
    prevention:
      'Lindungi habitat lebah, kurangi pestisida berspektrum luas, dan tanam bunga penutup tanah.',
    sources: [
      {
        title: 'FAO: Pollination',
        url: 'https://www.fao.org/pollination/en/',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Beetles',
    name_id: 'Kumbang',
    scientific_name: null,
    category: 'Serangga',
    is_pest: true,
    symptoms:
      'Beragam tergantung spesies: daun berlubang atau tepinya bergerigi, batang atau buah tergerek, serta akar dan biji simpanan rusak.',
    affected_plants:
      'Sayuran, tanaman buah, tanaman pangan, dan biji-bijian simpanan, tergantung spesies kumbang.',
    organic_solution:
      'Pungut daun dan buah yang terserang, pasang perangkap cahaya atau feromon untuk spesies tertentu, gunakan minyak neem atau sabun insektisida pada serangan ringan, dan jaga musuh alami.',
    chemical_solution:
      'Gunakan insektisida terdaftar yang sesuai dengan spesies sasaran dan stadia (larva/dewasa) mengikuti label. Rotasi bahan aktif untuk mencegah resistensi.',
    prevention:
      'Rotasi tanaman, sanitasi sisa tanaman, pengelolaan tanah sehat, serta penyimpanan biji yang rapat dan kering.',
    sources: [
      {
        title: 'BugGuide (Iowa State University): Order Coleoptera (Beetles)',
        url: 'https://bugguide.net/node/view/60',
      },
      {
        title: 'University of Minnesota Extension: Yard and Garden Insects',
        url: 'https://extension.umn.edu/yard-and-garden-insects',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Caterpillars',
    name_id: 'Ulat',
    scientific_name: null,
    category: 'Serangga',
    is_pest: true,
    symptoms:
      'Daun berlubang atau habis dimakan, tepi daun tidak beraturan, kotoran hijau-hitam (fras) di sekitar bekas gigitan, dan ulat terlihat di balik daun atau pucuk.',
    affected_plants:
      'Kubis dan sayuran daun, tomat, cabai, jagung, padi, dan banyak tanaman hortikultura.',
    organic_solution:
      'Ambil ulat secara manual, pasang perangkap feromon, gunakan Bacillus thuringiensis (Bt) atau minyak neem sesuai label, dan lestarikan musuh alami seperti parasitoid telur/larva.',
    chemical_solution:
      'Jika populasi melampaui ambang ekonomi, gunakan insektisida terdaftar untuk Lepidoptera sesuai label dan aplikasikan saat ulat masih muda. Utamakan bahan aktif yang selektif.',
    prevention:
      'Rotasi tanaman, tanam varietas tahan, pasang jaring pelindung pada persemaian, dan periksa bagian bawah daun secara rutin.',
    sources: [
      {
        title:
          'UC IPM: Loopers (Cabbage Looper & Alfalfa Looper — Foliage Caterpillars)',
        url: 'https://ipm.ucanr.edu/PMG/GARDEN/VEGES/PESTS/loopers.html',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Earthworms',
    name_id: 'Cacing tanah',
    scientific_name: 'Lumbricina',
    category: 'Dekomposer',
    is_pest: false,
    symptoms:
      'Bukan hama. Cacing tanah menggemburkan tanah, mencampur bahan organik, dan meningkatkan infiltrasi air serta siklus hara.',
    affected_plants:
      'Tidak merusak tanaman. Bermanfaat bagi kesuburan tanah dan perakaran tanaman.',
    organic_solution:
      'Tidak perlu dikendalikan. Pertahankan bahan organik, mulsa, dan kelembapan tanah untuk mendukung populasi cacing tanah.',
    chemical_solution:
      'Tidak dianjurkan. Hindari pestisida dan pupuk kimia berlebih yang dapat menurunkan populasi cacing tanah.',
    prevention:
      'Tambahkan kompos atau pupuk organik matang, kurangi pengolahan tanah berlebih, dan jaga tutupan tanah.',
    sources: [
      {
        title: 'FAO: Soils Portal',
        url: 'https://www.fao.org/soils-portal/en/',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Earwigs',
    name_id: 'Cocopet',
    scientific_name: 'Dermaptera',
    category: 'Serangga',
    is_pest: true,
    symptoms:
      'Lubang kecil tidak beraturan pada daun muda, bunga, atau buah. Aktif pada malam hari dan bersembunyi di tempat lembap seperti celah mulsa atau buah.',
    affected_plants:
      'Sayuran daun, tanaman hias, dan buah lunak seperti tomat dan stroberi.',
    organic_solution:
      'Pasang perangkap pot atau koran gulung berisi jerami lembap lalu pindahkan, jaga lahan tidak terlalu lembap, dan gunakan sabun insektisida atau minyak neem pada serangan ringan.',
    chemical_solution:
      'Jarang diperlukan. Bila perlu gunakan insektisida terdaftar untuk cocopet sesuai label dan aplikasikan ke tempat persembunyian pada malam hari.',
    prevention:
      'Kurangi mulsa tebal yang lembap di dekat tanaman muda, buang sisa tanaman, dan perbaiki drainase.',
    sources: [
      {
        title: 'UC IPM Pest Notes: Earwigs (Management Guidelines)',
        url: 'https://ipm.ucanr.edu/PMG/PESTNOTES/pn74102.html',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Grasshoppers',
    name_id: 'Belalang',
    scientific_name: 'Caelifera',
    category: 'Serangga',
    is_pest: true,
    symptoms:
      'Daun, pucuk, dan batang muda bergerigi atau terpotong. Serangan berat dapat menggundulkan tanaman dan biasanya meningkat pada siang hari yang panas.',
    affected_plants:
      'Padi, jagung, sayuran, dan padang rumput. Serangan sering meningkat pada musim kemarau.',
    organic_solution:
      'Kumpulkan belalang dewasa dan kelompok telur secara manual, gunakan perangkap umpan atau jaring, dan semprotkan minyak neem atau sabun insektisida pada nimfa.',
    chemical_solution:
      'Untuk wabah, gunakan insektisida terdaftar untuk belalang sesuai label. Aplikasikan pagi atau sore saat belalang kurang aktif dan hindari penyemprotan saat tanaman berbunga.',
    prevention:
      'Bersihkan gulma dan rumput tinggi di sekitar lahan, olah tanah untuk memutus siklus telur, dan pantau populasi setelah hujan pertama.',
    sources: [
      {
        title: 'UC IPM Pest Notes: Grasshoppers (Management Guidelines)',
        url: 'https://ipm.ucanr.edu/PMG/PESTNOTES/pn74103.html',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Moths',
    name_id: 'Ngengat',
    scientific_name: 'Lepidoptera',
    category: 'Serangga',
    is_pest: true,
    symptoms:
      'Ngengat dewasa umumnya tidak merusak. Larva (ulat) memakan daun, pucuk, buah, atau biji; gejalanya lubang daun, buah berlubang, atau benang sutra di sekitar bekas gigitan.',
    affected_plants: 'Tomat, cabai, kubis, jagung, padi, dan tanaman buah.',
    organic_solution:
      'Pasang perangkap feromon atau lampu untuk memantau ngengat, ambil larva secara manual, gunakan Bt atau minyak neem, dan lestarikan parasitoid.',
    chemical_solution:
      'Gunakan insektisida terdaftar untuk larva Lepidoptera sesuai label saat populasi melewati ambang. Aplikasikan sore hari ketika larva aktif.',
    prevention:
      'Rotasi tanaman, sanitasi sisa panen, perangkap pemantauan, dan tanam serempak untuk mengurangi sumber infestasi.',
    sources: [
      {
        title:
          'UC IPM: Armyworms (Lepidoptera: Noctuidae — Leaf & Fruit Feeding Larvae)',
        url: 'https://ipm.ucanr.edu/PMG/GARDEN/VEGES/PESTS/armyworm.html',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Slugs',
    name_id: 'Siput tanpa cangkang',
    scientific_name: null,
    category: 'Moluska',
    is_pest: true,
    symptoms:
      'Daun berlubang besar tidak beraturan, jejak lendir mengkilap di daun dan tanah, serta kerusakan terutama pada malam hari atau cuaca lembap.',
    affected_plants:
      'Sayuran daun seperti selada dan kubis, bibit muda, stroberi, dan tanaman hias.',
    organic_solution:
      'Kumpulkan manual saat malam, pasang perangkap bir atau papan lembap, taburkan abu kayu atau diatomaceous earth di sekitar bedengan sesuai label, dan jaga drainase.',
    chemical_solution:
      'Gunakan moluskisida terdaftar (misalnya berbahan aktif ferric phosphate) sesuai label. Hindari aplikasi berlebihan di dekat sumber air.',
    prevention:
      'Kurangi kelembapan berlebih, atur jarak tanam, buang papan atau sisa tanaman yang lembap, dan tanam bibit yang lebih besar sebelum dipindah.',
    sources: [
      {
        title: 'UC IPM Pest Notes: Snails and Slugs',
        url: 'https://ipm.ucanr.edu/PMG/PESTNOTES/pn7427.html',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Snails',
    name_id: 'Siput bercangkang',
    scientific_name: 'Gastropoda',
    category: 'Moluska',
    is_pest: true,
    symptoms:
      'Daun dan buah berlubang tidak beraturan, bekas gigitan pada tepi daun, lendir di permukaan tanaman, dan aktif terutama setelah hujan atau malam hari.',
    affected_plants:
      'Sayuran daun, sawi, kubis, buah-buahan rendah, dan tanaman hias.',
    organic_solution:
      'Ambil siput secara manual, pasang perangkap, gunakan penghalang tembaga atau abu di sekitar tanaman, dan manfaatkan predator alami seperti bebek atau burung.',
    chemical_solution:
      'Gunakan moluskisida terdaftar seperti ferric phosphate sesuai label. Aplikasikan pada malam hari atau setelah hujan dan jauh dari sumber air.',
    prevention:
      'Perbaiki drainase, kurangi tempat persembunyian lembap, pangkas bagian bawah tanaman, dan pungut siput sebelum musim tanam.',
    sources: [
      {
        title: 'UC IPM Pest Notes: Snails and Slugs',
        url: 'https://ipm.ucanr.edu/PMG/PESTNOTES/pn7427.html',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Wasps',
    name_id: 'Tawon',
    scientific_name: 'Vespidae',
    category: 'Predator',
    is_pest: false,
    symptoms:
      'Bukan hama tanaman. Tawon predator memangsa ulat dan serangga lain. Sarang di sekitar rumah dapat menjadi risiko sengatan, bukan kerusakan tanaman.',
    affected_plants:
      'Tidak merusak tanaman. Beberapa spesies membantu mengendalikan hama secara alami.',
    organic_solution:
      'Biarkan sarang yang jauh dari aktivitas manusia. Jika perlu dipindahkan, gunakan jasa profesional. Hindari insektisida agar tawon predator tetap ada.',
    chemical_solution:
      'Tidak dianjurkan untuk tanaman. Pengendalian sarang di sekitar pemukiman sebaiknya dilakukan profesional dengan insektisida terdaftar dan alat pelindung diri.',
    prevention:
      'Tutup celah bangunan, kelola sampah makanan, dan hindari mengganggu sarang.',
    sources: [
      {
        title: 'UC IPM: Pest Notes',
        url: 'https://ipm.ucanr.edu/',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
  {
    class_key: 'Weevils',
    name_id: 'Kumbang moncong',
    scientific_name: 'Curculionoidea',
    category: 'Serangga',
    is_pest: true,
    symptoms:
      'Daun bertepi bergerigi seperti digigit dari tepi. Larva menggerek akar, umbi, batang, atau biji simpanan; pada biji simpanan tampak lubang bulat kecil.',
    affected_plants:
      'Kacang-kacangan simpanan, biji-bijian, pisang, kelapa sawit, serta beberapa umbi dan sayuran.',
    organic_solution:
      'Buang dan musnahkan bahan simpanan yang terserang, jemur biji, gunakan perangkap, dan aplikasikan minyak neem atau diatomaceous earth pada biji simpanan sesuai label.',
    chemical_solution:
      'Untuk gudang, gunakan fumigan atau insektisida terdaftar oleh petugas berkompeten. Untuk lahan, gunakan insektisida sesuai label dan target spesies.',
    prevention:
      'Simpan biji dalam wadah kedap udara dengan kadar air rendah, sanitasi gudang, rotasi tanaman, dan gunakan varietas tahan bila tersedia.',
    sources: [
      {
        title: 'UC IPM: Weevils (Snout Beetles — Family Curculionidae)',
        url: 'https://ipm.ucanr.edu/PMG/GARDEN/FLOWERS/INVERT/weevil.html',
      },
      DATASET_SOURCE,
    ],
    verified: true,
  },
];
