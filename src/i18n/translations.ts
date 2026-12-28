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
  modeArcade: string;
  modeArcadeDesc: string;
  modeRanked: string;
  modeRankedDesc: string;
  modeClassic: string;
  modeClassicDesc: string;
  modeTraining: string;
  modeTrainingDesc: string;
  modeBossTraining: string;
  modeBossTrainingDesc: string;
  modeRpg: string;
  modeRpgDesc: string;
  playOffline: string;
  playMultiplayer: string;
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
    gameSubtitle: 'Arena Pertarungan Roh Penjaga 1v1',
    startPlay: 'MASUK ARENA 1v1',
    rosterUpgrade: 'Roh & Penyesuaian',
    leaderboard: 'Carta Ranked',
    signInGoogle: 'Log Masuk',
    signOut: 'Log Keluar',
    offlineReady: 'Mod Luar Talian Sedia',
    onlineSynced: 'Awan Disegerakkan',
    modeArcade: 'One By One',
    modeArcadeDesc: 'Menang 3 Ronde -> Tukar Lawan Semakin Kuat',
    modeRanked: 'Mod Ranked',
    modeRankedDesc: 'Pertarungan 1v1 Terbaik 3 Ronde · Naik Bintang & Berlian Tinggi',
    modeClassic: 'Mod Versus',
    modeClassicDesc: 'Lawan 1v1 pantas bersama Roh · Kumpul Syiling & Berlian',
    modeTraining: 'Dojo Latihan',
    modeTrainingDesc: 'Uji kombo Tumbuk/Tendang, Parry, Wall-Splat & Rage Art tanpa had',
    modeBossTraining: 'Latihan Boss',
    modeBossTrainingDesc: 'Uji kombo Roh Penjaga & Rage Art menentang Boss Mega berkuasa tinggi',
    modeRpg: 'Mod RPG Dunia',
    modeRpgDesc: 'Kamera dari atas · Peta besar, gelombang musuh makin ramai & tembus dinding ke zon baru',
    playOffline: 'Lawan CPU (AI 1v1)',
    playMultiplayer: 'Mode Multiplayer (2P)',
    coinsLabel: 'Syiling',
    diamondsLabel: 'Berlian',
    rankLabel: 'Pangkat',
    starsLabel: 'Bintang',
    controlsHint: 'A/D Gerak · W Lompat 2× · Q/E Elak · J/K Kombo Bebas · L Tangkis · U/I Special (3×) · R Rage Art',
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
    gameSubtitle: '1v1 Guardian Spirit Battle Arena',
    startPlay: 'ENTER 1v1 ARENA',
    rosterUpgrade: 'Fighter & Spirit Gear',
    leaderboard: 'Ranked Leaderboard',
    signInGoogle: 'Sign In',
    signOut: 'Sign Out',
    offlineReady: 'Offline Mode Ready',
    onlineSynced: 'Cloud Synced',
    modeArcade: 'One By One',
    modeArcadeDesc: 'Win 3 Rounds -> Face Increasingly Stronger Rivals',
    modeRanked: 'Ranked Match',
    modeRankedDesc: 'Best-of-3 1v1 Arena · Earn Rank Stars & High Diamond Rewards',
    modeClassic: 'Versus Mode',
    modeClassicDesc: 'Fast 1v1 Spirit Duel · Earn Coins & Diamonds',
    modeTraining: 'Practice Dojo',
    modeTrainingDesc: 'Test Combos, Juggles, Parries & Rage Art infinitely',
    modeBossTraining: 'Boss Training',
    modeBossTrainingDesc: 'Test Guardian Spirit combos & Rage Art against a towering Mega Boss',
    modeRpg: 'World RPG Mode',
    modeRpgDesc: 'Top-down camera · Large world, escalating enemy hordes & shatter walls into new biomes',
    playOffline: 'Versus CPU (AI 1v1)',
    playMultiplayer: 'Multiplayer Mode (2P)',
    coinsLabel: 'Coins',
    diamondsLabel: 'Diamonds',
    rankLabel: 'Rank',
    starsLabel: 'Stars',
    controlsHint: 'A/D Move · W Double Jump · Q/E Dash · J/K Free Combos · L Block · U/I Special (3×) · R Rage Art',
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
    gameSubtitle: 'Arena Tarung Roh Penjaga 1v1',
    startPlay: 'MASUK ARENA 1v1',
    rosterUpgrade: 'Roh & Kustomisasi',
    leaderboard: 'Peringkat Ranked',
    signInGoogle: 'Masuk',
    signOut: 'Keluar',
    offlineReady: 'Mode Offline Siap',
    onlineSynced: 'Cloud Tersinkron',
    modeArcade: 'One By One',
    modeArcadeDesc: 'Menang 3 Ronde -> Lawan Berganti & Semakin Kuat',
    modeRanked: 'Mode Ranked',
    modeRankedDesc: 'Duel 1v1 Terbaik 3 Ronde · Naik Bintang & Hadiah Diamond',
    modeClassic: 'Mode Versus',
    modeClassicDesc: 'Tarung 1v1 cepat bersama Roh · Kumpulkan Coin & Diamond',
    modeTraining: 'Dojo Latihan',
    modeTrainingDesc: 'Latih Kombo, Juggle, Parry & Rage Art tanpa batas',
    modeBossTraining: 'Latihan Boss',
    modeBossTrainingDesc: 'Uji kombo Roh Penjaga & Rage Art melawan Boss Mega super kuat',
    modeRpg: 'Mode RPG Dunia',
    modeRpgDesc: 'Kamera dari atas · Peta luas, musuh makin banyak & hancur dinding pindah zona baru',
    playOffline: 'Lawan CPU (AI 1v1)',
    playMultiplayer: 'Mode Multiplayer (2P)',
    coinsLabel: 'Coin',
    diamondsLabel: 'Diamond',
    rankLabel: 'Tier',
    starsLabel: 'Bintang',
    controlsHint: 'A/D Gerak · W Lompat 2× · Q/E Dash · J/K Kombo Bebas · L Tangkis · U/I Special (3×) · R Rage Art',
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
    gameSubtitle: '守護霊 1v1 格闘アリーナ',
    startPlay: '1v1 決闘へ',
    rosterUpgrade: '守護霊名鑑・強化',
    leaderboard: 'ランク順位表',
    signInGoogle: 'ログイン',
    signOut: 'ログアウト',
    offlineReady: 'オフライン対応',
    onlineSynced: 'クラウド同期済',
    modeArcade: 'One By One',
    modeArcadeDesc: '3勝ごとに次の強敵へ挑戦する連戦モード',
    modeRanked: 'ランクマッチ',
    modeRankedDesc: '1v1 3本勝負・スターとダイヤ大量獲得',
    modeClassic: 'バーサス戦',
    modeClassicDesc: '1v1 格闘バトル・コインとダイヤを獲得',
    modeTraining: 'プラクティス',
    modeTrainingDesc: 'コンボ・パリィ・レイジアーツ練習モード',
    modeBossTraining: 'ボス練習',
    modeBossTrainingDesc: '超強化メガボス相手に守護霊コンボとレイジアーツをテスト',
    modeRpg: 'RPGワールド',
    modeRpgDesc: '見下ろし視点・広大なマップで増加する敵を倒し壁を破壊して新エリアへ進行',
    playOffline: 'CPU対戦 (AI 1v1)',
    playMultiplayer: 'マルチプレイ (2P)',
    coinsLabel: 'コイン',
    diamondsLabel: 'ダイヤ',
    rankLabel: 'ランク',
    starsLabel: 'スター',
    controlsHint: 'A/D 移動 · W 2段ジャンプ · Q/E ダッシュ · J/K 連携コンボ · L ガード · U/I 特殊技(3回) · R レイジ',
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
