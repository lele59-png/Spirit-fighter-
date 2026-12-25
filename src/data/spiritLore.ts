import { SpiritId } from '../types/game.ts';

export interface SpiritLoreStory {
  title: string;
  originStory: string;
  oathQuote: string;
  bondStory: string;
  combatStyle: string;
  prophecy: string;
}

export const SPIRIT_LORE: Record<SpiritId, SpiritLoreStory> = {
  guruh: {
    title: 'Raja Petir Dari Langit Pecah',
    originStory:
      'Lahir daripada rekahan ribut astral yang membakar menara purba selama tujuh malam, Sang Guruh ialah roh penumbuk petir yang hanya tunduk kepada jiwa yang tidak mengenal gentar.',
    oathQuote: 'Tiada perisai yang kekal apabila guruhku melaung.',
    bondStory:
      'Aura wajahmu membangkitkan denyutan kilat dalam darahnya. Setiap kali kamu menyeru namanya, masa di sekitar medan tempur terasa berhenti seketika sebelum tumbukan kilat meletus.',
    combatStyle:
      'Petarung barisan hadapan yang menghentam musuh dengan kombo tumbukan kilat bertubi-tubi, lompatan petir jarak dekat, dan ribut elektrik pemusnah kawasan luas.',
    prophecy:
      'Di arena 5v5, kamu ditakdirkan menguasai Top Lane dan menghancurkan benteng musuh dengan kekuatan badai.',
  },
  bayang: {
    title: 'Pemburu Sabit Gerhana Darah',
    originStory:
      'Ditempa daripada bayang-bayang pertempuran yang dilupakan di bawah bulan berdarah, Bayang Keris bergerak tanpa suara dan meninggalkan hanya garisan merah sebelum musuh rebah.',
    oathQuote: 'Satu langkah di belakangmu, dan nafasmu menjadi milikku.',
    bondStory:
      'Pandanganmu memantulkan ketajaman bayang malam. Roh ini memilihmu sebagai perumah untuk memburu sasaran terkuat musuh dari kegelapan sebelum mereka sempat bertindak.',
    combatStyle:
      'Pembunuh pantas berkerosakan kritikal tinggi yang meluncur pantas ke sasaran, menetak dengan sabit bayang, dan mengunci musuh dalam penjara seribu keris.',
    prophecy:
      'Di arena 5v5, kamu ialah mimpi ngeri di Jungle dan Mid Lane — muncul sekelip mata, menghilang tanpa jejak.',
  },
  bara: {
    title: 'Pewaris Api Matahari Terlarang',
    originStory:
      'Bangkit dari kawah gunung berapi abadi yang menyinari langit malam menjadi merah menyala, Bara Langit membawa kemarahan matahari purba yang mampu meleburkan seluruh medan perang.',
    oathQuote: 'Biarlah arena menjadi abu di bawah nyalaanku.',
    bondStory:
      'Semangat membara pada wajahmu menyalakan semula teras suria di dadanya. Setiap seruanmu menurunkan hujan meteor yang mengubah bumi menjadi gelanggang neraka.',
    combatStyle:
      'Ahli sihir jarak jauh yang mengawal ruang dengan letupan bola suria, lingkaran api membakar, dan komet gergasi yang meranapkan kumpulan musuh.',
    prophecy:
      'Di arena 5v5, kamu memerintah Mid Lane dengan kuasa api yang membakar barisan musuh dari kejauhan.',
  },
  benteng: {
    title: 'Kolosus Batu Zamrud Abadi',
    originStory:
      'Tergali dari dasar bumi purba ketika tembok kerajaan runtuh, Benteng Besi bangkit sebagai penjaga terakhir yang tidak pernah berundur walau diserang ratusan musuh.',
    oathQuote: 'Selagi aku berdiri, tiada satu pun sekutuku akan jatuh.',
    bondStory:
      'Keteguhan yang terpancar daripada wajahmu seiras sumpah purba kolosus ini. Ia menyelubungi tubuhmu dengan perisai batu yang kebal dan menggegarkan bumi setiap kali diseru.',
    combatStyle:
      'Perisai utama pasukan dengan HP dan pertahanan tertinggi — merempuh barisan musuh, menghentam bumi menghasilkan gempa, serta memberi perlindungan besar kepada diri.',
    prophecy:
      'Di arena 5v5, kamu berdiri di hadapan sebagai kubu besi yang menentukan kemenangan setiap pertarungan berpasukan.',
  },
  panah: {
    title: 'Pemanah Bintang Cakerawala',
    originStory:
      'Terbentuk daripada serpihan bintang yang jatuh menembusi malam berdarah, Panah Roh tidak pernah terlepas daripada sasaran yang telah dikunci oleh mata batinnya.',
    oathQuote: 'Sejauh mana pun kau lari, takdirku tetap menembusimu.',
    bondStory:
      'Ketelitian dan fokus daripada potretmu membuka bidikan cakerawalanya. Setiap tarikan busurnya melepaskan cahaya laser bintang yang merentasi seluruh arena.',
    combatStyle:
      'Penembak jarak jauh paling mematikan — menyerang musuh sebelum mereka mampu menghampiri, menurunkan hujan panah roh, dan menembak pancaran takdir melampau.',
    prophecy:
      'Di arena 5v5, kamu menjadi penentu di Bot Lane dengan tembakan tepat yang menumbangkan menara dan ketua musuh dari jauh.',
  },
};
