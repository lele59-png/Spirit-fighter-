export type AppLanguage = 'ms' | 'en' | 'id' | 'ja';

export const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  ms: 'Bahasa Melayu',
  en: 'English',
  id: 'Bahasa Indonesia',
  ja: '日本語',
};

export interface UITranslations {
  gameTitle: string;
  gameSubtitle: string;
  startPlay: string;
  rosterUpgrade: string;
  leaderboard: string;
  signInGoogle: string;
  signOut: string;
  offlineReady: string;
  onlineSynced: string;
  modeRanked: string;
  modeRankedDesc: string;
  modeClassic: string;
  modeClassicDesc: string;
  modeTraining: string;
  modeTrainingDesc: string;
  playOffline: string;
  playOnline: string;
  coinsLabel: string;
  diamondsLabel: string;
  rankLabel: string;
  starsLabel: string;
  controlsHint: string;
  spiritRosterTitle: string;
  spiritHelperNote: string;
  upgradeWithDiamond: string;
  maxLevel: string;
  buySkinWithCoin: string;
  equipSkin: string;
  equipped: string;
  latestSkillTitle: string;
  buySkillWithCoin: string;
  useLatestSkill: string;
  usingDefaultUlt: string;
  threeBasicSkills: string;
  lobbyTitle: string;
  roomCodeLabel: string;
  createRoom: string;
  quickMatch: string;
  joinRoom: string;
  startMatchNow: string;
  botBackfillHint: string;
  blueTeam: string;
  redTeam: string;
  back: string;
  victory: string;
  defeat: string;
  playAgain: string;
  returnLobby: string;
  paused: string;
  resume: string;
  exitMatch: string;
  recallBtn: string;
  attackBtn: string;
  shopTitle: string;
  trainingTools: string;
  addGold: string;
  levelUp: string;
  resetCd: string;
  spawnWave: string;
  respawning: string;
  soundOn: string;
  soundOff: string;
  languageLabel: string;
  yourPlayerId: string;
  copyId: string;
  copied: string;
  joinFriendHint: string;
  playerNameLabel: string;
  cameraRegisterBtn: string;
  cameraTitle: string;
  cameraHint: string;
  captureAndSummon: string;
  heroNameLabel: string;
  randomSpiritResult: string;
  retakePhoto: string;
  confirmHero: string;
  cameraUnavailable: string;
  loginRequiredTitle: string;
  loginRequiredDesc: string;
  loginGoogleCta: string;
  loginChecking: string;
  loginErrorPopup: string;
  rotateTitle: string;
  rotateDesc: string;
  lockLandscapeBtn: string;
  skinStudioTitle: string;
  simIdle: string;
  simWalk: string;
  simAttack: string;
  simTestSkill: string;
  simFreeBadge: string;
  ownedLabel: string;
  notOwnedLabel: string;
  previewSkinBtn: string;
  dragRotateHint: string;
}

export const TRANSLATIONS: Record<AppLanguage, UITranslations> = {
  ms: {
    gameTitle: 'Spirit Fighter',
    gameSubtitle: 'Arena Roh Penjaga 5v5',
    startPlay: 'Masuk Medan 5v5',
    rosterUpgrade: 'Daftar Roh & Naik Taraf',
    leaderboard: 'Carta Ranked',
    signInGoogle: 'Log Masuk Google',
    signOut: 'Log Keluar',
    offlineReady: 'Mod Luar Talian Sedia',
    onlineSynced: 'Awan Disegerakkan',
    modeRanked: 'Mod Ranked',
    modeRankedDesc: '5v5 kompetitif · Naik Bintang & Ganjaran Berlian Tinggi',
    modeClassic: 'Mod Classic',
    modeClassicDesc: '5v5 santai · Kumpul Syiling & Berlian',
    modeTraining: 'Mod Training',
    modeTrainingDesc: '5v5 latihan · Uji 3 Skill Roh & Emas Pantas',
    playOffline: 'Main Offline (Lawan Bot)',
    playOnline: 'Main Online (Multiplayer + Bot)',
    coinsLabel: 'Syiling',
    diamondsLabel: 'Berlian',
    rankLabel: 'Pangkat',
    starsLabel: 'Bintang',
    controlsHint: 'WASD / Klik Gerak · Space Serang · 1/2/3 Seru Roh Penjaga · B Pulang · Esc Jeda',
    spiritRosterTitle: 'Daftar Gambar Muka Roh Penjaga',
    spiritHelperNote: 'Roh Penjaga hanya pembantu perlawanan — ia muncul setiap kali anda memanggil skill!',
    upgradeWithDiamond: 'Naik Taraf Roh',
    maxLevel: 'Tahap Maksimum',
    buySkinWithCoin: 'Beli Skin',
    equipSkin: 'Pakai Skin',
    equipped: 'Dipakai',
    latestSkillTitle: 'Skill Terbaru (Kebangkitan)',
    buySkillWithCoin: 'Beli Skill Terbaru',
    useLatestSkill: 'Aktifkan Skill Terbaru',
    usingDefaultUlt: 'Aktifkan Skill Asal',
    threeBasicSkills: '3 Skill Asas Seruan Roh',
    lobbyTitle: 'Bilik Perlawanan Online 5v5',
    roomCodeLabel: 'Kod Bilik',
    createRoom: 'Cipta Bilik Baru',
    quickMatch: 'Cari Perlawanan Pantas',
    joinRoom: 'Sertai Kawan / Bilik',
    startMatchNow: 'Mula Perlawanan (Slot Kosong = Bot)',
    botBackfillHint: 'Mana-mana slot tanpa pemain manusia akan digantikan secara automatik oleh AI Bot.',
    blueTeam: 'Pasukan Biru',
    redTeam: 'Pasukan Merah',
    back: 'Kembali',
    victory: 'KEMENANGAN!',
    defeat: 'KEKALAHAN',
    playAgain: 'Main Semula',
    returnLobby: 'Kembali ke Lobi',
    paused: 'Perlawanan Dijeda',
    resume: 'Teruskan',
    exitMatch: 'Keluar Medan',
    recallBtn: 'Pulang (B)',
    attackBtn: 'Serang',
    shopTitle: 'Kedai Medan',
    trainingTools: 'Panel Latihan',
    addGold: '+1000 Emas',
    levelUp: 'Naik Level',
    resetCd: 'Reset Skill',
    spawnWave: 'Panggil Askar',
    respawning: 'Bangkit semula dalam',
    soundOn: 'Bunyi Aktif',
    soundOff: 'Senyap',
    languageLabel: 'Bahasa',
    yourPlayerId: 'ID Pemain Anda',
    copyId: 'Salin ID',
    copied: 'Disalin!',
    joinFriendHint: 'Masukkan ID Pemain kawan (cth: ALI-4829) atau Kod Bilik untuk sertai bersama',
    playerNameLabel: 'Nama Pemain',
    cameraRegisterBtn: 'Daftar Hero (Kamera)',
    cameraTitle: 'Daftar Hero Dengan Kamera',
    cameraHint: 'Ambil gambar muka anda sebagai Hero Pemanggil dan dapatkan Roh Penjaga secara rawak!',
    captureAndSummon: 'Tangkap Gambar & Pilih Roh Rawak',
    heroNameLabel: 'Nama Hero Anda',
    randomSpiritResult: 'Roh Penjaga Terpilih Secara Rawak',
    retakePhoto: 'Ambil Semula',
    confirmHero: 'Sahkan Hero & Roh',
    cameraUnavailable: 'Kamera tidak dapat diakses. Anda masih boleh muat naik gambar atau daftar Hero terus.',
    loginRequiredTitle: 'Log Masuk Google Diperlukan',
    loginRequiredDesc: 'Log masuk dengan akaun Google anda terlebih dahulu untuk menyimpan Syiling, Berlian, pangkat Ranked, dan memasuki medan 5v5.',
    loginGoogleCta: 'Log Masuk Google Untuk Main',
    loginChecking: 'Menyemak sesi akaun Google...',
    loginErrorPopup: 'Log masuk dibatalkan atau disekat. Sila benarkan tetingkap timbul dan cuba lagi.',
    rotateTitle: 'Mod Orientasi Landskap Dikunci',
    rotateDesc: 'Sila putarkan peranti anda ke kedudukan melintang (landskap) untuk bermain Spirit Fighter.',
    lockLandscapeBtn: 'Kunci Landskap & Skrin Penuh',
    skinStudioTitle: 'Studio Lihat Skin & Simulator Semua Skill (Tanpa Beli)',
    simIdle: 'Diam',
    simWalk: 'Gerak / Lari',
    simAttack: 'Serang Asas',
    simTestSkill: 'Uji Simulasi',
    simFreeBadge: 'SIMULATOR PERCUMA',
    ownedLabel: 'SUDAH DIBELI',
    notOwnedLabel: 'BELUM DIBELI',
    previewSkinBtn: 'Lihat Skin',
    dragRotateHint: 'Seret untuk pusing 360°',
  },
  en: {
    gameTitle: 'Spirit Fighter',
    gameSubtitle: '5v5 Guardian Spirit Arena',
    startPlay: 'Enter 5v5 Arena',
    rosterUpgrade: 'Spirit Roster & Upgrades',
    leaderboard: 'Ranked Leaderboard',
    signInGoogle: 'Google Sign-In',
    signOut: 'Sign Out',
    offlineReady: 'Offline Mode Ready',
    onlineSynced: 'Cloud Synced',
    modeRanked: 'Ranked Mode',
    modeRankedDesc: 'Competitive 5v5 · Earn Rank Stars & High Diamond Rewards',
    modeClassic: 'Classic Mode',
    modeClassicDesc: 'Standard 5v5 · Earn Coins & Diamonds',
    modeTraining: 'Training Mode',
    modeTrainingDesc: '5v5 Practice · Test All 3 Spirit Skills & Instant Gold',
    playOffline: 'Play Offline (vs Bots)',
    playOnline: 'Play Online (Multiplayer + Bots)',
    coinsLabel: 'Coins',
    diamondsLabel: 'Diamonds',
    rankLabel: 'Rank',
    starsLabel: 'Stars',
    controlsHint: 'WASD / Click Move · Space Attack · 1/2/3 Summon Guardian Spirit · B Recall · Esc Pause',
    spiritRosterTitle: 'Guardian Spirit Face Roster',
    spiritHelperNote: 'Your Guardian Spirit is strictly a combat summon — it materializes whenever you call a skill!',
    upgradeWithDiamond: 'Upgrade Spirit',
    maxLevel: 'Max Level',
    buySkinWithCoin: 'Buy Skin',
    equipSkin: 'Equip Skin',
    equipped: 'Equipped',
    latestSkillTitle: 'Latest Awakened Skill',
    buySkillWithCoin: 'Buy Latest Skill',
    useLatestSkill: 'Equip Latest Skill',
    usingDefaultUlt: 'Switch to Default Skill',
    threeBasicSkills: '3 Basic Spirit Summon Skills',
    lobbyTitle: 'Online 5v5 Match Lobby',
    roomCodeLabel: 'Room Code',
    createRoom: 'Create Room',
    quickMatch: 'Quick Matchmaking',
    joinRoom: 'Join Friend / Room',
    startMatchNow: 'Start Match (Empty Slots = Bots)',
    botBackfillHint: 'Any empty human slot is automatically filled by AI Bots when the match begins.',
    blueTeam: 'Blue Team',
    redTeam: 'Red Team',
    back: 'Back',
    victory: 'VICTORY!',
    defeat: 'DEFEAT',
    playAgain: 'Play Again',
    returnLobby: 'Return to Lobby',
    paused: 'Match Paused',
    resume: 'Resume',
    exitMatch: 'Leave Match',
    recallBtn: 'Recall (B)',
    attackBtn: 'Attack',
    shopTitle: 'Battle Shop',
    trainingTools: 'Training Tools',
    addGold: '+1000 Gold',
    levelUp: 'Level Up',
    resetCd: 'Reset Cooldowns',
    spawnWave: 'Spawn Wave',
    respawning: 'Respawning in',
    soundOn: 'Sound On',
    soundOff: 'Muted',
    languageLabel: 'Language',
    yourPlayerId: 'Your Player ID',
    copyId: 'Copy ID',
    copied: 'Copied!',
    joinFriendHint: 'Enter your friend’s Player ID (e.g. ALI-4829) or Room Code to join them',
    playerNameLabel: 'Player Name',
    cameraRegisterBtn: 'Register Hero (Camera)',
    cameraTitle: 'Register Hero with Camera',
    cameraHint: 'Snap your face portrait as the Summoner Hero and receive a randomly selected Guardian Spirit!',
    captureAndSummon: 'Capture Face & Pick Random Spirit',
    heroNameLabel: 'Your Hero Name',
    randomSpiritResult: 'Randomly Selected Guardian Spirit',
    retakePhoto: 'Retake',
    confirmHero: 'Confirm Hero & Spirit',
    cameraUnavailable: 'Camera unavailable. You can upload a photo or register your Hero directly.',
    loginRequiredTitle: 'Google Sign-In Required',
    loginRequiredDesc: 'Sign in with your Google account first to save your Coins, Diamonds, Ranked stars, and enter the 5v5 arena.',
    loginGoogleCta: 'Sign In with Google to Play',
    loginChecking: 'Checking Google account session...',
    loginErrorPopup: 'Sign-in was cancelled or blocked. Please allow popups and try again.',
    rotateTitle: 'Landscape Orientation Locked',
    rotateDesc: 'Please rotate your device horizontally into landscape mode to play Spirit Fighter.',
    lockLandscapeBtn: 'Lock Landscape & Fullscreen',
    skinStudioTitle: '3D Skin Viewer & Free All-Skill Simulator',
    simIdle: 'Idle',
    simWalk: 'Walk / Run',
    simAttack: 'Basic Attack',
    simTestSkill: 'Simulate Skill',
    simFreeBadge: 'FREE SIMULATOR',
    ownedLabel: 'OWNED',
    notOwnedLabel: 'UNOWNED',
    previewSkinBtn: 'Preview Skin',
    dragRotateHint: 'Drag to rotate 360°',
  },
  id: {
    gameTitle: 'Spirit Fighter',
    gameSubtitle: 'Arena Roh Penjaga 5v5',
    startPlay: 'Masuk Arena 5v5',
    rosterUpgrade: 'Daftar Roh & Upgrade',
    leaderboard: 'Peringkat Ranked',
    signInGoogle: 'Masuk Google',
    signOut: 'Keluar',
    offlineReady: 'Mode Offline Siap',
    onlineSynced: 'Cloud Tersinkron',
    modeRanked: 'Mode Ranked',
    modeRankedDesc: '5v5 kompetitif · Naik Bintang & Hadiah Diamond Besar',
    modeClassic: 'Mode Classic',
    modeClassicDesc: '5v5 kasual · Kumpulkan Coin & Diamond',
    modeTraining: 'Mode Training',
    modeTrainingDesc: '5v5 latihan · Uji 3 Skill Roh & Gold Instan',
    playOffline: 'Main Offline (Lawan Bot)',
    playOnline: 'Main Online (Multiplayer + Bot)',
    coinsLabel: 'Coin',
    diamondsLabel: 'Diamond',
    rankLabel: 'Tier',
    starsLabel: 'Bintang',
    controlsHint: 'WASD / Klik Gerak · Space Serang · 1/2/3 Panggil Roh Penjaga · B Recall · Esc Jeda',
    spiritRosterTitle: 'Daftar Wajah Roh Penjaga',
    spiritHelperNote: 'Roh Penjaga hanya pembantu pertarungan — muncul setiap kali Anda memanggil skill!',
    upgradeWithDiamond: 'Upgrade Roh',
    maxLevel: 'Level Maksimal',
    buySkinWithCoin: 'Beli Skin',
    equipSkin: 'Pakai Skin',
    equipped: 'Dipakai',
    latestSkillTitle: 'Skill Terbaru (Kebangkitan)',
    buySkillWithCoin: 'Beli Skill Terbaru',
    useLatestSkill: 'Pakai Skill Terbaru',
    usingDefaultUlt: 'Kembali ke Skill Asli',
    threeBasicSkills: '3 Skill Dasar Panggilan Roh',
    lobbyTitle: 'Ruang Pertandingan Online 5v5',
    roomCodeLabel: 'Kode Ruang',
    createRoom: 'Buat Ruang Baru',
    quickMatch: 'Cari Lawan Cepat',
    joinRoom: 'Gabung Teman / Ruang',
    startMatchNow: 'Mulai Laga (Slot Kosong = Bot)',
    botBackfillHint: 'Slot tanpa pemain manusia otomatis diisi oleh AI Bot saat pertandingan dimulai.',
    blueTeam: 'Tim Biru',
    redTeam: 'Tim Merah',
    back: 'Kembali',
    victory: 'KEMENANGAN!',
    defeat: 'KEKALAHAN',
    playAgain: 'Main Lagi',
    returnLobby: 'Kembali ke Lobi',
    paused: 'Pertandingan Dijeda',
    resume: 'Lanjutkan',
    exitMatch: 'Keluar Arena',
    recallBtn: 'Recall (B)',
    attackBtn: 'Serang',
    shopTitle: 'Toko Medan',
    trainingTools: 'Alat Latihan',
    addGold: '+1000 Gold',
    levelUp: 'Naik Level',
    resetCd: 'Reset Skill',
    spawnWave: 'Panggil Minion',
    respawning: 'Bangkit dalam',
    soundOn: 'Suara Aktif',
    soundOff: 'Senyap',
    languageLabel: 'Bahasa',
    yourPlayerId: 'ID Pemain Anda',
    copyId: 'Salin ID',
    copied: 'Disalin!',
    joinFriendHint: 'Masukkan ID Pemain teman (cth: ALI-4829) atau Kode Ruang untuk bergabung',
    playerNameLabel: 'Nama Pemain',
    cameraRegisterBtn: 'Daftar Hero (Kamera)',
    cameraTitle: 'Daftar Hero Dengan Kamera',
    cameraHint: 'Ambil foto wajah Anda sebagai Hero dan dapatkan Roh Penjaga secara acak!',
    captureAndSummon: 'Ambil Foto & Pilih Roh Acak',
    heroNameLabel: 'Nama Hero Anda',
    randomSpiritResult: 'Roh Penjaga Terpilih Acak',
    retakePhoto: 'Foto Ulang',
    confirmHero: 'Konfirmasi Hero & Roh',
    cameraUnavailable: 'Kamera tidak tersedia. Anda dapat mengunggah foto atau daftar Hero langsung.',
    loginRequiredTitle: 'Wajib Masuk Google',
    loginRequiredDesc: 'Masuk dengan akun Google Anda terlebih dahulu untuk menyimpan Coin, Diamond, tier Ranked, dan masuk ke arena 5v5.',
    loginGoogleCta: 'Masuk dengan Google untuk Main',
    loginChecking: 'Memeriksa sesi akun Google...',
    loginErrorPopup: 'Login dibatalkan atau diblokir. Izinkan popup dan coba lagi.',
    rotateTitle: 'Mode Orientasi Lanskap Terkunci',
    rotateDesc: 'Putar perangkat Anda ke posisi horizontal (lanskap) untuk memainkan Spirit Fighter.',
    lockLandscapeBtn: 'Kunci Lanskap & Layar Penuh',
    skinStudioTitle: 'Studio Lihat Skin & Simulator Semua Skill (Gratis)',
    simIdle: 'Diam',
    simWalk: 'Jalan / Lari',
    simAttack: 'Serang Dasar',
    simTestSkill: 'Uji Simulator',
    simFreeBadge: 'SIMULATOR GRATIS',
    ownedLabel: 'SUDAH DIBELI',
    notOwnedLabel: 'BELUM DIBELI',
    previewSkinBtn: 'Lihat Skin',
    dragRotateHint: 'Geser untuk putar 360°',
  },
  ja: {
    gameTitle: 'Spirit Fighter',
    gameSubtitle: '守護霊5v5バトルアリーナ',
    startPlay: '5v5アリーナへ',
    rosterUpgrade: '守護霊名鑑・強化',
    leaderboard: 'ランク順位表',
    signInGoogle: 'Googleログイン',
    signOut: 'ログアウト',
    offlineReady: 'オフライン対応',
    onlineSynced: 'クラウド同期済',
    modeRanked: 'ランク戦',
    modeRankedDesc: '5v5真剣勝負・スターとダイヤ大量獲得',
    modeClassic: 'クラシック戦',
    modeClassicDesc: '5v5通常戦・コインとダイヤを獲得',
    modeTraining: 'トレーニング',
    modeTrainingDesc: '5v5練習・3つのスキルと守護霊召喚をテスト',
    playOffline: 'オフライン (Bot戦)',
    playOnline: 'オンライン (マルチ + Bot補充)',
    coinsLabel: 'コイン',
    diamondsLabel: 'ダイヤ',
    rankLabel: 'ランク',
    starsLabel: 'スター',
    controlsHint: 'WASD / クリック移動 · Space攻撃 · 1/2/3 守護霊スキル召喚 · B 帰還 · Esc 一時停止',
    spiritRosterTitle: '守護霊フェイス名鑑',
    spiritHelperNote: '守護霊は戦闘支援専用。スキル発動のたびに実体化して現れます！',
    upgradeWithDiamond: 'ダイヤで強化',
    maxLevel: '最大レベル',
    buySkinWithCoin: 'スキン購入',
    equipSkin: '装備する',
    equipped: '装備中',
    latestSkillTitle: '最新覚醒スキル',
    buySkillWithCoin: '最新スキル購入',
    useLatestSkill: '最新スキルを装備',
    usingDefaultUlt: '基本スキルに戻す',
    threeBasicSkills: '3つの基本守護霊スキル',
    lobbyTitle: 'オンライン 5v5 ロビー',
    roomCodeLabel: 'ルームID',
    createRoom: 'ルーム作成',
    quickMatch: 'クイックマッチ',
    joinRoom: '友達 / ルーム参加',
    startMatchNow: '試合開始 (空席 = AI Bot)',
    botBackfillHint: 'プレイヤーがいない枠は試合開始時にAI Botが自動で補充します。',
    blueTeam: 'ブルーチーム',
    redTeam: 'レッドチーム',
    back: '戻る',
    victory: '勝利！',
    defeat: '敗北',
    playAgain: 'もう一度戦う',
    returnLobby: 'ロビーへ戻る',
    paused: '一時停止中',
    resume: '再開',
    exitMatch: '試合を離れる',
    recallBtn: '帰還 (B)',
    attackBtn: '攻撃',
    shopTitle: '戦場ショップ',
    trainingTools: '練習ツール',
    addGold: '+1000 ゴールド',
    levelUp: 'レベルアップ',
    resetCd: 'CTリセット',
    spawnWave: 'ミニオン出撃',
    respawning: '復活まで',
    soundOn: '音声ON',
    soundOff: 'ミュート',
    languageLabel: '言語',
    yourPlayerId: 'プレイヤーID',
    copyId: 'IDコピー',
    copied: 'コピー済',
    joinFriendHint: '友達のプレイヤーID (例: ALI-4829) またはルームIDを入力して参加',
    playerNameLabel: 'プレイヤー名',
    cameraRegisterBtn: 'カメラでヒーロー登録',
    cameraTitle: 'カメラでヒーロー登録',
    cameraHint: 'カメラで顔を撮影してヒーロー登録すると、守護霊がランダムで選ばれます！',
    captureAndSummon: '撮影して守護霊をランダム召喚',
    heroNameLabel: 'ヒーロー名',
    randomSpiritResult: 'ランダムで選ばれた守護霊',
    retakePhoto: '撮り直す',
    confirmHero: 'ヒーローと守護霊を確定',
    cameraUnavailable: 'カメラが利用できません。画像をアップロードするかそのまま登録できます。',
    loginRequiredTitle: 'Googleログインが必要です',
    loginRequiredDesc: 'コイン、ダイヤ、ランク戦績を保存して5v5アリーナに参加するため、先にGoogleアカウントでログインしてください。',
    loginGoogleCta: 'Googleでログインしてプレイ',
    loginChecking: 'Googleアカウントを確認中...',
    loginErrorPopup: 'ログインがキャンセルまたはブロックされました。ポップアップを許可して再試行してください。',
    rotateTitle: '横画面（ランドスケープ）固定モード',
    rotateDesc: 'Spirit Fighterをプレイするには、端末を横向きに回転させてください。',
    lockLandscapeBtn: '横画面ロック＆全画面',
    skinStudioTitle: '3Dスキン試着＆全スキル無料シミュレーター',
    simIdle: '待機',
    simWalk: '移動 / 走る',
    simAttack: '通常攻撃',
    simTestSkill: 'スキル試用',
    simFreeBadge: '無料シミュレーター',
    ownedLabel: '購入済み',
    notOwnedLabel: '未購入',
    previewSkinBtn: 'スキン試着',
    dragRotateHint: 'ドラッグで360°回転',
  },
};
