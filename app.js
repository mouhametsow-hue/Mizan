/**
 * Mizan — Application PWA 100 % Hors Ligne (JavaScript Vanilla ES6+)
 * - Stockage local uniquement (localStorage)
 * - Rappels locaux (Notification API + Service Worker + alerte visuelle + Web Audio API)
 * - Réinitialisation automatique des tâches "Tous les jours" au changement de date
 * - Statistiques quotidiennes, série de jours consécutifs (streak), Export / Import JSON
 */

(() => {
  'use strict';

  /* ==========================================================================
     1. CONSTANTES & ÉTAT GLOBAL
     ========================================================================== */
  const STORAGE_KEY = 'ma_journee_state_v1';
  const REMINDER_CHECK_INTERVAL_MS = 10000; // Vérification locale toutes les 10 secondes
  const CATCHUP_WINDOW_MINUTES = 60;        // Rattrapage si le téléphone se réveille après l'heure

  const PRIORITY_META = {
    high: { label: 'Haute', order: 0, badgeClass: 'badge-prio-high' },
    medium: { label: 'Moyenne', order: 1, badgeClass: 'badge-prio-medium' },
    low: { label: 'Basse', order: 2, badgeClass: 'badge-prio-low' }
  };

  const CATEGORY_META = {
    perso: {
      label: 'Perso',
      icon: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>'
    },
    travail: {
      label: 'Travail',
      icon: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2"></rect><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"></path></svg>'
    },
    sport: {
      label: 'Sport',
      icon: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 5v14M18 5v14M2 9v6M22 9v6M6 12h12"></path></svg>'
    },
    autre: {
      label: 'Autre',
      icon: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>'
    }
  };

  let state = null;
  let currentFilter = 'all';         // 'all' | 'todo' | 'done'
  let currentCategoryFilter = 'all'; // 'all' | 'perso' | 'travail' | 'sport' | 'autre'
  let currentSearchQuery = '';
  let currentDayScope = 'today';     // 'today' | 'tomorrow'
  let reorderMode = false;
  let currentAdhkarPeriod = new Date().getHours() < 15 ? 'morning' : 'evening';
  let currentDuaCategory = 'all';
  let currentDuaSearch = '';
  const DUAS_INITIAL_VISIBLE = 4;
  const DUAS_PAGE_STEP = 6;
  let duasVisibleLimit = DUAS_INITIAL_VISIBLE;
  let modalReminderMode = 'fixed';   // 'fixed' | 'prayer'
  let currentView = 'today';             // 'today' | 'prayers' | 'quran' | 'spiritual' | 'settings'
  let currentPrayerSubtab = 'schedule';  // 'schedule' | 'qibla'
  let currentQuranSubtab = 'recite';     // 'recite' | 'wird'
  let currentSpiritualSubtab = 'duas';   // 'duas' | 'tasbih' | 'adhkar'
  let currentSettingsSubtab = 'stats';   // 'stats' | 'prefs'

  // Les 114 sourates du Saint Coran (Mushaf de Médine exact : 6 236 versets, 604 pages, 100 % hors ligne)
  // Format : [nomFr, nomAr, sensFr, versets, pageDebut, type ('M'=Mecquoise, 'D'=Médinoise)]
  const QURAN_SURAHS = [
    ['Al-Fâtiha', 'الفاتحة', 'L\'Ouverture', 7, 1, 'M'], ['Al-Baqarah', 'البقرة', 'La Vache', 286, 2, 'D'],
    ['Âl \'Imrân', 'آل عمران', 'La Famille d\'Imrân', 200, 50, 'D'], ['An-Nisâ\'', 'النساء', 'Les Femmes', 176, 77, 'D'],
    ['Al-Mâ\'idah', 'المائدة', 'La Table servie', 120, 106, 'D'], ['Al-An\'âm', 'الأنعام', 'Les Bestiaux', 165, 128, 'M'],
    ['Al-A\'râf', 'الأعراف', 'Les Murailles', 206, 151, 'M'], ['Al-Anfâl', 'الأنفال', 'Le Butin', 75, 177, 'D'],
    ['At-Tawbah', 'التوبة', 'Le Repentir', 129, 187, 'D'], ['Yûnus', 'يونس', 'Jonas', 109, 208, 'M'],
    ['Hûd', 'هود', 'Houd', 123, 221, 'M'], ['Yûsuf', 'يوسف', 'Joseph', 111, 235, 'M'],
    ['Ar-Ra\'d', 'الرعد', 'Le Tonnerre', 43, 249, 'D'], ['Ibrâhîm', 'إبراهيم', 'Abraham', 52, 255, 'M'],
    ['Al-Hijr', 'الحجر', 'Al-Hijr', 99, 262, 'M'], ['An-Nahl', 'النحل', 'Les Abeilles', 128, 267, 'M'],
    ['Al-Isrâ\'', 'الإسراء', 'Le Voyage nocturne', 111, 282, 'M'], ['Al-Kahf', 'الكهف', 'La Caverne', 110, 293, 'M'],
    ['Maryam', 'مريم', 'Marie', 98, 305, 'M'], ['Tâ-Hâ', 'طه', 'Tâ-Hâ', 135, 312, 'M'],
    ['Al-Anbiyâ\'', 'الأنبياء', 'Les Prophètes', 112, 322, 'M'], ['Al-Hajj', 'الحج', 'Le Pèlerinage', 78, 332, 'D'],
    ['Al-Mu\'minûn', 'المؤمنون', 'Les Croyants', 118, 342, 'M'], ['An-Nûr', 'النور', 'La Lumière', 64, 350, 'D'],
    ['Al-Furqân', 'الفرقان', 'Le Discernement', 77, 359, 'M'], ['Ash-Shu\'arâ\'', 'الشعراء', 'Les Poètes', 227, 367, 'M'],
    ['An-Naml', 'النمل', 'Les Fourmis', 93, 377, 'M'], ['Al-Qasas', 'القصص', 'Le Récit', 88, 385, 'M'],
    ['Al-\'Ankabût', 'العنكبوت', 'L\'Araignée', 69, 396, 'M'], ['Ar-Rûm', 'الروم', 'Les Romains', 60, 404, 'M'],
    ['Luqmân', 'لقمان', 'Luqmân', 34, 411, 'M'], ['As-Sajdah', 'السجدة', 'La Prosternation', 30, 415, 'M'],
    ['Al-Ahzâb', 'الأحزاب', 'Les Coalisés', 73, 418, 'D'], ['Saba\'', 'سبأ', 'Saba', 54, 428, 'M'],
    ['Fâtir', 'فاطر', 'Le Créateur', 45, 434, 'M'], ['Yâ-Sîn', 'يس', 'Yâ-Sîn', 83, 440, 'M'],
    ['As-Sâffât', 'الصافات', 'Les Rangés', 182, 446, 'M'], ['Sâd', 'ص', 'Sâd', 88, 453, 'M'],
    ['Az-Zumar', 'الزمر', 'Les Groupes', 75, 458, 'M'], ['Ghâfir', 'غافر', 'Le Pardonneur', 85, 467, 'M'],
    ['Fussilat', 'فصلت', 'Les Versets détaillés', 54, 477, 'M'], ['Ash-Shûrâ', 'الشورى', 'La Consultation', 53, 483, 'M'],
    ['Az-Zukhruf', 'الزخرف', 'L\'Ornement', 89, 489, 'M'], ['Ad-Dukhân', 'الدخان', 'La Fumée', 59, 496, 'M'],
    ['Al-Jâthiyah', 'الجاثية', 'L\'Agenouillée', 37, 499, 'M'], ['Al-Ahqâf', 'الأحقاف', 'Les Dunes', 35, 502, 'M'],
    ['Muhammad', 'محمد', 'Muhammad', 38, 507, 'D'], ['Al-Fath', 'الفتح', 'La Victoire éclatante', 29, 511, 'D'],
    ['Al-Hujurât', 'الحجرات', 'Les Appartements', 18, 515, 'D'], ['Qâf', 'ق', 'Qâf', 45, 518, 'M'],
    ['Adh-Dhâriyât', 'الذاريات', 'Qui éparpillent', 60, 520, 'M'], ['At-Tûr', 'الطور', 'Le Mont', 49, 523, 'M'],
    ['An-Najm', 'النجم', 'L\'Étoile', 62, 526, 'M'], ['Al-Qamar', 'القمر', 'La Lune', 55, 528, 'M'],
    ['Ar-Rahmân', 'الرحمن', 'Le Tout Miséricordieux', 78, 531, 'D'], ['Al-Wâqi\'ah', 'الواقعة', 'L\'Événement', 96, 534, 'M'],
    ['Al-Hadîd', 'الحديد', 'Le Fer', 29, 537, 'D'], ['Al-Mujâdilah', 'المجادلة', 'La Discussion', 22, 542, 'D'],
    ['Al-Hashr', 'الحشر', 'L\'Exode', 24, 545, 'D'], ['Al-Mumtahanah', 'الممتحنة', 'L\'Éprouvée', 13, 549, 'D'],
    ['As-Saff', 'الصف', 'Le Rang', 14, 551, 'D'], ['Al-Jumu\'ah', 'الجمعة', 'Le Vendredi', 11, 553, 'D'],
    ['Al-Munâfiqûn', 'المنافقون', 'Les Hypocrites', 11, 554, 'D'], ['At-Taghâbun', 'التغابن', 'La Grande Perte', 18, 556, 'D'],
    ['At-Talâq', 'الطلاق', 'Le Divorce', 12, 558, 'D'], ['At-Tahrîm', 'التحريم', 'L\'Interdiction', 12, 560, 'D'],
    ['Al-Mulk', 'الملك', 'La Royauté', 30, 562, 'M'], ['Al-Qalam', 'القلم', 'La Plume', 52, 564, 'M'],
    ['Al-Hâqqah', 'الحاقة', 'Celle qui montre la vérité', 52, 566, 'M'], ['Al-Ma\'ârij', 'المعارج', 'Les Voies d\'ascension', 44, 568, 'M'],
    ['Nûh', 'نوح', 'Noé', 28, 570, 'M'], ['Al-Jinn', 'الجن', 'Les Djinns', 28, 572, 'M'],
    ['Al-Muzzammil', 'المزمل', 'L\'Enveloppé', 20, 574, 'M'], ['Al-Muddaththir', 'المدثر', 'Le Revêtu d\'un manteau', 56, 575, 'M'],
    ['Al-Qiyâmah', 'القيامة', 'La Résurrection', 40, 577, 'M'], ['Al-Insân', 'الإنسان', 'L\'Homme', 31, 578, 'D'],
    ['Al-Mursalât', 'المرسلات', 'Les Envoyés', 50, 580, 'M'], ['An-Naba\'', 'النبأ', 'La Nouvelle', 40, 582, 'M'],
    ['An-Nâzi\'ât', 'النازعات', 'Les Anges qui arrachent', 46, 583, 'M'], ['\'Abasa', 'عبس', 'Il s\'est renfrogné', 42, 585, 'M'],
    ['At-Takwîr', 'التكوير', 'L\'Obscurcissement', 29, 586, 'M'], ['Al-Infitâr', 'الانفطار', 'La Rupture', 19, 587, 'M'],
    ['Al-Mutaffifîn', 'المطففين', 'Les Fraudeurs', 36, 587, 'M'], ['Al-Inshiqâq', 'الانشقاق', 'La Déchirure', 25, 589, 'M'],
    ['Al-Burûj', 'البروج', 'Les Constellations', 22, 590, 'M'], ['At-Târiq', 'الطارق', 'L\'Astre nocturne', 17, 591, 'M'],
    ['Al-A\'lâ', 'الأعلى', 'Le Très-Haut', 19, 591, 'M'], ['Al-Ghâshiyah', 'الغاشية', 'L\'Enveloppante', 26, 592, 'M'],
    ['Al-Fajr', 'الفجر', 'L\'Aube', 30, 593, 'M'], ['Al-Balad', 'البلد', 'La Cité', 20, 594, 'M'],
    ['Ash-Shams', 'الشمس', 'Le Soleil', 15, 595, 'M'], ['Al-Layl', 'الليل', 'La Nuit', 21, 595, 'M'],
    ['Ad-Duhâ', 'الضحى', 'Le Jour montant', 11, 596, 'M'], ['Ash-Sharh', 'الشرح', 'L\'Ouverture de la poitrine', 8, 596, 'M'],
    ['At-Tîn', 'التين', 'Le Figuier', 8, 597, 'M'], ['Al-\'Alaq', 'العلق', 'L\'Adhérence', 19, 597, 'M'],
    ['Al-Qadr', 'القدر', 'La Destinée', 5, 598, 'M'], ['Al-Bayyinah', 'البينة', 'La Preuve', 8, 598, 'D'],
    ['Az-Zalzalah', 'الزلزلة', 'La Secousse', 8, 599, 'D'], ['Al-\'Âdiyât', 'العاديات', 'Les Coursiers', 11, 599, 'M'],
    ['Al-Qâri\'ah', 'القارعة', 'Le Fracas', 11, 600, 'M'], ['At-Takâthur', 'التكاثر', 'La Course aux richesses', 8, 600, 'M'],
    ['Al-\'Asr', 'العصر', 'Le Temps', 3, 601, 'M'], ['Al-Humazah', 'الهمزة', 'Les Calomniateurs', 9, 601, 'M'],
    ['Al-Fîl', 'الفيل', 'L\'Éléphant', 5, 601, 'M'], ['Quraysh', 'قريش', 'Quraych', 4, 602, 'M'],
    ['Al-Mâ\'ûn', 'الماعون', 'L\'Ustensile', 7, 602, 'M'], ['Al-Kawthar', 'الكوثر', 'L\'Abondance', 3, 602, 'M'],
    ['Al-Kâfirûn', 'الكافرون', 'Les Infidèles', 6, 603, 'M'], ['An-Nasr', 'النصر', 'Le Secours', 3, 603, 'D'],
    ['Al-Masad', 'المسد', 'Les Fibres', 5, 603, 'M'], ['Al-Ikhlâs', 'الإخلاص', 'Le Monothéisme pur', 4, 604, 'M'],
    ['Al-Falaq', 'الفلق', 'L\'Aube naissante', 5, 604, 'M'], ['An-Nâs', 'الناس', 'Les Hommes', 6, 604, 'M']
  ];

  // Checklist Adhkar authentiques Matin & Soir avec compteurs intégrés (100 % hors ligne)
  // 20 Adhkar authentiques Matin & Soir guidés (100 % voix humaines douces · Arabe + Phonétique + Traduction + Compteur auto)
  const ADHKAR_ITEMS = [
    {
      id: 'kursi',
      title: 'Âyat al-Kursî (Verset du Trône)',
      ar: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ، لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ، لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ، مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ، يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ، وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ، وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ، وَلَا يَئُودُهُ حِفْظُهُمَا، وَهُوَ الْعَلِيُّ الْعَظِيمُ',
      ph: 'Allâhu lâ ilâha illâ Huwa l-Hayyu l-Qayyûm, lâ ta\'khudhuhu sinatun wa lâ nawm, lahu mâ fi s-samâwâti wa mâ fi l-ard, man dha lladhî yashfa\'u \'indahu illâ bi-idhnih, ya\'lamu mâ bayna aydîhim wa mâ khalfahum, wa lâ yuhîtûna bishay\'in min \'ilmihi illâ bimâ shâ\', wasi\'a kursiyyuhu s-samâwâti wa l-ard, wa lâ ya\'ûduhu hifzuhumâ, wa Huwa l-\'Aliyyu l-\'Azîm.',
      fr: 'Protection divine continue jusqu\'au soir (ou jusqu\'au matin).',
      target: 1,
      reciter: 'Cheikh Al-Minshawi',
      audio: './duas-audio/ayat-kursi.mp3',
      bounds: [35, 60902]
    },
    {
      id: 'muawwidhat',
      title: 'Sourates Al-Ikhlâs, Al-Falaq & An-Nâs',
      ar: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ، قُلْ هُوَ اللَّهُ أَحَدٌ، اللَّهُ الصَّمَدُ، لَمْ يَلِدْ وَلَمْ يُولَدْ، وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ. بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ، قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ، مِن شَرِّ مَا خَلَقَ، وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ، وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ، وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ. بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ، قُلْ أَعُوذُ بِرَبِّ النَّاسِ، مَلِكِ النَّاسِ، إِلَٰهِ النَّاسِ، مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ، الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ، مِنَ الْجِنَّةِ وَالنَّاسِ',
      ph: 'Bismillâhi r-Rahmâni r-Rahîm, Qul Huwa Llâhu Ahad, Allâhu s-Samad, lam yalid wa lam yûlad, wa lam yakun lahu kufuwan ahad. Bismillâhi r-Rahmâni r-Rahîm, Qul a\'ûdhu bi-Rabbi l-falaq, min sharri mâ khalaq, wa min sharri ghâsiqin idhâ waqab, wa min sharri n-naffâthâti fi l-\'uqad, wa min sharri hâsidin idhâ hasad. Bismillâhi r-Rahmâni r-Rahîm, Qul a\'ûdhu bi-Rabbi n-nâs, Maliki n-nâs, Ilâhi n-nâs, min sharri l-waswâsi l-khannâs, alladhî yuwaswisu fî sudûri n-nâs, mina l-jinnati wa n-nâs.',
      fr: 'Réciter 3 fois chacune : suffit comme protection contre tout mal.',
      target: 3,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/muawwidhat.mp3',
      bounds: [35, 79980]
    },
    {
      id: 'matin-soir-entree',
      title: 'Entrée dans le matin',
      ar: 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ',
      ph: 'Allâhumma bika asbahnâ, wa bika amsaynâ, wa bika nahyâ, wa bika namûtu, wa ilayka n-nushûr.',
      fr: 'Ô Allah, c\'est par Toi que nous entrons dans le matin, que nous vivons et vers Toi est la résurrection.',
      target: 1,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/matin-confiance.mp3',
      bounds: [35, 7985],
      evening: {
        title: 'Entrée dans le soir',
        ar: 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ',
        ph: 'Allâhumma bika amsaynâ, wa bika asbahnâ, wa bika nahyâ, wa bika namûtu, wa ilayka l-masîr.',
        fr: 'Ô Allah, c\'est par Toi que nous entrons dans le soir, que nous vivons et vers Toi est le retour.',
        audio: './duas-audio/soir-serenite.mp3',
        bounds: [35, 7220]
      }
    },
    {
      id: 'royaute-allah',
      title: 'La royauté appartient à Allah (Matin)',
      ar: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
      ph: 'Asbahnâ wa asbaha l-mulku lillâh, wa l-hamdu lillâh, lâ ilâha illa-llâhu wahdahu lâ sharîka lah, lahu l-mulku wa lahu l-hamdu wa Huwa \'alâ kulli shay\'in qadîr.',
      fr: 'Nous voici entrés dans le matin et la royauté appartient à Allah Seul, l\'Omnipotent.',
      target: 1,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/matin-royaute.mp3',
      bounds: [35, 12518],
      evening: {
        title: 'Fin de Sourate Al-Baqarah (Protection de la nuit)',
        ar: 'رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا، رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا، رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ، وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا، أَنتَ مَوْلَانَا فَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ',
        ph: 'Rabbanâ lâ tu\'âkhidhnâ in nasînâ aw akhta\'nâ, Rabbanâ wa lâ tahmil \'alaynâ isran kamâ hamaltahu \'ala lladhîna min qablinâ, Rabbanâ wa lâ tuhammilnâ mâ lâ tâqata lanâ bih, wa\'fu \'annâ waghfir lanâ warhamnâ, Anta Mawlânâ fansurnâ \'ala l-qawmi l-kâfirîn.',
        fr: 'Celui qui récite la fin d\'Al-Baqarah le soir, elle lui suffit comme protection toute la nuit (Sahîh al-Bukhârî).',
        reciter: 'Cheikh Al-Minshawi',
        audio: './duas-audio/pardon-allegement.mp3',
        bounds: [93, 45379]
      }
    },
    {
      id: 'sayyid-istighfar',
      title: 'Maîtresse du pardon (Sayyid al-Istighfâr)',
      ar: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي، فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
      ph: 'Allâhumma Anta Rabbî lâ ilâha illâ Anta, khalaqtanî wa ana \'abduk, wa ana \'alâ \'ahdika wa wa\'dika ma stata\'t, a\'ûdhu bika min sharri mâ sana\'t, abû\'u laka bini\'matika \'alayya, wa abû\'u bidhanbî, faghfir lî fa-innahu lâ yaghfiru dh-dhunûba illâ Anta.',
      fr: 'La plus noble demande de pardon, promesse de miséricorde et du Paradis avec conviction.',
      target: 1,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/sayyid-istighfar.mp3',
      bounds: [35, 19591]
    },
    {
      id: 'bienfaits-gratitude',
      title: 'Gratitude pour tous les bienfaits (Matin)',
      ar: 'اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ',
      ph: 'Allâhumma mâ asbaha bî min ni\'matin aw bi-ahadin min khalqika faminka wahdaka lâ sharîka lak, falaka l-hamdu wa laka sh-shukr.',
      fr: 'Acquitte la reconnaissance due à Allah pour tous les bienfaits reçus ce matin.',
      target: 1,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/bienfaits-gratitude.mp3',
      bounds: [35, 8364],
      evening: {
        title: 'Sérénité et rappel de la nuit',
        ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ الْوَاحِدُ الْقَهَّارُ، رَبُّ السَّمَاوَاتِ وَالْأَرْضِ وَمَا بَيْنَهُمَا الْعَزِيزُ الْغَفَّارُ',
        ph: 'Lâ ilâha illa-llâhu l-Wâhidu l-Qahhâr, Rabbu s-samâwâti wa l-ardi wa mâ baynahuma l-\'Azîzu l-Ghaffâr.',
        fr: 'Nulle divinité sauf Allah l\'Unique, Seigneur des cieux et de la terre, le Tout-Puissant, le Grand Pardonneur.',
        audio: './duas-audio/nuit-reveil.mp3',
        bounds: [35, 10712]
      }
    },
    {
      id: 'sante-corps',
      title: 'Santé du corps, de l\'ouïe et de la vue',
      ar: 'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَٰهَ إِلَّا أَنْتَ، اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَٰهَ إِلَّا أَنْتَ',
      ph: 'Allâhumma \'âfinî fî badanî, Allâhumma \'âfinî fî sam\'î, Allâhumma \'âfinî fî basarî, lâ ilâha illâ Ant. Allâhumma innî a\'ûdhu bika mina l-kufri wa l-faqr, wa a\'ûdhu bika min \'adhâbi l-qabr, lâ ilâha illâ Ant.',
      fr: 'Demande la préservation du corps, des sens, de la dignité et de la foi (3 fois).',
      target: 3,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/sante-corps.mp3',
      bounds: [35, 18659]
    },
    {
      id: 'hasbiyallah',
      title: 'Allah me suffit (Sérénité face aux soucis)',
      ar: 'حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
      ph: 'Hasbiyallâhu lâ ilâha illâ Huwa, \'alayhi tawakkaltu wa Huwa Rabbu l-\'Arshi l-\'Azîm.',
      fr: 'Allah me suffit contre tout ce qui me préoccupe ici-bas et dans l\'au-delà (7 fois).',
      target: 7,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/hasbiyallah.mp3',
      bounds: [35, 6850]
    },
    {
      id: 'pardon-securite',
      title: 'Pardon et sauvegarde totale (Al-\'Afwa wa l-\'Âfiyah)',
      ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ وَمِنْ خَلْفِي، وَعَنْ يَمِينِي وَعَنْ شِمَالِي، وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي',
      ph: 'Allâhumma innî as\'aluka l-\'afwa wa l-\'âfiyata fi d-dunyâ wa l-âkhirah, Allâhumma innî as\'aluka l-\'afwa wa l-\'âfiyata fî dînî wa dunyâya wa ahlî wa mâlî, Allâhumma stur \'awrâtî wa âmin raw\'âtî, Allâhumma hfaznî min bayni yadayya wa min khalfî, wa \'an yamînî wa \'an shimâlî, wa min fawqî, wa a\'ûdhu bi-\'azamatika an ughtâla min tahtî.',
      fr: 'Le Prophète ﷺ ne délaissait jamais cette invocation matin et soir : protection de la foi, de la famille, des biens et sécurité de toutes parts.',
      target: 1,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/pardon-securite.mp3',
      bounds: [35, 26897]
    },
    {
      id: 'protection-ame',
      title: 'Protection de l\'âme contre soi-même et Satan',
      ar: 'اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَى نَفْسِي سُوءًا أَوْ أَجُرَّهُ إِلَى مُسْلِمٍ',
      ph: 'Allâhumma \'âlima l-ghaybi wa sh-shahâdah, fâtira s-samâwâti wa l-ard, Rabba kulli shay\'in wa malîkah, ash-hadu an lâ ilâha illâ Ant, a\'ûdhu bika min sharri nafsî, wa min sharri sh-shaytâni wa shirkih, wa an aqtarifa \'alâ nafsî sû\'an aw ajurrahu ilâ muslim.',
      fr: 'Préserve des tentations, des mauvaises impulsions et des pièges de Satan.',
      target: 1,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/protection-ame.mp3',
      bounds: [35, 21749]
    },
    {
      id: 'bismillah-shield',
      title: 'Bouclier contre tout mal',
      ar: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
      ph: 'Bismillâhi lladhî lâ yadurru ma\'a smihi shay\'un fi l-ardi wa lâ fi s-samâ\'i wa Huwa s-Samî\'u l-\'Alîm.',
      fr: 'Au nom d\'Allah avec Lequel rien sur terre ni au ciel ne peut nuire (3 fois).',
      target: 3,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/protection-matin-soir.mp3',
      bounds: [35, 7651]
    },
    {
      id: 'raditu',
      title: 'Satisfaction envers Allah et l\'Islam',
      ar: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
      ph: 'Radîtu billâhi Rabban, wa bil-islâmi dînan, wa bi-Muhammadin sallallâhu \'alayhi wa sallama nabiyyâ.',
      fr: 'J\'agrée Allah comme Seigneur, l\'Islam comme religion et Muhammad ﷺ comme Prophète (3 fois).',
      target: 3,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/satisfaction-allah.mp3',
      bounds: [35, 8519]
    },
    {
      id: 'secours-affaires',
      title: 'Secours pour toutes ses affaires (Yâ Hayyu Yâ Qayyûm)',
      ar: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ',
      ph: 'Yâ Hayyu yâ Qayyûm, birahmatika astaghîth, aslih lî sha\'nî kullah, wa lâ takilnî ilâ nafsî tarfata \'ayn.',
      fr: 'Confie l\'organisation, le travail et chaque décision du jour au secours parfait d\'Allah.',
      target: 1,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/secours-gestion.mp3',
      bounds: [35, 10976]
    },
    {
      id: 'fitra-islam',
      title: 'Sur la saine nature de l\'Islam (Matin)',
      ar: 'أَصْبَحْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا مُسْلِمًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ',
      ph: 'Asbahnâ \'alâ fitrati l-islâm, wa \'alâ kalimati l-ikhlâs, wa \'alâ dîni Nabiyyinâ Muhammadin sallallâhu \'alayhi wa sallam, wa \'alâ millati abînâ Ibrâhîma hanîfan musliman wa mâ kâna mina l-mushrikîn.',
      fr: 'Renouvelle dès le matin l\'attachement à la foi pure, à la sincérité et à la voie prophétique.',
      target: 1,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/fitra-islam.mp3',
      bounds: [35, 18092],
      evening: {
        title: 'Confiance avant le sommeil (Soir)',
        ar: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
        ph: 'Bismika Allâhumma amûtu wa ahyâ.',
        fr: 'C\'est en Ton Nom, ô Allah, que je m\'endors et que je me réveille : place la nuit sous la garde d\'Allah.',
        audio: './duas-audio/avant-dormir.mp3',
        bounds: [35, 2993]
      }
    },
    {
      id: 'subhanallah-adada',
      title: 'Glorification multipliée (3 fois)',
      ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ',
      ph: 'Subhânallâhi wa bihamdih, \'adada khalqih, wa ridâ nafsih, wa zinata \'arshih, wa midâda kalimâtih.',
      fr: 'Gloire et louange à Allah autant de fois qu\'Il a de créatures, selon Sa satisfaction, le poids de Son Trône et l\'encre de Ses paroles.',
      target: 3,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/subhanallah-adada.mp3',
      bounds: [35, 9321]
    },
    {
      id: 'tahlil-10',
      title: 'Unicité d\'Allah (Tahlîl complet)',
      ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
      ph: 'Lâ ilâha illa-llâhu wahdahu lâ sharîka lah, lahu l-mulku wa lahu l-hamdu wa Huwa \'alâ kulli shay\'in qadîr.',
      fr: 'Rempart spirituel et récompense immense lorsqu\'il est récité 10 fois.',
      target: 10,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/tahlil-complet.mp3',
      bounds: [35, 9664]
    },
    {
      id: 'matin-rizq-soir-protection',
      title: 'Science utile & Subsistance licite (Matin)',
      ar: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا',
      ph: 'Allâhumma innî as\'aluka \'ilman nâfi\'â, wa rizqan tayyibâ, wa \'amalan mutaqabbalâ.',
      fr: 'Ô Allah, je Te demande une science utile, une subsistance licite et des œuvres agréées.',
      target: 1,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/rizq-fajr.mp3',
      bounds: [35, 7113],
      evening: {
        title: 'Refuge par les paroles parfaites d\'Allah (Soir)',
        ar: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
        ph: 'A\'ûdhu bikalimâti llâhi t-tâmmâti min sharri mâ khalaq.',
        fr: 'Je cherche refuge auprès des paroles parfaites d\'Allah contre le mal de tout ce qu\'Il a créé (3 fois le soir).',
        target: 3,
        audio: './duas-audio/protection-lieu.mp3',
        bounds: [35, 5509]
      }
    },
    {
      id: 'subhanallah-bihamdih',
      title: 'Louange & Purification',
      ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
      ph: 'Subhânallâhi wa bihamdih.',
      fr: 'Gloire et louange à Allah : efface les fautes et apaise profondément le cœur.',
      target: 33,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/subhanallah-bihamdih.mp3',
      bounds: [35, 2737]
    },
    {
      id: 'istighfar-jour',
      title: 'Demande de pardon & Repentir',
      ar: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
      ph: 'Astaghfirullâha wa atûbu ilayh.',
      fr: 'Je demande pardon à Allah et je me repens à Lui : allège le cœur et ouvre les portes de la baraka.',
      target: 10,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/istighfar.mp3',
      bounds: [35, 3295]
    },
    {
      id: 'salawat-10',
      title: 'Prière sur le Prophète ﷺ (10 fois)',
      ar: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
      ph: 'Allâhumma salli wa sallim \'alâ Nabiyyinâ Muhammad.',
      fr: 'Qu\'Allah prie et accorde la paix sur notre Prophète Muhammad ﷺ : attire Son intercession et dix bénédictions par récitation.',
      target: 10,
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/salawat.mp3',
      bounds: [35, 3698]
    }
  ];
  let modalSubtasks = [];            // Sous-tâches en cours d'édition dans la modale
  let swRegistration = null;
  let deferredInstallPrompt = null;
  let audioCtx = null;
  let toastTimer = null;
  let undoPayload = null;      // Sauvegarde temporaire pour annuler une suppression
  let activeReminderIds = new Set();

  // 16 Formules authentiques de Dhikr pour le compteur Tasbih tactile (100 % hors ligne · vraies voix humaines)
  const TASBIH_PRESETS = [
    {
      id: 'subhanallah',
      short: 'SubhânAllâh',
      ar: 'سُبْحَانَ اللَّهِ',
      ph: 'Subhânallâh',
      fr: 'Gloire à Allah',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/subhanallah.mp3',
      bounds: [35, 1573]
    },
    {
      id: 'alhamdulillah',
      short: 'Al-Hamdulillâh',
      ar: 'الْحَمْدُ لِلَّهِ',
      ph: 'Al-hamdu lillâh',
      fr: 'Louange à Allah',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/alhamdulillah.mp3',
      bounds: [35, 1350]
    },
    {
      id: 'allahuakbar',
      short: 'Allâhu Akbar',
      ar: 'اللَّهُ أَكْبَرُ',
      ph: 'Allâhu Akbar',
      fr: 'Allah est le Plus Grand',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/allahuakbar.mp3',
      bounds: [35, 1472]
    },
    {
      id: 'tahlil',
      short: 'Tahlîl',
      ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ',
      ph: 'Lâ ilâha illa-llâh',
      fr: 'Nulle divinité digne d\'adoration sauf Allah',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/tahlil.mp3',
      bounds: [35, 2352]
    },
    {
      id: 'istighfar',
      short: 'Istighfâr',
      ar: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
      ph: 'Astaghfirullâha wa atûbu ilayh',
      fr: 'Je demande pardon à Allah et je me repens à Lui',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/istighfar.mp3',
      bounds: [35, 3295]
    },
    {
      id: 'salawat',
      short: 'Salawât',
      ar: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
      ph: 'Allâhumma salli wa sallim \'alâ Nabiyyinâ Muhammad',
      fr: 'Paix et bénédictions sur notre Prophète Muhammad ﷺ',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/salawat.mp3',
      bounds: [35, 3698]
    },
    {
      id: 'subhanallah-bihamdih',
      short: 'SubhânAllâh wa bihamdih',
      ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
      ph: 'Subhânallâhi wa bihamdih',
      fr: 'Gloire et louange à Allah',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/subhanallah-bihamdih.mp3',
      bounds: [35, 2737]
    },
    {
      id: 'kalimatayn',
      short: 'Les 2 paroles (Mizan)',
      ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
      ph: 'Subhânallâhi wa bihamdih, Subhânallâhi l-\'Azîm',
      fr: 'Légères sur la langue, lourdes sur la Balance (Al-Mîzân)',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/kalimatayn.mp3',
      bounds: [35, 5410]
    },
    {
      id: 'hawqalah',
      short: 'Hawqalah',
      ar: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
      ph: 'Lâ hawla wa lâ quwwata illâ billâh',
      fr: 'Il n\'y a de force ni de puissance qu\'en Allah (Trésor du Paradis)',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/hawqalah.mp3',
      bounds: [35, 3891]
    },
    {
      id: 'baqiyat',
      short: 'Al-Bâqiyât as-Sâlihât',
      ar: 'سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَٰهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
      ph: 'Subhânallâh, wa l-hamdu lillâh, wa lâ ilâha illa-llâh, wa-llâhu Akbar, wa lâ hawla wa lâ quwwata illâ billâh',
      fr: 'Les bonnes œuvres durables les plus aimées d\'Allah',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/baqiyat.mp3',
      bounds: [35, 10802]
    },
    {
      id: 'istighfar-azim',
      short: 'Grand Istighfâr',
      ar: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَٰهَ إِلَّا هُوَ الْحَيَّ الْقَيُّومَ وَأَتُوبُ إِلَيْهِ',
      ph: 'Astaghfirullâha l-\'Azîma lladhî lâ ilâha illâ Huwa l-Hayya l-Qayyûma wa atûbu ilayh',
      fr: 'Je demande pardon à Allah l\'Immense, le Vivant, le Subsistant, et je me repens à Lui',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/istighfar-azim.mp3',
      bounds: [35, 7629]
    },
    {
      id: 'tahlil-complet',
      short: 'Tahlîl complet',
      ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
      ph: 'Lâ ilâha illa-llâhu wahdahu lâ sharîka lah, lahu l-mulku wa lahu l-hamdu wa Huwa \'alâ kulli shay\'in qadîr',
      fr: 'Unicité parfaite : à Lui la royauté, la louange et Il est Omnipotent',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/tahlil-complet.mp3',
      bounds: [35, 9664]
    },
    {
      id: 'subhanallah-adada',
      short: 'Louange multipliée',
      ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ',
      ph: 'Subhânallâhi wa bihamdih, \'adada khalqih, wa ridâ nafsih, wa zinata \'arshih, wa midâda kalimâtih',
      fr: 'Gloire et louange à Allah autant que Ses créatures, Sa satisfaction et Son Trône',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './dhikr-audio/subhanallah-adada.mp3',
      bounds: [35, 9321]
    },
    {
      id: 'younous',
      short: 'Dhikr de Younous',
      ar: 'لَا إِلَٰهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ',
      ph: 'Lâ ilâha illâ Anta subhânaka innî kuntu mina z-zâlimîn',
      fr: 'Nulle divinité sauf Toi, Gloire à Toi ! J\'ai été parmi les injustes',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/detresse-younous.mp3',
      bounds: [35, 6295]
    },
    {
      id: 'hasbiyallah',
      short: 'Hasbiyallâh',
      ar: 'حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
      ph: 'Hasbiyallâhu lâ ilâha illâ Huwa, \'alayhi tawakkaltu wa Huwa Rabbu l-\'Arshi l-\'Azîm',
      fr: 'Allah me suffit, en Lui je place ma confiance',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/hasbiyallah.mp3',
      bounds: [35, 6850]
    },
    {
      id: 'kaffarat',
      short: 'Kaffârat al-Majlis',
      ar: 'سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ، أَسْتَغْفِرُكَ وَأَتُوبُ إِلَيْكَ',
      ph: 'Subhânaka Allâhumma wa bihamdik, ash-hadu an lâ ilâha illâ Ant, astaghfiruka wa atûbu ilayk',
      fr: 'Gloire et louange à Toi ô Allah, je Te demande pardon et je me repens à Toi',
      reciter: 'Cheikh Hamad Al-Durayhim',
      audio: './duas-audio/pardon-assemblee.mp3',
      bounds: [35, 8937]
    }
  ];

  // Bibliothèque complète de 41 Duas / Invocations 100 % hors ligne (Voix humaines douces · Arabe + Phonétique + Français + Effet)
  const DUAS_LIBRARY = [
    /* --- PRIÈRE & ADHAN (6) --- */
    {
      id: 'after-adhan',
      category: 'priere',
      categoryLabel: 'Prière & Adhan',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Invocation juste après l\'Adhan',
      arabic: 'اللَّهُمَّ رَبَّ هَٰذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ، إِنَّكَ لَا تُخْلِفُ الْمِيعَادَ',
      phonetic: 'Allâhumma Rabba hâdhihi d-da\'wati t-tâmmah, wa s-salâti l-qâ\'imah, âti Muhammadani l-wasîlata wa l-fadîlah, wab\'ath-hu maqâman mahmûdani lladhî wa\'adtah, innaka lâ tukhlifu l-mî\'âd.',
      french: 'Ô Allah, Seigneur de cet appel parfait et de la prière qui va être accomplie, accorde à Muhammad la Wasîla (le plus haut degré du Paradis) et l\'excellence, et élève-le au rang louable que Tu lui as promis ; certes Tu ne manques jamais à Ta promesse.',
      effect: 'Selon la tradition prophétique authentique, celui qui récite cette invocation après avoir écouté l\'Adhan bénéficiera de l\'intercession du Prophète ﷺ le Jour de la Résurrection.',
      source: 'Sahîh al-Bukhârî (n° 614) & al-Bayhaqî',
      keywords: 'adhan appel priere intercession'
    },
    {
      id: 'constance-coeur',
      category: 'priere',
      categoryLabel: 'Prière & Adhan',
      reciter: 'Cheikh Al-Minshawi',
      title: 'Pour la fermeté du cœur et de la guidée',
      arabic: 'رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً إِنَّكَ أَنتَ الْوَهَّابُ',
      phonetic: 'Rabbanâ lâ tuzigh qulûbanâ ba\'da idh hadaytanâ, wa hab lanâ min ladunka rahmah, innaka Anta l-Wahhâb.',
      french: 'Seigneur ! Ne laisse pas dévier nos cœurs après que Tu nous aies guidés, et accorde-nous Ta miséricorde ; c\'est Toi, certes, le Grand Donateur.',
      effect: 'Protège le cœur contre le doute, l\'égarement et la paresse spirituelle, tout en renforçant la constance dans les prières et la proximité d\'Allah.',
      source: 'Coran — Sourate Âl-\'Imrân (3:8)',
      keywords: 'foi constance coeur assiduite priere guidee misericorde'
    },
    {
      id: 'apres-wudu',
      category: 'priere',
      categoryLabel: 'Prière & Adhan',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Après les ablutions (Wudu)',
      arabic: 'اللَّهُمَّ اجْعَلْنِي مِنَ التَّوَّابِينَ وَاجْعَلْنِي مِنَ الْمُتَطَهِّرِينَ',
      phonetic: 'Allâhumma j\'alnî mina t-tawwâbîna waj\'alnî mina l-mutatahhirîn.',
      french: 'Ô Allah, fais que je sois parmi ceux qui se repentent constamment et parmi ceux qui se purifient.',
      effect: 'Complète la purification physique des ablutions par la purification intérieure du cœur, en préparant une prière concentrée et apaisée.',
      source: 'Sunan at-Tirmidhî (n° 55)',
      keywords: 'ablutions wudu purete repentir priere proprete'
    },
    {
      id: 'entre-prosternations',
      category: 'priere',
      categoryLabel: 'Prière & Adhan',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Entre les deux prosternations (Sujud)',
      arabic: 'اللَّهُمَّ اغْفِرْ لِي، وَارْحَمْنِي، وَاهْدِنِي، وَاجْبُرْنِي، وَعَافِنِي، وَارْزُقْنِي، وَارْفَعْنِي',
      phonetic: 'Allâhumma ghfir lî, warhamnî, wahdinî, wajburnî, wa \'âfinî, warzuqnî, warfa\'nî.',
      french: 'Ô Allah, pardonne-moi, fais-moi miséricorde, guide-moi, panse mes blessures, préserve ma santé, accorde-moi ma subsistance et élève mon rang.',
      effect: 'En sept demandes brèves, cette invocation prophétique rassemble tout le bien spirituel et matériel dont un croyant a besoin chaque jour.',
      source: 'Sunan Abî Dâwûd (n° 850) & Ibn Mâjah',
      keywords: 'prosternation sujud priere pardon sante rizq elevation'
    },
    {
      id: 'apres-salam',
      category: 'priere',
      categoryLabel: 'Prière & Adhan',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Juste après le salut final de la prière',
      arabic: 'اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',
      phonetic: 'Allâhumma Anta s-Salâm, wa minka s-salâm, tabârakta yâ Dha l-Jalâli wa l-Ikrâm.',
      french: 'Ô Allah, Tu es la Paix et de Toi vient la paix ; béni sois-Tu, ô Détenteur de la Majesté et de la Générosité.',
      effect: 'Le Prophète ﷺ récitait cette formule juste après les trois « Astaghfirullâh » à la fin de chaque prière obligatoire pour prolonger la paix dans le cœur.',
      source: 'Sahîh Muslim (n° 591)',
      keywords: 'salam fin priere paix serenite dhikr'
    },
    {
      id: 'apres-priere-gloire',
      category: 'priere',
      categoryLabel: 'Prière & Adhan',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Louange et confiance après la prière',
      arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ',
      phonetic: 'Lâ ilâha illa-llâhu wahdahu lâ sharîka lah, lahu l-mulku wa lahu l-hamdu wa Huwa \'alâ kulli shay\'in qadîr. Allâhumma lâ mâni\'a limâ a\'tayt, wa lâ mu\'tiya limâ mana\'t, wa lâ yanfa\'u dha l-jaddi minka l-jadd.',
      french: 'Nulle divinité sauf Allah Seul sans associé ; à Lui la royauté et la louange et Il est Omnipotent. Ô Allah, nul ne peut empêcher ce que Tu donnes, nul ne peut donner ce que Tu retiens, et la richesse du fortuné ne lui profite en rien auprès de Toi.',
      effect: 'Enracine la certitude que tout bienfait vient uniquement d\'Allah, libérant ainsi le cœur de la peur des créatures et de la jalousie.',
      source: 'Sahîh al-Bukhârî (n° 844) & Muslim',
      keywords: 'apres priere unicite confiance tawakkul subsistance'
    },

    /* --- ÉTUDES & TRAVAIL (5) --- */
    {
      id: 'science-revision',
      category: 'etudes',
      categoryLabel: 'Études & Travail',
      reciter: 'Cheikh Al-Minshawi',
      title: 'Pour augmenter sa science et sa mémoire',
      arabic: 'رَبِّ زِدْنِي عِلْمًا',
      phonetic: 'Rabbi zidnî \'ilmâ.',
      french: 'Seigneur, accrois mes connaissances !',
      effect: 'Courte et puissante, cette invocation coranique favorise la clarté d\'esprit, la compréhension rapide lors des révisions et la bénédiction dans le savoir acquis.',
      source: 'Coran — Sourate Tâ-Hâ (20:114)',
      keywords: 'etudes revision examen memoire apprendre savoir ecole'
    },
    {
      id: 'facilite-moussa',
      category: 'etudes',
      categoryLabel: 'Études & Travail',
      reciter: 'Cheikh Al-Minshawi',
      title: 'Avant un examen, un oral ou une mission importante',
      arabic: 'رَبِّ اشْرَحْ لِي صَدْرِي، وَيَسِّرْ لِي أَمْرِي، وَاحْلُلْ عُقْدَةً مِّن لِّسَانِي، يَفْقَهُوا قَوْلِي',
      phonetic: 'Rabbi shrah lî sadrî, wa yassir lî amrî, wahlul \'uqdatan min lisânî, yafqahû qawlî.',
      french: 'Seigneur, ouvre-moi ma poitrine, facilite ma mission, et dénoue le nœud de ma langue afin qu\'ils comprennent mes paroles.',
      effect: 'L\'invocation du prophète Moussa (Moïse) : elle apaise le trac, libère la parole lors d\'un oral ou entretien d\'embauche et ouvre l\'esprit face à une grande responsabilité.',
      source: 'Coran — Sourate Tâ-Hâ (20:25-28)',
      keywords: 'examen oral entretien stress travail parole confiance'
    },
    {
      id: 'tache-difficile',
      category: 'etudes',
      categoryLabel: 'Études & Travail',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Face à une tâche ou une épreuve difficile',
      arabic: 'اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا، وَأَنْتَ تَجْعَلُ الْحَزْنَ إِذَا شِئْتَ سَهْلًا',
      phonetic: 'Allâhumma lâ sahla illâ mâ ja\'altahu sahlâ, wa Anta taj\'alu l-hazna idhâ shi\'ta sahlâ.',
      french: 'Ô Allah, rien n\'est facile sauf ce que Tu rends facile, et Tu es Celui qui, quand Tu le veux, rends facile ce qui est difficile.',
      effect: 'Récitée devant un blocage, un exercice complexe ou un projet ardu, elle enlève le sentiment d\'impuissance et attire la facilité divine dans l\'accomplissement de la tâche.',
      source: 'Sahîh Ibn Hibbân (n° 974)',
      keywords: 'facilite difficile blocage travail projet reussite'
    },
    {
      id: 'secours-gestion',
      category: 'etudes',
      categoryLabel: 'Études & Travail',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Pour bien gérer toutes ses affaires (Yâ Hayyu Yâ Qayyûm)',
      arabic: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ',
      phonetic: 'Yâ Hayyu yâ Qayyûm, birahmatika astaghîth, aslih lî sha\'nî kullah, wa lâ takilnî ilâ nafsî tarfata \'ayn.',
      french: 'Ô Vivant, ô Subsistant par Toi-même ! Par Ta miséricorde j\'implore Ton secours : réforme toutes mes affaires et ne m\'abandonne pas à moi-même ne serait-ce qu\'un clin d\'œil.',
      effect: 'Recommandée par le Prophète ﷺ à sa fille Fâtima matin et soir : elle confie l\'organisation, le travail et chaque décision du jour au secours parfait d\'Allah.',
      source: 'As-Sunan al-Kubrâ d\'an-Nasâ\'î (n° 10405)',
      keywords: 'organisation affaires secours travail reussite gestion fatigue'
    },
    {
      id: 'dette-suffisance',
      category: 'etudes',
      categoryLabel: 'Études & Travail',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Pour la suffisance licite et rembourser ses dettes',
      arabic: 'اللَّهُمَّ اكْفِنِي بِحَلَالِكَ عَنْ حَرَامِكَ، وَأَغْنِنِي بِفَضْلِكَ عَمَّنْ سِوَاكَ',
      phonetic: 'Allâhumma kfinî bihalâlika \'an harâmik, wa aghninî bifadlika \'amman siwâk.',
      french: 'Ô Allah, accorde-moi par ce que Tu as rendu licite de quoi me passer de ce que Tu as interdit, et enrichis-moi par Ta grâce afin que je n\'aie besoin de nul autre que Toi.',
      effect: 'Le Prophète ﷺ enseigna cette invocation en assurant que même si l\'on avait une dette aussi lourde qu\'une montagne, Allah aiderait à s\'en acquitter.',
      source: 'Sunan at-Tirmidhî (n° 3563)',
      keywords: 'dette argent halal licite rizq finance travail independance'
    },

    /* --- MATIN & SOIR (7) --- */
    {
      id: 'matin-confiance',
      category: 'matin-soir',
      categoryLabel: 'Matin & Soir',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Invocation du matin (début de journée)',
      arabic: 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ',
      phonetic: 'Allâhumma bika asbahnâ, wa bika amsaynâ, wa bika nahyâ, wa bika namûtu, wa ilayka n-nushûr.',
      french: 'Ô Allah, c\'est par Toi que nous entrons dans le matin, par Toi que nous entrons dans le soir, par Toi que nous vivons, par Toi que nous mourons et c\'est vers Toi que se fera la résurrection.',
      effect: 'Place toute la journée sous la protection et la bénédiction d\'Allah dès le réveil, en donnant du sens, de l\'énergie et de la sérénité à chaque action entreprise.',
      source: 'Sunan at-Tirmidhî (n° 3391)',
      keywords: 'matin reveil journee benediction baraka'
    },
    {
      id: 'soir-serenite',
      category: 'matin-soir',
      categoryLabel: 'Matin & Soir',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Invocation du soir (apaisement & retour)',
      arabic: 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ',
      phonetic: 'Allâhumma bika amsaynâ, wa bika asbahnâ, wa bika nahyâ, wa bika namûtu, wa ilayka l-masîr.',
      french: 'Ô Allah, c\'est par Toi que nous entrons dans le soir, par Toi que nous entrons dans le matin, par Toi que nous vivons, par Toi que nous mourons et c\'est vers Toi qu\'est la destination finale.',
      effect: 'Clôture la journée dans la gratitude, libère le mental des soucis accumulés et invite à la protection divine pour toute la nuit.',
      source: 'Sunan at-Tirmidhî (n° 3391)',
      keywords: 'soir nuit gratitude protection calme apaisement'
    },
    {
      id: 'matin-royaute',
      category: 'matin-soir',
      categoryLabel: 'Matin & Soir',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'La royauté appartient à Allah (Matin)',
      arabic: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
      phonetic: 'Asbahnâ wa asbaha l-mulku lillâh, wa l-hamdu lillâh, lâ ilâha illa-llâhu wahdahu lâ sharîka lah, lahu l-mulku wa lahu l-hamdu wa Huwa \'alâ kulli shay\'in qadîr.',
      french: 'Nous voici entrés dans le matin et la royauté appartient à Allah. Louange à Allah, nulle divinité n\'est digne d\'adoration sauf Allah Seul sans associé ; à Lui la royauté et la louange et Il est Omnipotent.',
      effect: 'Ouvre la journée par la reconnaissance de la souveraineté absolue d\'Allah, source de calme intérieur et de bénédiction dans toutes les entreprises.',
      source: 'Sahîh Muslim (n° 2723)',
      keywords: 'matin royaute louange gratitude protection journee'
    },
    {
      id: 'sante-corps',
      category: 'matin-soir',
      categoryLabel: 'Matin & Soir',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Pour la santé du corps, de l\'ouïe et de la vue',
      arabic: 'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَٰهَ إِلَّا أَنْتَ، اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَٰهَ إِلَّا أَنْتَ',
      phonetic: 'Allâhumma \'âfinî fî badanî, Allâhumma \'âfinî fî sam\'î, Allâhumma \'âfinî fî basarî, lâ ilâha illâ Ant. Allâhumma innî a\'ûdhu bika mina l-kufri wa l-faqr, wa a\'ûdhu bika min \'adhâbi l-qabr, lâ ilâha illâ Ant.',
      french: 'Ô Allah, préserve mon corps en bonne santé, préserve mon ouïe, préserve ma vue, nulle divinité sauf Toi. Ô Allah, je cherche refuge auprès de Toi contre la mécréance et la pauvreté, et contre le châtiment de la tombe, nulle divinité sauf Toi.',
      effect: 'Récitée 3 fois le matin et 3 fois le soir, elle demande à Allah la préservation de la santé physique, des sens, de la foi et de la dignité.',
      source: 'Sunan Abî Dâwûd (n° 5090)',
      keywords: 'sante corps vue ouie pauvrete protection matin soir'
    },
    {
      id: 'satisfaction-allah',
      category: 'matin-soir',
      categoryLabel: 'Matin & Soir',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Satisfaction par Allah, l\'Islam et le Prophète ﷺ',
      arabic: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
      phonetic: 'Radîtu billâhi Rabban, wa bil-islâmi dînan, wa bi-Muhammadin sallallâhu \'alayhi wa sallama nabiyyâ.',
      french: 'Je suis pleinement satisfait d\'Allah comme Seigneur, de l\'Islam comme religion et de Muhammad ﷺ comme Prophète.',
      effect: 'Selon le hadith authentique, celui qui la prononce 3 fois le matin et 3 fois le soir a pour promesse qu\'Allah le satisfera pleinement le Jour de la Résurrection.',
      source: 'Musnad Ahmad & Sunan Abî Dâwûd (n° 5072)',
      keywords: 'satisfaction islam foi paradis matin soir joie'
    },
    {
      id: 'ayat-kursi',
      category: 'matin-soir',
      categoryLabel: 'Matin & Soir',
      reciter: 'Cheikh Al-Minshawi',
      title: 'Le Verset du Trône (Âyat al-Kursî)',
      arabic: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ، لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ، لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ، مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ، يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ، وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ، وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ، وَلَا يَئُودُهُ حِفْظُهُمَا، وَهُوَ الْعَلِيُّ الْعَظِيمُ',
      phonetic: 'Allâhu lâ ilâha illâ Huwa l-Hayyu l-Qayyûm, lâ ta\'khudhuhu sinatun wa lâ nawm, lahu mâ fi s-samâwâti wa mâ fi l-ard, man dha lladhî yashfa\'u \'indahu illâ bi-idhnih, ya\'lamu mâ bayna aydîhim wa mâ khalfahum, wa lâ yuhîtûna bishay\'in min \'ilmihi illâ bimâ shâ\', wasi\'a kursiyyuhu s-samâwâti wa l-ard, wa lâ ya\'ûduhu hifzuhumâ, wa Huwa l-\'Aliyyu l-\'Azîm.',
      french: 'Allah ! Point de divinité à part Lui, le Vivant, Celui qui subsiste par Lui-même. Ni somnolence ni sommeil ne Le saisissent. À Lui appartient tout ce qui est dans les cieux et sur la terre. Qui peut intercéder auprès de Lui sans Sa permission ? Il connaît leur passé et leur futur. Et de Sa science, ils n\'embrassent que ce qu\'Il veut. Son Trône déborde les cieux et la terre, dont la garde ne Lui coûte aucune peine. Et Il est le Très-Haut, le Très-Grand.',
      effect: 'Le plus grand verset du Coran : récité après chaque prière, matin, soir et avant de dormir, il assure une garde angélique continue jusqu\'au lendemain.',
      source: 'Coran — Sourate Al-Baqarah (2:255) & Sahîh al-Bukhârî',
      keywords: 'ayat kursi verset trone protection sommeil nuit priere matin soir'
    },
    {
      id: 'nuit-reveil',
      category: 'matin-soir',
      categoryLabel: 'Matin & Soir',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'En se retournant ou en se réveillant la nuit',
      arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ الْوَاحِدُ الْقَهَّارُ، رَبُّ السَّمَاوَاتِ وَالْأَرْضِ وَمَا بَيْنَهُمَا الْعَزِيزُ الْغَفَّارُ',
      phonetic: 'Lâ ilâha illa-llâhu l-Wâhidu l-Qahhâr, Rabbu s-samâwâti wa l-ardi wa mâ baynahuma l-\'Azîzu l-Ghaffâr.',
      french: 'Nulle divinité sauf Allah, l\'Unique, le Dominateur suprême, Seigneur des cieux et de la terre et de tout ce qui se trouve entre eux, le Tout-Puissant, le Grand Pardonneur.',
      effect: 'Apaise immédiatement les insomnies, les pensées nocturnes et les réveils agités en ramenant le cœur dans le rappel d\'Allah.',
      source: 'Sunan an-Nasâ\'î al-Kubrâ & al-Hâkim',
      keywords: 'nuit insomnie reveil sommeil calme paix'
    },

    /* --- PROTECTION & PAIX (7) --- */
    {
      id: 'protection-matin-soir',
      category: 'protection',
      categoryLabel: 'Protection & Paix',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Protection complète contre tout mal (3 fois)',
      arabic: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
      phonetic: 'Bismillâhi lladhî lâ yadurru ma\'a smihi shay\'un fi l-ardi wa lâ fi s-samâ\'i wa Huwa s-Samî\'u l-\'Alîm.',
      french: 'Au nom d\'Allah, avec le Nom duquel rien sur terre ni dans le ciel ne peut nuire, et Il est Celui qui entend tout et sait tout.',
      effect: 'Récitée 3 fois le matin et 3 fois le soir, elle constitue un bouclier spirituel contre les nuisances soudaines, les accidents et les épreuves imprévues.',
      source: 'Sunan Abî Dâwûd (n° 5088) & at-Tirmidhî',
      keywords: 'protection mal bouclier securite matin soir'
    },
    {
      id: 'contre-anxiete',
      category: 'protection',
      categoryLabel: 'Protection & Paix',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Contre le stress, la tristesse et la paresse',
      arabic: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ وَغَلَبَةِ الرِّجَالِ',
      phonetic: 'Allâhumma innî a\'ûdhu bika mina l-hammi wa l-hazan, wa l-\'ajzi wa l-kasal, wa l-bukhli wa l-jubn, wa dala\'i d-dayni wa ghalabati r-rijâl.',
      french: 'Ô Allah, je cherche refuge auprès de Toi contre l\'angoisse et la tristesse, l\'incapacité et la paresse, l\'avarice et la lâcheté, le fardeau des dettes et la domination des hommes.',
      effect: 'Remède complet du cœur et de la volonté : chasse l\'anxiété, combat la procrastination (la paresse), redonne courage et soulage la pression financière ou morale.',
      source: 'Sahîh al-Bukhârî (n° 6369)',
      keywords: 'stress angoisse tristesse paresse procrastination dette courage'
    },
    {
      id: 'detresse-younous',
      category: 'protection',
      categoryLabel: 'Protection & Paix',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Invocation de la délivrance (Prophète Younous)',
      arabic: 'لَا إِلَٰهَ إِلَّا أَنْتَ سُبْحَانَكَ إِنِّي كُنْتُ مِنَ الظَّالِمِينَ',
      phonetic: 'Lâ ilâha illâ Anta subhânaka innî kuntu mina z-zâlimîn.',
      french: 'Nulle divinité n\'est digne d\'adoration sauf Toi ! Gloire à Toi ! J\'ai certes été parmi les injustes.',
      effect: 'Le Prophète ﷺ a affirmé qu\'aucun musulman ne formule cette invocation dans une situation de détresse ou d\'impasse sans qu\'Allah ne l\'exauce et ne lui ouvre une issue.',
      source: 'Coran (21:87) & Sunan at-Tirmidhî (n° 3505)',
      keywords: 'detresse urgence souci delivrance younous exaucement'
    },
    {
      id: 'esperance-misericorde',
      category: 'protection',
      categoryLabel: 'Protection & Paix',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Espérance en la miséricorde d\'Allah (contre l\'accablement)',
      arabic: 'اللَّهُمَّ رَحْمَتَكَ أَرْجُو فَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ، وَأَصْلِحْ لِي شَأْنِي كُلَّهُ، لَا إِلَٰهَ إِلَّا أَنْتَ',
      phonetic: 'Allâhumma rahmataka arjû falâ takilnî ilâ nafsî tarfata \'ayn, wa aslih lî sha\'nî kullah, lâ ilâha illâ Ant.',
      french: 'Ô Allah, c\'est Ta miséricorde que j\'espère : ne m\'abandonne pas à moi-même ne serait-ce qu\'un clin d\'œil, et réforme toutes mes affaires ; nulle divinité sauf Toi.',
      effect: 'L\'invocation des moments d\'accablement : elle remplace le découragement par une espérance douce et remet toute la situation entre les mains d\'Allah.',
      source: 'Sunan Abî Dâwûd (n° 5090) & Ahmad',
      keywords: 'accablement espoir misericorde detresse fatigue paix'
    },
    {
      id: 'grande-detresse',
      category: 'protection',
      categoryLabel: 'Protection & Paix',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Dans la grande détresse ou l\'épreuve intense',
      arabic: 'لَا إِلَٰهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَٰهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَٰهَ إِلَّا اللَّهُ رَبُّ السَّمَاوَاتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ',
      phonetic: 'Lâ ilâha illa-llâhu l-\'Azîmu l-Halîm, lâ ilâha illa-llâhu Rabbu l-\'Arshi l-\'Azîm, lâ ilâha illa-llâhu Rabbu s-samâwâti wa Rabbu l-ardi wa Rabbu l-\'Arshi l-Karîm.',
      french: 'Nulle divinité sauf Allah, le Très-Grand, le Longanime. Nulle divinité sauf Allah, Seigneur du Trône immense. Nulle divinité sauf Allah, Seigneur des cieux, Seigneur de la terre et Seigneur du Trône noble.',
      effect: 'Le Prophète ﷺ récitait cette magnifique glorification lors des épreuves les plus éprouvantes : elle rappelle la grandeur d\'Allah face à toute difficulté.',
      source: 'Sahîh al-Bukhârî (n° 6346) & Muslim',
      keywords: 'grande detresse epreuve peur angoisse secours force'
    },
    {
      id: 'hasbiyallah',
      category: 'protection',
      categoryLabel: 'Protection & Paix',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Allah me suffit (Hasbiyallâh — 7 fois)',
      arabic: 'حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
      phonetic: 'Hasbiyallâhu lâ ilâha illâ Huwa, \'alayhi tawakkaltu wa Huwa Rabbu l-\'Arshi l-\'Azîm.',
      french: 'Allah me suffit, nulle divinité sauf Lui ; en Lui je place ma confiance et Il est le Seigneur du Trône immense.',
      effect: 'Celui qui la récite 7 fois le matin et 7 fois le soir, Allah lui suffit contre tout ce qui le préoccupe dans cette vie et dans l\'au-delà.',
      source: 'Coran (9:129) & Sunan Abî Dâwûd (n° 5081)',
      keywords: 'hasbiyallah confiance souci protection paix matin soir'
    },
    {
      id: 'protection-lieu',
      category: 'protection',
      categoryLabel: 'Protection & Paix',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'En arrivant dans un lieu nouveau ou la nuit',
      arabic: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
      phonetic: 'A\'ûdhu bikalimâti llâhi t-tâmmâti min sharri mâ khalaq.',
      french: 'Je cherche refuge auprès des paroles parfaites d\'Allah contre le mal de tout ce qu\'Il a créé.',
      effect: 'Selon le hadith authentique, celui qui la récite en arrivant dans un endroit ou le soir est protégé contre toute nuisance jusqu\'à son départ.',
      source: 'Sahîh Muslim (n° 2708)',
      keywords: 'lieu voyage hotel maison nuit protection mal'
    },

    /* --- PARDON & RIZQ (5) --- */
    {
      id: 'sayyid-istighfar',
      category: 'pardon',
      categoryLabel: 'Pardon & Rizq',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Maîtresse des demandes de pardon (Sayyid al-Istighfâr)',
      arabic: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي، فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
      phonetic: 'Allâhumma Anta Rabbî lâ ilâha illâ Anta, khalaqtanî wa ana \'abduk, wa ana \'alâ \'ahdika wa wa\'dika ma stata\'t, a\'ûdhu bika min sharri mâ sana\'t, abû\'u laka bini\'matika \'alayya, wa abû\'u bidhanbî, faghfir lî fa-innahu lâ yaghfiru dh-dhunûba illâ Anta.',
      french: 'Ô Allah, Tu es mon Seigneur, nulle divinité sauf Toi. Tu m\'as créé et je suis Ton serviteur ; je respecte Ton pacte et Ta promesse autant que je le peux. Je cherche refuge auprès de Toi contre le mal que j\'ai commis, je reconnais Tes bienfaits envers moi et je reconnais mes péchés : pardonne-moi, car nul autre que Toi ne pardonne les péchés.',
      effect: 'Considérée comme la plus noble demande de pardon : elle purifie le cœur, efface les fautes et promet le Paradis à celui qui la récite avec conviction le matin et le soir.',
      source: 'Sahîh al-Bukhârî (n° 6306)',
      keywords: 'pardon istighfar repentir paradis peches'
    },
    {
      id: 'rizq-fajr',
      category: 'pardon',
      categoryLabel: 'Pardon & Rizq',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Pour la subsistance licite et la réussite (après Fajr)',
      arabic: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا',
      phonetic: 'Allâhumma innî as\'aluka \'ilman nâfi\'â, wa rizqan tayyibâ, wa \'amalan mutaqabbalâ.',
      french: 'Ô Allah, je Te demande une science utile, une subsistance bonne et licite, ainsi que des œuvres agréées.',
      effect: 'Le Prophète ﷺ la récitait chaque matin juste après la prière de Fajr. Elle rassemble les trois piliers d\'une vie équilibrée : savoir utile, revenus bénis (rizq) et actions récompensées.',
      source: 'Sunan Ibn Mâjah (n° 925)',
      keywords: 'rizq argent travail subsistance fajr reussite baraka'
    },
    {
      id: 'pardon-assemblee',
      category: 'pardon',
      categoryLabel: 'Pardon & Rizq',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Clôture d\'une réunion ou discussion (Kaffârat al-Majlis)',
      arabic: 'سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ، أَسْتَغْفِرُكَ وَأَتُوبُ إِلَيْكَ',
      phonetic: 'Subhânaka Allâhumma wa bihamdik, ash-hadu an lâ ilâha illâ Ant, astaghfiruka wa atûbu ilayk.',
      french: 'Gloire et louange à Toi, ô Allah ! J\'atteste qu\'il n\'y a de divinité que Toi ; je Te demande pardon et je me repens à Toi.',
      effect: 'Récitée à la fin d\'une discussion, d\'une réunion ou d\'une journée, elle expie les paroles futiles ou maladroites qui ont pu être prononcées.',
      source: 'Sunan at-Tirmidhî (n° 3433) & Abî Dâwûd',
      keywords: 'reunion discussion parole pardon expiation repentir assemblee'
    },
    {
      id: 'protection-ame',
      category: 'pardon',
      categoryLabel: 'Pardon & Rizq',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Protection de l\'âme contre soi-même et Satan',
      arabic: 'اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَى نَفْسِي سُوءًا أَوْ أَجُرَّهُ إِلَى مُسْلِمٍ',
      phonetic: 'Allâhumma \'âlima l-ghaybi wa sh-shahâdah, fâtira s-samâwâti wa l-ard, Rabba kulli shay\'in wa malîkah, ash-hadu an lâ ilâha illâ Ant, a\'ûdhu bika min sharri nafsî, wa min sharri sh-shaytâni wa shirkih, wa an aqtarifa \'alâ nafsî sû\'an aw ajurrahu ilâ muslim.',
      french: 'Ô Allah, Connaisseur de l\'invisible et du visible, Créateur des cieux et de la terre, Seigneur et Souverain de toute chose ! J\'atteste qu\'il n\'y a de divinité que Toi. Je cherche refuge auprès de Toi contre le mal de mon propre ego, contre le mal de Satan et ses pièges, et contre le fait de me nuire à moi-même ou d\'attirer un mal sur un musulman.',
      effect: 'Enseignée par le Prophète ﷺ à Abû Bakr pour le matin, le soir et le coucher : elle protège des tentations, des mauvaises habitudes et purifie le comportement.',
      source: 'Sunan at-Tirmidhî (n° 3392) & Abî Dâwûd',
      keywords: 'ame nafs satan tentation protection coeur pardon matin soir'
    },
    {
      id: 'pardon-allegement',
      category: 'pardon',
      categoryLabel: 'Pardon & Rizq',
      reciter: 'Cheikh Al-Minshawi',
      title: 'Pour le pardon et l\'allègement des épreuves (Fin d\'Al-Baqarah)',
      arabic: 'رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا، رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا، رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ، وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا، أَنتَ مَوْلَانَا فَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ',
      phonetic: 'Rabbanâ lâ tu\'âkhidhnâ in nasînâ aw akhta\'nâ, Rabbanâ wa lâ tahmil \'alaynâ isran kamâ hamaltahu \'ala lladhîna min qablinâ, Rabbanâ wa lâ tuhammilnâ mâ lâ tâqata lanâ bih, wa\'fu \'annâ waghfir lanâ warhamnâ, Anta Mawlânâ fansurnâ \'ala l-qawmi l-kâfirîn.',
      french: 'Seigneur ! Ne nous châtie pas s\'il nous arrive d\'oublier ou de commettre une erreur. Seigneur ! Ne nous charge pas d\'un fardeau lourd comme celui que Tu as imposé à ceux qui vécurent avant nous. Seigneur ! Ne nous impose pas ce que nous ne pouvons supporter ; efface nos fautes, pardonne-nous et fais-nous miséricorde. Tu es notre Maître : accorde-nous la victoire.',
      effect: 'Selon Sahîh Muslim, à chaque phrase de cette immense invocation coranique, Allah a répondu : « Je l\'ai exaucé ! » Elle soulage profondément les cœurs lourds.',
      source: 'Coran — Sourate Al-Baqarah (2:286) & Sahîh Muslim',
      keywords: 'pardon baqarah epreuve fardeau misericorde erreur oubli force'
    },

    /* --- QUOTIDIEN (11) --- */
    {
      id: 'bien-ici-au-dela',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Le bien ici-bas et dans l\'au-delà',
      arabic: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
      phonetic: 'Rabbanâ âtinâ fi d-dunyâ hasanatan wa fi l-âkhirati hasanatan wa qinâ \'adhâba n-nâr.',
      french: 'Seigneur ! Accorde-nous une belle part ici-bas, une belle part dans l\'au-delà, et préserve-nous du châtiment du Feu.',
      effect: 'Invocation globale par excellence : elle englobe la santé, la paix familiale, la réussite matérielle et le salut éternel en une seule phrase coranique.',
      source: 'Coran — Sourate Al-Baqarah (2:201)',
      keywords: 'bonheur reussite sante famille bien quotidien'
    },
    {
      id: 'sortie-maison',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'En sortant de chez soi',
      arabic: 'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
      phonetic: 'Bismillâh, tawakkaltu \'ala-llâh, wa lâ hawla wa lâ quwwata illâ billâh.',
      french: 'Au nom d\'Allah, je place ma confiance en Allah ; il n\'y a de force ni de puissance qu\'en Allah.',
      effect: 'À celui qui la dit en quittant sa maison, il est annoncé qu\'il est guidé, préservé et suffi dans ses démarches, et les mauvaises influences s\'écartent de son chemin.',
      source: 'Sunan Abî Dâwûd (n° 5095) & at-Tirmidhî',
      keywords: 'sortie maison voyage trajet route protection confiance'
    },
    {
      id: 'protection-sortie',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Protection contre l\'erreur et l\'injustice dehors',
      arabic: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ أَنْ أَضِلَّ أَوْ أُضَلَّ، أَوْ أَزِلَّ أَوْ أُزَلَّ، أَوْ أَظْلِمَ أَوْ أُظْلَمَ، أَوْ أَجْهَلَ أَوْ يُجْهَلَ عَلَيَّ',
      phonetic: 'Allâhumma innî a\'ûdhu bika an adilla aw udall, aw azilla aw uzall, aw azlima aw uzlam, aw ajhala aw yujhala \'alayy.',
      french: 'Ô Allah, je cherche refuge auprès de Toi contre le fait de m\'égarer ou d\'être égaré, de glisser ou d\'être poussé à la faute, d\'être injuste ou de subir l\'injustice, d\'agir avec ignorance ou d\'en être victime.',
      effect: 'Le Prophète ﷺ ne quittait jamais sa maison sans lever le regard vers le ciel et prononcer cette invocation qui protège des conflits et mauvais choix.',
      source: 'Sunan Abî Dâwûd (n° 5094) & at-Tirmidhî',
      keywords: 'sortie maison injustice conflit travail protection erreur'
    },
    {
      id: 'avant-dormir',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Avant de s\'endormir',
      arabic: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
      phonetic: 'Bismika Allâhumma amûtu wa ahyâ.',
      french: 'C\'est en Ton Nom, ô Allah, que je meurs (m\'endors) et que je vis (me réveille).',
      effect: 'Apaise l\'esprit au moment du coucher, place le sommeil sous la garde d\'Allah et prépare un réveil serein pour la prière du Fajr.',
      source: 'Sahîh al-Bukhârî (n° 6324)',
      keywords: 'dormir sommeil nuit repos coucher'
    },
    {
      id: 'au-reveil',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Au réveil le matin',
      arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
      phonetic: 'Al-hamdu lillâhi lladhî ahyânâ ba\'da mâ amâtanâ wa ilayhi n-nushûr.',
      french: 'Louange à Allah qui nous a rendu la vie après nous avoir fait mourir (par le sommeil), et c\'est vers Lui que se fera la résurrection.',
      effect: 'Premier mot de gratitude dès l\'ouverture des yeux : transforme chaque nouveau jour en un cadeau conscient et béni.',
      source: 'Sahîh al-Bukhârî (n° 6312)',
      keywords: 'reveil matin gratitude sommeil journee fajr'
    },
    {
      id: 'pour-parents',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Al-Minshawi',
      title: 'Invocation pour ses parents',
      arabic: 'رَبِّ ارْحَمْهُمَا كَمَا رَبَّيَانِي صَغِيرًا',
      phonetic: 'Rabbi rhamhumâ kamâ rabbayânî saghîrâ.',
      french: 'Seigneur, fais-leur miséricorde à tous deux comme ils m\'ont élevé tout petit.',
      effect: 'Honorer ses parents par l\'invocation (qu\'ils soient vivants ou décédés) est l\'une des causes majeures de bénédiction, d\'apaisement familial et de réussite dans la vie.',
      source: 'Coran — Sourate Al-Isrâ\' (17:24)',
      keywords: 'parents mere pere famille misericorde benediction'
    },
    {
      id: 'pour-famille',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Al-Minshawi',
      title: 'Pour son foyer, son conjoint et ses enfants',
      arabic: 'رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا',
      phonetic: 'Rabbanâ hab lanâ min azwâjinâ wa dhurriyyâtinâ qurrata a\'yunin waj\'alnâ lil-muttaqîna imâmâ.',
      french: 'Seigneur ! Donne-nous, en nos épouses (et époux) et nos descendants, la joie des yeux, et fais de nous un modèle pour les pieux.',
      effect: 'Attire l\'harmonie, l\'affection, la piété et la baraka au sein du foyer, du mariage et dans l\'éducation des enfants.',
      source: 'Coran — Sourate Al-Furqân (25:74)',
      keywords: 'famille mariage conjoint femme mari enfants foyer bonheur'
    },
    {
      id: 'apres-repas',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Après le repas (gratitude & pardon)',
      arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنِي هَٰذَا وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ',
      phonetic: 'Al-hamdu lillâhi lladhî at\'amanî hâdhâ wa razaqanîhi min ghayri hawlin minnî wa lâ quwwah.',
      french: 'Louange à Allah qui m\'a nourri de ceci et me l\'a accordé sans aucune force ni puissance de ma part.',
      effect: 'Selon le hadith authentique, celui qui la prononce après avoir mangé voit ses péchés mineurs passés pardonnés et attire la baraka dans sa subsistance.',
      source: 'Sunan at-Tirmidhî (n° 3458) & Abî Dâwûd',
      keywords: 'repas manger nourriture gratitude pardon baraka'
    },
    {
      id: 'en-voiture',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'En voiture, transport ou départ en voyage',
      arabic: 'سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَٰذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ، وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ، الْحَمْدُ لِلَّهِ، الْحَمْدُ لِلَّهِ، الْحَمْدُ لِلَّهِ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، سُبْحَانَكَ اللَّهُمَّ إِنِّي ظَلَمْتُ نَفْسِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
      phonetic: 'Subhâna lladhî sakh-khara lanâ hâdhâ wa mâ kunnâ lahu muqrinîn, wa innâ ilâ Rabbinâ lamunqalibûn. Al-hamdu lillâh, al-hamdu lillâh, al-hamdu lillâh. Allâhu Akbar, Allâhu Akbar, Allâhu Akbar. Subhânaka Allâhumma innî zalamtu nafsî faghfir lî, fa-innahu lâ yaghfiru dh-dhunûba illâ Ant.',
      french: 'Gloire à Celui qui a mis ceci à notre service alors que nous n\'étions pas capables de le dominer, et c\'est vers notre Seigneur que nous retournerons. Louange à Allah (3 fois). Allah est le Plus Grand (3 fois). Gloire à Toi ô Allah, j\'ai été injuste envers moi-même, pardonne-moi car nul autre que Toi ne pardonne les péchés.',
      effect: 'Place chaque trajet en voiture, avion ou transport sous la sauvegarde d\'Allah et transforme le déplacement en moment de sérénité et de pardon.',
      source: 'Sunan Abî Dâwûd (n° 2602) & at-Tirmidhî',
      keywords: 'voiture trajet route voyage avion transport securite accident'
    },
    {
      id: 'pluie-benefique',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Lorsqu\'il pleut (moment d\'exaucement)',
      arabic: 'اللَّهُمَّ صَيِّبًا نَافِعًا',
      phonetic: 'Allâhumma sayyiban nâfi\'â.',
      french: 'Ô Allah, fais que ce soit une pluie bénéfique !',
      effect: 'La chute de la pluie est un moment béni où les invocations sont particulièrement exaucées : cette formule demande que la pluie soit source de vie et de miséricorde.',
      source: 'Sahîh al-Bukhârî (n° 1032)',
      keywords: 'pluie meteo benediction exaucement misericorde'
    },
    {
      id: 'visite-malade',
      category: 'quotidien',
      categoryLabel: 'Quotidien',
      reciter: 'Cheikh Hamad Al-Durayhim',
      title: 'Pour la guérison d\'un malade (7 fois)',
      arabic: 'أَسْأَلُ اللَّهَ الْعَظِيمَ رَبَّ الْعَرْشِ الْعَظِيمِ أَنْ يَشْفِيَكَ',
      phonetic: 'As\'alu llâha l-\'Azîm, Rabba l-\'Arshi l-\'Azîm, an yashfiyak.',
      french: 'Je demande à Allah le Très-Grand, Seigneur du Trône immense, qu\'Il te guérisse.',
      effect: 'Récitée 7 fois auprès d\'une personne malade (ou en pensant à un proche souffrant), cette invocation prophétique implore la guérison rapide et complète par la grâce d\'Allah.',
      source: 'Sunan at-Tirmidhî (n° 2083) & Abî Dâwûd',
      keywords: 'malade guerison sante hopital proche visite shifa'
    }
  ];

  // Méthodes de calcul astronomique (100 % hors ligne)
  const PRAYER_METHODS = {
    MWL: { label: 'Ligue Islamique Mondiale', fajr: 18, isha: 17 },
    UOIF: { label: 'UOIF — France', fajr: 12, isha: 12 },
    Egypt: { label: 'Autorité Égyptienne', fajr: 19.5, isha: 17.5 },
    Makkah: { label: 'Umm al-Qura — La Mecque', fajr: 18.5, ishaMin: 90 },
    ISNA: { label: 'ISNA — Amérique du Nord', fajr: 15, isha: 15 },
    Karachi: { label: 'Université de Karachi', fajr: 18, isha: 18 }
  };

  // Base de villes intégrée hors ligne (Afrique de l'Ouest, Maghreb, Europe, Canada, Lieux saints)
  const PRAYER_CITIES = [
    { id: 'dakar', name: 'Dakar, Sénégal', lat: 14.7167, lng: -17.4677, tz: 'Africa/Dakar', method: 'MWL' },
    { id: 'thies', name: 'Thiès, Sénégal', lat: 14.7910, lng: -16.9359, tz: 'Africa/Dakar', method: 'MWL' },
    { id: 'touba', name: 'Touba, Sénégal', lat: 14.8645, lng: -15.8756, tz: 'Africa/Dakar', method: 'MWL' },
    { id: 'saint-louis', name: 'Saint-Louis, Sénégal', lat: 16.0179, lng: -16.4896, tz: 'Africa/Dakar', method: 'MWL' },
    { id: 'kaolack', name: 'Kaolack, Sénégal', lat: 14.1519, lng: -16.0726, tz: 'Africa/Dakar', method: 'MWL' },
    { id: 'ziguinchor', name: 'Ziguinchor, Sénégal', lat: 12.5681, lng: -16.2719, tz: 'Africa/Dakar', method: 'MWL' },
    { id: 'abidjan', name: 'Abidjan, Côte d\'Ivoire', lat: 5.3600, lng: -4.0083, tz: 'Africa/Abidjan', method: 'MWL' },
    { id: 'bamako', name: 'Bamako, Mali', lat: 12.6392, lng: -8.0029, tz: 'Africa/Bamako', method: 'MWL' },
    { id: 'conakry', name: 'Conakry, Guinée', lat: 9.6412, lng: -13.5784, tz: 'Africa/Conakry', method: 'MWL' },
    { id: 'nouakchott', name: 'Nouakchott, Mauritanie', lat: 18.0735, lng: -15.9582, tz: 'Africa/Nouakchott', method: 'MWL' },
    { id: 'niamey', name: 'Niamey, Niger', lat: 13.5116, lng: 2.1254, tz: 'Africa/Niamey', method: 'MWL' },
    { id: 'ouagadougou', name: 'Ouagadougou, Burkina Faso', lat: 12.3714, lng: -1.5197, tz: 'Africa/Ouagadougou', method: 'MWL' },
    { id: 'lome', name: 'Lomé, Togo', lat: 6.1319, lng: 1.2228, tz: 'Africa/Lome', method: 'MWL' },
    { id: 'cotonou', name: 'Cotonou, Bénin', lat: 6.3703, lng: 2.3912, tz: 'Africa/Porto-Novo', method: 'MWL' },
    { id: 'casablanca', name: 'Casablanca, Maroc', lat: 33.5731, lng: -7.5898, tz: 'Africa/Casablanca', method: 'MWL' },
    { id: 'rabat', name: 'Rabat, Maroc', lat: 34.0209, lng: -6.8416, tz: 'Africa/Casablanca', method: 'MWL' },
    { id: 'alger', name: 'Alger, Algérie', lat: 36.7538, lng: 3.0588, tz: 'Africa/Algiers', method: 'MWL' },
    { id: 'tunis', name: 'Tunis, Tunisie', lat: 36.8065, lng: 10.1815, tz: 'Africa/Tunis', method: 'MWL' },
    { id: 'paris', name: 'Paris, France', lat: 48.8566, lng: 2.3522, tz: 'Europe/Paris', method: 'UOIF' },
    { id: 'lyon', name: 'Lyon, France', lat: 45.7640, lng: 4.8357, tz: 'Europe/Paris', method: 'UOIF' },
    { id: 'marseille', name: 'Marseille, France', lat: 43.2965, lng: 5.3698, tz: 'Europe/Paris', method: 'UOIF' },
    { id: 'lille', name: 'Lille, France', lat: 50.6292, lng: 3.0573, tz: 'Europe/Paris', method: 'UOIF' },
    { id: 'toulouse', name: 'Toulouse, France', lat: 43.6047, lng: 1.4442, tz: 'Europe/Paris', method: 'UOIF' },
    { id: 'bruxelles', name: 'Bruxelles, Belgique', lat: 50.8503, lng: 4.3517, tz: 'Europe/Brussels', method: 'UOIF' },
    { id: 'geneve', name: 'Genève, Suisse', lat: 46.2044, lng: 6.1432, tz: 'Europe/Zurich', method: 'UOIF' },
    { id: 'montreal', name: 'Montréal, Canada', lat: 45.5017, lng: -73.5673, tz: 'America/Toronto', method: 'ISNA' },
    { id: 'mecque', name: 'La Mecque, Arabie saoudite', lat: 21.4225, lng: 39.8262, tz: 'Asia/Riyadh', method: 'Makkah' },
    { id: 'medine', name: 'Médine, Arabie saoudite', lat: 24.4672, lng: 39.6112, tz: 'Asia/Riyadh', method: 'Makkah' }
  ];

  // Les 5 prières obligatoires (+ noms locaux optionnels) et le lever du soleil (informatif)
  const PRAYER_ITEMS = [
    { key: 'fajr', name: 'Fajr', localName: 'Sobh', obligatory: true, icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 18a5 5 0 0 0-10 0"></path><line x1="12" y1="9" x2="12" y2="2"></line><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"></line><line x1="1" y1="18" x2="3" y2="18"></line><line x1="21" y1="18" x2="23" y2="18"></line><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"></line><line x1="23" y1="22" x2="1" y2="22"></line></svg>' },
    { key: 'sunrise', name: 'Lever du soleil', localName: 'Chourouk', obligatory: false, icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 18a5 5 0 0 0-10 0"></path><line x1="12" y1="2" x2="12" y2="9"></line><polyline points="8 6 12 2 16 6"></polyline><line x1="23" y1="22" x2="1" y2="22"></line></svg>' },
    { key: 'dhuhr', name: 'Dhuhr', localName: 'Tisbar', obligatory: true, icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>' },
    { key: 'asr', name: 'Asr', localName: 'Takusaan', obligatory: true, icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line></svg>' },
    { key: 'maghrib', name: 'Maghrib', localName: 'Timis', obligatory: true, icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 18a5 5 0 0 0-10 0"></path><line x1="12" y1="9" x2="12" y2="2"></line><polyline points="16 5 12 9 8 5"></polyline><line x1="23" y1="22" x2="1" y2="22"></line></svg>' },
    { key: 'isha', name: 'Isha', localName: 'Guéwé', obligatory: true, icon: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>' }
  ];

  // Cache mémoire des horaires calculés pour le jour et le lendemain (actualisé automatiquement)
  let prayerCache = {
    signature: '',
    dateKey: '',
    today: null,
    tomorrow: null,
    lastNextKey: ''
  };

  // Valeurs en cours d'édition dans la modale
  const formSelection = {
    scheduledFor: 'today',
    recurrence: 'once',
    priority: 'medium',
    category: 'perso'
  };

  /* ==========================================================================
     2. RÉFÉRENCES DOM
     ========================================================================== */
  const dom = {
    metaThemeColor: document.getElementById('meta-theme-color'),
    metaAppleStatus: document.getElementById('meta-apple-status'),
    appleTouchIcon: document.getElementById('apple-touch-icon'),

    headerTitle: document.getElementById('header-title'),
    todayDate: document.getElementById('today-date'),
    offlinePill: document.getElementById('offline-pill'),
    offlinePillText: document.getElementById('offline-pill-text'),
    btnHeaderTheme: document.getElementById('btn-header-theme'),

    reminderStack: document.getElementById('reminder-stack'),
    floatingTimerPill: document.getElementById('floating-timer-pill'),
    floatingTimerTitle: document.getElementById('floating-timer-title'),
    floatingTimerTime: document.getElementById('floating-timer-time'),
    floatingQuranPill: document.getElementById('floating-quran-pill'),
    btnFloatingQuranOpen: document.getElementById('btn-floating-quran-open'),
    floatingQuranEq: document.getElementById('floating-quran-eq'),
    floatingQuranTitle: document.getElementById('floating-quran-title'),
    floatingQuranSub: document.getElementById('floating-quran-sub'),
    btnFloatingQuranToggle: document.getElementById('btn-floating-quran-toggle'),
    btnFloatingQuranNext: document.getElementById('btn-floating-quran-next'),
    btnFloatingQuranClose: document.getElementById('btn-floating-quran-close'),
    navQuranLiveDot: document.getElementById('nav-quran-live-dot'),
    focusTimerCard: document.getElementById('focus-timer-card'),
    timerStatusKicker: document.getElementById('timer-status-kicker'),
    timerCyclePill: document.getElementById('timer-cycle-pill'),
    btnTimerClose: document.getElementById('btn-timer-close'),
    timerRingFill: document.getElementById('timer-ring-fill'),
    timerDisplay: document.getElementById('timer-display'),
    timerTaskTitle: document.getElementById('timer-task-title'),
    timerNextVoice: document.getElementById('timer-next-voice'),
    btnTimerSpeak: document.getElementById('btn-timer-speak'),
    btnTimerPlus5: document.getElementById('btn-timer-plus5'),
    btnTimerReset: document.getElementById('btn-timer-reset'),
    ambientChips: document.querySelectorAll('.ambient-chip'),
    rangeAmbientVolume: document.getElementById('range-ambient-volume'),
    btnTimerToggle: document.getElementById('btn-timer-toggle'),
    btnTimerFinish: document.getElementById('btn-timer-finish'),
    installBanner: document.getElementById('install-banner'),
    btnInstallPwa: document.getElementById('btn-install-pwa'),
    btnDismissInstall: document.getElementById('btn-dismiss-install'),
    iosInstallBanner: document.getElementById('ios-install-banner'),
    btnDismissIosInstall: document.getElementById('btn-dismiss-ios-install'),
    updateBanner: document.getElementById('update-banner'),
    updateBannerTitle: document.getElementById('update-banner-title'),
    updateBannerDesc: document.getElementById('update-banner-desc'),
    btnReloadUpdate: document.getElementById('btn-reload-update'),
    btnDismissUpdate: document.getElementById('btn-dismiss-update'),

    viewToday: document.getElementById('view-today'),
    viewPrayers: document.getElementById('view-prayers'),
    viewQuran: document.getElementById('view-quran'),
    viewSpiritual: document.getElementById('view-spiritual'),
    viewSettings: document.getElementById('view-settings'),

    dayScopeBtns: document.querySelectorAll('[data-day-scope]'),
    tomorrowCountBadge: document.getElementById('tomorrow-count-badge'),
    btnOpenEveningReview: document.getElementById('btn-open-evening-review'),

    btnToggleSearch: document.getElementById('btn-toggle-search'),
    searchActiveDot: document.getElementById('search-active-dot'),
    btnToggleReorder: document.getElementById('btn-toggle-reorder'),

    prayerSubtabBtns: document.querySelectorAll('[data-prayer-subtab]'),
    prayerSubviewSchedule: document.getElementById('prayer-subview-schedule'),
    prayerSubviewQibla: document.getElementById('prayer-subview-qibla'),
    btnOpenPrayerSettings: document.getElementById('btn-open-prayer-settings'),
    prayerSettingsModal: document.getElementById('prayer-settings-modal'),
    btnClosePrayerSettings: document.getElementById('btn-close-prayer-settings'),
    btnDonePrayerSettings: document.getElementById('btn-done-prayer-settings'),

    quranSubtabBtns: document.querySelectorAll('[data-quran-subtab]'),
    quranSubviewRecite: document.getElementById('quran-subview-recite'),
    quranSubviewWird: document.getElementById('quran-subview-wird'),
    quranWirdSurahSummary: document.getElementById('quran-wird-surah-summary'),
    btnQuranJumpRecite: document.getElementById('btn-quran-jump-recite'),

    spiritualSubtabBtns: document.querySelectorAll('[data-spiritual-subtab]'),
    spiritualSubviewDuas: document.getElementById('spiritual-subview-duas'),
    spiritualSubviewTasbih: document.getElementById('spiritual-subview-tasbih'),
    spiritualSubviewAdhkar: document.getElementById('spiritual-subview-adhkar'),

    quranSurahSpotlight: document.getElementById('quran-surah-spotlight'),
    quranSurahNumBadge: document.getElementById('quran-surah-num-badge'),
    quranSurahRevBadge: document.getElementById('quran-surah-rev-badge'),
    quranSurahAr: document.getElementById('quran-surah-ar'),
    quranSurahFr: document.getElementById('quran-surah-fr'),
    quranSurahMeta: document.getElementById('quran-surah-meta'),
    quranReciterBox: document.getElementById('quran-reciter-box'),
    quranRecitEq: document.getElementById('quran-recit-eq'),
    quranReciterActiveName: document.getElementById('quran-reciter-active-name'),
    quranReciterChips: document.querySelectorAll('.reciter-chip'),
    quranRecitOfflinePill: document.getElementById('quran-recit-offline-pill'),
    btnQuranPrevSurah: document.getElementById('btn-quran-prev-surah'),
    btnQuranReciteToggle: document.getElementById('btn-quran-recite-toggle'),
    quranReciteIconPlay: document.getElementById('quran-recite-icon-play'),
    quranReciteIconPause: document.getElementById('quran-recite-icon-pause'),
    btnQuranReciteLabel: document.getElementById('btn-quran-recite-label'),
    btnQuranNextSurah: document.getElementById('btn-quran-next-surah'),
    quranRecitCurrent: document.getElementById('quran-recit-current'),
    rangeQuranSeek: document.getElementById('range-quran-seek'),
    quranRecitDuration: document.getElementById('quran-recit-duration'),
    btnQuranSaveOffline: document.getElementById('btn-quran-save-offline'),
    selectQuranRecitRate: document.getElementById('select-quran-recit-rate'),
    toggleQuranAutoplayNext: document.getElementById('toggle-quran-autoplay-next'),
    btnQuranFavSurah: document.getElementById('btn-quran-fav-surah'),
    selectQuranSleep: document.getElementById('select-quran-sleep'),
    quranSleepBadge: document.getElementById('quran-sleep-badge'),
    btnQuranToggleVerses: document.getElementById('btn-quran-toggle-verses'),
    quranQuickSurahsStrip: document.getElementById('quran-quick-surahs-strip'),
    inputQuranSearch: document.getElementById('input-quran-search'),
    btnClearQuranSearch: document.getElementById('btn-clear-quran-search'),
    quranSearchResults: document.getElementById('quran-search-results'),
    quranVersesPanel: document.getElementById('quran-verses-panel'),
    quranVersesTitle: document.getElementById('quran-verses-title'),
    quranVersesBadge: document.getElementById('quran-verses-badge'),
    btnQuranVersesClose: document.getElementById('btn-quran-verses-close'),
    btnQuranVersesLang: document.getElementById('btn-quran-verses-lang'),
    btnQuranFontMinus: document.getElementById('btn-quran-font-minus'),
    btnQuranFontPlus: document.getElementById('btn-quran-font-plus'),
    quranVersesList: document.getElementById('quran-verses-list'),
    quranGuideStatus: document.getElementById('quran-guide-status'),
    quranDailyPill: document.getElementById('quran-daily-pill'),
    quranKhatmaLabel: document.getElementById('quran-khatma-label'),
    quranStreakLabel: document.getElementById('quran-streak-label'),
    quranKhatmaFill: document.getElementById('quran-khatma-fill'),
    btnQuranPlus1: document.getElementById('btn-quran-plus1'),
    btnQuranPlus2: document.getElementById('btn-quran-plus2'),
    btnQuranPlus10: document.getElementById('btn-quran-plus10'),
    selectQuranSurah: document.getElementById('select-quran-surah'),
    inputQuranPage: document.getElementById('input-quran-page'),
    selectQuranGoal: document.getElementById('select-quran-goal'),

    adhkarProgressPill: document.getElementById('adhkar-progress-pill'),
    adhkarPeriodBtns: document.querySelectorAll('[data-adhkar-period]'),
    btnAdhkarPlayAll: document.getElementById('btn-adhkar-play-all'),
    btnAdhkarPlayAllLabel: document.getElementById('btn-adhkar-play-all-label'),
    adhkarList: document.getElementById('adhkar-list'),
    btnAdhkarReset: document.getElementById('btn-adhkar-reset'),

    settingsSubtabBtns: document.querySelectorAll('[data-settings-subtab]'),
    settingsSubviewStats: document.getElementById('settings-subview-stats'),
    settingsSubviewPrefs: document.getElementById('settings-subview-prefs'),

    togglePinLock: document.getElementById('toggle-pin-lock'),
    pinActionsRow: document.getElementById('pin-actions-row'),
    pinAutolockRow: document.getElementById('pin-autolock-row'),
    selectPinAutolock: document.getElementById('select-pin-autolock'),
    btnChangePin: document.getElementById('btn-change-pin'),
    btnLockNow: document.getElementById('btn-lock-now'),
    togglePrivateNotifs: document.getElementById('toggle-private-notifs'),

    eveningReviewModal: document.getElementById('evening-review-modal'),
    btnCloseEveningReview: document.getElementById('btn-close-evening-review'),
    eveningTasksStat: document.getElementById('evening-tasks-stat'),
    eveningPrayersStat: document.getElementById('evening-prayers-stat'),
    eveningFocusStat: document.getElementById('evening-focus-stat'),
    btnCarryoverTomorrow: document.getElementById('btn-carryover-tomorrow'),
    eveningGratitudeInput: document.getElementById('evening-gratitude-input'),
    btnSaveEveningReview: document.getElementById('btn-save-evening-review'),
    gratitudeHistoryWrap: document.getElementById('gratitude-history-wrap'),
    gratitudeHistoryList: document.getElementById('gratitude-history-list'),

    cryptoModal: document.getElementById('crypto-modal'),
    cryptoModalTitle: document.getElementById('crypto-modal-title'),
    cryptoModalDesc: document.getElementById('crypto-modal-desc'),
    cryptoForm: document.getElementById('crypto-form'),
    cryptoPasswordInput: document.getElementById('crypto-password-input'),
    btnToggleCryptoEye: document.getElementById('btn-toggle-crypto-eye'),
    cryptoConfirmWrap: document.getElementById('crypto-confirm-wrap'),
    cryptoConfirmInput: document.getElementById('crypto-confirm-input'),
    cryptoErrorText: document.getElementById('crypto-error-text'),
    btnCancelCrypto: document.getElementById('btn-cancel-crypto'),
    btnSubmitCrypto: document.getElementById('btn-submit-crypto'),
    privacyCurtain: document.getElementById('privacy-curtain'),

    pinLockOverlay: document.getElementById('pin-lock-overlay'),
    pinLockTitle: document.getElementById('pin-lock-title'),
    pinLockSubtitle: document.getElementById('pin-lock-subtitle'),
    pinDots: document.getElementById('pin-dots'),
    pinErrorText: document.getElementById('pin-error-text'),
    pinLockoutBanner: document.getElementById('pin-lockout-banner'),
    pinKeypad: document.getElementById('pin-keypad'),
    pinKeys: document.querySelectorAll('[data-pin-key]'),
    btnPinCancel: document.getElementById('btn-pin-cancel'),
    pinKeySpacer: document.getElementById('pin-key-spacer'),
    btnPinForgot: document.getElementById('btn-pin-forgot'),

    fxCanvas: document.getElementById('fx-canvas'),
    progressCard: document.getElementById('progress-card'),
    greetingText: document.getElementById('greeting-text'),
    progressSummary: document.getElementById('progress-summary'),
    progressPercent: document.getElementById('progress-percent'),
    progressRingFill: document.getElementById('progress-ring-fill'),
    progressBarRole: document.getElementById('progress-bar-role'),
    progressFill: document.getElementById('progress-fill'),
    miniStreakCount: document.getElementById('mini-streak-count'),

    todayNextPrayer: document.getElementById('today-next-prayer'),
    todayPrayerName: document.getElementById('today-prayer-name'),
    todayPrayerTime: document.getElementById('today-prayer-time'),
    todayPrayerCountdown: document.getElementById('today-prayer-countdown'),

    prayerHero: document.getElementById('prayer-hero'),
    prayerPhaseLabel: document.getElementById('prayer-phase-label'),
    solarArcProgress: document.getElementById('solar-arc-progress'),
    solarOrb: document.getElementById('solar-orb'),
    solarStartLabel: document.getElementById('solar-start-label'),
    solarMidLabel: document.getElementById('solar-mid-label'),
    solarEndLabel: document.getElementById('solar-end-label'),
    prayerLocationLabel: document.getElementById('prayer-location-label'),
    prayerNextName: document.getElementById('prayer-next-name'),
    prayerHijriDate: document.getElementById('prayer-hijri-date'),
    prayerNextTime: document.getElementById('prayer-next-time'),
    prayerCountdown: document.getElementById('prayer-countdown'),
    prayerProgressPill: document.getElementById('prayer-progress-pill'),
    prayerList: document.getElementById('prayer-list'),
    qiblaAngleBadge: document.getElementById('qibla-angle-badge'),
    qiblaCompassWrap: document.getElementById('qibla-compass-wrap'),
    qiblaDialGroup: document.getElementById('qibla-dial-group'),
    qiblaNeedleGroup: document.getElementById('qibla-needle-group'),
    qiblaAngleText: document.getElementById('qibla-angle-text'),
    qiblaMetaText: document.getElementById('qibla-meta-text'),
    qiblaStatusText: document.getElementById('qibla-status-text'),
    btnQiblaCompass: document.getElementById('btn-qibla-compass'),

    tasbihTotalToday: document.getElementById('tasbih-total-today'),
    tasbihDhikrStrip: document.getElementById('tasbih-dhikr-strip'),
    tasbihPhraseBox: document.getElementById('tasbih-phrase-box'),
    tasbihAr: document.getElementById('tasbih-ar'),
    tasbihPhonetic: document.getElementById('tasbih-phonetic'),
    tasbihFr: document.getElementById('tasbih-fr'),
    btnTasbihListen: document.getElementById('btn-tasbih-listen'),
    btnTasbihListenLabel: document.getElementById('btn-tasbih-listen-label'),
    btnTasbihVoiceTap: document.getElementById('btn-tasbih-voice-tap'),
    btnTasbihTap: document.getElementById('btn-tasbih-tap'),
    tasbihRingFill: document.getElementById('tasbih-ring-fill'),
    tasbihCount: document.getElementById('tasbih-count'),
    tasbihTargetLabel: document.getElementById('tasbih-target-label'),
    tasbihTargetButtons: document.querySelectorAll('.tasbih-target-btn'),
    btnTasbihReset: document.getElementById('btn-tasbih-reset'),

    duasSection: document.getElementById('duas-section'),
    btnDuaPlayAll: document.getElementById('btn-dua-play-all'),
    btnDuaPlayAllLabel: document.getElementById('btn-dua-play-all-label'),
    btnDuaStop: document.getElementById('btn-dua-stop'),
    btnDuaLargeText: document.getElementById('btn-dua-large-text'),
    selectDuaSpeechRate: document.getElementById('select-dua-speech-rate'),
    duaSpeechStatus: document.getElementById('dua-speech-status'),
    duaSearch: document.getElementById('dua-search'),
    btnClearDuaSearch: document.getElementById('btn-clear-dua-search'),
    duaCatButtons: document.querySelectorAll('[data-dua-cat]'),
    duasList: document.getElementById('duas-list'),
    duasPagination: document.getElementById('duas-pagination'),
    btnDuasMore: document.getElementById('btn-duas-more'),
    btnDuasLess: document.getElementById('btn-duas-less'),

    toggleLocalPrayerNames: document.getElementById('toggle-local-prayer-names'),
    togglePrayerReminders: document.getElementById('toggle-prayer-reminders'),
    selectPrayerLead: document.getElementById('select-prayer-lead'),
    rangeAdhanVolume: document.getElementById('range-adhan-volume'),
    adhanVolumeLabel: document.getElementById('adhan-volume-label'),
    btnTestPrayerReminder: document.getElementById('btn-test-prayer-reminder'),
    btnStopAdhan: document.getElementById('btn-stop-adhan'),
    androidAdhanOnboardingModal: document.getElementById('android-adhan-onboarding-modal'),
    adhanStepNotif: document.getElementById('adhan-step-notif'),
    adhanStepNotifBadge: document.getElementById('adhan-step-notif-badge'),
    adhanStepBattery: document.getElementById('adhan-step-battery'),
    adhanStepBatteryBadge: document.getElementById('adhan-step-battery-badge'),
    adhanStepAutostart: document.getElementById('adhan-step-autostart'),
    adhanStepAutostartDesc: document.getElementById('adhan-step-autostart-desc'),
    adhanStepAutostartBadge: document.getElementById('adhan-step-autostart-badge'),
    btnAdhanSetupPrimary: document.getElementById('btn-adhan-setup-primary'),
    btnAdhanSetupSkip: document.getElementById('btn-adhan-setup-skip'),
    btnPrayerGps: document.getElementById('btn-prayer-gps'),
    selectPrayerCity: document.getElementById('select-prayer-city'),
    togglePrayerAutogps: document.getElementById('toggle-prayer-autogps'),
    selectPrayerMethod: document.getElementById('select-prayer-method'),
    selectPrayerAsr: document.getElementById('select-prayer-asr'),
    btnOffsetMinus: document.getElementById('btn-offset-minus'),
    prayerOffsetValue: document.getElementById('prayer-offset-value'),
    btnOffsetPlus: document.getElementById('btn-offset-plus'),
    prayerCoordsMeta: document.getElementById('prayer-coords-meta'),

    filterButtons: document.querySelectorAll('.filter-pill'),
    countAll: document.getElementById('count-all'),
    countTodo: document.getElementById('count-todo'),
    countDone: document.getElementById('count-done'),
    taskTools: document.getElementById('task-tools'),
    taskSearch: document.getElementById('task-search'),
    btnClearSearch: document.getElementById('btn-clear-search'),
    catFilterButtons: document.querySelectorAll('[data-cat-filter]'),

    taskList: document.getElementById('task-list'),
    emptyState: document.getElementById('empty-state'),
    emptyTitle: document.getElementById('empty-title'),
    emptyDesc: document.getElementById('empty-desc'),
    btnEmptyAdd: document.getElementById('btn-empty-add'),

    statTodayCompleted: document.getElementById('stat-today-completed'),
    statStreak: document.getElementById('stat-streak'),
    statBestStreak: document.getElementById('stat-best-streak'),
    statPrayersToday: document.getElementById('stat-prayers-today'),
    statPrayerStreak: document.getElementById('stat-prayer-streak'),
    statFocusToday: document.getElementById('stat-focus-today'),
    statFocusWeek: document.getElementById('stat-focus-week'),
    weekStrip: document.getElementById('week-strip'),

    cloudAccountCard: document.getElementById('cloud-account-card'),
    cloudSignedIn: document.getElementById('cloud-signed-in'),
    btnHeaderAccount: document.getElementById('btn-header-account'),
    headerAccountSvg: document.getElementById('header-account-svg'),
    headerAccountInitial: document.getElementById('header-account-initial'),
    cloudAvatarInitial: document.getElementById('cloud-avatar-initial'),
    cloudUserName: document.getElementById('cloud-user-name'),
    cloudUserEmail: document.getElementById('cloud-user-email'),
    cloudSyncPill: document.getElementById('cloud-sync-pill'),
    btnCloudEditName: document.getElementById('btn-cloud-edit-name'),
    cloudEditNameForm: document.getElementById('cloud-edit-name-form'),
    cloudEditNameInput: document.getElementById('cloud-edit-name-input'),
    btnCloudSaveName: document.getElementById('btn-cloud-save-name'),
    btnCloudCancelName: document.getElementById('btn-cloud-cancel-name'),
    btnCloudSyncNow: document.getElementById('btn-cloud-sync-now'),
    btnCloudLogout: document.getElementById('btn-cloud-logout'),
    btnCloudChangePassword: document.getElementById('btn-cloud-change-password'),
    btnCloudDeleteAccount: document.getElementById('btn-cloud-delete-account'),
    khatmaCirclesCard: document.getElementById('khatma-circles-card'),
    btnKhatmaRefresh: document.getElementById('btn-khatma-refresh'),
    khatmaGuestBox: document.getElementById('khatma-guest-box'),
    btnKhatmaLogin: document.getElementById('btn-khatma-login'),
    khatmaAuthContent: document.getElementById('khatma-auth-content'),
    btnKhatmaOpenCreate: document.getElementById('btn-khatma-open-create'),
    btnKhatmaOpenJoin: document.getElementById('btn-khatma-open-join'),
    khatmaCreateForm: document.getElementById('khatma-create-form'),
    inputKhatmaName: document.getElementById('input-khatma-name'),
    btnKhatmaCreateSubmit: document.getElementById('btn-khatma-create-submit'),
    btnKhatmaCreateCancel: document.getElementById('btn-khatma-create-cancel'),
    khatmaJoinForm: document.getElementById('khatma-join-form'),
    inputKhatmaCode: document.getElementById('input-khatma-code'),
    btnKhatmaJoinSubmit: document.getElementById('btn-khatma-join-submit'),
    btnKhatmaJoinCancel: document.getElementById('btn-khatma-join-cancel'),
    khatmaCirclesList: document.getElementById('khatma-circles-list'),
    cloudAuthModal: document.getElementById('cloud-auth-modal'),
    cloudAuthBrand: document.getElementById('cloud-auth-brand'),
    cloudAuthTitle: document.getElementById('cloud-auth-title'),
    cloudAuthDesc: document.getElementById('cloud-auth-desc'),
    cloudAuthTabs: document.querySelectorAll('.cloud-auth-tab'),
    cloudAuthForm: document.getElementById('cloud-auth-form'),
    cloudNameGroup: document.getElementById('cloud-name-group'),
    cloudNameInput: document.getElementById('cloud-name-input'),
    cloudEmailInput: document.getElementById('cloud-email-input'),
    cloudPasswordLabel: document.getElementById('cloud-password-label'),
    cloudPasswordInput: document.getElementById('cloud-password-input'),
    btnToggleCloudEye: document.getElementById('btn-toggle-cloud-eye'),
    btnCloudForgot: document.getElementById('btn-cloud-forgot'),
    cloudAuthError: document.getElementById('cloud-auth-error'),
    cloudAuthInfo: document.getElementById('cloud-auth-info'),
    btnCancelCloudAuth: document.getElementById('btn-cancel-cloud-auth'),
    btnSubmitCloudAuth: document.getElementById('btn-submit-cloud-auth'),
    cloudSwitchText: document.getElementById('cloud-switch-text'),
    btnCloudSwitchMode: document.getElementById('btn-cloud-switch-mode'),
    btnCloudSkipOffline: document.getElementById('btn-cloud-skip-offline'),
    cloudPasswordModal: document.getElementById('cloud-password-modal'),
    cloudPwdModalTitle: document.getElementById('cloud-pwd-modal-title'),
    cloudPwdModalDesc: document.getElementById('cloud-pwd-modal-desc'),
    cloudPwdForm: document.getElementById('cloud-pwd-form'),
    cloudNewPwdInput: document.getElementById('cloud-new-pwd-input'),
    cloudConfirmPwdInput: document.getElementById('cloud-confirm-pwd-input'),
    btnToggleNewPwdEye: document.getElementById('btn-toggle-new-pwd-eye'),
    cloudPwdError: document.getElementById('cloud-pwd-error'),
    btnCancelCloudPwd: document.getElementById('btn-cancel-cloud-pwd'),
    btnSubmitCloudPwd: document.getElementById('btn-submit-cloud-pwd'),

    toggleDarkMode: document.getElementById('toggle-dark-mode'),
    fontScaleBtns: document.querySelectorAll('#font-scale-picker .font-scale-btn'),
    toggleSound: document.getElementById('toggle-sound'),
    toggleVoiceCheers: document.getElementById('toggle-voice-cheers'),
    coachStyleRow: document.getElementById('coach-style-row'),
    selectCoachStyle: document.getElementById('select-coach-style'),
    toggleVibration: document.getElementById('toggle-vibration'),
    toggleWakelock: document.getElementById('toggle-wakelock'),
    notifStatusText: document.getElementById('notif-status-text'),
    btnEnableNotif: document.getElementById('btn-enable-notif'),
    btnTestReminder: document.getElementById('btn-test-reminder'),
    btnCleanCompleted: document.getElementById('btn-clean-completed'),
    btnCleanLabel: document.getElementById('btn-clean-label'),
    btnExportJson: document.getElementById('btn-export-json'),
    inputImportFile: document.getElementById('input-import-file'),
    btnWipeAllData: document.getElementById('btn-wipe-all-data'),

    adminPanelCard: document.getElementById('admin-panel-card'),
    btnAdminLogout: document.getElementById('btn-admin-logout'),
    btnOpenAdminDashboard: document.getElementById('btn-open-admin-dashboard'),
    mizanRemoteBanner: document.getElementById('mizan-remote-banner'),
    remoteAnnounceBadge: document.getElementById('remote-announce-badge'),
    remoteAnnounceTitle: document.getElementById('remote-announce-title'),
    remoteAnnounceMsg: document.getElementById('remote-announce-msg'),
    remoteAnnounceCta: document.getElementById('remote-announce-cta'),
    btnDismissRemoteBanner: document.getElementById('btn-dismiss-remote-banner'),
    mizanRemoteWisdom: document.getElementById('mizan-remote-wisdom'),
    remoteWisdomText: document.getElementById('remote-wisdom-text'),
    remoteWisdomSource: document.getElementById('remote-wisdom-source'),
    swStatusText: document.getElementById('sw-status-text'),
    networkStatusText: document.getElementById('network-status-text'),
    storageTasksCount: document.getElementById('storage-tasks-count'),
    adminQuranCacheText: document.getElementById('admin-quran-cache-text'),
    adminPrayerDiagText: document.getElementById('admin-prayer-diag-text'),
    adminSecurityDiagText: document.getElementById('admin-security-diag-text'),
    btnAdminClearQuranCache: document.getElementById('btn-admin-clear-quran-cache'),
    btnAdminUnlockUserPin: document.getElementById('btn-admin-unlock-user-pin'),
    btnAdminChangeCode: document.getElementById('btn-admin-change-code'),
    btnAppVersionFooter: document.getElementById('btn-app-version-footer'),

    fabAdd: document.getElementById('fab-add'),
    navItems: document.querySelectorAll('.nav-item'),
    navTodoBadge: document.getElementById('nav-todo-badge'),

    taskModal: document.getElementById('task-modal'),
    taskModalTitle: document.getElementById('task-modal-title'),
    btnCloseTaskModal: document.getElementById('btn-close-task-modal'),
    taskForm: document.getElementById('task-form'),
    taskIdInput: document.getElementById('task-id'),
    taskTitleInput: document.getElementById('task-title'),
    taskTitleError: document.getElementById('task-title-error'),
    btnReminderFixed: document.getElementById('btn-reminder-fixed'),
    btnReminderPrayer: document.getElementById('btn-reminder-prayer'),
    taskFixedTimeBox: document.getElementById('task-fixed-time-box'),
    taskPrayerAnchorBox: document.getElementById('task-prayer-anchor-box'),
    taskAnchorOffset: document.getElementById('task-anchor-offset'),
    taskAnchorRelation: document.getElementById('task-anchor-relation'),
    taskAnchorPrayer: document.getElementById('task-anchor-prayer'),
    taskPrayerPreview: document.getElementById('task-prayer-preview'),
    taskTimeInput: document.getElementById('task-time'),
    btnClearTime: document.getElementById('btn-clear-time'),
    durationChips: document.querySelectorAll('.duration-chip'),
    taskDurationHours: document.getElementById('task-duration-hours'),
    taskDurationMins: document.getElementById('task-duration-mins'),
    timerVoiceGroup: document.getElementById('timer-voice-group'),
    taskVoiceInterval: document.getElementById('task-voice-interval'),
    taskPomodoroMode: document.getElementById('task-pomodoro-mode'),
    taskNoteInput: document.getElementById('task-note'),
    subtaskNewInput: document.getElementById('subtask-new-input'),
    btnAddSubtask: document.getElementById('btn-add-subtask'),
    modalSubtaskList: document.getElementById('modal-subtask-list'),
    btnCancelTask: document.getElementById('btn-cancel-task'),
    btnSaveTask: document.getElementById('btn-save-task'),
    choiceButtons: document.querySelectorAll('[data-field]'),

    confirmModal: document.getElementById('confirm-modal'),
    confirmTitle: document.getElementById('confirm-title'),
    confirmMessage: document.getElementById('confirm-message'),
    confirmActions: document.getElementById('confirm-actions'),

    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message'),
    toastAction: document.getElementById('toast-action')
  };

  /* ==========================================================================
     3. UTILITAIRES DE DATE (HEURE LOCALE DU TÉLÉPHONE)
     ========================================================================== */

  /** Retourne une clé de date locale au format AAAA-MM-JJ (sans décalage UTC). */
  function formatDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /** Ajoute ou soustrait un nombre de jours à une clé AAAA-MM-JJ. */
  function shiftDateKey(dateKey, deltaDays) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return formatDateKey(dt);
  }

  /** Retourne la date complète du jour en français avec majuscule initiale. */
  function formatFrenchLongDate(date = new Date()) {
    const raw = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(date);
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }

  /** Retourne une salutation adaptée à l'heure locale. */
  function getFrenchGreeting(date = new Date()) {
    const hour = date.getHours();
    if (hour < 5) return 'Bonne nuit';
    if (hour < 12) return 'Bonjour';
    if (hour < 18) return 'Bon après-midi';
    return 'Bonsoir';
  }

  /** Convertit une heure "HH:MM" en minutes depuis minuit, ou null si invalide. */
  function parseTimeToMinutes(timeStr) {
    if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return null;
    const [hours, minutes] = timeStr.split(':').map(Number);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  /** Retourne le timestamp local du jour pour une heure "HH:MM". */
  function getTodayTimestampForTime(timeStr, baseDate = new Date()) {
    const mins = parseTimeToMinutes(timeStr);
    if (mins === null) return null;
    return new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      Math.floor(mins / 60),
      mins % 60,
      0,
      0
    ).getTime();
  }

  /** Génère un identifiant unique local (sans dépendance externe). */
  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `t_${crypto.randomUUID()}`;
    }
    return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }

  /* ==========================================================================
     4. STOCKAGE LOCAL (localStorage UNIQUEMENT)
     ========================================================================== */

  /** Détecte la ville par défaut à partir du fuseau horaire du téléphone (100 % hors ligne). */
  function detectDefaultPrayerCity() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const matched = PRAYER_CITIES.find((c) => c.tz === tz);
      if (matched) return matched;
    } catch (_) {
      // Repli sur Dakar si le fuseau n'est pas lisible
    }
    return PRAYER_CITIES[0];
  }

  function createDefaultPrayersState() {
    const city = detectDefaultPrayerCity();
    return {
      mode: 'city', // 'city' | 'gps'
      cityId: city.id,
      lat: city.lat,
      lng: city.lng,
      label: city.name,
      timeZone: city.tz,
      method: city.method,
      asrFactor: 1, // 1 = Standard, 2 = Hanafite
      offsetMinutes: 0,
      remindersEnabled: true,
      leadMinutes: 0, // 0, 5, 10 ou 15 min avant
      adhanVolume: 0.85,
      autoGps: false,
      useLocalNames: false,
      enabledPrayers: {
        fajr: true,
        dhuhr: true,
        asr: true,
        maghrib: true,
        isha: true
      },
      completedByDate: {}, // ex : { "2026-12-28": ["fajr", "dhuhr"] }
      remindedKeys: {} // ex : { fajr: "2026-12-28@06:17@0" }
    };
  }

  function sanitizePrayersState(raw) {
    const def = createDefaultPrayersState();
    if (!raw || typeof raw !== 'object') return def;

    const cityFound = PRAYER_CITIES.find((c) => c.id === raw.cityId);
    const mode = raw.mode === 'gps' ? 'gps' : 'city';
    const lat = Number.isFinite(raw.lat) && raw.lat >= -66 && raw.lat <= 66 ? raw.lat : (cityFound?.lat ?? def.lat);
    const lng = Number.isFinite(raw.lng) && raw.lng >= -180 && raw.lng <= 180 ? raw.lng : (cityFound?.lng ?? def.lng);
    const method = PRAYER_METHODS[raw.method] ? raw.method : def.method;
    const asrFactor = raw.asrFactor === 2 ? 2 : 1;
    const offsetMinutes = Number.isFinite(raw.offsetMinutes)
      ? Math.max(-10, Math.min(10, Math.round(raw.offsetMinutes)))
      : 0;
    const leadMinutes = [0, 5, 10, 15].includes(Number(raw.leadMinutes)) ? Number(raw.leadMinutes) : 0;
    const adhanVolume = Number.isFinite(raw.adhanVolume)
      ? Math.max(0.1, Math.min(1, Number(raw.adhanVolume)))
      : 0.85;

    const enabledPrayers = {};
    for (const key of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      enabledPrayers[key] = raw.enabledPrayers?.[key] !== false;
    }

    const remindedKeys = {};
    if (raw.remindedKeys && typeof raw.remindedKeys === 'object') {
      for (const key of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
        if (typeof raw.remindedKeys[key] === 'string') {
          remindedKeys[key] = raw.remindedKeys[key].slice(0, 64);
        }
      }
    }

    const validPrayerKeys = new Set(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
    const completedByDate = {};
    if (raw.completedByDate && typeof raw.completedByDate === 'object') {
      const entries = Object.entries(raw.completedByDate)
        .filter(([dateKey, list]) => /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && Array.isArray(list))
        .slice(-450);
      for (const [dateKey, list] of entries) {
        const clean = [...new Set(list.filter((k) => validPrayerKeys.has(k)))];
        if (clean.length > 0) completedByDate[dateKey] = clean;
      }
    }

    return {
      mode,
      cityId: cityFound ? cityFound.id : def.cityId,
      lat,
      lng,
      label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 60) : (cityFound?.name ?? def.label),
      timeZone: mode === 'gps'
        ? null
        : (typeof raw.timeZone === 'string' && raw.timeZone ? raw.timeZone : (cityFound?.tz ?? def.timeZone)),
      method,
      asrFactor,
      offsetMinutes,
      remindersEnabled: raw.remindersEnabled !== false,
      leadMinutes,
      adhanVolume,
      autoGps: Boolean(raw.autoGps),
      useLocalNames: Boolean(raw.useLocalNames),
      enabledPrayers,
      completedByDate,
      remindedKeys
    };
  }

  function createDefaultTasbihState() {
    return {
      dhikrId: 'subhanallah',
      count: 0,
      target: 33,
      totalToday: 0,
      voiceOnTap: false,
      lastDate: formatDateKey()
    };
  }

  function sanitizeTasbihState(raw) {
    const def = createDefaultTasbihState();
    if (!raw || typeof raw !== 'object') return def;
    const todayKey = formatDateKey();
    const dhikrValid = TASBIH_PRESETS.some((p) => p.id === raw.dhikrId);
    const target = [0, 33, 99, 100].includes(Number(raw.target)) ? Number(raw.target) : 33;
    const count = Number.isFinite(raw.count) && raw.count >= 0 ? Math.min(9999, Math.floor(raw.count)) : 0;
    const sameDay = raw.lastDate === todayKey;
    const totalToday = sameDay && Number.isFinite(raw.totalToday) && raw.totalToday >= 0
      ? Math.min(99999, Math.floor(raw.totalToday))
      : 0;
    return {
      dhikrId: dhikrValid ? raw.dhikrId : def.dhikrId,
      count,
      target,
      totalToday,
      voiceOnTap: Boolean(raw.voiceOnTap),
      lastDate: todayKey
    };
  }

  function sanitizeDuasState(raw) {
    const validIds = new Set(DUAS_LIBRARY.map((d) => d.id));
    const favorites = Array.isArray(raw?.favorites)
      ? [...new Set(raw.favorites.filter((id) => validIds.has(id)))]
      : [];
    return { favorites };
  }

  function sanitizePrayerAnchor(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const validKeys = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    if (!validKeys.includes(raw.prayerKey)) return null;
    const relation = raw.relation === 'before' ? 'before' : 'after';
    const offsetMinutes = Number.isFinite(Number(raw.offsetMinutes))
      ? Math.max(0, Math.min(180, Math.round(Number(raw.offsetMinutes))))
      : 0;
    return { prayerKey: raw.prayerKey, relation, offsetMinutes };
  }

  function createDefaultQuranState() {
    return {
      surah: 1,
      page: 1,
      dailyGoal: 4,
      pagesToday: 0,
      lastDate: formatDateKey(),
      readDates: [],
      favorites: []
    };
  }

  function sanitizeQuranState(raw) {
    const def = createDefaultQuranState();
    if (!raw || typeof raw !== 'object') return def;
    const todayKey = formatDateKey();
    const surah = Number.isFinite(Number(raw.surah)) ? Math.max(1, Math.min(114, Math.floor(Number(raw.surah)))) : 1;
    const page = Number.isFinite(Number(raw.page)) ? Math.max(1, Math.min(604, Math.floor(Number(raw.page)))) : 1;
    const dailyGoal = [2, 4, 10, 20].includes(Number(raw.dailyGoal)) ? Number(raw.dailyGoal) : 4;
    const sameDay = raw.lastDate === todayKey;
    const pagesToday = sameDay && Number.isFinite(raw.pagesToday) && raw.pagesToday >= 0
      ? Math.min(604, Math.floor(raw.pagesToday))
      : 0;
    const readDates = Array.isArray(raw.readDates)
      ? [...new Set(raw.readDates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort().slice(-400)
      : [];
    const favorites = Array.isArray(raw.favorites)
      ? [...new Set(raw.favorites.map((n) => Math.floor(Number(n))).filter((n) => Number.isFinite(n) && n >= 1 && n <= 114))]
      : [];
    return { surah, page, dailyGoal, pagesToday, lastDate: todayKey, readDates, favorites };
  }

  function createDefaultAdhkarState() {
    return { lastDate: formatDateKey(), morning: {}, evening: {} };
  }

  function sanitizeAdhkarState(raw) {
    const todayKey = formatDateKey();
    if (!raw || typeof raw !== 'object' || raw.lastDate !== todayKey) {
      return createDefaultAdhkarState();
    }
    const validIds = new Set(ADHKAR_ITEMS.map((a) => a.id));
    const cleanPeriod = (obj) => {
      const out = {};
      if (obj && typeof obj === 'object') {
        for (const [k, v] of Object.entries(obj)) {
          if (validIds.has(k) && Number.isFinite(Number(v)) && Number(v) >= 0) {
            out[k] = Math.min(100, Math.floor(Number(v)));
          }
        }
      }
      return out;
    };
    return {
      lastDate: todayKey,
      morning: cleanPeriod(raw.morning),
      evening: cleanPeriod(raw.evening)
    };
  }

  function sanitizeGratitudes(raw) {
    const out = {};
    if (raw && typeof raw === 'object') {
      const entries = Object.entries(raw)
        .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'string' && v.trim())
        .slice(-450);
      for (const [k, v] of entries) {
        out[k] = v.trim().slice(0, 320);
      }
    }
    return out;
  }

  function createDefaultState() {
    return {
      version: 6,
      tasks: [],
      activeTimer: null,
      settings: {
        theme: null, // null = détection automatique du téléphone au 1er lancement
        fontScale: 'normal', // 'normal' | 'comfortable' | 'large'
        soundEnabled: true,
        voiceCheersEnabled: true,
        coachSoundStyle: 'voice', // 'voice' | 'chime'
        coachVoiceURI: 'auto',
        vibrationEnabled: true,
        wakeLockEnabled: true,
        ambientSound: 'off',
        ambientVolume: 0.45,
        duaSpeechMode: 'full',
        duaSpeechRate: 1,
        duaLargeText: false,
        quranReciterId: 'husary',
        quranRecitRate: 1,
        quranAutoplayNext: true,
        iosInstallDismissed: false,
        pinHash: null,
        pinAutoLock: '120',
        privateNotifications: false,
        notifPromptDismissed: false
      },
      prayers: createDefaultPrayersState(),
      tasbih: createDefaultTasbihState(),
      duas: { favorites: [] },
      quran: createDefaultQuranState(),
      adhkar: createDefaultAdhkarState(),
      gratitudes: {},
      stats: {
        completedByDate: {},
        focusSecondsByDate: {},
        bestStreak: 0
      },
      meta: {
        lastActiveDate: formatDateKey()
      }
    };
  }

  /** Valide et normalise un objet tâche (utile au chargement et à l'import JSON). */
  function sanitizeTask(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim().slice(0, 140);
    if (!title) return null;

    const prayerAnchor = sanitizePrayerAnchor(raw.prayerAnchor);
    const time = !prayerAnchor && typeof raw.time === 'string' && parseTimeToMinutes(raw.time) !== null
      ? raw.time
      : '';
    const scheduledFor = raw.scheduledFor === 'tomorrow' ? 'tomorrow' : 'today';
    const recurrence = raw.recurrence === 'daily' ? 'daily' : 'once';
    const priority = PRIORITY_META[raw.priority] ? raw.priority : 'medium';
    const category = CATEGORY_META[raw.category] ? raw.category : 'perso';
    const durationMinutes = Number.isFinite(raw.durationMinutes)
      ? Math.max(0, Math.min(720, Math.round(raw.durationMinutes)))
      : 0;
    const voiceInterval = [0, 10, 30, 60].includes(Number(raw.voiceInterval))
      ? Number(raw.voiceInterval)
      : 30;
    const pomodoroMode = ['off', '25-5', '50-10'].includes(raw.pomodoroMode) ? raw.pomodoroMode : 'off';
    const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 400) : '';
    const subtasks = Array.isArray(raw.subtasks)
      ? raw.subtasks
        .filter((s) => s && typeof s === 'object' && String(s.text || '').trim())
        .slice(0, 15)
        .map((s) => ({
          id: typeof s.id === 'string' && s.id.trim() ? s.id.trim().slice(0, 64) : generateId(),
          text: String(s.text).trim().slice(0, 100),
          done: Boolean(s.done)
        }))
      : [];
    const now = Date.now();
    const createdAt = Number.isFinite(raw.createdAt) ? raw.createdAt : now;
    const sortOrder = Number.isFinite(raw.sortOrder) ? raw.sortOrder : -createdAt;

    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 64) : generateId(),
      title,
      time,
      prayerAnchor,
      scheduledFor,
      recurrence,
      priority,
      category,
      durationMinutes,
      voiceInterval,
      pomodoroMode,
      note,
      subtasks,
      completed: Boolean(raw.completed),
      completedAt: raw.completed && raw.completedAt ? raw.completedAt : null,
      createdAt,
      sortOrder,
      armedAt: Number.isFinite(raw.armedAt) ? raw.armedAt : now,
      lastRemindedKey: typeof raw.lastRemindedKey === 'string' ? raw.lastRemindedKey.slice(0, 64) : null
    };
  }

  function sanitizeActiveTimer(raw) {
    if (!raw || typeof raw !== 'object' || !raw.taskId || !Number.isFinite(raw.totalSeconds) || raw.totalSeconds <= 0) {
      return null;
    }
    const pomodoroMode = ['off', '25-5', '50-10'].includes(raw.pomodoroMode) ? raw.pomodoroMode : 'off';
    const workMinutes = pomodoroMode === '50-10' ? 50 : (pomodoroMode === '25-5' ? 25 : 0);
    const breakMinutes = pomodoroMode === '50-10' ? 10 : (pomodoroMode === '25-5' ? 5 : 0);
    return {
      taskId: String(raw.taskId),
      taskTitle: String(raw.taskTitle || 'Session').slice(0, 140),
      totalSeconds: Math.max(60, Math.round(raw.totalSeconds)),
      remainingSeconds: Math.max(0, Math.round(Number.isFinite(raw.remainingSeconds) ? raw.remainingSeconds : raw.totalSeconds)),
      endTimestamp: Number.isFinite(raw.endTimestamp) ? raw.endTimestamp : null,
      running: Boolean(raw.running && Number.isFinite(raw.endTimestamp)),
      lastFocusAt: Number.isFinite(raw.lastFocusAt) ? raw.lastFocusAt : Date.now(),
      voiceInterval: [0, 10, 30, 60].includes(Number(raw.voiceInterval)) ? Number(raw.voiceInterval) : 30,
      pomodoroMode,
      phase: raw.phase === 'break' ? 'break' : 'work',
      cycle: Number.isFinite(raw.cycle) && raw.cycle >= 1 ? Math.floor(raw.cycle) : 1,
      workMinutes,
      breakMinutes,
      remainingWorkBudgetSeconds: Number.isFinite(raw.remainingWorkBudgetSeconds) && raw.remainingWorkBudgetSeconds >= 0
        ? Math.round(raw.remainingWorkBudgetSeconds)
        : 0,
      announcedMarks: Array.isArray(raw.announcedMarks) ? raw.announcedMarks.map(Number).filter(Number.isFinite) : []
    };
  }

  function loadState() {
    const fallback = createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = safeJsonParse(raw);
      if (!parsed || typeof parsed !== 'object') return fallback;

      const tasks = Array.isArray(parsed.tasks)
        ? parsed.tasks.slice(0, 300).map(sanitizeTask).filter(Boolean)
        : [];

      const settings = {
        theme: parsed.settings?.theme === 'dark' || parsed.settings?.theme === 'light'
          ? parsed.settings.theme
          : null,
        fontScale: ['normal', 'comfortable', 'large'].includes(parsed.settings?.fontScale)
          ? parsed.settings.fontScale
          : 'normal',
        soundEnabled: parsed.settings?.soundEnabled !== false,
        voiceCheersEnabled: parsed.settings?.voiceCheersEnabled !== false,
        coachSoundStyle: ['voice', 'chime'].includes(parsed.settings?.coachSoundStyle)
          ? parsed.settings.coachSoundStyle
          : 'voice',
        coachVoiceURI: typeof parsed.settings?.coachVoiceURI === 'string' && parsed.settings.coachVoiceURI
          ? parsed.settings.coachVoiceURI
          : 'auto',
        vibrationEnabled: parsed.settings?.vibrationEnabled !== false,
        wakeLockEnabled: parsed.settings?.wakeLockEnabled !== false,
        ambientSound: ['off', 'rain', 'brown', 'wind'].includes(parsed.settings?.ambientSound)
          ? parsed.settings.ambientSound
          : 'off',
        ambientVolume: Number.isFinite(parsed.settings?.ambientVolume)
          ? Math.max(0.05, Math.min(1, Number(parsed.settings.ambientVolume)))
          : 0.45,
        duaSpeechMode: ['full', 'fr', 'ar'].includes(parsed.settings?.duaSpeechMode)
          ? parsed.settings.duaSpeechMode
          : 'full',
        duaSpeechRate: [0.85, 1, 1.15].includes(Number(parsed.settings?.duaSpeechRate))
          ? Number(parsed.settings.duaSpeechRate)
          : 1,
        duaLargeText: Boolean(parsed.settings?.duaLargeText),
        quranReciterId: ['husary', 'afasy', 'abdulbasit', 'sudais', 'minshawi', 'maher', 'ghamdi', 'dosari', 'kurdi', 'ajmi'].includes(parsed.settings?.quranReciterId)
          ? parsed.settings.quranReciterId
          : 'husary',
        quranRecitRate: [0.85, 1, 1.15].includes(Number(parsed.settings?.quranRecitRate))
          ? Number(parsed.settings.quranRecitRate)
          : 1,
        quranAutoplayNext: parsed.settings?.quranAutoplayNext !== false,
        iosInstallDismissed: Boolean(parsed.settings?.iosInstallDismissed),
        pinHash: typeof parsed.settings?.pinHash === 'string' && parsed.settings.pinHash.length >= 8
          ? parsed.settings.pinHash
          : null,
        pinAutoLock: ['immediate', '120', 'startup'].includes(parsed.settings?.pinAutoLock)
          ? parsed.settings.pinAutoLock
          : '120',
        privateNotifications: Boolean(parsed.settings?.privateNotifications),
        notifPromptDismissed: Boolean(parsed.settings?.notifPromptDismissed)
      };

      const completedByDate = {};
      if (parsed.stats?.completedByDate && typeof parsed.stats.completedByDate === 'object') {
        const entries = Object.entries(parsed.stats.completedByDate)
          .filter(([dateKey, ids]) => /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && Array.isArray(ids))
          .slice(-450);
        for (const [dateKey, ids] of entries) {
          completedByDate[dateKey] = [...new Set(ids.slice(0, 200).map((x) => String(x).slice(0, 64)))];
        }
      }

      const focusSecondsByDate = {};
      if (parsed.stats?.focusSecondsByDate && typeof parsed.stats.focusSecondsByDate === 'object') {
        const entries = Object.entries(parsed.stats.focusSecondsByDate)
          .filter(([dateKey, secs]) => /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && Number.isFinite(secs) && secs > 0)
          .slice(-450);
        for (const [dateKey, secs] of entries) {
          focusSecondsByDate[dateKey] = Math.min(86400, Math.round(secs));
        }
      }

      const bestStreak = Number.isFinite(parsed.stats?.bestStreak) && parsed.stats.bestStreak >= 0
        ? Math.floor(parsed.stats.bestStreak)
        : 0;

      const lastActiveDate = typeof parsed.meta?.lastActiveDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.meta.lastActiveDate)
        ? parsed.meta.lastActiveDate
        : formatDateKey();

      return {
        version: 6,
        tasks,
        activeTimer: sanitizeActiveTimer(parsed.activeTimer),
        settings,
        prayers: sanitizePrayersState(parsed.prayers),
        tasbih: sanitizeTasbihState(parsed.tasbih),
        duas: sanitizeDuasState(parsed.duas),
        quran: sanitizeQuranState(parsed.quran),
        adhkar: sanitizeAdhkarState(parsed.adhkar),
        gratitudes: sanitizeGratitudes(parsed.gratitudes),
        stats: { completedByDate, focusSecondsByDate, bestStreak },
        meta: { lastActiveDate }
      };
    } catch (error) {
      console.warn('Impossible de lire localStorage, état réinitialisé :', error);
      return fallback;
    }
  }

  let lastPrunedDateKey = '';
  let pendingDiskSaveTimer = null;

  function cancelPendingStateSave() {
    if (pendingDiskSaveTimer) {
      clearTimeout(pendingDiskSaveTimer);
      pendingDiskSaveTimer = null;
    }
  }

  function writeStateToLocalStorageNow() {
    cancelPendingStateSave();
    try {
      const todayKey = formatDateKey();
      if (lastPrunedDateKey !== todayKey) {
        pruneOldHistory();
        lastPrunedDateKey = todayKey;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error('Erreur lors de la sauvegarde locale :', error);
      showToast('Stockage local saturé ou indisponible.');
    }
  }

  function flushPendingStateSave() {
    if (pendingDiskSaveTimer) {
      writeStateToLocalStorageNow();
    }
  }

  function saveState(opts = {}) {
    if (opts.deferDisk) {
      if (pendingDiskSaveTimer) clearTimeout(pendingDiskSaveTimer);
      pendingDiskSaveTimer = setTimeout(() => {
        pendingDiskSaveTimer = null;
        writeStateToLocalStorageNow();
      }, 240);
    } else {
      writeStateToLocalStorageNow();
    }
    if (!opts.skipAlarms) {
      scheduleNativeAlarmsDebounced();
    }
    if (!opts.skipCloudSync) {
      markCloudStateDirty();
    }
  }

  /** Limite l'historique détaillé à 400 jours pour garder un localStorage léger. */
  function pruneOldHistory() {
    const cutoff = shiftDateKey(formatDateKey(), -400);
    for (const dateKey of Object.keys(state.stats.completedByDate)) {
      if (dateKey < cutoff) {
        delete state.stats.completedByDate[dateKey];
      }
    }
    if (state.prayers?.completedByDate) {
      for (const dateKey of Object.keys(state.prayers.completedByDate)) {
        if (dateKey < cutoff) delete state.prayers.completedByDate[dateKey];
      }
    }
    if (state.stats?.focusSecondsByDate) {
      for (const dateKey of Object.keys(state.stats.focusSecondsByDate)) {
        if (dateKey < cutoff) delete state.stats.focusSecondsByDate[dateKey];
      }
    }
    if (state.gratitudes) {
      for (const dateKey of Object.keys(state.gratitudes)) {
        if (dateKey < cutoff) delete state.gratitudes[dateKey];
      }
    }
  }

  /* ==========================================================================
     5. THÈME CLAIR / SOMBRE & ICÔNE iOS PNG GÉNÉRÉE LOCALEMENT
     ========================================================================== */

  function getEffectiveTheme() {
    if (state.settings.theme === 'dark' || state.settings.theme === 'light') {
      return state.settings.theme;
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  function applyFontScale() {
    const scale = ['normal', 'comfortable', 'large'].includes(state?.settings?.fontScale)
      ? state.settings.fontScale
      : 'normal';
    if (scale === 'normal') {
      document.documentElement.removeAttribute('data-font-scale');
    } else {
      document.documentElement.setAttribute('data-font-scale', scale);
    }
    if (dom.fontScaleBtns) {
      dom.fontScaleBtns.forEach((btn) => {
        const active = btn.dataset.fontScale === scale;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }
  }

  function applyTheme() {
    const theme = getEffectiveTheme();
    document.documentElement.setAttribute('data-theme', theme);
    dom.toggleDarkMode.checked = theme === 'dark';
    applyFontScale();

    // Synchronise la barre de statut du téléphone avec le thème actif
    const statusColor = theme === 'dark' ? '#070E0E' : '#0D7362';
    if (dom.metaThemeColor) dom.metaThemeColor.setAttribute('content', statusColor);
    if (dom.metaAppleStatus) {
      dom.metaAppleStatus.setAttribute('content', theme === 'dark' ? 'black-translucent' : 'default');
    }
    if (isNativeCapacitor() && window.Capacitor.Plugins?.StatusBar) {
      try {
        window.Capacitor.Plugins.StatusBar.setBackgroundColor({ color: statusColor }).catch(() => {});
        window.Capacitor.Plugins.StatusBar.setStyle({ style: 'DARK' }).catch(() => {});
      } catch (_) {}
    }
  }

  function setTheme(themeName) {
    state.settings.theme = themeName;
    saveState({ skipAlarms: true });
    applyTheme();
  }

  /**
   * Relie l'icône Apple Touch Icon (iPhone/iPad) au logo PNG officiel local (icon-192.png).
   */
  function generateLocalAppleTouchIcon() {
    if (dom.appleTouchIcon) {
      dom.appleTouchIcon.setAttribute('href', './icon-192.png');
    }
  }

  /* ==========================================================================
     6. AUDIO (WEB AUDIO API) & VIBRATION HAPTIC
     ========================================================================== */

  function ensureAudioContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  /** Déverrouille l'AudioContext dès la première interaction tactile/clic. */
  function setupAudioUnlock() {
    const unlock = () => {
      ensureAudioContext();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  /** Joue un carillon doux à 3 notes (Do5 - Mi5 - Sol5) généré 100 % par Web Audio API. */
  function playGentleChime() {
    if (!state.settings.soundEnabled) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.14;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.16, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        osc.stop(start + 0.6);
      });
    } catch (error) {
      console.warn('Son Web Audio non joué :', error);
    }
  }

  /* ==========================================================================
     6B. LECTEUR ADHAN INTÉGRÉ 100 % HORS LIGNE (Adhan_Net.mp3)
     ========================================================================== */

  const ADHAN_AUDIO_SRC = './Adhan_Net.mp3';

  const adhanPlayer = {
    playing: false,
    token: 0,
    audioEl: null,
    cachedBlobUrl: null
  };

  function updateAdhanPlayingUI() {
    if (dom.btnStopAdhan) {
      dom.btnStopAdhan.hidden = !adhanPlayer.playing;
    }
  }

  /** Précharge Adhan_Net.mp3 depuis le cache local sous forme de Blob URL (lecture instantanée sur iOS/Android). */
  async function resolveAdhanSourceUrl() {
    if (adhanPlayer.cachedBlobUrl) return adhanPlayer.cachedBlobUrl;
    try {
      const response = await fetch(ADHAN_AUDIO_SRC);
      if (response.ok) {
        const blob = await response.blob();
        adhanPlayer.cachedBlobUrl = URL.createObjectURL(blob);
        return adhanPlayer.cachedBlobUrl;
      }
    } catch (_) {
      // Secours direct si l'app est ouverte en fichier local sans serveur
    }
    return ADHAN_AUDIO_SRC;
  }

  let wakeLockSentinel = null;
  let cachedSolarArcLength = 0;

  /** Maintient l'écran allumé pendant un chronomètre actif (Screen Wake Lock API hors ligne). */
  async function syncWakeLock() {
    const shouldHold = Boolean(
      state?.settings?.wakeLockEnabled
      && state?.activeTimer?.running
      && !document.hidden
      && 'wakeLock' in navigator
    );

    if (shouldHold) {
      if (wakeLockSentinel) return;
      try {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => {
          wakeLockSentinel = null;
        });
      } catch (_) {
        wakeLockSentinel = null;
      }
    } else if (wakeLockSentinel) {
      try { await wakeLockSentinel.release(); } catch (_) {}
      wakeLockSentinel = null;
    }
  }

  /** Expose l'Adhan sur l'écran verrouillé et la barre média Android/iOS (Media Session API). */
  function updateAdhanMediaSession(prayerKey) {
    if (!('mediaSession' in navigator)) return;
    try {
      const pItem = PRAYER_ITEMS.find((p) => p.key === prayerKey);
      const prayerName = pItem ? pItem.name : 'Prière';
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `Adhan — ${prayerName}`,
          artist: 'Mizan',
          album: state?.prayers?.label || 'Horaires de prière',
          artwork: [
            { src: './icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: './icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      }
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => stopAdhan());
      navigator.mediaSession.setActionHandler('stop', () => stopAdhan());
    } catch (_) {}
  }

  function clearAdhanMediaSession() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = 'none';
      navigator.mediaSession.setActionHandler('pause', null);
      navigator.mediaSession.setActionHandler('stop', null);
    } catch (_) {}
  }

  /** Arrête immédiatement la lecture de l'Adhan en cours. */
  function stopAdhan() {
    adhanPlayer.token += 1;
    adhanPlayer.playing = false;

    if (adhanPlayer.audioEl) {
      try {
        adhanPlayer.audioEl.pause();
        adhanPlayer.audioEl.currentTime = 0;
      } catch (_) {}
      adhanPlayer.audioEl = null;
    }

    const adhanPlugin = getNativeAdhanAlarmPlugin();
    if (adhanPlugin && typeof adhanPlugin.stopAdhan === 'function') {
      adhanPlugin.stopAdhan().catch(() => {});
    }

    clearAdhanMediaSession();
    updateAdhanPlayingUI();
  }

  /** Lance l'Adhan officiel intégré (Adhan_Net.mp3, 100 % hors ligne) avec suivi de progression. */
  async function playAdhan(prayerKey, { onVerseChange = null, onProgress = null, onAutoplayBlocked = null } = {}) {
    if (!state.settings.soundEnabled) return false;

    stopAmbientSound();
    stopDuaSpeech();
    stopCoachAudio();
    stopQuranRecitation(true);
    stopAdhan();
    const token = adhanPlayer.token;
    adhanPlayer.playing = true;
    updateAdhanPlayingUI();

    if (typeof onVerseChange === 'function') {
      onVerseChange({
        ar: 'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ',
        fr: 'Allâhu Akbar, Allâhu Akbar'
      });
    }

    try {
      const srcUrl = await resolveAdhanSourceUrl();
      if (adhanPlayer.token !== token) return false;

      const audio = new Audio(srcUrl);
      audio.preload = 'auto';
      audio.volume = state.prayers.adhanVolume || 0.85;
      adhanPlayer.audioEl = audio;

      if (typeof onProgress === 'function') {
        const emitProgress = () => {
          if (adhanPlayer.token !== token) return;
          onProgress(audio.currentTime || 0, Number.isFinite(audio.duration) ? audio.duration : 172.2);
        };
        audio.addEventListener('timeupdate', emitProgress);
        audio.addEventListener('loadedmetadata', emitProgress);
      }

      audio.addEventListener('ended', () => {
        if (adhanPlayer.token === token) {
          stopAdhan();
          syncAmbientSoundWithTimer();
          showToast('Adhan terminé · Lisez la Dou\'a après l\'Adhan', 'Voir la Dou\'a', () => {
            openDuaById('after-adhan');
          });
        }
      });

      audio.addEventListener('error', () => {
        if (adhanPlayer.token === token) {
          stopAdhan();
          showToast('Impossible de lire Adhan_Net.mp3.');
        }
      });

      await audio.play();
      updateAdhanMediaSession(prayerKey);
      return true;
    } catch (error) {
      if (adhanPlayer.token !== token) return false;
      adhanPlayer.playing = false;
      updateAdhanPlayingUI();
      if (error && error.name === 'NotAllowedError' && typeof onAutoplayBlocked === 'function') {
        onAutoplayBlocked();
      } else {
        showToast('Touchez le bouton « Lancer l\'Adhan » pour démarrer le son.');
      }
      return false;
    }
  }

  /* ==========================================================================
     6B-BIS. SONS D'AMBIANCE FOCUS 100 % HORS LIGNE (WEB AUDIO API)
     ========================================================================== */

  const ambientAudio = {
    type: 'off',
    source: null,
    lfo: null,
    lfoGain: null,
    gainNode: null,
    buffers: {}
  };

  /** Génère en mémoire un bruit doux bouclable sans couture (pluie rose ou bruit brun). */
  function getAmbientNoiseBuffer(ctx, kind) {
    const cacheKey = `${kind}_${ctx.sampleRate}`;
    if (ambientAudio.buffers[cacheKey]) return ambientAudio.buffers[cacheKey];

    const durationSec = 4;
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (kind === 'brown') {
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.022 * white) / 1.022;
          data[i] = Math.max(-1, Math.min(1, lastOut * 3.1));
        }
      } else {
        // Bruit rose filtré (Paul Kellet) pour pluie douce & vent calme
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
          b6 = white * 0.115926;
          data[i] = Math.max(-1, Math.min(1, pink * 0.09));
        }
      }

      // Fondu croisé discret aux extrémités pour une boucle parfaitement inaudible
      const fadeSamples = Math.min(2048, Math.floor(length * 0.05));
      for (let i = 0; i < fadeSamples; i++) {
        const w = i / fadeSamples;
        const tailIdx = length - fadeSamples + i;
        data[tailIdx] = data[tailIdx] * (1 - w) + data[i] * w;
      }
    }

    ambientAudio.buffers[cacheKey] = buffer;
    return buffer;
  }

  function stopAmbientSound() {
    if (ambientAudio.source) {
      try { ambientAudio.source.stop(); } catch (_) {}
      try { ambientAudio.source.disconnect(); } catch (_) {}
      ambientAudio.source = null;
    }
    if (ambientAudio.lfo) {
      try { ambientAudio.lfo.stop(); } catch (_) {}
      try { ambientAudio.lfo.disconnect(); } catch (_) {}
      ambientAudio.lfo = null;
    }
    if (ambientAudio.lfoGain) {
      try { ambientAudio.lfoGain.disconnect(); } catch (_) {}
      ambientAudio.lfoGain = null;
    }
    if (ambientAudio.gainNode) {
      try { ambientAudio.gainNode.disconnect(); } catch (_) {}
      ambientAudio.gainNode = null;
    }
    ambientAudio.type = 'off';
  }

  function startAmbientSound(type) {
    if (!type || type === 'off' || !state.settings.soundEnabled || adhanPlayer.playing) {
      stopAmbientSound();
      return;
    }
    if (ambientAudio.type === type && ambientAudio.source) {
      setAmbientVolume(state.settings.ambientVolume);
      return;
    }

    stopAmbientSound();
    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      const source = ctx.createBufferSource();
      source.buffer = getAmbientNoiseBuffer(ctx, type === 'brown' ? 'brown' : 'pink');
      source.loop = true;

      const gainNode = ctx.createGain();
      const targetVol = Math.max(0.02, Math.min(0.45, (state.settings.ambientVolume || 0.45) * 0.40));
      gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
      gainNode.gain.linearRampToValueAtTime(targetVol, ctx.currentTime + 0.45);

      if (type === 'rain') {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1050;
        bp.Q.value = 0.55;
        const hi = ctx.createBiquadFilter();
        hi.type = 'highshelf';
        hi.frequency.value = 3400;
        hi.gain.value = -4;
        source.connect(bp);
        bp.connect(hi);
        hi.connect(gainNode);
      } else if (type === 'brown') {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 360;
        source.connect(lp);
        lp.connect(gainNode);
      } else if (type === 'wind') {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 430;
        bp.Q.value = 1.6;
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 0.13;
        lfoGain.gain.value = 165;
        lfo.connect(lfoGain);
        lfoGain.connect(bp.frequency);
        lfo.start();
        ambientAudio.lfo = lfo;
        ambientAudio.lfoGain = lfoGain;
        source.connect(bp);
        bp.connect(gainNode);
      }

      gainNode.connect(ctx.destination);
      source.start();

      ambientAudio.source = source;
      ambientAudio.gainNode = gainNode;
      ambientAudio.type = type;
    } catch (error) {
      console.warn('Son d\'ambiance non démarré :', error);
      stopAmbientSound();
    }
  }

  function setAmbientVolume(volume01) {
    if (!ambientAudio.gainNode || !audioCtx) return;
    const targetVol = Math.max(0.02, Math.min(0.45, volume01 * 0.40));
    ambientAudio.gainNode.gain.setTargetAtTime(targetVol, audioCtx.currentTime, 0.08);
  }

  function syncAmbientSoundWithTimer() {
    const mode = state?.settings?.ambientSound || 'off';
    const shouldPlay = Boolean(
      mode !== 'off'
      && state?.activeTimer?.running
      && state?.settings?.soundEnabled
      && !adhanPlayer.playing
    );
    if (shouldPlay) startAmbientSound(mode);
    else stopAmbientSound();
  }

  function renderAmbientSoundUI() {
    const mode = state?.settings?.ambientSound || 'off';
    const volPct = Math.round((state?.settings?.ambientVolume ?? 0.45) * 100);
    dom.ambientChips.forEach((chip) => {
      const active = chip.dataset.ambient === mode;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
    if (dom.rangeAmbientVolume) {
      dom.rangeAmbientVolume.hidden = mode === 'off';
      dom.rangeAmbientVolume.value = String(volPct);
    }
  }

  /* ==========================================================================
     6C. EFFETS VISUELS 60 FPS (PARTICULES DE CÉLÉBRATION & ONDE TACTILE)
     ========================================================================== */

  const fxState = {
    particles: [],
    rafId: null
  };

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Déclenche une gerbe légère de particules lumineuses à l'endroit coché (0 % CPU au repos). */
  function launchParticles(originX, originY, celebratory = false) {
    if (prefersReducedMotion() || !dom.fxCanvas) return;

    const canvas = dom.fxCanvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    const palette = celebratory
      ? ['#0D7362', '#10B981', '#34D399', '#D4A94B', '#FDE68A', '#FDF7E6']
      : ['#0D7362', '#10B981', '#D4A94B', '#FDE68A'];

    const count = celebratory ? 44 : 16;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = (celebratory ? 3.2 : 2.0) + Math.random() * (celebratory ? 5.2 : 3.2);
      fxState.particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (celebratory ? 2.4 : 1.4),
        size: (celebratory ? 4 : 3) + Math.random() * 3.5,
        color: palette[i % palette.length],
        alpha: 1,
        decay: 0.018 + Math.random() * 0.016,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.22,
        rect: i % 2 === 0
      });
    }

    if (!fxState.rafId) {
      const ctx = canvas.getContext('2d');
      const step = () => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        for (let i = fxState.particles.length - 1; i >= 0; i--) {
          const p = fxState.particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.14; // Gravité naturelle
          p.vx *= 0.985;
          p.rotation += p.vr;
          p.alpha -= p.decay;

          if (p.alpha <= 0) {
            fxState.particles.splice(i, 1);
            continue;
          }

          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          if (p.rect) {
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        if (fxState.particles.length > 0) {
          fxState.rafId = requestAnimationFrame(step);
        } else {
          ctx.clearRect(0, 0, w, h);
          fxState.rafId = null;
        }
      };
      fxState.rafId = requestAnimationFrame(step);
    }
  }

  /** Effet d'onde tactile sur les boutons principaux et cartes interactives. */
  function setupPressRipples() {
    document.addEventListener('pointerdown', (e) => {
      if (prefersReducedMotion()) return;
      const target = e.target.closest('.btn-primary, .btn-secondary, .btn-danger, .today-prayer-strip, .fab');
      if (!target || target.disabled) return;

      const rect = target.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const wave = document.createElement('span');
      wave.className = 'ripple-wave';
      wave.style.width = `${size}px`;
      wave.style.height = `${size}px`;
      wave.style.left = `${e.clientX - rect.left - size / 2}px`;
      wave.style.top = `${e.clientY - rect.top - size / 2}px`;
      target.appendChild(wave);
      setTimeout(() => wave.remove(), 580);
    }, { passive: true });
  }

  /** Déclenche une vibration tactile si le navigateur et l'utilisateur l'autorisent. */
  function triggerVibration(pattern) {
    if (!state.settings.vibrationEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (_) {
        // Ignoré sur les appareils qui ne supportent pas la vibration
      }
    }
  }

  /* ==========================================================================
     7. RÉINITIALISATION QUOTIDIENNE & STATISTIQUES (STREAK)
     ========================================================================== */

  /**
   * Vérifie si la date locale a changé depuis la dernière ouverture.
   * - Réinitialise toutes les tâches "Tous les jours" (daily)
   * - Nettoie les tâches "Une fois" déjà terminées les jours précédents
   * - Conserve les tâches "Une fois" non terminées pour ne rien perdre
   */
  function handleDateRollover(notifyUser = false) {
    const todayKey = formatDateKey();
    if (state.meta.lastActiveDate === todayKey) return false;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startTs = startOfToday.getTime();

    let resetDailyCount = 0;
    let promotedTomorrowCount = 0;

    state.tasks = state.tasks.filter((task) => {
      if (task.scheduledFor === 'tomorrow') {
        task.scheduledFor = 'today';
        task.armedAt = startTs;
        task.lastRemindedKey = null;
        promotedTomorrowCount++;
        return true;
      }
      if (task.recurrence === 'daily') {
        if (task.completed) resetDailyCount++;
        task.completed = false;
        task.completedAt = null;
        task.lastRemindedKey = null;
        task.armedAt = startTs;
        return true;
      }
      // On archive les tâches ponctuelles déjà terminées hier ou avant
      return !task.completed;
    });

    state.meta.lastActiveDate = todayKey;
    state.prayers.remindedKeys = {};
    if (state.tasbih) {
      state.tasbih.totalToday = 0;
      state.tasbih.lastDate = todayKey;
    }
    if (state.quran) {
      state.quran.pagesToday = 0;
      state.quran.lastDate = todayKey;
    }
    state.adhkar = createDefaultAdhkarState();
    // Nettoie un éventuel chronomètre orphelin dont la tâche a été archivée au changement de date
    if (state.activeTimer && !state.tasks.some((t) => t.id === state.activeTimer.taskId)) {
      state.activeTimer = null;
      stopAmbientSound();
    }
    prayerCache.signature = '';
    invalidateSpiritualRenderCaches();
    activeReminderIds.clear();
    dom.reminderStack.innerHTML = '';
    saveState();

    if (notifyUser) {
      const notes = [];
      if (promotedTomorrowCount > 0) notes.push(`${promotedTomorrowCount} tâche(s) de demain activée(s)`);
      if (resetDailyCount > 0) notes.push(`${resetDailyCount} habitude(s) réinitialisée(s)`);
      const msg = notes.length > 0
        ? `Nouveau jour ! ${notes.join(' · ')}.`
        : 'Nouveau jour ! Horaires de prière actualisés automatiquement.';
      showToast(msg);
    }

    return true;
  }

  /** Enregistre ou retire la complétion d'une tâche dans l'historique du jour. */
  function recordTaskCompletionForToday(taskId, isCompleted) {
    const todayKey = formatDateKey();
    const list = state.stats.completedByDate[todayKey] || [];
    const set = new Set(list);

    if (isCompleted) {
      set.add(taskId);
    } else {
      set.delete(taskId);
    }

    if (set.size > 0) {
      state.stats.completedByDate[todayKey] = Array.from(set);
    } else {
      delete state.stats.completedByDate[todayKey];
    }

    const { current, best } = computeStreaks();
    if (best > state.stats.bestStreak) {
      state.stats.bestStreak = best;
    }
    if (current > state.stats.bestStreak) {
      state.stats.bestStreak = current;
    }
  }

  /** Calcule la série de jours consécutifs en cours et le record historique. */
  function computeStreaks() {
    const map = state.stats.completedByDate;
    const todayKey = formatDateKey();
    const yesterdayKey = shiftDateKey(todayKey, -1);

    // Série en cours : démarre aujourd'hui si >=1 tâche faite, sinon depuis hier
    let current = 0;
    let cursor = (map[todayKey] && map[todayKey].length > 0)
      ? todayKey
      : (map[yesterdayKey] && map[yesterdayKey].length > 0 ? yesterdayKey : null);

    while (cursor && map[cursor] && map[cursor].length > 0) {
      current++;
      cursor = shiftDateKey(cursor, -1);
    }

    // Recalcul du meilleur record connu sur l'historique présent
    const activeDates = Object.keys(map)
      .filter((k) => Array.isArray(map[k]) && map[k].length > 0)
      .sort();

    let longestInHistory = 0;
    let run = 0;
    let prevDate = null;

    for (const dateKey of activeDates) {
      if (prevDate && shiftDateKey(prevDate, 1) === dateKey) {
        run++;
      } else {
        run = 1;
      }
      if (run > longestInHistory) longestInHistory = run;
      prevDate = dateKey;
    }

    const best = Math.max(state.stats.bestStreak || 0, longestInHistory, current);
    return { current, best };
  }

  function getCompletedTodayCount() {
    const todayKey = formatDateKey();
    return (state.stats.completedByDate[todayKey] || []).length;
  }

  /* ==========================================================================
     8. NOTIFICATIONS LOCALES, BRIDGE NATIF ANDROID (CAPACITOR) & MOTEUR DE RAPPELS
     ========================================================================== */

  const NATIVE_ADHAN_CHANNEL_ID = 'mizan_adhan_v1';
  const NATIVE_TASKS_CHANNEL_ID = 'mizan_tasks_v1';
  const ANDROID_ADHAN_SETUP_KEY = 'mizan_android_adhan_setup_v1';

  const nativeNotifState = {
    permission: 'default', // 'granted' | 'denied' | 'default'
    exactAlarm: 'granted', // 'granted' | 'denied' | 'prompt'
    batteryIgnored: true,
    manufacturer: '',
    autostartVisited: false,
    setupModalDismissedThisSession: false,
    channelsReady: false,
    lastScheduleSig: '',
    scheduledCount: 0,
    adhanScheduledCount: 0,
    nextAdhanLabel: '',
    autoPrompted: false,
    debounceTimer: null
  };

  function isAndroidAdhanSetupDone() {
    try {
      return localStorage.getItem(ANDROID_ADHAN_SETUP_KEY) === 'done';
    } catch (_) {
      return false;
    }
  }

  function markAndroidAdhanSetupDone() {
    try {
      localStorage.setItem(ANDROID_ADHAN_SETUP_KEY, 'done');
    } catch (_) {}
  }

  function renderAndroidAdhanSetupModal() {
    if (!dom.androidAdhanOnboardingModal) return;
    const notifDone = nativeNotifState.permission === 'granted';
    const batteryDone = Boolean(nativeNotifState.batteryIgnored);
    const autostartDone = Boolean(nativeNotifState.autostartVisited);
    const brand = String(nativeNotifState.manufacturer || '').toLowerCase();

    if (dom.adhanStepAutostartDesc) {
      if (brand.includes('samsung')) {
        dom.adhanStepAutostartDesc.textContent = 'Retire Mizan de la veille profonde (Batterie non restreinte)';
      } else if (brand.includes('tecno') || brand.includes('infinix') || brand.includes('itel')) {
        dom.adhanStepAutostartDesc.textContent = 'Active Mizan dans Phone Master (Démarrage auto)';
      } else {
        dom.adhanStepAutostartDesc.textContent = 'Sonne même quand la fenêtre est fermée';
      }
    }

    const nextStep = !notifDone ? 'notif' : (!batteryDone ? 'battery' : (!autostartDone ? 'autostart' : 'ready'));

    if (dom.adhanStepNotif) {
      dom.adhanStepNotif.classList.toggle('is-done', notifDone);
      dom.adhanStepNotif.classList.toggle('is-next', nextStep === 'notif');
    }
    if (dom.adhanStepNotifBadge) {
      dom.adhanStepNotifBadge.textContent = notifDone ? 'Activé ✓' : 'Autoriser';
    }

    if (dom.adhanStepBattery) {
      dom.adhanStepBattery.classList.toggle('is-done', batteryDone);
      dom.adhanStepBattery.classList.toggle('is-next', nextStep === 'battery');
    }
    if (dom.adhanStepBatteryBadge) {
      dom.adhanStepBatteryBadge.textContent = batteryDone ? 'Activé ✓' : 'Autoriser';
    }

    if (dom.adhanStepAutostart) {
      dom.adhanStepAutostart.classList.toggle('is-done', autostartDone);
      dom.adhanStepAutostart.classList.toggle('is-next', nextStep === 'autostart');
    }
    if (dom.adhanStepAutostartBadge) {
      dom.adhanStepAutostartBadge.textContent = autostartDone ? 'Configuré ✓' : 'Activer';
    }

    if (dom.btnAdhanSetupPrimary) {
      if (nextStep === 'notif') {
        dom.btnAdhanSetupPrimary.textContent = '1. Autoriser les notifications →';
      } else if (nextStep === 'battery') {
        dom.btnAdhanSetupPrimary.textContent = '2. Autoriser l\'Adhan en arrière-plan →';
      } else if (nextStep === 'autostart') {
        dom.btnAdhanSetupPrimary.textContent = '3. Activer le démarrage automatique →';
      } else {
        dom.btnAdhanSetupPrimary.textContent = '✓ Tout est prêt — Accéder à Mizan';
      }
    }

    if (dom.btnAdhanSetupSkip) {
      dom.btnAdhanSetupSkip.hidden = nextStep === 'ready';
    }
  }

  let pendingAutoCloseAdhanSetupOnReturn = false;

  async function runAndroidAdhanSetupStep(step) {
    const adhanPlugin = getNativeAdhanAlarmPlugin();
    if (!adhanPlugin) return;

    const allReadyNow = nativeNotifState.permission === 'granted'
      && Boolean(nativeNotifState.batteryIgnored)
      && Boolean(nativeNotifState.autostartVisited);

    if (step === 'notif') {
      await requestNotificationPermission();
      await refreshNativeAdhanStatus();
      renderAndroidAdhanSetupModal();
      return;
    }

    if (step === 'battery') {
      try {
        await adhanPlugin.openBatterySettings();
      } catch (_) {
        showToast('Ouvrez Paramètres → Batterie → Mizan → Sans restriction.');
      }
      return;
    }

    if (step === 'autostart') {
      // Si les 3 étapes sont déjà toutes validées, un second appui sur « Configuré ✓ » termine proprement et ouvre Mizan
      if (allReadyNow) {
        await runAndroidAdhanSetupStep('ready');
        return;
      }
      nativeNotifState.autostartVisited = true;
      pendingAutoCloseAdhanSetupOnReturn = (nativeNotifState.permission === 'granted' && Boolean(nativeNotifState.batteryIgnored));
      renderAndroidAdhanSetupModal();
      try {
        const res = await adhanPlugin.openAutoStartSettings();
        const brand = String(res?.manufacturer || nativeNotifState.manufacturer || '').toLowerCase();
        if (brand.includes('samsung')) {
          showToast('Samsung : choisissez Batterie → « Non restreinte » puis revenez sur Mizan.');
        } else if (brand.includes('tecno') || brand.includes('infinix') || brand.includes('itel')) {
          showToast('Activez « Démarrage auto » pour Mizan puis revenez sur l\'application.');
        } else {
          showToast('Activez « Démarrage automatique » pour Mizan puis revenez sur l\'application.');
        }
      } catch (_) {
        showToast('Activez « Démarrage automatique » dans Paramètres → Applications → Mizan.');
      }
      return;
    }

    if (step === 'ready') {
      pendingAutoCloseAdhanSetupOnReturn = false;
      markAndroidAdhanSetupDone();
      if (dom.androidAdhanOnboardingModal) {
        dom.androidAdhanOnboardingModal.hidden = true;
      }
      await syncNativeAlarms(true);
      triggerVibration(25);
      showToast('Réveil Adhan prêt ! Vos 5 prières sonneront même écran verrouillé.');
    }
  }

  async function maybeOpenAndroidAdhanSetup() {
    if (!isNativeCapacitor() || !getNativeAdhanAlarmPlugin() || !dom.androidAdhanOnboardingModal) return;
    if (isAndroidAdhanSetupDone() || nativeNotifState.setupModalDismissedThisSession) return;
    if (dom.cloudAuthModal && !dom.cloudAuthModal.hidden) return;
    if (dom.pinLockOverlay && !dom.pinLockOverlay.hidden) return;

    await refreshNativeAdhanStatus();
    renderAndroidAdhanSetupModal();
    dom.androidAdhanOnboardingModal.hidden = false;
  }

  function isNativeCapacitor() {
    return Boolean(
      typeof window !== 'undefined' &&
      window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform()
    );
  }

  function getNativeLocalNotifications() {
    return isNativeCapacitor() ? (window.Capacitor.Plugins?.LocalNotifications || null) : null;
  }

  function getNativeAdhanAlarmPlugin() {
    return isNativeCapacitor() ? (window.Capacitor.Plugins?.AdhanAlarm || null) : null;
  }

  function getNativeAppUpdater() {
    return isNativeCapacitor() ? (window.Capacitor.Plugins?.AppUpdater || null) : null;
  }

  async function refreshNativeAdhanStatus() {
    const adhanPlugin = getNativeAdhanAlarmPlugin();
    if (!adhanPlugin || typeof adhanPlugin.checkStatus !== 'function') {
      updateNotificationUI();
      return null;
    }

    try {
      const st = await adhanPlugin.checkStatus();
      nativeNotifState.exactAlarm = st?.canScheduleExactAlarms === false ? 'denied' : 'granted';
      nativeNotifState.batteryIgnored = st?.ignoringBatteryOptimizations !== false;
      nativeNotifState.manufacturer = typeof st?.manufacturer === 'string' ? st.manufacturer : '';
      nativeNotifState.adhanScheduledCount = Number(st?.scheduledCount) || 0;
      nativeNotifState.nextAdhanLabel = typeof st?.nextAlarmLabel === 'string' ? st.nextAlarmLabel : '';
      if (st?.notificationsEnabled === true) {
        nativeNotifState.permission = 'granted';
      }

      if (dom.androidAdhanOnboardingModal && !dom.androidAdhanOnboardingModal.hidden) {
        renderAndroidAdhanSetupModal();
      }
      updateNotificationUI();
      return st;
    } catch (err) {
      console.warn('Lecture statut AdhanAlarm échouée :', err);
      updateNotificationUI();
      return null;
    }
  }

  async function maybePromptNativeNotificationPermission() {
    if (!isNativeCapacitor() || nativeNotifState.autoPrompted) return;
    if (nativeNotifState.permission !== 'default') return;
    if (dom.cloudAuthModal && !dom.cloudAuthModal.hidden) return;
    if (dom.androidAdhanOnboardingModal && !dom.androidAdhanOnboardingModal.hidden) return;
    if (getNativeAdhanAlarmPlugin() && !isAndroidAdhanSetupDone() && !nativeNotifState.setupModalDismissedThisSession) return;
    if (dom.pinLockOverlay && !dom.pinLockOverlay.hidden) return;

    const ln = getNativeLocalNotifications();
    if (!ln || typeof ln.requestPermissions !== 'function') return;

    nativeNotifState.autoPrompted = true;
    try {
      const res = await ln.requestPermissions();
      nativeNotifState.permission = res?.display === 'granted'
        ? 'granted'
        : (res?.display === 'denied' ? 'denied' : 'default');
      if (nativeNotifState.permission === 'granted') {
        await ensureNativeNotificationChannels();
        await syncNativeAlarms(true);
      } else {
        await refreshNativeAdhanStatus();
      }
    } catch (_) {}
  }

  async function ensureNativeNotificationChannels() {
    const ln = getNativeLocalNotifications();
    if (!ln || nativeNotifState.channelsReady || typeof ln.createChannel !== 'function') return;
    try {
      await ln.createChannel({
        id: NATIVE_ADHAN_CHANNEL_ID,
        name: 'Adhan & Heures de prière',
        description: 'Appels à la prière (Adhan) exacts, même écran verrouillé',
        sound: 'adhan_net.mp3',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#0D7362'
      });
      await ln.createChannel({
        id: NATIVE_TASKS_CHANNEL_ID,
        name: 'Rappels de tâches',
        description: 'Rappels programmés pour vos tâches quotidiennes',
        importance: 4,
        visibility: 0,
        vibration: true,
        lights: true,
        lightColor: '#0D7362'
      });
      nativeNotifState.channelsReady = true;
    } catch (err) {
      console.warn('Création canaux Android échouée :', err);
    }
  }

  function buildNativeAlarmScheduleSignature() {
    const p = state?.prayers;
    if (!p) return '';
    const todayKey = formatDateKey();
    const taskSig = (state.tasks || [])
      .filter((t) => !t.completed && (t.time || t.prayerAnchor))
      .map((t) => `${t.id}:${t.scheduledFor}:${getEffectiveTaskTime(t)}:${t.title}`)
      .join('|');
    const enabledSig = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']
      .map((k) => (p.enabledPrayers?.[k] ? '1' : '0'))
      .join('');
    const volSig = Math.round((Number.isFinite(p.adhanVolume) ? p.adhanVolume : 0.85) * 100);
    return `${todayKey}#${p.lat.toFixed(4)},${p.lng.toFixed(4)}#${p.method}#${p.asrFactor}#${p.offsetMinutes}#${p.remindersEnabled ? 1 : 0}#${p.leadMinutes}#${volSig}#${p.useLocalNames ? 1 : 0}#${enabledSig}#${state.settings?.privateNotifications ? 1 : 0}#${nativeNotifState.permission}#${taskSig}`;
  }

  /**
   * Programme les alarmes système natives exactes sur Android :
   * - 14 jours complets d'Adhan (Fajr -> Isha) via AdhanAlarm (AlarmManager.setAlarmClock + MediaPlayer USAGE_ALARM),
   *   qui sonne même écran éteint, en veille profonde nocturne (Deep Doze) ou en mode vibreur/silencieux.
   * - Toutes les tâches planifiées à venir (aujourd'hui & demain) via LocalNotifications.
   */
  async function syncNativeAlarms(force = false) {
    const ln = getNativeLocalNotifications();
    const adhanPlugin = getNativeAdhanAlarmPlugin();
    if ((!ln && !adhanPlugin) || !state?.prayers) return;

    const sig = buildNativeAlarmScheduleSignature();
    if (!force && sig === nativeNotifState.lastScheduleSig) return;
    nativeNotifState.lastScheduleSig = sig;

    const now = new Date();
    const nowMs = now.getTime();
    const p = state.prayers;
    const obligatoryItems = PRAYER_ITEMS.filter((it) => it.obligatory);
    const adhanAlarms = [];
    const legacyPrayerNotifications = [];

    // 1. Calculer 14 jours complets d'Adhan exacts (jusqu'à 70 alarmes AlarmClock système)
    if (p.remindersEnabled) {
      const lead = p.leadMinutes || 0;
      const cityShort = (p.label || 'Position').split(',')[0];
      const adhanVol = Math.max(0.15, Math.min(1.0, Number.isFinite(p.adhanVolume) ? p.adhanVolume : 0.90));
      const daysAhead = adhanPlugin ? 14 : 7;

      for (let dayOffset = 0; dayOffset < daysAhead; dayOffset++) {
        const targetDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, 12, 0, 0);
        const computed = computePrayerTimesForDate(targetDay, p);
        obligatoryItems.forEach((item, idx) => {
          if (!p.enabledPrayers?.[item.key]) return;
          const entry = computed.times[item.key];
          if (!entry) return;
          const triggerMin = entry.minutes - lead;
          const trigDate = new Date(
            targetDay.getFullYear(),
            targetDay.getMonth(),
            targetDay.getDate(),
            0,
            triggerMin,
            0,
            0
          );
          if (trigDate.getTime() <= nowMs + 5000) return;

          const prayerLabel = getPrayerDisplayName(item);
          const title = lead > 0
            ? `${prayerLabel} dans ${lead} min (${entry.time})`
            : `Adhan — ${prayerLabel} (${entry.time})`;
          const body = lead > 0
            ? `Préparez-vous pour ${prayerLabel} à ${entry.time} · ${cityShort}`
            : `C'est l'heure de ${prayerLabel} (${entry.time}) · ${cityShort}`;

          if (adhanPlugin) {
            adhanAlarms.push({
              id: 30000 + dayOffset * 10 + idx,
              triggerAt: trigDate.getTime(),
              title,
              body,
              prayerKey: item.key,
              prayerTime: entry.time,
              volume: adhanVol
            });
          } else {
            legacyPrayerNotifications.push({
              id: 10000 + dayOffset * 10 + idx,
              title,
              body,
              channelId: NATIVE_ADHAN_CHANNEL_ID,
              sound: 'adhan_net.mp3',
              smallIcon: 'ic_stat_mizan',
              iconColor: '#0D7362',
              schedule: { at: trigDate, allowWhileIdle: true },
              extra: {
                kind: 'prayer',
                view: 'prayers',
                prayerKey: item.key,
                prayerTime: entry.time,
                dateKey: computed.dateKey,
                leadMinutes: lead
              }
            });
          }
        });
      }
    }

    // 1b. Programmer ou annuler les alarmes Adhan natives (indépendant de POST_NOTIFICATIONS)
    let scheduledAdhanCount = 0;
    if (adhanPlugin) {
      try {
        if (p.remindersEnabled && adhanAlarms.length > 0) {
          const res = await adhanPlugin.scheduleAdhans({ alarms: adhanAlarms });
          scheduledAdhanCount = Number(res?.scheduledCount) || adhanAlarms.length;
        } else {
          await adhanPlugin.cancelAllAdhans();
          scheduledAdhanCount = 0;
        }
      } catch (err) {
        console.warn('Programmation AdhanAlarm natif échouée :', err);
      }
      nativeNotifState.adhanScheduledCount = scheduledAdhanCount;
    }

    // 2. Programmer les tâches datées / ancrées sur prière (+ repli prières si ancien APK)
    const notifications = [...legacyPrayerNotifications];
    if (ln && nativeNotifState.permission === 'granted') {
      await ensureNativeNotificationChannels();

      try {
        const pending = await ln.getPending();
        if (pending && Array.isArray(pending.notifications) && pending.notifications.length > 0) {
          await ln.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
        }
      } catch (err) {
        console.warn('Annulation anciennes alarmes natives :', err);
      }

      const isPrivate = Boolean(state.settings?.privateNotifications);
      let taskCounter = 0;
      for (const task of state.tasks || []) {
        if (task.completed || taskCounter >= 20) continue;
        const effectiveTime = getEffectiveTaskTime(task);
        if (!effectiveTime) continue;
        const mins = parseTimeToMinutes(effectiveTime);
        if (mins === null) continue;

        const dayOffset = task.scheduledFor === 'tomorrow' ? 1 : 0;
        const trigDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + dayOffset,
          0,
          mins,
          0,
          0
        );
        if (trigDate.getTime() <= nowMs + 5000) continue;

        notifications.push({
          id: 20000 + taskCounter,
          title: isPrivate ? 'Mizan · Rappel privé' : `Rappel — ${task.title}`,
          body: isPrivate
            ? 'Ouvrez Mizan pour consulter votre tâche programmée.'
            : `${effectiveTime} · ${CATEGORY_META[task.category]?.label || 'Tâche'}`,
          channelId: NATIVE_TASKS_CHANNEL_ID,
          smallIcon: 'ic_stat_mizan',
          iconColor: '#0D7362',
          schedule: { at: trigDate, allowWhileIdle: true },
          extra: { kind: 'task', view: 'today', taskId: task.id }
        });
        taskCounter++;
      }

      if (notifications.length > 0) {
        try {
          await ln.schedule({ notifications });
        } catch (err) {
          console.warn('Programmation alarmes locales échouée :', err);
        }
      }
    }

    nativeNotifState.scheduledCount = scheduledAdhanCount + notifications.length;
    await refreshNativeAdhanStatus();
  }

  function scheduleNativeAlarmsDebounced() {
    if (!isNativeCapacitor()) return;
    if (nativeNotifState.debounceTimer) clearTimeout(nativeNotifState.debounceTimer);
    nativeNotifState.debounceTimer = setTimeout(() => {
      nativeNotifState.debounceTimer = null;
      syncNativeAlarms(false);
    }, 350);
  }

  async function initNativeCapacitorBridge() {
    if (!isNativeCapacitor()) return;

    const ln = getNativeLocalNotifications();
    if (ln) {
      try {
        const perm = await ln.checkPermissions();
        nativeNotifState.permission = perm?.display === 'granted'
          ? 'granted'
          : (perm?.display === 'denied' ? 'denied' : 'default');
      } catch (_) {}

      if (typeof ln.checkExactNotificationSetting === 'function') {
        try {
          const exact = await ln.checkExactNotificationSetting();
          nativeNotifState.exactAlarm = exact?.exact_alarm || 'granted';
        } catch (_) {}
      }

      if (nativeNotifState.permission === 'granted') {
        await ensureNativeNotificationChannels();
      }

      // Réception au premier plan : affiche la bannière Adhan sans double-son
      ln.addListener('localNotificationReceived', (notification) => {
        const extra = notification?.extra || {};
        if (extra.kind === 'prayer' && extra.prayerKey) {
          const item = PRAYER_ITEMS.find((it) => it.key === extra.prayerKey);
          if (item && extra.dateKey) {
            state.prayers.remindedKeys[item.key] = `${extra.dateKey}@${extra.prayerTime}@${extra.leadMinutes || 0}`;
            saveState();
          }
          showInAppReminderBanner({
            id: `native_prayer_${extra.prayerKey}_${Date.now()}`,
            title: notification.title || `Adhan — ${extra.prayerKey}`,
            timeLabel: extra.prayerTime || '',
            metaLabel: state.prayers?.label || 'Mizan',
            isPrayer: true
          });
        }
      });

      // Clic sur la notification écran verrouillé : ouvre directement Prières ou Tâches
      ln.addListener('localNotificationActionPerformed', (action) => {
        const extra = action?.notification?.extra || {};
        stopAdhan();
        if (extra.view === 'prayers') {
          switchView('prayers');
        } else {
          switchView('today');
        }
      });
    }

    // Nettoie un éventuel ancien APK téléchargé dans le cache + écoute la progression des mises à jour
    const updater = getNativeAppUpdater();
    if (updater) {
      if (typeof updater.cleanupCache === 'function') {
        updater.cleanupCache().catch(() => {});
      }
      if (typeof updater.addListener === 'function') {
        updater.addListener('downloadProgress', (info) => {
          if (!dom.btnReloadUpdate || !nativeApkUpdateInFlight) return;
          if (info?.stage === 'installing') {
            dom.btnReloadUpdate.textContent = 'Ouverture…';
          } else if (info?.stage === 'permission_required') {
            dom.btnReloadUpdate.textContent = 'Installer maintenant';
          } else if (Number.isFinite(info?.percent) && info.percent >= 0) {
            dom.btnReloadUpdate.textContent = `Téléchargement… ${info.percent} %`;
          } else {
            dom.btnReloadUpdate.textContent = 'Téléchargement…';
          }
        });
      }
    }

    // Programme immédiatement les 14 jours d'Adhan natifs (AlarmClock + USAGE_ALARM)
    await syncNativeAlarms(true);
    setTimeout(() => {
      maybeOpenAndroidAdhanSetup();
      maybePromptNativeNotificationPermission();
    }, 350);

    const capApp = window.Capacitor.Plugins?.App;
    if (capApp) {
      // Retour au premier plan : vérifie permissions, batterie, reprise mise à jour et reprogramme 14 jours glissants
      capApp.addListener('appStateChange', async ({ isActive }) => {
        if (!isActive) return;
        if (pendingNativeInstallAwaitingPerm && updater && typeof updater.resumePendingInstall === 'function') {
          try {
            const r = await updater.resumePendingInstall();
            if (r?.status === 'installing') {
              pendingNativeInstallAwaitingPerm = false;
              if (dom.btnReloadUpdate) {
                dom.btnReloadUpdate.disabled = false;
                dom.btnReloadUpdate.textContent = '⬇ Mettre à jour';
              }
            }
          } catch (_) {}
        }
        if (ln) {
          try {
            const perm = await ln.checkPermissions();
            nativeNotifState.permission = perm?.display === 'granted'
              ? 'granted'
              : (perm?.display === 'denied' ? 'denied' : 'default');
          } catch (_) {}
          if (typeof ln.checkExactNotificationSetting === 'function') {
            try {
              const exact = await ln.checkExactNotificationSetting();
              nativeNotifState.exactAlarm = exact?.exact_alarm || 'granted';
            } catch (_) {}
          }
        }
        await refreshNativeAdhanStatus();
        if (
          pendingAutoCloseAdhanSetupOnReturn &&
          dom.androidAdhanOnboardingModal &&
          !dom.androidAdhanOnboardingModal.hidden &&
          nativeNotifState.permission === 'granted' &&
          Boolean(nativeNotifState.batteryIgnored) &&
          Boolean(nativeNotifState.autostartVisited)
        ) {
          pendingAutoCloseAdhanSetupOnReturn = false;
          setTimeout(() => runAndroidAdhanSetupStep('ready'), 420);
        }
        await syncNativeAlarms(false);
        checkNativeApkUpdate(false);
      });

      // Bouton Retour matériel Android : ferme les modales ou revient à Tâches avant de quitter
      capApp.addListener('backButton', () => {
        const openModal = document.querySelector('.modal-backdrop:not([hidden])');
        if (openModal) {
          if (openModal === dom.androidAdhanOnboardingModal) {
            const allReady = nativeNotifState.permission === 'granted'
              && Boolean(nativeNotifState.batteryIgnored)
              && Boolean(nativeNotifState.autostartVisited);
            if (allReady) {
              runAndroidAdhanSetupStep('ready');
              return;
            }
            nativeNotifState.setupModalDismissedThisSession = true;
            openModal.hidden = true;
            return;
          }
          if (openModal === dom.cloudAuthModal && cloudAuthMandatory) {
            capApp.exitApp();
            return;
          }
          openModal.hidden = true;
          return;
        }
        if (currentView !== 'today') {
          switchView('today');
          return;
        }
        capApp.exitApp();
      });
    }

    updateNotificationUI();
  }

  function isNotificationSupported() {
    return isNativeCapacitor() || (typeof window !== 'undefined' && 'Notification' in window);
  }

  function getNotificationPermission() {
    if (isNativeCapacitor()) return nativeNotifState.permission;
    return isNotificationSupported() ? Notification.permission : 'unsupported';
  }

  async function requestNotificationPermission() {
    if (isNativeCapacitor()) {
      const ln = getNativeLocalNotifications();
      const adhanPlugin = getNativeAdhanAlarmPlugin();
      if (!ln && !adhanPlugin) return 'unsupported';
      try {
        if (nativeNotifState.permission === 'granted' && nativeNotifState.exactAlarm !== 'granted') {
          if (adhanPlugin && typeof adhanPlugin.openExactAlarmSettings === 'function') {
            await adhanPlugin.openExactAlarmSettings();
          } else if (ln && typeof ln.changeExactNotificationSetting === 'function') {
            await ln.changeExactNotificationSetting();
          }
          await refreshNativeAdhanStatus();
          return nativeNotifState.permission;
        }

        if (ln && typeof ln.requestPermissions === 'function') {
          const res = await ln.requestPermissions();
          nativeNotifState.permission = res?.display === 'granted'
            ? 'granted'
            : (res?.display === 'denied' ? 'denied' : 'default');
        }

        if (nativeNotifState.permission === 'granted') {
          state.settings.notifPromptDismissed = true;
          saveState();
          if (adhanPlugin && typeof adhanPlugin.checkStatus === 'function') {
            const st = await adhanPlugin.checkStatus();
            nativeNotifState.exactAlarm = st?.canScheduleExactAlarms === false ? 'denied' : 'granted';
            if (nativeNotifState.exactAlarm !== 'granted' && typeof adhanPlugin.openExactAlarmSettings === 'function') {
              await adhanPlugin.openExactAlarmSettings();
            }
          } else if (ln && typeof ln.checkExactNotificationSetting === 'function') {
            const exact = await ln.checkExactNotificationSetting();
            nativeNotifState.exactAlarm = exact?.exact_alarm || 'granted';
            if (nativeNotifState.exactAlarm !== 'granted' && typeof ln.changeExactNotificationSetting === 'function') {
              await ln.changeExactNotificationSetting();
            }
          }
          await ensureNativeNotificationChannels();
          await syncNativeAlarms(true);
          showToast(
            adhanPlugin
              ? 'Réveil Adhan natif écran éteint activé (14 jours programmés) !'
              : 'Adhan natif écran éteint activé (7 jours programmés) !'
          );
          triggerVibration(25);
        } else {
          showToast('Autorisez les notifications dans les réglages Android pour afficher le bouton Arrêter sur écran verrouillé.');
        }
        await refreshNativeAdhanStatus();
        return nativeNotifState.permission;
      } catch (err) {
        console.warn('Erreur permission native Android :', err);
        return nativeNotifState.permission;
      }
    }

    if (!isNotificationSupported()) {
      showToast('Notifications système non supportées : alertes intégrées actives.');
      updateNotificationUI();
      return 'unsupported';
    }

    ensureAudioContext();

    if (Notification.permission === 'denied') {
      showToast('Notifications bloquées dans les réglages du navigateur.');
      updateNotificationUI();
      return 'denied';
    }

    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        state.settings.notifPromptDismissed = true;
        saveState();
        showToast('Notifications locales activées !');
        triggerVibration(25);
      } else if (result === 'denied') {
        showToast('Notifications refusées. Les alertes visuelles et sonores restent actives.');
      }
      updateNotificationUI();
      return result;
    } catch (error) {
      console.warn('Erreur demande de permission notification :', error);
      return getNotificationPermission();
    }
  }

  /** Affiche une notification locale via Android natif (Capacitor), Service Worker ou API directe. */
  async function showLocalSystemNotification(title, body, taskId = null, extraData = {}) {
    // Mode Notifications Discrètes : masque le titre privé des tâches sur l'écran verrouillé
    const isPrivateTaskNotif = Boolean(state?.settings?.privateNotifications && extraData.view !== 'prayers');
    const safeTitle = isPrivateTaskNotif ? 'Mizan · Rappel privé' : title;
    const safeBody = isPrivateTaskNotif ? 'Ouvrez l\'application pour consulter votre rappel.' : body;

    if (isNativeCapacitor()) {
      const ln = getNativeLocalNotifications();
      if (!ln || nativeNotifState.permission !== 'granted') return false;
      try {
        await ensureNativeNotificationChannels();
        const isPrayer = extraData.view === 'prayers';
        await ln.schedule({
          notifications: [{
            id: Math.floor(30000 + (Date.now() % 60000)),
            title: safeTitle,
            body: safeBody,
            channelId: isPrayer ? NATIVE_ADHAN_CHANNEL_ID : NATIVE_TASKS_CHANNEL_ID,
            sound: isPrayer ? 'adhan_net.mp3' : undefined,
            smallIcon: 'ic_stat_mizan',
            iconColor: '#0D7362',
            schedule: { at: new Date(Date.now() + 300), allowWhileIdle: true },
            extra: { view: extraData.view || 'today', taskId }
          }]
        });
        return true;
      } catch (_) {
        return false;
      }
    }

    if (!isNotificationSupported() || Notification.permission !== 'granted') {
      return false;
    }

    const tag = extraData.tag || (taskId ? `task-${taskId}` : `reminder-${Date.now()}`);
    const options = {
      body: safeBody,
      tag,
      renotify: true,
      vibrate: state.settings.vibrationEnabled ? [140, 80, 140] : undefined,
      data: { taskId, url: './index.html', ...extraData }
    };

    try {
      const reg = swRegistration || (navigator.serviceWorker && await navigator.serviceWorker.getRegistration());
      if (reg && typeof reg.showNotification === 'function') {
        if (taskId && !isPrivateTaskNotif) {
          options.actions = [
            { action: 'complete', title: '✓ Terminer' },
            { action: 'open', title: 'Ouvrir' }
          ];
        }
        await reg.showNotification(safeTitle, options);
        return true;
      }
    } catch (error) {
      console.warn('showNotification via Service Worker échoué, repli direct :', error);
    }

    try {
      const notif = new Notification(safeTitle, { body: safeBody, tag });
      notif.onclick = () => {
        window.focus();
        if (extraData.view === 'prayers') switchView('prayers');
        notif.close();
      };
      return true;
    } catch (_) {
      return false;
    }
  }

  /** Ferme la notification système et la bannière visuelle d'une tâche cochée ou supprimée. */
  function cancelReminderForTask(taskId) {
    activeReminderIds.delete(taskId);
    const existingBanner = dom.reminderStack.querySelector(`[data-reminder-id="${CSS.escape(taskId)}"]`);
    if (existingBanner) existingBanner.remove();

    if (navigator.serviceWorker) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg && typeof reg.getNotifications === 'function') {
          reg.getNotifications({ tag: `task-${taskId}` }).then((notifs) => {
            notifs.forEach((n) => n.close());
          }).catch(() => {});
        }
      }).catch(() => {});
    }
  }

  /** Affiche une alerte visuelle intégrée dans l'application (avec versets & bouton Stop pour l'Adhan). */
  function showInAppReminderBanner({ id, title, timeLabel, metaLabel, isTest = false, isPrayer = false }) {
    if (activeReminderIds.has(id)) return null;
    activeReminderIds.add(id);

    const card = document.createElement('article');
    card.className = `reminder-alert${isPrayer ? ' is-prayer' : ''}`;
    card.setAttribute('data-reminder-id', id);

    const top = document.createElement('div');
    top.className = 'reminder-alert-top';

    const bell = document.createElement('div');
    bell.className = 'reminder-bell';
    bell.innerHTML = isPrayer
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>';

    const textWrap = document.createElement('div');
    textWrap.className = 'reminder-alert-text';

    const kicker = document.createElement('div');
    kicker.className = 'reminder-alert-kicker';
    kicker.textContent = `${isPrayer ? 'Adhan · Heure de prière' : 'Rappel'} · ${timeLabel}${metaLabel ? ' · ' + metaLabel : ''}`;

    const heading = document.createElement('p');
    heading.className = 'reminder-alert-title';
    heading.textContent = title;

    textWrap.append(kicker, heading);

    // Affichage en direct des versets de l'Adhan + égaliseur + progression audio
    let verseArEl = null;
    let verseFrEl = null;
    let audioFillEl = null;
    let audioTimeEl = null;
    if (isPrayer) {
      const verseBox = document.createElement('div');
      verseBox.className = 'adhan-verse-box';

      const headRow = document.createElement('div');
      headRow.className = 'adhan-verse-head';

      const eq = document.createElement('span');
      eq.className = 'adhan-eq';
      eq.setAttribute('aria-hidden', 'true');
      eq.innerHTML = '<span></span><span></span><span></span><span></span>';

      verseArEl = document.createElement('span');
      verseArEl.className = 'adhan-verse-ar';
      verseArEl.textContent = 'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ';
      headRow.append(eq, verseArEl);

      verseFrEl = document.createElement('span');
      verseFrEl.className = 'adhan-verse-fr';
      verseFrEl.textContent = 'Allâhu Akbar, Allâhu Akbar';

      const progRow = document.createElement('div');
      progRow.className = 'adhan-audio-progress';
      const track = document.createElement('div');
      track.className = 'adhan-progress-track';
      audioFillEl = document.createElement('div');
      audioFillEl.className = 'adhan-progress-fill';
      track.appendChild(audioFillEl);

      audioTimeEl = document.createElement('span');
      audioTimeEl.className = 'adhan-time-text';
      audioTimeEl.textContent = '00:00 / 02:52';

      progRow.append(track, audioTimeEl);
      verseBox.append(headRow, verseFrEl, progRow);
      textWrap.appendChild(verseBox);
    }

    top.append(bell, textWrap);

    const actions = document.createElement('div');
    actions.className = 'reminder-alert-actions';

    if (!isTest && !isPrayer) {
      const btnDone = document.createElement('button');
      btnDone.type = 'button';
      btnDone.className = 'btn-reminder-done';
      btnDone.textContent = '✓ Terminer';
      btnDone.addEventListener('click', () => {
        toggleTaskCompletion(id, true);
        activeReminderIds.delete(id);
        card.remove();
      });
      actions.appendChild(btnDone);
    }

    if (isPrayer) {
      const btnStop = document.createElement('button');
      btnStop.type = 'button';
      btnStop.className = 'btn-reminder-done';
      btnStop.textContent = '⏹ Arrêter l\'Adhan';
      btnStop.addEventListener('click', () => {
        stopAdhan();
        activeReminderIds.delete(id);
        card.remove();
      });
      actions.appendChild(btnStop);
    }

    const btnOk = document.createElement('button');
    btnOk.type = 'button';
    btnOk.className = 'btn-reminder-ok';
    btnOk.textContent = isPrayer ? 'Fermer' : 'OK';
    btnOk.addEventListener('click', () => {
      if (isPrayer) stopAdhan();
      activeReminderIds.delete(id);
      card.remove();
    });

    actions.appendChild(btnOk);
    card.append(top, actions);
    dom.reminderStack.prepend(card);

    return {
      setVerse(verse) {
        if (verseArEl && verse?.ar) verseArEl.textContent = verse.ar;
        if (verseFrEl && verse?.fr) verseFrEl.textContent = verse.fr;
      },
      setProgress(currentSec, durationSec) {
        if (!audioFillEl || !audioTimeEl || !durationSec) return;
        const pct = Math.max(0, Math.min(100, (currentSec / durationSec) * 100));
        audioFillEl.style.width = `${pct.toFixed(1)}%`;
        const fmt = (sec) => {
          const s = Math.max(0, Math.floor(sec));
          return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        };
        audioTimeEl.textContent = `${fmt(currentSec)} / ${fmt(durationSec)}`;
      },
      showPlayFallback(onPlay) {
        const btnPlay = document.createElement('button');
        btnPlay.type = 'button';
        btnPlay.className = 'btn-reminder-done';
        btnPlay.textContent = '▶ Lancer l\'Adhan';
        btnPlay.addEventListener('click', () => {
          btnPlay.remove();
          onPlay();
        });
        actions.prepend(btnPlay);
      }
    };
  }

  /** Calcule l'heure effective du jour pour un ancrage sur une prière (ex : +15 min après Fajr). */
  function computePrayerAnchorTime(anchor) {
    if (!anchor || !anchor.prayerKey) return '';
    ensurePrayerScheduleFresh();
    const entry = prayerCache.today?.times?.[anchor.prayerKey];
    if (!entry || !Number.isFinite(entry.minutes)) return '';
    const delta = anchor.relation === 'before' ? -(anchor.offsetMinutes || 0) : (anchor.offsetMinutes || 0);
    return formatMinutesToHHMM(entry.minutes + delta);
  }

  /** Retourne l'heure de rappel effective d'une tâche (fixe ou calculée selon la prière du jour). */
  function getEffectiveTaskTime(task) {
    if (!task) return '';
    if (task.prayerAnchor) return computePrayerAnchorTime(task.prayerAnchor);
    return task.time || '';
  }

  /** Formate un libellé clair pour une tâche liée à une prière (ex : +15m Fajr / -30m Maghrib). */
  function formatPrayerAnchorLabel(anchor, compact = false) {
    if (!anchor) return '';
    const pName = getPrayerDisplayName(anchor.prayerKey) || anchor.prayerKey;
    const shortName = pName.split(' · ')[0];
    const off = anchor.offsetMinutes || 0;
    if (off === 0) return compact ? shortName : `À l'heure de ${pName}`;
    if (compact) {
      return `${anchor.relation === 'before' ? '-' : '+'}${off}m ${shortName}`;
    }
    const unit = off === 60 ? '1 heure' : `${off} min`;
    return `${unit} ${anchor.relation === 'before' ? 'avant' : 'après'} ${pName}`;
  }

  /** Déclenche le rappel complet d'une tâche (notification locale + alerte visuelle + son + vibration). */
  function fireTaskReminder(task, isCatchup = false, effectiveTime = '') {
    const catLabel = CATEGORY_META[task.category]?.label || 'Tâche';
    const prioLabel = PRIORITY_META[task.priority]?.label || 'Moyenne';
    const displayTime = effectiveTime || getEffectiveTaskTime(task);
    const anchorNote = task.prayerAnchor ? ` (${formatPrayerAnchorLabel(task.prayerAnchor, true)})` : '';
    const timeLabel = isCatchup ? `${displayTime}${anchorNote} (rattrapage)` : `${displayTime}${anchorNote}`;
    const body = `${timeLabel} · ${catLabel} · Priorité ${prioLabel}`;

    showInAppReminderBanner({
      id: task.id,
      title: task.title,
      timeLabel,
      metaLabel: catLabel
    });

    showLocalSystemNotification(`Rappel — ${task.title}`, body, task.id);
    playGentleChime();
    triggerVibration([120, 70, 120]);
  }

  /** Vérifie toutes les tâches actives et les heures de prière pour déclencher les rappels locaux. */
  function checkDueReminders() {
    // Vérifie d'abord un éventuel passage à minuit
    if (handleDateRollover(true)) {
      renderAll();
    }

    const now = new Date();
    const todayKey = formatDateKey(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    let changed = false;

    for (const task of state.tasks) {
      // Une tâche prévue pour demain, terminée ou sans heure ne déclenche jamais de rappel aujourd'hui
      const effectiveTime = getEffectiveTaskTime(task);
      if (task.scheduledFor === 'tomorrow' || task.completed || !effectiveTime) continue;

      const dueMinutes = parseTimeToMinutes(effectiveTime);
      if (dueMinutes === null) continue;

      const reminderKey = `${todayKey}@${effectiveTime}`;
      if (task.lastRemindedKey === reminderKey) continue;

      const diffMinutes = nowMinutes - dueMinutes;
      const dueTimestamp = getTodayTimestampForTime(effectiveTime, now);

      // Déclenchement exact à la minute prévue, OU rattrapage si armée avant l'heure prévue
      const isExactMinute = diffMinutes === 0;
      const isValidCatchup = diffMinutes > 0
        && diffMinutes <= CATCHUP_WINDOW_MINUTES
        && task.armedAt < dueTimestamp;

      if (isExactMinute || isValidCatchup) {
        task.lastRemindedKey = reminderKey;
        changed = true;
        fireTaskReminder(task, isValidCatchup, effectiveTime);
      }
    }

    if (changed) {
      saveState();
    }

    // Vérification automatique des heures de prière (recalculées chaque jour)
    checkDuePrayerReminders(now);
  }

  function testLocalReminder() {
    ensureAudioContext();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const testId = `test_${Date.now()}`;

    showInAppReminderBanner({
      id: testId,
      title: 'Ceci est un rappel test de Mizan',
      timeLabel: `${hh}:${mm}`,
      metaLabel: 'Test local',
      isTest: true
    });

    showLocalSystemNotification(
      'Test de rappel — Mizan',
      'Vos rappels locaux fonctionnent parfaitement hors ligne !'
    );
    playGentleChime();
    triggerVibration([100, 60, 100]);
  }

  function updateNotificationUI() {
    const permission = getNotificationPermission();

    // Panneau Paramètres
    const hasNativeAdhanEngine = Boolean(getNativeAdhanAlarmPlugin());
    if (isNativeCapacitor() && hasNativeAdhanEngine) {
      const exactOk = nativeNotifState.exactAlarm === 'granted';
      if (!exactOk) {
        dom.notifStatusText.textContent = 'Autorisez « Alarmes exactes » pour que le Fajr sonne à la seconde près';
        dom.btnEnableNotif.textContent = 'Alarmes exactes';
        dom.btnEnableNotif.disabled = false;
        dom.btnEnableNotif.className = 'btn-small btn-primary';
      } else if (permission === 'granted') {
        dom.notifStatusText.textContent = 'Activées';
        dom.btnEnableNotif.textContent = 'Activées';
        dom.btnEnableNotif.disabled = true;
        dom.btnEnableNotif.className = 'btn-small btn-secondary';
      } else if (permission === 'denied') {
        dom.notifStatusText.textContent = 'Notifications bloquées — activez-les dans Paramètres Android → Applications → Mizan';
        dom.btnEnableNotif.textContent = 'Bloquées';
        dom.btnEnableNotif.disabled = true;
        dom.btnEnableNotif.className = 'btn-small btn-secondary';
      } else {
        dom.notifStatusText.textContent = 'Désactivées — touchez pour autoriser les notifications';
        dom.btnEnableNotif.textContent = 'Activer';
        dom.btnEnableNotif.disabled = false;
        dom.btnEnableNotif.className = 'btn-small btn-primary';
      }
      dom.btnEnableNotif.hidden = false;
    } else if (isNativeCapacitor() && permission === 'granted') {
      const exactOk = nativeNotifState.exactAlarm === 'granted';
      dom.notifStatusText.textContent = exactOk
        ? `Adhan natif écran éteint actif (${nativeNotifState.scheduledCount} alarmes · 7 j)`
        : 'Notifications actives — autorisez les « Alarmes exactes » pour l\'Adhan à la minute près';
      if (exactOk) {
        dom.btnEnableNotif.textContent = 'Activées';
        dom.btnEnableNotif.disabled = true;
        dom.btnEnableNotif.className = 'btn-small btn-secondary';
      } else {
        dom.btnEnableNotif.textContent = 'Alarmes exactes';
        dom.btnEnableNotif.disabled = false;
        dom.btnEnableNotif.className = 'btn-small btn-primary';
      }
      dom.btnEnableNotif.hidden = false;
    } else if (permission === 'granted') {
      dom.notifStatusText.textContent = 'Activées (notifications locales prêtes)';
      dom.btnEnableNotif.textContent = 'Activées';
      dom.btnEnableNotif.disabled = true;
      dom.btnEnableNotif.className = 'btn-small btn-secondary';
    } else if (permission === 'denied') {
      dom.notifStatusText.textContent = isNativeCapacitor()
        ? 'Bloquées — activez-les dans Paramètres Android → Applications → Mizan'
        : 'Bloquées — réactivez-les dans les réglages du navigateur';
      dom.btnEnableNotif.textContent = 'Bloquées';
      dom.btnEnableNotif.disabled = true;
      dom.btnEnableNotif.className = 'btn-small btn-secondary';
    } else if (permission === 'unsupported') {
      dom.notifStatusText.textContent = 'Non supportées ici — alertes visuelles et sonores actives';
      dom.btnEnableNotif.hidden = true;
    } else {
      dom.notifStatusText.textContent = 'Désactivées — touchez pour autoriser les rappels';
      dom.btnEnableNotif.textContent = 'Activer';
      dom.btnEnableNotif.disabled = false;
      dom.btnEnableNotif.hidden = false;
      dom.btnEnableNotif.className = 'btn-small btn-primary';
    }
  }

  /* ==========================================================================
     8B. MOTEUR ASTRONOMIQUE & RAPPELS AUTOMATIQUES DES HEURES DE PRIÈRE (HORS LIGNE)
     ========================================================================== */

  function degToRad(deg) { return (deg * Math.PI) / 180; }
  function radToDeg(rad) { return (rad * 180) / Math.PI; }
  function normalizeAngle(a) { return ((a % 360) + 360) % 360; }
  function normalizeHour(h) { return ((h % 24) + 24) % 24; }

  /** Calcule le jour julien pour une date grégorienne (algorithme astronomique standard). */
  function computeJulianDate(year, month, day) {
    let y = year;
    let m = month;
    if (m <= 2) {
      y -= 1;
      m += 12;
    }
    const a = Math.floor(y / 100);
    const b = 2 - a + Math.floor(a / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
  }

  /** Calcule la déclinaison solaire et l'équation du temps pour un jour julien donné. */
  function computeSunPosition(jd) {
    const d = jd - 2451545.0;
    const g = normalizeAngle(357.529 + 0.98560028 * d);
    const q = normalizeAngle(280.459 + 0.98564736 * d);
    const l = normalizeAngle(q + 1.915 * Math.sin(degToRad(g)) + 0.020 * Math.sin(degToRad(2 * g)));
    const e = 23.439 - 0.00000036 * d;
    const ra = radToDeg(Math.atan2(Math.cos(degToRad(e)) * Math.sin(degToRad(l)), Math.cos(degToRad(l)))) / 15;
    let eqt = q / 15 - normalizeHour(ra);
    if (eqt > 12) eqt -= 24;
    if (eqt < -12) eqt += 24;
    const decl = radToDeg(Math.asin(Math.sin(degToRad(e)) * Math.sin(degToRad(l))));
    return { declination: decl, equation: eqt };
  }

  function computeSolarMidDay(jDate, timeFraction) {
    const { equation } = computeSunPosition(jDate + timeFraction);
    return normalizeHour(12 - equation);
  }

  function computeSunAngleTime(jDate, lat, angle, timeFraction, counterClockwise) {
    const { declination } = computeSunPosition(jDate + timeFraction);
    const noon = computeSolarMidDay(jDate, timeFraction);
    const cosH = (-Math.sin(degToRad(angle)) - Math.sin(degToRad(declination)) * Math.sin(degToRad(lat)))
      / (Math.cos(degToRad(declination)) * Math.cos(degToRad(lat)));
    if (cosH > 1 || cosH < -1) return null;
    const t = radToDeg(Math.acos(cosH)) / 15;
    return noon + (counterClockwise ? -t : t);
  }

  function computeAsrHour(jDate, lat, factor, timeFraction) {
    const { declination } = computeSunPosition(jDate + timeFraction);
    const angle = -radToDeg(Math.atan(1 / (factor + Math.tan(degToRad(Math.abs(lat - declination))))));
    return computeSunAngleTime(jDate, lat, angle, timeFraction, false);
  }

  /**
   * Calcule le décalage UTC en heures pour une date et un fuseau horaire donnés
   * (gère automatiquement les passages heure d'été / heure d'hiver hors ligne).
   */
  function getTimezoneOffsetHours(year, month, day, timeZone) {
    if (!timeZone) {
      return -(new Date(year, month - 1, day, 12, 0).getTimezoneOffset()) / 60;
    }
    try {
      const utcDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).formatToParts(utcDate);
      const map = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = Number(p.value);
      }
      const asUtc = Date.UTC(map.year, map.month - 1, map.day, map.hour === 24 ? 0 : map.hour, map.minute, map.second);
      return (asUtc - utcDate.getTime()) / 3600000;
    } catch (_) {
      return -(new Date(year, month - 1, day, 12, 0).getTimezoneOffset()) / 60;
    }
  }

  function formatMinutesToHHMM(totalMinutes) {
    const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const mm = String(wrapped % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  /** Calcule les 5 heures de prière + le lever du soleil pour une date donnée (100 % local). */
  function computePrayerTimesForDate(date, config) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const lat = config.lat;
    const lng = config.lng;
    const method = PRAYER_METHODS[config.method] || PRAYER_METHODS.MWL;
    const asrFactor = config.asrFactor === 2 ? 2 : 1;
    const offsetMinutes = config.offsetMinutes || 0;
    const tzHours = getTimezoneOffsetHours(year, month, day, config.timeZone);
    const jDate = computeJulianDate(year, month, day) - lng / (15 * 24);

    let fractions = {
      fajr: 5 / 24,
      sunrise: 6 / 24,
      dhuhr: 12 / 24,
      asr: 13 / 24,
      maghrib: 18 / 24,
      isha: 18 / 24
    };

    let resultHours = null;
    for (let iter = 0; iter < 2; iter++) {
      const fajr = computeSunAngleTime(jDate, lat, method.fajr, fractions.fajr, true);
      const sunrise = computeSunAngleTime(jDate, lat, 0.833, fractions.sunrise, true);
      const dhuhr = computeSolarMidDay(jDate, fractions.dhuhr);
      const asr = computeAsrHour(jDate, lat, asrFactor, fractions.asr);
      const maghrib = computeSunAngleTime(jDate, lat, 0.833, fractions.maghrib, false);
      const isha = method.ishaMin != null
        ? (maghrib !== null ? maghrib + method.ishaMin / 60 : null)
        : computeSunAngleTime(jDate, lat, method.isha, fractions.isha, false);

      fractions = {
        fajr: (fajr ?? 5) / 24,
        sunrise: (sunrise ?? 6) / 24,
        dhuhr: dhuhr / 24,
        asr: (asr ?? 15) / 24,
        maghrib: (maghrib ?? 18) / 24,
        isha: (isha ?? 19.5) / 24
      };

      if (iter === 1) {
        let f = fajr;
        const s = sunrise;
        const d = dhuhr;
        const a = asr;
        const m = maghrib;
        let is = isha;

        // Secours hautes latitudes (été au nord de l'Europe) : règle proportionnelle à la nuit
        const nightHours = (s !== null && m !== null) ? normalizeHour(s - m) : 8;
        if (f === null && s !== null) f = s - (method.fajr / 60) * nightHours;
        if (is === null && m !== null) is = m + ((method.isha || 15) / 60) * nightHours;

        resultHours = { fajr: f, sunrise: s, dhuhr: d, asr: a, maghrib: m, isha: is };
      }
    }

    const shiftHours = tzHours - lng / 15;
    const schedule = {};
    for (const [key, rawHour] of Object.entries(resultHours)) {
      const adjustedHour = rawHour + shiftHours;
      const rawMinutes = Math.round(adjustedHour * 60) + (key === 'sunrise' ? 0 : offsetMinutes);
      schedule[key] = {
        rawMinutes,
        minutes: ((rawMinutes % 1440) + 1440) % 1440,
        time: formatMinutesToHHMM(rawMinutes)
      };
    }

    return { dateKey: formatDateKey(date), tzHours, times: schedule };
  }

  /** Retourne la date hégirienne en français via Intl (100 % intégré au navigateur). */
  function formatHijriDate(date = new Date()) {
    try {
      const formatted = new Intl.DateTimeFormat('fr-FR-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(date);
      return formatted.replace(/\s*AH$/i, ' H');
    } catch (_) {
      return '';
    }
  }

  /**
   * Garantit que les horaires d'aujourd'hui et de demain sont toujours à jour.
   * Recalcule automatiquement dès que la date, le fuseau (été/hiver) ou les réglages changent.
   */
  function ensurePrayerScheduleFresh(force = false) {
    const now = new Date();
    const todayKey = formatDateKey(now);
    const p = state.prayers;
    const tzNow = getTimezoneOffsetHours(now.getFullYear(), now.getMonth() + 1, now.getDate(), p.timeZone);
    const signature = `${todayKey}|${tzNow}|${p.lat.toFixed(4)}|${p.lng.toFixed(4)}|${p.method}|${p.asrFactor}|${p.offsetMinutes}`;

    if (!force && prayerCache.signature === signature && prayerCache.today && prayerCache.tomorrow) {
      return false;
    }

    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12, 0, 0);
    prayerCache.today = computePrayerTimesForDate(now, p);
    prayerCache.tomorrow = computePrayerTimesForDate(tomorrow, p);
    prayerCache.dateKey = todayKey;
    prayerCache.signature = signature;
    return true;
  }

  /** Identifie la prochaine prière obligatoire et le temps restant exact en secondes. */
  function getNextPrayerInfo(now = new Date()) {
    ensurePrayerScheduleFresh();
    const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const obligatory = PRAYER_ITEMS.filter((item) => item.obligatory);

    for (const item of obligatory) {
      const entry = prayerCache.today.times[item.key];
      const targetSeconds = entry.rawMinutes * 60;
      if (targetSeconds > nowSeconds) {
        return {
          key: item.key,
          name: getPrayerDisplayName(item),
          time: entry.time,
          isTomorrow: false,
          remainingSeconds: targetSeconds - nowSeconds
        };
      }
    }

    // Toutes les prières du jour sont passées -> prochaine = Fajr de demain
    const tomorrowFajr = prayerCache.tomorrow.times.fajr;
    const remainingSeconds = (24 * 3600 - nowSeconds) + tomorrowFajr.minutes * 60;
    return {
      key: 'fajr',
      name: `${getPrayerDisplayName('fajr')} (demain)`,
      time: tomorrowFajr.time,
      isTomorrow: true,
      remainingSeconds
    };
  }

  function formatCountdownHMS(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `Dans ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
  }

  function formatCountdownCompact(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `Dans ${h}h ${String(m).padStart(2, '0')}min`;
    if (m > 0) return `Dans ${m} min`;
    return 'Dans moins d\'1 min';
  }

  /** Déclenche un rappel local de prière (notification + bannière Adhan + audio Adhan + vibration). */
  function firePrayerReminder(prayerItem, timeStr, leadMinutes) {
    const bannerId = `prayer_${prayerItem.key}_${formatDateKey()}`;
    const title = leadMinutes > 0
      ? `${prayerItem.name} dans ${leadMinutes} min (${timeStr})`
      : `C'est l'heure de ${prayerItem.name}`;
    const body = leadMinutes > 0
      ? `Préparez-vous pour ${prayerItem.name} à ${timeStr} (${state.prayers.label}).`
      : `Adhan de ${prayerItem.name} · ${timeStr} · ${state.prayers.label}`;

    const bannerHandle = showInAppReminderBanner({
      id: bannerId,
      title,
      timeLabel: timeStr,
      metaLabel: state.prayers.label,
      isPrayer: true
    });

    showLocalSystemNotification(
      `Adhan — ${prayerItem.name} (${timeStr})`,
      body,
      null,
      { view: 'prayers', tag: `prayer-${prayerItem.key}` }
    );

    playAdhan(prayerItem.key, {
      onVerseChange: (verse) => bannerHandle && bannerHandle.setVerse(verse),
      onProgress: (cur, dur) => bannerHandle && bannerHandle.setProgress(cur, dur),
      onAutoplayBlocked: () => {
        if (bannerHandle) {
          bannerHandle.showPlayFallback(() => {
            playAdhan(prayerItem.key, {
              onVerseChange: (verse) => bannerHandle.setVerse(verse),
              onProgress: (cur, dur) => bannerHandle.setProgress(cur, dur)
            });
          });
        }
      }
    });
    triggerVibration([140, 90, 140, 90, 180]);
  }

  /** Vérifie automatiquement si une prière (ou son rappel anticipé) arrive maintenant. */
  function checkDuePrayerReminders(now = new Date()) {
    const refreshed = ensurePrayerScheduleFresh();
    if (refreshed) {
      renderPrayerSummaryAndView();
    }

    const p = state.prayers;
    if (!p.remindersEnabled) return;

    // En mode application Android native (Capacitor), le moteur natif Réveil Adhan (AlarmClock)
    // déclenche déjà l'Adhan nativement : on évite tout double déclenchement Web Audio.
    if (isNativeCapacitor() && (getNativeAdhanAlarmPlugin() || nativeNotifState.permission === 'granted')) return;

    const todayKey = formatDateKey(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const lead = p.leadMinutes || 0;
    let changed = false;

    for (const item of PRAYER_ITEMS) {
      if (!item.obligatory) continue;
      if (!p.enabledPrayers[item.key]) continue;

      const entry = prayerCache.today.times[item.key];
      const triggerMinutes = entry.minutes - lead;
      const reminderKey = `${todayKey}@${entry.time}@${lead}`;

      if (p.remindedKeys[item.key] === reminderKey) continue;

      // Déclenche à la minute exacte (ou jusqu'à 2 min de rattrapage si réveil de l'écran)
      const diff = nowMinutes - triggerMinutes;
      if (diff >= 0 && diff <= 2) {
        p.remindedKeys[item.key] = reminderKey;
        changed = true;
        firePrayerReminder(item, entry.time, lead);
      }
    }

    if (changed) {
      saveState();
    }
  }

  function testPrayerReminder() {
    ensureAudioContext();
    ensurePrayerScheduleFresh();
    const next = getNextPrayerInfo();
    const cleanName = next.name.replace(' (demain)', '');
    const bannerId = `prayer_test_${Date.now()}`;

    const bannerHandle = showInAppReminderBanner({
      id: bannerId,
      title: `Adhan — ${cleanName}`,
      timeLabel: next.time,
      metaLabel: state.prayers.label,
      isTest: true,
      isPrayer: true
    });

    if (!isNativeCapacitor()) {
      showLocalSystemNotification(
        `Adhan — ${cleanName} (${next.time})`,
        `Rappels automatiques avec Adhan actifs pour ${state.prayers.label}.`,
        null,
        { view: 'prayers', tag: 'prayer-test' }
      );
    }

    playAdhan(next.key, {
      onVerseChange: (verse) => bannerHandle && bannerHandle.setVerse(verse),
      onProgress: (cur, dur) => bannerHandle && bannerHandle.setProgress(cur, dur)
    });
    if (!state.settings.soundEnabled) {
      showToast('Le son des rappels est désactivé dans Réglages.');
    }
    triggerVibration([120, 80, 140]);
  }

  /** Distance approximative en km (formule de Haversine) pour identifier la ville la plus proche hors ligne. */
  function distanceKm(lat1, lng1, lat2, lng2) {
    const r = 6371;
    const dLat = degToRad(lat2 - lat1);
    const dLng = degToRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(degToRad(lat1)) * Math.cos(degToRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /** Utilise le GPS intégré du téléphone (fonctionne sans internet) pour actualiser les horaires. */
  function requestPrayerGpsLocation(silent = false) {
    if (!('geolocation' in navigator)) {
      if (!silent) showToast('Géolocalisation GPS non disponible sur cet appareil.');
      return;
    }

    if (!silent) {
      dom.btnPrayerGps.disabled = true;
      dom.btnPrayerGps.querySelector('span').textContent = 'Recherche GPS en cours...';
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;

        if (silent) {
          // En mode voyage automatique, on n'actualise que si l'utilisateur s'est déplacé de > 15 km
          const moved = distanceKm(state.prayers.lat, state.prayers.lng, lat, lng);
          if (moved < 15) return;
        }

        // Recherche de la ville connue la plus proche dans notre base hors ligne
        let nearest = null;
        let minDist = Infinity;
        for (const city of PRAYER_CITIES) {
          const d = distanceKm(lat, lng, city.lat, city.lng);
          if (d < minDist) {
            minDist = d;
            nearest = city;
          }
        }

        const label = nearest && minDist <= 35
          ? `${nearest.name.split(',')[0]} (GPS)`
          : `Ma position (${lat.toFixed(2)}°, ${lng.toFixed(2)}°)`;

        state.prayers.mode = 'gps';
        state.prayers.lat = lat;
        state.prayers.lng = lng;
        state.prayers.label = label;
        state.prayers.timeZone = null; // Utilise automatiquement le fuseau du téléphone
        state.prayers.remindedKeys = {};
        prayerCache.signature = '';

        saveState();
        renderPrayerSummaryAndView();
        renderTaskList(false);

        if (!silent) {
          dom.btnPrayerGps.disabled = false;
          dom.btnPrayerGps.querySelector('span').textContent = 'Utiliser ma position GPS (hors ligne)';
          showToast(`Position GPS enregistrée : ${label}`);
          triggerVibration(25);
        } else {
          showToast(`Horaires de prière actualisés pour : ${label}`);
        }
      },
      () => {
        if (!silent) {
          dom.btnPrayerGps.disabled = false;
          dom.btnPrayerGps.querySelector('span').textContent = 'Utiliser ma position GPS (hors ligne)';
          showToast('Position GPS refusée ou indisponible. Choisissez votre ville dans la liste.');
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  }

  function getPrayerDisplayName(itemOrKey) {
    const item = typeof itemOrKey === 'string'
      ? PRAYER_ITEMS.find((p) => p.key === itemOrKey)
      : itemOrKey;
    if (!item) return '';
    if (state?.prayers?.useLocalNames && item.localName) {
      return `${item.name} · ${item.localName}`;
    }
    return item.name;
  }

  function getTodayCompletedPrayers() {
    const key = formatDateKey();
    return state?.prayers?.completedByDate?.[key] || [];
  }

  function computePrayerStreak() {
    const map = state?.prayers?.completedByDate || {};
    const todayKey = formatDateKey();
    const yesterdayKey = shiftDateKey(todayKey, -1);
    let cursor = (map[todayKey]?.length >= 5)
      ? todayKey
      : ((map[yesterdayKey]?.length >= 5) ? yesterdayKey : null);
    let streak = 0;
    while (cursor && map[cursor] && map[cursor].length >= 5) {
      streak += 1;
      cursor = shiftDateKey(cursor, -1);
    }
    return streak;
  }

  function togglePrayerDone(prayerKey, fxOrigin = null) {
    const todayKey = formatDateKey();
    const set = new Set(state.prayers.completedByDate[todayKey] || []);
    const willBeDone = !set.has(prayerKey);
    if (willBeDone) set.add(prayerKey);
    else set.delete(prayerKey);

    if (set.size > 0) state.prayers.completedByDate[todayKey] = Array.from(set);
    else delete state.prayers.completedByDate[todayKey];

    saveState();
    renderPrayerSummaryAndView();
    renderSettingsAndStats();

    const pName = getPrayerDisplayName(prayerKey);
    if (willBeDone) {
      playCompletionSparkle();
      if (set.size === 5) {
        triggerVibration([25, 45, 35]);
        const rect = dom.prayerHero.getBoundingClientRect();
        launchParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, true);
        showToast('Ma sha Allah ! Vos 5 prières du jour sont accomplies !');
        if (state.settings.voiceCheersEnabled) {
          playCoachClip('prayers-done');
        }
      } else {
        triggerVibration(20);
        if (fxOrigin) launchParticles(fxOrigin.x, fxOrigin.y, false);
        showToast(`${pName} marquée comme accomplie (${set.size}/5).`);
      }
    } else {
      triggerVibration(12);
    }
  }

  /* ---------- Boussole Qibla 100 % hors ligne (trigonométrie sphérique) ---------- */
  const KAABA_LAT = 21.422487;
  const KAABA_LNG = 39.826206;
  const qiblaCompassState = {
    active: false,
    wasAligned: false,
    handler: null
  };

  function computeQiblaBearing(lat, lng) {
    const phi1 = degToRad(lat);
    const phi2 = degToRad(KAABA_LAT);
    const dLng = degToRad(KAABA_LNG - lng);
    const y = Math.sin(dLng) * Math.cos(phi2);
    const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLng);
    return (radToDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function formatCompassCardinal(deg) {
    const dirs = [
      { short: 'N', full: 'Nord' },
      { short: 'NNE', full: 'Nord-Nord-Est' },
      { short: 'NE', full: 'Nord-Est' },
      { short: 'ENE', full: 'Est-Nord-Est' },
      { short: 'E', full: 'Est' },
      { short: 'ESE', full: 'Est-Sud-Est' },
      { short: 'SE', full: 'Sud-Est' },
      { short: 'SSE', full: 'Sud-Sud-Est' },
      { short: 'S', full: 'Sud' },
      { short: 'SSO', full: 'Sud-Sud-Ouest' },
      { short: 'SO', full: 'Sud-Ouest' },
      { short: 'OSO', full: 'Ouest-Sud-Ouest' },
      { short: 'O', full: 'Ouest' },
      { short: 'ONO', full: 'Ouest-Nord-Ouest' },
      { short: 'NO', full: 'Nord-Ouest' },
      { short: 'NNO', full: 'Nord-Nord-Ouest' }
    ];
    return dirs[Math.round(deg / 22.5) % 16];
  }

  function renderQiblaCard() {
    if (!dom.qiblaNeedleGroup) return;
    const p = state.prayers;
    const bearing = computeQiblaBearing(p.lat, p.lng);
    const rounded = Math.round(bearing);
    const cardinal = formatCompassCardinal(bearing);
    const dist = Math.round(distanceKm(p.lat, p.lng, KAABA_LAT, KAABA_LNG));

    dom.qiblaAngleBadge.textContent = `${rounded}° ${cardinal.short}`;
    dom.qiblaAngleText.textContent = `${rounded}° (${cardinal.full})`;
    dom.qiblaMetaText.textContent = `${dist.toLocaleString('fr-FR')} km jusqu'à la Kaaba (La Mecque)`;
    dom.qiblaNeedleGroup.setAttribute('transform', `rotate(${bearing.toFixed(1)} 90 90)`);
  }

  function stopLiveQiblaCompass() {
    if (!qiblaCompassState.active) return;
    window.removeEventListener('deviceorientationabsolute', qiblaCompassState.handler, true);
    window.removeEventListener('deviceorientation', qiblaCompassState.handler, true);
    qiblaCompassState.active = false;
    qiblaCompassState.wasAligned = false;
    qiblaCompassState.handler = null;
    if (dom.qiblaDialGroup) dom.qiblaDialGroup.setAttribute('transform', 'rotate(0 90 90)');
    if (dom.qiblaCompassWrap) dom.qiblaCompassWrap.classList.remove('is-aligned');
    if (dom.qiblaStatusText) {
      dom.qiblaStatusText.classList.remove('is-aligned');
      dom.qiblaStatusText.textContent = 'Orientez le haut du téléphone vers le nord ou activez la boussole en direct.';
    }
    if (dom.btnQiblaCompass) dom.btnQiblaCompass.textContent = 'Activer la boussole en direct';
  }

  async function toggleLiveQiblaCompass() {
    if (qiblaCompassState.active) {
      stopLiveQiblaCompass();
      return;
    }

    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      showToast('Capteur boussole non disponible sur cet appareil : utilisez l\'angle affiché.');
      return;
    }

    // Sur iOS 13+, demande explicite de permission requise sur geste utilisateur
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm !== 'granted') {
          showToast('Accès à la boussole refusé.');
          return;
        }
      } catch (_) {
        showToast('Impossible d\'activer la boussole sur ce navigateur.');
        return;
      }
    }

    let gotReading = false;
    const bearing = computeQiblaBearing(state.prayers.lat, state.prayers.lng);

    qiblaCompassState.handler = (event) => {
      let heading = null;
      if (typeof event.webkitCompassHeading === 'number' && !Number.isNaN(event.webkitCompassHeading)) {
        heading = event.webkitCompassHeading;
      } else if (typeof event.alpha === 'number' && !Number.isNaN(event.alpha)) {
        heading = (360 - event.alpha) % 360;
      }
      if (heading === null) return;
      gotReading = true;

      const dialRotation = -heading;
      dom.qiblaDialGroup.setAttribute('transform', `rotate(${dialRotation.toFixed(1)} 90 90)`);

      const diff = Math.abs((((bearing - heading) + 540) % 360) - 180);
      const aligned = diff <= 8;
      dom.qiblaCompassWrap.classList.toggle('is-aligned', aligned);
      dom.qiblaStatusText.classList.toggle('is-aligned', aligned);

      if (aligned) {
        dom.qiblaStatusText.textContent = '✓ Parfait ! Vous êtes orienté vers la Qibla.';
        if (!qiblaCompassState.wasAligned) {
          qiblaCompassState.wasAligned = true;
          triggerVibration(35);
        }
      } else {
        qiblaCompassState.wasAligned = false;
        const turn = (((bearing - heading) + 540) % 360) - 180;
        dom.qiblaStatusText.textContent = turn > 0
          ? `Tournez de ${Math.round(diff)}° vers la droite →`
          : `← Tournez de ${Math.round(diff)}° vers la gauche`;
      }
    };

    qiblaCompassState.active = true;
    window.addEventListener('deviceorientationabsolute', qiblaCompassState.handler, true);
    window.addEventListener('deviceorientation', qiblaCompassState.handler, true);
    dom.btnQiblaCompass.textContent = 'Arrêter la boussole';
    dom.qiblaStatusText.textContent = 'Tenez le téléphone à plat et tournez lentement...';

    setTimeout(() => {
      if (qiblaCompassState.active && !gotReading) {
        dom.qiblaStatusText.textContent = 'Aucun capteur magnétique détecté (normal sur PC) — suivez l\'angle indiqué.';
      }
    }, 2500);
  }

  let prayerCitiesPopulated = false;
  let lastAppliedSky = null;
  let lastSolarArcQuarterMin = -1;
  let lastTodayPrayerStripKey = '';

  function populatePrayerCitySelect() {
    if (prayerCitiesPopulated || !dom.selectPrayerCity) return;
    prayerCitiesPopulated = true;
    const frag = document.createDocumentFragment();
    for (const city of PRAYER_CITIES) {
      const opt = document.createElement('option');
      opt.value = city.id;
      opt.textContent = city.name;
      frag.appendChild(opt);
    }
    dom.selectPrayerCity.innerHTML = '';
    dom.selectPrayerCity.appendChild(frag);
  }

  /**
   * Adapte dynamiquement le ciel (aube, matin, zénith, après-midi, crépuscule, nuit étoilée)
   * et déplace l'astre solaire/lunaire sur l'arc d'horizon (uniquement quand visible / nécessaire).
   */
  function updateSkyAndSolarArc(now = new Date(), force = false) {
    ensurePrayerScheduleFresh();
    const times = prayerCache.today.times;
    const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;

    const fajr = times.fajr.rawMinutes;
    const sunrise = times.sunrise.rawMinutes;
    const dhuhr = times.dhuhr.rawMinutes;
    const asr = times.asr.rawMinutes;
    const maghrib = times.maghrib.rawMinutes;
    const isha = times.isha.rawMinutes;

    let sky = 'isha';
    let phaseLabel = 'Nuit · Prochaine prière';

    if (nowMin >= fajr && nowMin < sunrise) {
      sky = 'fajr';
      phaseLabel = 'Aube · Prochaine prière';
    } else if (nowMin >= sunrise && nowMin < dhuhr) {
      sky = 'morning';
      phaseLabel = 'Matinée · Prochaine prière';
    } else if (nowMin >= dhuhr && nowMin < asr) {
      sky = 'dhuhr';
      phaseLabel = 'Zénith · Prochaine prière';
    } else if (nowMin >= asr && nowMin < maghrib) {
      sky = 'asr';
      phaseLabel = 'Après-midi · Prochaine prière';
    } else if (nowMin >= maghrib && nowMin < isha) {
      sky = 'maghrib';
      phaseLabel = 'Crépuscule · Prochaine prière';
    }

    // Ne modifie l'attribut racine que lorsque la phase du ciel change réellement
    if (sky !== lastAppliedSky) {
      lastAppliedSky = sky;
      document.documentElement.setAttribute('data-sky', sky);
      if (dom.prayerHero) dom.prayerHero.setAttribute('data-sky', sky);
      if (dom.prayerPhaseLabel) dom.prayerPhaseLabel.textContent = phaseLabel;
    }

    // Si l'onglet Prières n'est pas affiché, inutile de recalculer le SVG solaire chaque seconde
    if (!force && currentView !== 'prayers') return;

    const quarterMin = Math.floor((now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 15);
    if (!force && quarterMin === lastSolarArcQuarterMin) return;
    lastSolarArcQuarterMin = quarterMin;

    if (dom.prayerHero && dom.prayerHero.getAttribute('data-sky') !== sky) {
      dom.prayerHero.setAttribute('data-sky', sky);
    }
    if (dom.prayerPhaseLabel && dom.prayerPhaseLabel.textContent !== phaseLabel) {
      dom.prayerPhaseLabel.textContent = phaseLabel;
    }

    // Position réelle sur l'arc quadratique (P0=(24,62), P1=(160,-26), P2=(296,62))
    const isDaytime = nowMin >= sunrise && nowMin <= maghrib;
    let progress = 0;

    if (isDaytime) {
      progress = Math.max(0, Math.min(1, (nowMin - sunrise) / Math.max(1, maghrib - sunrise)));
      dom.solarStartLabel.textContent = `Lever ${times.sunrise.time}`;
      dom.solarMidLabel.textContent = `Dhuhr ${times.dhuhr.time}`;
      dom.solarEndLabel.textContent = `Maghrib ${times.maghrib.time}`;
    } else {
      const tomorrowSunrise = prayerCache.tomorrow.times.sunrise.minutes;
      const nightTotal = (1440 - maghrib) + tomorrowSunrise;
      const elapsed = nowMin >= maghrib ? (nowMin - maghrib) : ((1440 - maghrib) + nowMin);
      progress = Math.max(0, Math.min(1, elapsed / Math.max(1, nightTotal)));
      dom.solarStartLabel.textContent = `Maghrib ${times.maghrib.time}`;
      dom.solarMidLabel.textContent = `Isha ${times.isha.time}`;
      dom.solarEndLabel.textContent = `Fajr ${prayerCache.tomorrow.times.fajr.time}`;
    }

    const t = progress;
    const inv = 1 - t;
    const orbX = inv * inv * 24 + 2 * inv * t * 160 + t * t * 296;
    const orbY = inv * inv * 62 + 2 * inv * t * (-26) + t * t * 62;

    if (dom.solarOrb) {
      dom.solarOrb.setAttribute('transform', `translate(${orbX.toFixed(1)}, ${orbY.toFixed(1)})`);
      const innerOrb = dom.solarOrb.querySelectorAll('circle')[1];
      if (innerOrb) {
        innerOrb.setAttribute('fill', isDaytime ? '#FEF08A' : '#E0F2FE');
      }
    }

    if (dom.solarArcProgress && typeof dom.solarArcProgress.getTotalLength === 'function') {
      if (!cachedSolarArcLength || cachedSolarArcLength < 50) {
        const measured = dom.solarArcProgress.getTotalLength();
        if (measured > 50) {
          cachedSolarArcLength = measured;
        }
      }
      const arcLen = cachedSolarArcLength || 296;
      dom.solarArcProgress.style.strokeDasharray = `${arcLen}`;
      dom.solarArcProgress.style.strokeDashoffset = `${arcLen * (1 - t)}`;
    }
  }

  /** Met à jour le bandeau rapide sur Aujourd'hui + le compte à rebours temps réel (1 fois/sec). */
  function updatePrayerCountdownTick(force = false) {
    const now = new Date();
    const dateChanged = prayerCache.dateKey && prayerCache.dateKey !== formatDateKey(now);
    if (dateChanged) {
      ensurePrayerScheduleFresh(true);
      if (currentView === 'prayers') {
        renderPrayerSummaryAndView();
      } else {
        lastTodayPrayerStripKey = '';
      }
      return;
    }

    const next = getNextPrayerInfo(now);
    const nextSignature = `${next.key}|${next.isTomorrow}`;

    // Dès qu'on vient de franchir une prière, on rafraîchit si on est sur Prières
    if (prayerCache.lastNextKey && prayerCache.lastNextKey !== nextSignature) {
      prayerCache.lastNextKey = nextSignature;
      lastTodayPrayerStripKey = '';
      if (currentView === 'prayers') {
        renderPrayerSummaryAndView();
        return;
      }
    }
    prayerCache.lastNextKey = nextSignature;

    const compactText = `${formatCountdownCompact(next.remainingSeconds)} · ${state.prayers.label.split(',')[0]}`;
    const stripKey = `${next.name}|${next.time}|${compactText}`;
    if (force || stripKey !== lastTodayPrayerStripKey) {
      lastTodayPrayerStripKey = stripKey;
      dom.todayPrayerName.textContent = `Prochaine prière : ${next.name}`;
      dom.todayPrayerTime.textContent = next.time;
      dom.todayPrayerCountdown.textContent = compactText;
    }

    if (force || currentView === 'prayers') {
      dom.prayerNextName.textContent = next.name;
      dom.prayerNextTime.textContent = next.time;
      dom.prayerCountdown.textContent = formatCountdownHMS(next.remainingSeconds);
    }
    updateSkyAndSolarArc(now, force);
  }

  /** Rendu complet de l'espace Prières et du bandeau Aujourd'hui. */
  function renderPrayerSummaryAndView() {
    populatePrayerCitySelect();
    ensurePrayerScheduleFresh();
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const p = state.prayers;
    const next = getNextPrayerInfo(now);
    prayerCache.lastNextKey = `${next.key}|${next.isTomorrow}`;

    // En-tête héroïque
    dom.prayerLocationLabel.textContent = p.label;
    dom.prayerHijriDate.textContent = formatHijriDate(now);

    // Bandeau rapide & compte à rebours
    updatePrayerCountdownTick(true);

    // Liste des 6 créneaux (5 prières avec suivi ✓ + Lever du soleil)
    const doneToday = new Set(getTodayCompletedPrayers());
    if (dom.prayerProgressPill) {
      dom.prayerProgressPill.textContent = `${doneToday.size} / 5 prières`;
    }

    dom.prayerList.innerHTML = '';
    const fragment = document.createDocumentFragment();

    PRAYER_ITEMS.forEach((item, idx) => {
      const entry = prayerCache.today.times[item.key];
      const isPrayed = item.obligatory && doneToday.has(item.key);
      const isNext = item.obligatory && !next.isTomorrow && next.key === item.key;
      const isPassed = item.obligatory
        ? (!isNext && (next.isTomorrow || entry.rawMinutes <= nowMinutes))
        : entry.rawMinutes <= nowMinutes;

      const row = document.createElement('div');
      row.className = `prayer-row${!item.obligatory ? ' is-info' : ''}${isNext ? ' is-next' : ''}${isPassed && !isPrayed ? ' is-passed' : ''}${isPrayed ? ' is-prayed' : ''}`;
      row.style.setProperty('--i', String(idx));
      row.setAttribute('role', 'listitem');

      if (item.obligatory) {
        const checkBtn = document.createElement('button');
        checkBtn.type = 'button';
        checkBtn.className = `prayer-check-btn${isPrayed ? ' is-prayed' : ''}`;
        checkBtn.setAttribute('aria-label', isPrayed ? `Décocher ${getPrayerDisplayName(item)}` : `Marquer ${getPrayerDisplayName(item)} comme priée`);
        checkBtn.setAttribute('aria-pressed', String(isPrayed));
        checkBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';
        checkBtn.addEventListener('click', () => {
          const rect = checkBtn.getBoundingClientRect();
          togglePrayerDone(item.key, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
        });
        row.appendChild(checkBtn);
      } else {
        const iconWrap = document.createElement('span');
        iconWrap.className = 'prayer-row-icon';
        iconWrap.innerHTML = item.icon;
        row.appendChild(iconWrap);
      }

      const info = document.createElement('div');
      info.className = 'prayer-row-info';

      const nameEl = document.createElement('span');
      nameEl.className = 'prayer-row-name';
      nameEl.textContent = getPrayerDisplayName(item);

      const statusEl = document.createElement('span');
      statusEl.className = 'prayer-row-status';
      if (!item.obligatory) {
        statusEl.textContent = '';
      } else if (isPrayed) {
        statusEl.textContent = '✓ Accomplie';
      } else if (isNext) {
        statusEl.textContent = p.leadMinutes > 0 && p.remindersEnabled && p.enabledPrayers[item.key]
          ? `Prochaine · −${p.leadMinutes} min`
          : 'Prochaine prière';
      } else {
        statusEl.textContent = '';
      }

      if (statusEl.textContent) {
        info.append(nameEl, statusEl);
      } else {
        info.append(nameEl);
      }

      const timeEl = document.createElement('strong');
      timeEl.className = 'prayer-row-time';
      timeEl.textContent = entry.time;

      row.append(info, timeEl);

      // Bouton cloche individuel pour chacune des 5 prières obligatoires
      if (item.obligatory) {
        const enabled = p.remindersEnabled && p.enabledPrayers[item.key];
        const bellBtn = document.createElement('button');
        bellBtn.type = 'button';
        bellBtn.className = `prayer-bell-btn${enabled ? ' is-enabled' : ''}`;
        bellBtn.setAttribute('aria-label', `${enabled ? 'Couper' : 'Activer'} le rappel pour ${item.name}`);
        bellBtn.setAttribute('aria-pressed', String(enabled));
        bellBtn.innerHTML = enabled
          ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>'
          : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.73 21a2 2 0 0 1-3.46 0"></path><path d="M18.63 13A17.89 17.89 0 0 1 18 8"></path><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"></path><path d="M18 8a6 6 0 0 0-9.33-5"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';

        bellBtn.addEventListener('click', () => {
          if (!state.prayers.remindersEnabled) {
            state.prayers.remindersEnabled = true;
            state.prayers.enabledPrayers[item.key] = true;
          } else {
            state.prayers.enabledPrayers[item.key] = !state.prayers.enabledPrayers[item.key];
          }
          saveState();
          renderPrayerSummaryAndView();
          triggerVibration(16);
          showToast(
            state.prayers.enabledPrayers[item.key]
              ? `Rappel activé pour ${item.name}.`
              : `Rappel désactivé pour ${item.name}.`
          );
        });
        row.appendChild(bellBtn);
      }

      fragment.appendChild(row);
    });

    dom.prayerList.appendChild(fragment);
    renderQiblaCard();

    // Synchronisation des contrôles de réglages Prières & Adhan
    dom.togglePrayerReminders.checked = p.remindersEnabled;
    dom.selectPrayerLead.value = String(p.leadMinutes);
    if (dom.toggleLocalPrayerNames) dom.toggleLocalPrayerNames.checked = Boolean(p.useLocalNames);

    const volumePct = Math.round((p.adhanVolume || 0.85) * 100);
    dom.rangeAdhanVolume.value = String(volumePct);
    dom.adhanVolumeLabel.textContent = `${volumePct} %`;
    updateAdhanPlayingUI();

    dom.selectPrayerCity.value = p.cityId;
    dom.togglePrayerAutogps.checked = p.autoGps;
    dom.selectPrayerMethod.value = p.method;
    dom.selectPrayerAsr.value = String(p.asrFactor);
    dom.prayerOffsetValue.textContent = `${p.offsetMinutes > 0 ? '+' : ''}${p.offsetMinutes} min`;
    dom.prayerCoordsMeta.textContent = `Calcul solaire local (${p.lat.toFixed(2)}°, ${p.lng.toFixed(2)}° · UTC${prayerCache.today.tzHours >= 0 ? '+' : ''}${prayerCache.today.tzHours}) — recalculé automatiquement chaque jour sans internet.`;
  }

  /* ==========================================================================
     8C. CHRONOMÈTRE DE TÂCHE & COACH VOCAL HORS LIGNE (1H / 30 MIN / 10 MIN)
     ========================================================================== */

  function formatShortDuration(minutes) {
    const mins = Math.max(0, Math.round(minutes || 0));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h}h ${String(m).padStart(2, '0')}`;
    if (h > 0) return `${h}h`;
    return `${m} min`;
  }

  function formatTimerClock(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  /** Formate une durée en français naturel pour la voix de synthèse hors ligne. */
  function formatFrenchDurationSpoken(totalSeconds) {
    const s = Math.max(0, Math.round(totalSeconds));
    if (s < 60) {
      return s <= 1 ? 'une seconde' : `${s} secondes`;
    }
    const totalMins = Math.max(1, Math.round(s / 60));
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    const hPart = h === 1 ? 'une heure' : `${h} heures`;
    const mPart = m === 1 ? 'une minute' : `${m} minutes`;
    if (h > 0 && m > 0) return `${hPart} et ${mPart}`;
    if (h > 0) return hPart;
    return mPart;
  }

  /** Calcule les paliers d'annonce vocale en minutes (ex : [90, 60, 30, 10] pour 2h / 30 min). */
  function getTimerCheckpoints(totalSeconds, voiceInterval) {
    if (!voiceInterval) return [];
    const totalMinutes = Math.floor(totalSeconds / 60);
    const marks = new Set();

    if (voiceInterval === 30 || voiceInterval === 60) {
      for (let m = voiceInterval; m < totalMinutes; m += voiceInterval) {
        marks.add(m);
      }
    }
    // Alerte vocale systématique à 10 minutes restantes si la session dure plus de 10 min
    if (totalMinutes > 10) {
      marks.add(10);
    }

    return Array.from(marks).sort((a, b) => b - a);
  }

  /** Attribue un score de naturel humain à chaque voix française disponible sur l'appareil. */
  function scoreFrenchVoice(voice, preferLocalOnly = false) {
    const name = `${voice.name || ''} ${voice.voiceURI || ''}`.toLowerCase();
    const lang = (voice.lang || '').toLowerCase();
    let score = 0;

    // Bonus fort pour les voix neuronales / naturelles / améliorées (Edge, iOS, Android, Chrome)
    if (/(natural|neural|premium|enhanced|siri|wavenet|am[ée]lior[ée])/i.test(name)) score += 130;
    if (/(denise|henri|vivienne|remy|eloise|brigitte|alain|maurice|celeste|coralie)/i.test(name)) score += 85;
    if (/(google|fr-fr-x-fr[a-z]|fr-ca-x-)/i.test(name)) score += 75;
    if (/(audrey|am[ée]lie|thomas|aur[ée]lie|chantal|nicolas|virginie)/i.test(name)) score += 55;
    if (/(julie|paul)/i.test(name)) score += 32;

    // Pénalise les anciennes voix robotiques (Windows SAPI Hortense, eSpeak, Compact)
    if (/(hortense|espeak|compact|robot)/i.test(name)) score -= 35;

    if (/^fr(-|_)fr/.test(lang)) score += 12;
    if (preferLocalOnly) {
      score += voice.localService ? 200 : -200;
    } else if (voice.localService) {
      score += 5;
    }

    return score;
  }

  /** Retourne toutes les voix françaises classées de la plus humaine à la plus basique. */
  function getRankedFrenchVoices(preferLocalOnly = false) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const voices = window.speechSynthesis.getVoices() || [];
    return voices
      .filter((v) => v.lang && v.lang.toLowerCase().startsWith('fr'))
      .sort((a, b) => scoreFrenchVoice(b, preferLocalOnly) - scoreFrenchVoice(a, preferLocalOnly));
  }

  function findFrenchSpeechVoice(forceLocalOffline = false) {
    const mustBeLocal = forceLocalOffline || !navigator.onLine;
    const ranked = getRankedFrenchVoices(mustBeLocal);
    if (ranked.length === 0) return null;

    const chosenUri = state?.settings?.coachVoiceURI || 'auto';
    if (chosenUri !== 'auto') {
      const custom = ranked.find((v) => v.voiceURI === chosenUri || v.name === chosenUri);
      if (custom && (!mustBeLocal || custom.localService)) {
        return custom;
      }
    }

    if (mustBeLocal) {
      return ranked.find((v) => v.localService) || ranked[0];
    }
    return ranked[0];
  }

  /** Petit signal sonore doux avant chaque annonce vocale (Web Audio API). */
  function playSoftVoicePing() {
    if (!state.settings.soundEnabled) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      [660, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.11;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    } catch (_) {}
  }

  /** Prononce un message en français avec la voix la plus humaine disponible (et repli hors ligne automatique). */
  function speakFrenchTimer(text, withPing = true, isCheer = false) {
    if (!state.settings.soundEnabled || adhanPlayer.playing) return;
    if (withPing) playSoftVoicePing();

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      if (duaSpeech.active) stopDuaSpeech(true);
      stopCoachAudio();
      window.speechSynthesis.cancel();

      // Atténuation douce (ducking) du Coran pendant l'annonce du coach pour éviter toute superposition
      const duckedAudio = (quranReciter.playing && quranReciter.audioEl) ? quranReciter.audioEl : null;
      let duckRestoreTimer = null;
      const restoreDuckedVolume = () => {
        if (duckRestoreTimer) {
          clearTimeout(duckRestoreTimer);
          duckRestoreTimer = null;
        }
        if (duckedAudio) {
          try { duckedAudio.volume = 1; } catch (_) {}
        }
      };
      if (duckedAudio) {
        try { duckedAudio.volume = 0.14; } catch (_) {}
        duckRestoreTimer = setTimeout(restoreDuckedVolume, 9000);
      }

      const speakWithVoice = (voice, allowRetryOffline) => {
        const utter = new SpeechSynthesisUtterance(text);
        if (voice) utter.voice = voice;
        utter.lang = voice?.lang || 'fr-FR';
        // Prosodie plus fluide et chaleureuse que le rythme ralenti par défaut
        utter.rate = isCheer ? 1.03 : 0.99;
        utter.pitch = isCheer ? 1.04 : 1.0;
        utter.volume = 1.0;
        utter.onend = restoreDuckedVolume;

        if (allowRetryOffline && voice && !voice.localService) {
          utter.onerror = () => {
            const offlineVoice = findFrenchSpeechVoice(true);
            if (offlineVoice && offlineVoice !== voice && !adhanPlayer.playing) {
              speakWithVoice(offlineVoice, false);
            } else {
              restoreDuckedVolume();
            }
          };
        } else {
          utter.onerror = restoreDuckedVolume;
        }

        window.speechSynthesis.speak(utter);
      };

      const frVoice = findFrenchSpeechVoice(false);
      setTimeout(() => {
        if (!adhanPlayer.playing) {
          speakWithVoice(frVoice, true);
        }
      }, withPing ? 240 : 0);
    } catch (error) {
      console.warn('Synthèse vocale indisponible :', error);
    }
  }

  // Voix humaine chaleureuse (qualité studio, 100 % hors ligne dans coach-audio/)
  const COACH_AUDIO_CLIPS = {
    'task-1': { src: './coach-audio/task-1.mp3', text: 'Bravo ! Tâche terminée. Continuez sur cette belle lancée !' },
    'task-2': { src: './coach-audio/task-2.mp3', text: 'Excellent travail ! Vous avancez vraiment bien aujourd\'hui.' },
    'task-3': { src: './coach-audio/task-3.mp3', text: 'Félicitations ! Chaque effort compte, gardez ce superbe rythme.' },
    'task-4': { src: './coach-audio/task-4.mp3', text: 'Bien joué ! Une étape de plus accomplie, ne lâchez rien.' },
    'task-5': { src: './coach-audio/task-5.mp3', text: 'Superbe ! Vous pouvez être fier de votre régularité.' },
    'task-6': { src: './coach-audio/task-6.mp3', text: 'Très beau travail ! Restez concentré, vous êtes sur la bonne voie.' },
    'task-sport': { src: './coach-audio/task-sport.mp3', text: 'Bravo pour votre séance de sport ! Votre corps et votre énergie vous remercient.' },
    'task-travail': { src: './coach-audio/task-travail.mp3', text: 'Félicitations pour votre travail ! Quelle belle concentration, continuez sur cet élan.' },
    'last-one-1': { src: './coach-audio/last-one-1.mp3', text: 'Bravo ! Plus qu\'une seule tâche et votre journée est complète. Courage, vous y êtes presque !' },
    'last-one-2': { src: './coach-audio/last-one-2.mp3', text: 'Excellent ! Il ne vous reste qu\'une dernière tâche pour tout réussir aujourd\'hui.' },
    'all-done-1': { src: './coach-audio/all-done-1.mp3', text: 'Félicitations ! Vous avez terminé toutes vos tâches du jour. Quelle belle discipline, soyez fier de vous !' },
    'all-done-2': { src: './coach-audio/all-done-2.mp3', text: 'Bravo ! Toutes vos tâches sont accomplies aujourd\'hui. Prenez le temps de savourer votre réussite !' },
    'prayers-done': { src: './coach-audio/prayers-done.mp3', text: 'Macha Allah ! Toutes vos cinq prières du jour sont accomplies. Qu\'Allah accepte vos prières.' },
    'timer-1h': { src: './coach-audio/timer-1h.mp3', text: 'Il vous reste une heure. Gardez votre calme et votre concentration.' },
    'timer-30m': { src: './coach-audio/timer-30m.mp3', text: 'Il vous reste trente minutes. Excellent rythme, continuez ainsi.' },
    'timer-10m': { src: './coach-audio/timer-10m.mp3', text: 'Attention, il ne vous reste plus que dix minutes. Dernière ligne droite, courage !' },
    'timer-break': { src: './coach-audio/timer-break.mp3', text: 'Bravo ! Cycle terminé. Prenez une bonne pause pour recharger votre énergie.' },
    'timer-resume': { src: './coach-audio/timer-resume.mp3', text: 'La pause est terminée ! C\'est reparti avec calme et concentration.' },
    'timer-done': { src: './coach-audio/timer-done.mp3', text: 'Bravo ! Le temps est écoulé, votre session est terminée. Excellent travail !' },
    'cheers-on': { src: './coach-audio/cheers-on.mp3', text: 'Félicitations vocales activées ! Je suis là pour vous encourager toute la journée.' }
  };

  const coachAudio = {
    audioEl: null,
    token: 0,
    playing: false,
    blobCache: {},
    duckedAudio: null,
    duckRestoreTimer: null
  };

  let lastCheerClipId = '';

  function restoreCoachDuckedQuran() {
    if (coachAudio.duckRestoreTimer) {
      clearTimeout(coachAudio.duckRestoreTimer);
      coachAudio.duckRestoreTimer = null;
    }
    if (coachAudio.duckedAudio) {
      try { coachAudio.duckedAudio.volume = 1; } catch (_) {}
      coachAudio.duckedAudio = null;
    }
  }

  function stopCoachAudio() {
    coachAudio.token += 1;
    coachAudio.playing = false;
    if (coachAudio.audioEl) {
      try {
        coachAudio.audioEl.pause();
        coachAudio.audioEl.currentTime = 0;
      } catch (_) {}
      coachAudio.audioEl = null;
    }
    restoreCoachDuckedQuran();
  }

  /** Carillon zen cristallin (2 harmoniques douces) pour le mode "Carillon zen seul". */
  function playZenCoachChime() {
    if (!state.settings.soundEnabled || adhanPlayer.playing) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { freq: 528, delay: 0, dur: 0.55, peak: 0.085 },
      { freq: 659.25, delay: 0.14, dur: 0.68, peak: 0.075 },
      { freq: 783.99, delay: 0.28, dur: 0.85, peak: 0.065 }
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.delay);
      gain.gain.setValueAtTime(0.0001, now + n.delay);
      gain.gain.exponentialRampToValueAtTime(n.peak, now + n.delay + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.dur + 0.03);
    }
  }

  /** Lit un clip vocal humain naturel (MP3 studio local) ou carillon zen seul, avec repli TTS si indisponible. */
  async function playCoachClip(clipId, { withPing = false, fallbackText = '' } = {}) {
    if (!state.settings.soundEnabled || adhanPlayer.playing) return;
    if (state.settings.coachSoundStyle === 'chime') {
      playZenCoachChime();
      return;
    }
    const clip = COACH_AUDIO_CLIPS[clipId];
    if (!clip) {
      if (fallbackText) speakFrenchTimer(fallbackText, withPing, true);
      return;
    }

    stopCoachAudio();
    if (duaSpeech.active) stopDuaSpeech(true);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }

    const token = coachAudio.token;
    if (withPing) {
      playSoftVoicePing();
      await new Promise((r) => setTimeout(r, 230));
      if (coachAudio.token !== token || adhanPlayer.playing || !state.settings.soundEnabled) return;
    }

    // Atténuation douce du Coran pendant l'encouragement
    if (quranReciter.playing && quranReciter.audioEl) {
      coachAudio.duckedAudio = quranReciter.audioEl;
      try { coachAudio.duckedAudio.volume = 0.14; } catch (_) {}
      coachAudio.duckRestoreTimer = setTimeout(restoreCoachDuckedQuran, 12000);
    }

    let playUrl = clip.src;
    try {
      if (coachAudio.blobCache[clipId]) {
        playUrl = coachAudio.blobCache[clipId];
      } else {
        const resp = await fetch(clip.src);
        if (resp && resp.ok) {
          const blob = await resp.blob();
          const objUrl = URL.createObjectURL(blob);
          coachAudio.blobCache[clipId] = objUrl;
          playUrl = objUrl;
        }
      }
    } catch (_) {
      playUrl = clip.src;
    }

    if (coachAudio.token !== token || adhanPlayer.playing || !state.settings.soundEnabled) {
      restoreCoachDuckedQuran();
      return;
    }

    const audio = new Audio(playUrl);
    audio.volume = 1.0;
    coachAudio.audioEl = audio;
    coachAudio.playing = true;

    let finished = false;
    const finish = (useFallback = false) => {
      if (finished) return;
      finished = true;
      if (coachAudio.token === token) {
        coachAudio.playing = false;
        coachAudio.audioEl = null;
        restoreCoachDuckedQuran();
        if (useFallback && !adhanPlayer.playing && state.settings.soundEnabled) {
          speakFrenchTimer(fallbackText || clip.text, false, true);
        }
      }
    };

    audio.addEventListener('ended', () => finish(false), { once: true });
    audio.addEventListener('error', () => finish(true), { once: true });

    try {
      await audio.play();
    } catch (_) {
      finish(true);
    }
  }

  /** Petit son joyeux (Mi5 -> Si5) à la validation d'une tâche (Web Audio API). */
  function playCompletionSparkle() {
    if (!state.settings.soundEnabled || adhanPlayer.playing) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      [659.25, 987.77].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.09;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.35);
      });
    } catch (_) {}
  }

  /** Félicite et encourage l'utilisateur avec une voix humaine chaleureuse (100 % hors ligne) quand il termine une tâche. */
  function speakTaskCelebration(task, remainingTodo, allDone) {
    if (!state.settings.soundEnabled || !state.settings.voiceCheersEnabled || adhanPlayer.playing) {
      return;
    }

    let pool;
    if (allDone) {
      pool = ['all-done-1', 'all-done-2'];
    } else if (remainingTodo === 1) {
      pool = ['last-one-1', 'last-one-2'];
    } else {
      pool = ['task-1', 'task-2', 'task-3', 'task-4', 'task-5', 'task-6'];
      if (task && task.category === 'sport') {
        pool.push('task-sport', 'task-sport');
      } else if (task && task.category === 'travail') {
        pool.push('task-travail', 'task-travail');
      }
    }

    const candidates = pool.filter((id) => id !== lastCheerClipId);
    const chosenId = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
    lastCheerClipId = chosenId;

    playCompletionSparkle();
    playCoachClip(chosenId);
  }

  /** Crédite les secondes de concentration écoulées dans les statistiques locales du jour (hors pauses Pomodoro). */
  function flushFocusTimeElapsed(forceSave = false) {
    const t = state.activeTimer;
    if (!t || !t.running || t.phase === 'break') return;
    const now = Date.now();
    const effectiveEnd = t.endTimestamp ? Math.min(now, t.endTimestamp) : now;
    const since = Number.isFinite(t.lastFocusAt) ? t.lastFocusAt : now;
    const elapsedSec = Math.floor((effectiveEnd - since) / 1000);
    if (elapsedSec <= 0) return;

    const todayKey = formatDateKey();
    const cur = state.stats.focusSecondsByDate[todayKey] || 0;
    state.stats.focusSecondsByDate[todayKey] = cur + Math.min(elapsedSec, t.totalSeconds);
    t.lastFocusAt = effectiveEnd;
    if (forceSave) saveState();
  }

  function getFocusMinutesToday() {
    const secs = state.stats.focusSecondsByDate[formatDateKey()] || 0;
    return Math.floor(secs / 60);
  }

  function getFocusMinutesLast7Days() {
    const todayKey = formatDateKey();
    let totalSec = 0;
    for (let offset = -6; offset <= 0; offset++) {
      totalSec += state.stats.focusSecondsByDate[shiftDateKey(todayKey, offset)] || 0;
    }
    return Math.floor(totalSec / 60);
  }

  function getActiveTimerRemainingSeconds() {
    const t = state.activeTimer;
    if (!t) return 0;
    if (t.running && t.endTimestamp) {
      return Math.max(0, Math.ceil((t.endTimestamp - Date.now()) / 1000));
    }
    return Math.max(0, Math.round(t.remainingSeconds || 0));
  }

  function parsePomodoroSpec(mode) {
    if (mode === '25-5') return { workMinutes: 25, breakMinutes: 5 };
    if (mode === '50-10') return { workMinutes: 50, breakMinutes: 10 };
    return null;
  }

  function startTaskTimer(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task || !task.durationMinutes) return;

    ensureAudioContext();

    // Si ce chronomètre est déjà actif, bascule Pause / Reprendre
    if (state.activeTimer && state.activeTimer.taskId === task.id) {
      toggleActiveTimer();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const totalWorkBudget = task.durationMinutes * 60;
    const pomodoroMode = ['25-5', '50-10'].includes(task.pomodoroMode) ? task.pomodoroMode : 'off';
    const spec = parsePomodoroSpec(pomodoroMode);
    const firstSlice = spec ? Math.min(spec.workMinutes * 60, totalWorkBudget) : totalWorkBudget;
    const remainingWorkBudgetSeconds = spec ? Math.max(0, totalWorkBudget - firstSlice) : 0;

    const nowTs = Date.now();
    state.activeTimer = {
      taskId: task.id,
      taskTitle: task.title,
      totalSeconds: firstSlice,
      remainingSeconds: firstSlice,
      endTimestamp: nowTs + firstSlice * 1000,
      lastFocusAt: nowTs,
      running: true,
      voiceInterval: task.voiceInterval,
      pomodoroMode,
      phase: 'work',
      cycle: 1,
      workMinutes: spec ? spec.workMinutes : 0,
      breakMinutes: spec ? spec.breakMinutes : 0,
      remainingWorkBudgetSeconds,
      announcedMarks: []
    };

    saveState();
    renderActiveTimer();
    renderTaskList();
    triggerVibration(22);

    if (task.voiceInterval > 0) {
      const startSpeech = spec
        ? `Mode Pomodoro lancé pour ${task.title}. Cycle 1 : ${formatFrenchDurationSpoken(firstSlice)} de concentration.`
        : `Chronomètre lancé pour ${task.title}. Durée : ${formatFrenchDurationSpoken(firstSlice)}.`;
      speakFrenchTimer(startSpeech, false);
    } else {
      showToast(`Chronomètre lancé (${formatShortDuration(task.durationMinutes)}).`);
    }

    if (currentView !== 'today') switchView('today');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function toggleActiveTimer() {
    const t = state.activeTimer;
    if (!t) return;

    ensureAudioContext();
    const rem = getActiveTimerRemainingSeconds();

    if (rem <= 0) {
      resetActiveTimer(true);
      return;
    }

    if (t.running) {
      flushFocusTimeElapsed(false);
      t.remainingSeconds = rem;
      t.endTimestamp = null;
      t.running = false;
      stopAmbientSound();
      showToast('Chronomètre en pause.');
    } else {
      const nowTs = Date.now();
      t.endTimestamp = nowTs + rem * 1000;
      t.lastFocusAt = nowTs;
      t.running = true;
      showToast('Chronomètre repris.');
    }

    saveState();
    renderActiveTimer();
    renderTaskList();
    triggerVibration(16);
  }

  function resetActiveTimer(autoStart = false) {
    const t = state.activeTimer;
    if (!t) return;
    const task = state.tasks.find((item) => item.id === t.taskId);
    const totalWorkBudget = task && task.durationMinutes ? task.durationMinutes * 60 : t.totalSeconds;
    const spec = parsePomodoroSpec(t.pomodoroMode);
    const firstSlice = spec ? Math.min(spec.workMinutes * 60, totalWorkBudget) : totalWorkBudget;

    t.totalSeconds = firstSlice;
    t.remainingSeconds = firstSlice;
    t.phase = 'work';
    t.cycle = 1;
    t.remainingWorkBudgetSeconds = spec ? Math.max(0, totalWorkBudget - firstSlice) : 0;
    t.announcedMarks = [];
    t.running = Boolean(autoStart);
    t.lastFocusAt = Date.now();
    t.endTimestamp = autoStart ? Date.now() + firstSlice * 1000 : null;

    saveState();
    renderActiveTimer();
    renderTaskList();
    showToast('Chronomètre réinitialisé.');
  }

  function extendActiveTimer(extraMinutes = 5) {
    const t = state.activeTimer;
    if (!t) return;
    const extraSec = extraMinutes * 60;
    const curRem = getActiveTimerRemainingSeconds();
    const nextRem = curRem + extraSec;

    t.totalSeconds = Math.max(t.totalSeconds + extraSec, nextRem);
    t.remainingSeconds = nextRem;
    if (t.running) {
      t.endTimestamp = Date.now() + nextRem * 1000;
    }
    // Réarme les paliers vocaux désormais repassés dans le futur (ex : 10 min)
    t.announcedMarks = t.announcedMarks.filter((mark) => mark * 60 > nextRem);

    saveState();
    renderActiveTimer();
    showToast(`+${extraMinutes} min ajoutées au chronomètre.`);
    triggerVibration(14);
  }

  function closeActiveTimer() {
    if (!state.activeTimer) return;
    flushFocusTimeElapsed(false);
    state.activeTimer = null;
    stopAmbientSound();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    saveState();
    renderActiveTimer();
    renderTaskList();
  }

  function finishActiveTimerTask() {
    const t = state.activeTimer;
    if (!t) return;
    const taskId = t.taskId;
    closeActiveTimer();
    toggleTaskCompletion(taskId, true);
  }

  function announceRemainingNow() {
    const t = state.activeTimer;
    if (!t) return;
    ensureAudioContext();
    const rem = getActiveTimerRemainingSeconds();
    if (rem <= 0) {
      speakFrenchTimer(`Votre session pour ${t.taskTitle} est terminée.`);
    } else if (t.phase === 'break') {
      speakFrenchTimer(`Il vous reste ${formatFrenchDurationSpoken(rem)} de pause avant le prochain cycle.`);
    } else {
      speakFrenchTimer(`Pour ${t.taskTitle}, il vous reste ${formatFrenchDurationSpoken(rem)}.`);
    }
    showToast(`Temps restant : ${formatFrenchDurationSpoken(rem)}.`);
  }

  /** Vérifie chaque seconde le chronomètre actif (paliers vocaux 1h / 30 min / 10 min + cycles Pomodoro). */
  function tickActiveTimer() {
    const t = state.activeTimer;
    if (!t) return;

    const rem = getActiveTimerRemainingSeconds();

    if (t.running) {
      // Sauvegarde le temps de focus accumulé toutes les 30 secondes (hors pauses)
      if (t.phase !== 'break' && Number.isFinite(t.lastFocusAt) && (Date.now() - t.lastFocusAt) >= 30000) {
        flushFocusTimeElapsed(true);
      }

      if (t.phase !== 'break') {
        const checkpoints = getTimerCheckpoints(t.totalSeconds, t.voiceInterval);
        const crossed = checkpoints.filter((mark) => rem <= mark * 60 && !t.announcedMarks.includes(mark));

        if (crossed.length > 0 && rem > 0) {
          crossed.forEach((m) => t.announcedMarks.push(m));
          const latestMark = Math.min(...crossed);
          const isTenMinAlert = latestMark === 10 || rem <= 600;
          const spokenLeft = (latestMark === 10 && rem >= 570)
            ? 'dix minutes'
            : formatFrenchDurationSpoken(rem);

          const voiceLine = isTenMinAlert
            ? `Attention, il ne vous reste plus que ${spokenLeft} pour ${t.taskTitle} !`
            : `Pour ${t.taskTitle}, il vous reste ${spokenLeft}.`;

          if (isTenMinAlert) {
            playCoachClip('timer-10m', { withPing: true, fallbackText: voiceLine });
          } else if (latestMark === 30 && rem >= 1740) {
            playCoachClip('timer-30m', { withPing: true, fallbackText: voiceLine });
          } else if (latestMark === 60 && rem >= 3540) {
            playCoachClip('timer-1h', { withPing: true, fallbackText: voiceLine });
          } else {
            speakFrenchTimer(voiceLine, true);
          }
          showLocalSystemNotification(
            isTenMinAlert ? `Plus que 10 min — ${t.taskTitle}` : `Chronomètre — ${t.taskTitle}`,
            voiceLine,
            t.taskId
          );
          showToast(isTenMinAlert ? `⏳ Plus que ${spokenLeft} pour « ${t.taskTitle} » !` : `🔊 Il reste ${spokenLeft}.`);
          triggerVibration(isTenMinAlert ? [120, 70, 120] : 40);
          saveState();
        }
      }

      // Fin d'une phase (00:00) : transition Pomodoro Travail <-> Pause ou fin définitive
      if (rem <= 0 && !t.announcedMarks.includes(0)) {
        const spec = parsePomodoroSpec(t.pomodoroMode);

        if (spec && t.phase === 'work' && t.remainingWorkBudgetSeconds > 0) {
          // Passage automatique en phase PAUSE Pomodoro
          flushFocusTimeElapsed(false);
          const breakSec = spec.breakMinutes * 60;
          const nowTs = Date.now();
          t.phase = 'break';
          t.totalSeconds = breakSec;
          t.remainingSeconds = breakSec;
          t.endTimestamp = nowTs + breakSec * 1000;
          t.announcedMarks = [];
          saveState();

          const breakMsg = `Bravo ! Cycle ${t.cycle} terminé pour ${t.taskTitle}. Prenez une pause de ${spec.breakMinutes} minutes !`;
          if (t.voiceInterval > 0) playCoachClip('timer-break', { withPing: true, fallbackText: breakMsg });
          playCompletionSparkle();
          showLocalSystemNotification(`Pause ${spec.breakMinutes} min — ${t.taskTitle}`, breakMsg, t.taskId);
          triggerVibration([100, 60, 120]);
          showToast(`☕ Pause de ${spec.breakMinutes} min (Cycle ${t.cycle} réussi !)`);
          renderActiveTimer();
          return;
        }

        if (spec && t.phase === 'break') {
          // Reprise automatique du prochain cycle de travail
          const nextSlice = Math.min(spec.workMinutes * 60, Math.max(60, t.remainingWorkBudgetSeconds));
          const nowTs = Date.now();
          t.cycle = (t.cycle || 1) + 1;
          t.phase = 'work';
          t.remainingWorkBudgetSeconds = Math.max(0, t.remainingWorkBudgetSeconds - nextSlice);
          t.totalSeconds = nextSlice;
          t.remainingSeconds = nextSlice;
          t.endTimestamp = nowTs + nextSlice * 1000;
          t.lastFocusAt = nowTs;
          t.announcedMarks = [];
          saveState();

          const workMsg = `Pause terminée ! C'est reparti pour le cycle ${t.cycle} de ${t.taskTitle}, pendant ${formatFrenchDurationSpoken(nextSlice)}.`;
          if (t.voiceInterval > 0) playCoachClip('timer-resume', { withPing: true, fallbackText: workMsg });
          playGentleChime();
          showLocalSystemNotification(`Cycle ${t.cycle} — ${t.taskTitle}`, workMsg, t.taskId);
          triggerVibration([120, 70, 120]);
          showToast(`🔥 Cycle ${t.cycle} démarré (${formatShortDuration(Math.round(nextSlice / 60))})`);
          renderActiveTimer();
          return;
        }

        // Fin définitive de la session
        flushFocusTimeElapsed(false);
        t.announcedMarks.push(0);
        t.remainingSeconds = 0;
        t.endTimestamp = null;
        t.running = false;
        stopAmbientSound();
        saveState();

        const finishMsg = `Temps écoulé ! Votre session pour ${t.taskTitle} est terminée. Bravo !`;
        if (t.voiceInterval > 0) playCoachClip('timer-done', { withPing: true, fallbackText: finishMsg });
        playGentleChime();
        showLocalSystemNotification(`Session terminée — ${t.taskTitle}`, finishMsg, t.taskId);
        triggerVibration([140, 80, 140, 80, 180]);
        showToast(`🎉 Temps écoulé pour « ${t.taskTitle} » !`);
        const rect = dom.focusTimerCard.getBoundingClientRect();
        if (rect.width > 0) {
          launchParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, true);
        }
        renderTaskList();
      }
    }

    renderActiveTimer();
  }

  function renderActiveTimer() {
    const t = state.activeTimer;
    syncWakeLock();
    syncAmbientSoundWithTimer();
    renderAmbientSoundUI();

    if (!t) {
      dom.focusTimerCard.hidden = true;
      dom.floatingTimerPill.hidden = true;
      return;
    }

    const rem = getActiveTimerRemainingSeconds();
    const isDone = rem <= 0;
    const isBreak = !isDone && t.phase === 'break';
    const isWarning = !isDone && !isBreak && rem <= 600;
    const clockStr = formatTimerClock(rem);

    dom.focusTimerCard.hidden = false;
    dom.focusTimerCard.classList.toggle('is-paused', !t.running && !isDone);
    dom.focusTimerCard.classList.toggle('is-break', isBreak);
    dom.focusTimerCard.classList.toggle('is-warning', isWarning);
    dom.focusTimerCard.classList.toggle('is-done', isDone);

    if (dom.timerCyclePill) {
      const hasPomodoro = t.pomodoroMode && t.pomodoroMode !== 'off';
      dom.timerCyclePill.hidden = !hasPomodoro;
      if (hasPomodoro) {
        dom.timerCyclePill.textContent = isBreak
          ? `Pause ${t.breakMinutes} min`
          : `Cycle ${t.cycle || 1} · Focus`;
      }
    }

    dom.timerStatusKicker.textContent = isDone
      ? 'Session terminée !'
      : (!t.running
        ? 'En pause'
        : (isBreak
          ? 'Pause Pomodoro'
          : (isWarning ? 'Dernières 10 minutes' : 'Chronomètre en cours')));
    dom.timerTaskTitle.textContent = t.taskTitle;
    dom.timerDisplay.textContent = clockStr;

    // Anneau circulaire SVG (r=46 -> circonférence 289.03)
    const circumference = 2 * Math.PI * 46;
    const ratio = t.totalSeconds > 0 ? Math.max(0, Math.min(1, rem / t.totalSeconds)) : 0;
    dom.timerRingFill.style.strokeDasharray = `${circumference.toFixed(2)}`;
    dom.timerRingFill.style.strokeDashoffset = `${(circumference * (1 - ratio)).toFixed(2)}`;

    // Indication de la prochaine annonce vocale / transition Pomodoro
    if (isDone) {
      dom.timerNextVoice.textContent = '✓ Bravo ! Vous pouvez marquer la tâche terminée.';
    } else if (isBreak) {
      dom.timerNextVoice.textContent = `☕ Respirez ! Cycle ${(t.cycle || 1) + 1} automatique à 00:00`;
    } else if (!t.voiceInterval) {
      dom.timerNextVoice.textContent = 'Mode silencieux (annonces vocales désactivées)';
    } else {
      const upcoming = getTimerCheckpoints(t.totalSeconds, t.voiceInterval)
        .filter((mark) => mark * 60 < rem && !t.announcedMarks.includes(mark));
      if (upcoming.length > 0) {
        const nextMark = upcoming[0];
        dom.timerNextVoice.textContent = `🔊 Prochaine annonce vocale à ${formatShortDuration(nextMark)} restantes`;
      } else if (t.pomodoroMode && t.pomodoroMode !== 'off' && t.remainingWorkBudgetSeconds > 0) {
        dom.timerNextVoice.textContent = `☕ Pause de ${t.breakMinutes} min prévue à la fin du cycle`;
      } else {
        dom.timerNextVoice.textContent = '🔊 Prochaine annonce vocale à la fin (00:00)';
      }
    }

    dom.btnTimerToggle.textContent = isDone ? '↻ Relancer' : (t.running ? '⏸ Pause' : '▶ Reprendre');

    // Pilule flottante visible uniquement si l'utilisateur consulte Prières ou Réglages
    dom.floatingTimerPill.hidden = currentView === 'today';
    dom.floatingTimerPill.classList.toggle('is-break', isBreak);
    dom.floatingTimerPill.classList.toggle('is-warning', isWarning);
    dom.floatingTimerPill.classList.toggle('is-done', isDone);
    dom.floatingTimerTitle.textContent = isBreak ? `Pause · ${t.taskTitle}` : t.taskTitle;
    dom.floatingTimerTime.textContent = clockStr;
  }

  /* ==========================================================================
     9. GESTION DES TÂCHES (CRUD)
     ========================================================================== */

  function upsertTask({
    id,
    title,
    time,
    prayerAnchor = null,
    scheduledFor = 'today',
    recurrence,
    priority,
    category,
    durationMinutes = 0,
    voiceInterval = 30,
    pomodoroMode = 'off',
    note = '',
    subtasks = []
  }) {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return false;

    const cleanAnchor = sanitizePrayerAnchor(prayerAnchor);
    const cleanTime = cleanAnchor ? '' : (time || '');
    const cleanDay = scheduledFor === 'tomorrow' ? 'tomorrow' : 'today';
    const cleanDuration = Math.max(0, Math.min(720, Math.round(Number(durationMinutes) || 0)));
    const cleanVoice = [0, 10, 30, 60].includes(Number(voiceInterval)) ? Number(voiceInterval) : 30;
    const cleanPomodoro = ['off', '25-5', '50-10'].includes(pomodoroMode) ? pomodoroMode : 'off';
    const cleanNote = String(note || '').trim().slice(0, 400);
    const cleanSubtasks = Array.isArray(subtasks)
      ? subtasks
        .filter((s) => s && String(s.text || '').trim())
        .slice(0, 15)
        .map((s) => ({
          id: s.id || generateId(),
          text: String(s.text).trim().slice(0, 100),
          done: Boolean(s.done)
        }))
      : [];

    const now = Date.now();
    const nowDate = new Date(now);
    const todayKey = formatDateKey(nowDate);
    const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
    const effectiveTime = cleanAnchor ? computePrayerAnchorTime(cleanAnchor) : cleanTime;
    const dueMinutes = parseTimeToMinutes(effectiveTime);

    // Si l'heure choisie est déjà strictement passée aujourd'hui, on évite un faux déclenchement immédiat
    const isAlreadyPastToday = cleanDay === 'today' && dueMinutes !== null && dueMinutes < nowMinutes;
    const initialRemindedKey = isAlreadyPastToday ? `${todayKey}@${effectiveTime}` : null;

    if (id) {
      const existing = state.tasks.find((t) => t.id === id);
      if (!existing) return false;

      const prevSig = `${existing.scheduledFor || 'today'}|${existing.time || ''}|${JSON.stringify(existing.prayerAnchor || null)}`;
      const nextSig = `${cleanDay}|${cleanTime}|${JSON.stringify(cleanAnchor)}`;
      const timeChanged = prevSig !== nextSig;

      existing.title = trimmedTitle;
      existing.time = cleanTime;
      existing.prayerAnchor = cleanAnchor;
      existing.scheduledFor = cleanDay;
      existing.recurrence = recurrence;
      existing.priority = priority;
      existing.category = category;
      existing.durationMinutes = cleanDuration;
      existing.voiceInterval = cleanVoice;
      existing.pomodoroMode = cleanPomodoro;
      existing.note = cleanNote;
      existing.subtasks = cleanSubtasks;

      if (timeChanged) {
        existing.armedAt = now;
        existing.lastRemindedKey = initialRemindedKey;
        cancelReminderForTask(existing.id);
      }

      if (state.activeTimer && state.activeTimer.taskId === existing.id) {
        state.activeTimer.taskTitle = trimmedTitle;
        state.activeTimer.voiceInterval = cleanVoice;
      }

      saveState();
      renderAll();
      showToast('Tâche mise à jour.');
    } else {
      const minOrder = state.tasks.reduce((min, t) => Math.min(min, Number.isFinite(t.sortOrder) ? t.sortOrder : 0), 0);
      const newTask = {
        id: generateId(),
        title: trimmedTitle,
        time: cleanTime,
        prayerAnchor: cleanAnchor,
        scheduledFor: cleanDay,
        recurrence,
        priority,
        category,
        durationMinutes: cleanDuration,
        voiceInterval: cleanVoice,
        pomodoroMode: cleanPomodoro,
        note: cleanNote,
        subtasks: cleanSubtasks,
        completed: false,
        completedAt: null,
        createdAt: now,
        sortOrder: minOrder - 1,
        armedAt: now,
        lastRemindedKey: initialRemindedKey
      };

      state.tasks.unshift(newTask);
      saveState();
      renderAll();

      if (cleanDay === 'tomorrow') {
        showToast('Tâche planifiée pour demain.');
      } else if (isAlreadyPastToday && recurrence === 'daily') {
        showToast('Tâche ajoutée (rappel prévu demain à ' + effectiveTime + ').');
      } else if (cleanAnchor && effectiveTime) {
        showToast(`Tâche liée à la prière (${effectiveTime} aujourd'hui).`);
      } else {
        showToast('Tâche ajoutée.');
      }
    }

    triggerVibration(18);
    checkDueReminders();
    return true;
  }

  function moveTaskDay(taskId, targetDay) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    const nextDay = targetDay === 'tomorrow' ? 'tomorrow' : 'today';
    if ((task.scheduledFor || 'today') === nextDay) return;

    task.scheduledFor = nextDay;
    task.completed = false;
    task.completedAt = null;
    task.armedAt = Date.now();
    task.lastRemindedKey = null;

    if (nextDay === 'tomorrow') {
      cancelReminderForTask(task.id);
      if (state.activeTimer && state.activeTimer.taskId === task.id) {
        flushFocusTimeElapsed(false);
        state.activeTimer = null;
        stopAmbientSound();
      }
    }

    saveState();
    renderAll();
    triggerVibration(18);
    showToast(nextDay === 'tomorrow' ? `« ${task.title} » reportée à demain.` : `« ${task.title} » déplacée sur aujourd'hui.`);
  }

  function moveTaskOrder(taskId, delta) {
    const visible = getSortedFilteredTasks().filter((t) => !t.completed && !getEffectiveTaskTime(t));
    const idx = visible.findIndex((t) => t.id === taskId);
    const swapIdx = idx + delta;
    if (idx === -1 || swapIdx < 0 || swapIdx >= visible.length) return;

    // Normalise les sortOrder pour un échange toujours exact
    visible.forEach((t, i) => { t.sortOrder = i * 10; });
    const tmp = visible[idx].sortOrder;
    visible[idx].sortOrder = visible[swapIdx].sortOrder;
    visible[swapIdx].sortOrder = tmp;

    saveState();
    renderTaskList(false);
    triggerVibration(12);
  }

  function carryOverTodayRemainingToTomorrow() {
    const remaining = state.tasks.filter((t) => (t.scheduledFor || 'today') === 'today' && !t.completed && t.recurrence === 'once');
    if (remaining.length === 0) {
      showToast('Aucune tâche ponctuelle restante à reporter.');
      return;
    }
    remaining.forEach((t) => {
      t.scheduledFor = 'tomorrow';
      t.lastRemindedKey = null;
      cancelReminderForTask(t.id);
      if (state.activeTimer && state.activeTimer.taskId === t.id) {
        flushFocusTimeElapsed(false);
        state.activeTimer = null;
        stopAmbientSound();
      }
    });
    saveState();
    renderAll();
    openEveningReviewModal();
    triggerVibration(20);
    showToast(`${remaining.length} tâche(s) reportée(s) à demain.`);
  }

  function toggleTaskCompletion(taskId, forceState = null, fxOrigin = null) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    const nextCompleted = forceState !== null ? Boolean(forceState) : !task.completed;
    if (task.completed === nextCompleted) return;

    task.completed = nextCompleted;
    task.completedAt = nextCompleted ? new Date().toISOString() : null;

    if (nextCompleted) {
      // Une tâche cochée ne déclenche plus de rappel et arrête son chronomètre actif
      cancelReminderForTask(task.id);
      if (state.activeTimer && state.activeTimer.taskId === task.id) {
        flushFocusTimeElapsed(false);
        state.activeTimer = null;
        stopAmbientSound();
      }
    }

    recordTaskCompletionForToday(task.id, nextCompleted);
    saveState();
    renderAll();

    // Retour haptique + gerbe de particules 60 fps + félicitations vocales (centrées sur les tâches du jour)
    const todayScopeTasks = state.tasks.filter((t) => (t.scheduledFor || 'today') === (task.scheduledFor || 'today'));
    const remainingTodo = todayScopeTasks.filter((t) => !t.completed).length;
    const allDone = todayScopeTasks.length > 0 && remainingTodo === 0;
    if (nextCompleted) {
      speakTaskCelebration(task, remainingTodo, allDone);
    }

    if (nextCompleted && allDone) {
      triggerVibration([20, 40, 35]);
      const rect = dom.progressCard.getBoundingClientRect();
      launchParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, true);
      showToast('Bravo ! Toutes vos tâches du jour sont terminées.');
    } else {
      triggerVibration(nextCompleted ? 25 : 12);
      if (nextCompleted && fxOrigin) {
        launchParticles(fxOrigin.x, fxOrigin.y, false);
      }
    }
  }

  function toggleSubtask(taskId, subtaskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task || !Array.isArray(task.subtasks)) return;
    const sub = task.subtasks.find((s) => s.id === subtaskId);
    if (!sub) return;
    sub.done = !sub.done;
    saveState();
    renderTaskList(false);
    triggerVibration(12);
  }

  function deleteTask(taskId) {
    const index = state.tasks.findIndex((t) => t.id === taskId);
    if (index === -1) return;

    const [removed] = state.tasks.splice(index, 1);
    // Une tâche supprimée ne déclenche plus de rappel ni de chronomètre
    cancelReminderForTask(removed.id);
    if (state.activeTimer && state.activeTimer.taskId === removed.id) {
      flushFocusTimeElapsed(false);
      state.activeTimer = null;
      stopAmbientSound();
    }

    undoPayload = { task: removed, index };
    saveState();
    renderAll();
    triggerVibration(16);

    showToast(`« ${removed.title} » supprimée.`, 'Annuler', () => {
      if (!undoPayload) return;
      const insertAt = Math.min(undoPayload.index, state.tasks.length);
      state.tasks.splice(insertAt, 0, undoPayload.task);
      undoPayload = null;
      saveState();
      renderAll();
      showToast('Tâche restaurée.');
    });
  }

  /** Nettoie les tâches terminées (en préservant les tâches "Tous les jours" par défaut). */
  function promptCleanCompleted() {
    const completedOnce = state.tasks.filter((t) => t.completed && t.recurrence === 'once');
    const completedDaily = state.tasks.filter((t) => t.completed && t.recurrence === 'daily');

    if (completedOnce.length === 0 && completedDaily.length === 0) {
      showToast('Aucune tâche terminée à nettoyer.');
      return;
    }

    if (completedOnce.length > 0) {
      const dailyNote = completedDaily.length > 0
        ? ` Vos ${completedDaily.length} tâche(s) « Tous les jours » seront conservées pour demain.`
        : '';

      openConfirmDialog({
        title: 'Nettoyer les tâches terminées',
        message: `Supprimer ${completedOnce.length} tâche(s) ponctuelle(s) terminée(s) ?${dailyNote} Vos statistiques du jour resteront intactes.`,
        buttons: [
          { label: 'Annuler', className: 'btn-secondary' },
          {
            label: 'Nettoyer',
            className: 'btn-danger',
            onClick: () => {
              state.tasks = state.tasks.filter((t) => !(t.completed && t.recurrence === 'once'));
              saveState();
              renderAll();
              showToast(`${completedOnce.length} tâche(s) terminée(s) nettoyée(s).`);
            }
          }
        ]
      });
      return;
    }

    // Cas où seules des tâches récurrentes "Tous les jours" sont terminées
    openConfirmDialog({
      title: 'Tâches quotidiennes terminées',
      message: `Vos ${completedDaily.length} tâche(s) terminée(s) sont récurrentes (« Tous les jours ») et se réinitialiseront automatiquement demain. Voulez-vous quand même les supprimer définitivement ?`,
      buttons: [
        { label: 'Conserver', className: 'btn-secondary' },
        {
          label: 'Supprimer quand même',
          className: 'btn-danger',
          onClick: () => {
            state.tasks = state.tasks.filter((t) => !t.completed);
            saveState();
            renderAll();
            showToast('Tâches terminées supprimées.');
          }
        }
      ]
    });
  }

  /* ==========================================================================
     10. EXPORT & IMPORT HORS LIGNE (JSON)
     ========================================================================== */

  const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024; // 2 Mo max
  const BACKUP_PBKDF2_ITERATIONS = 150000;
  const cryptoModalState = {
    mode: 'encrypt', // 'encrypt' | 'decrypt'
    pendingEnvelope: null
  };

  /** Parse JSON sécurisé : supprime toute clé dangereuse (__proto__, constructor, prototype). */
  function safeJsonParse(rawText) {
    return JSON.parse(rawText, (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return undefined;
      }
      return value;
    });
  }

  /** Prépare une copie propre des données à exporter (exclut toujours pinHash). */
  function buildSanitizedExportPayload() {
    const cloned = safeJsonParse(JSON.stringify(state));
    if (cloned && cloned.settings && typeof cloned.settings === 'object') {
      delete cloned.settings.pinHash;
    }
    return {
      app: 'Mizan',
      version: 2,
      exportedAt: new Date().toISOString(),
      data: cloned
    };
  }

  function downloadJsonBlob(obj, filename) {
    const jsonString = JSON.stringify(obj, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function deriveAesBackupKey(password, saltBytes, iterations = BACKUP_PBKDF2_ITERATIONS, usages = ['encrypt']) {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      usages
    );
  }

  async function encryptBackupPayload(payloadObj, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesBackupKey(password, salt, BACKUP_PBKDF2_ITERATIONS, ['encrypt']);
    const plaintext = new TextEncoder().encode(JSON.stringify(payloadObj));
    const encryptedBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
    return {
      app: 'Mizan',
      format: 'mizan-encrypted-v1',
      cipher: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: BACKUP_PBKDF2_ITERATIONS,
      exportedAt: new Date().toISOString(),
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(encryptedBuf))
    };
  }

  async function decryptBackupEnvelope(envelope, password) {
    const iters = Math.max(50000, Math.min(500000, Number(envelope.iterations) || BACKUP_PBKDF2_ITERATIONS));
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const key = await deriveAesBackupKey(password, salt, iters, ['decrypt']);
    const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    const rawJson = new TextDecoder().decode(decryptedBuf);
    return safeJsonParse(rawJson);
  }

  function openCryptoModal(mode = 'encrypt', pendingEnvelope = null) {
    if (!dom.cryptoModal) return;
    if (!hasWebCrypto()) {
      showToast('Le chiffrement AES-256 nécessite HTTPS ou localhost (Web Crypto API).');
      return;
    }
    cryptoModalState.mode = mode;
    cryptoModalState.pendingEnvelope = pendingEnvelope;

    if (dom.cryptoPasswordInput) {
      dom.cryptoPasswordInput.value = '';
      dom.cryptoPasswordInput.type = 'password';
    }
    if (dom.cryptoConfirmInput) {
      dom.cryptoConfirmInput.value = '';
      dom.cryptoConfirmInput.type = 'password';
    }
    if (dom.cryptoErrorText) {
      dom.cryptoErrorText.hidden = true;
      dom.cryptoErrorText.textContent = '';
    }

    const isEncrypt = mode === 'encrypt';
    if (dom.cryptoModalTitle) {
      dom.cryptoModalTitle.textContent = isEncrypt ? 'Protéger ma sauvegarde' : 'Déverrouiller la sauvegarde';
    }
    if (dom.cryptoModalDesc) {
      dom.cryptoModalDesc.textContent = isEncrypt
        ? 'Choisissez un mot de passe (6 caractères minimum) pour rendre votre sauvegarde privée et illisible par un tiers.'
        : 'Cette sauvegarde est protégée par un mot de passe. Saisissez-le pour restaurer vos données.';
    }
    if (dom.cryptoConfirmWrap) dom.cryptoConfirmWrap.hidden = !isEncrypt;
    if (dom.btnSubmitCrypto) {
      dom.btnSubmitCrypto.disabled = false;
      dom.btnSubmitCrypto.textContent = isEncrypt ? '🔒 Sauvegarder' : '🔓 Restaurer';
    }

    dom.cryptoModal.hidden = false;
    setTimeout(() => dom.cryptoPasswordInput && dom.cryptoPasswordInput.focus(), 60);
  }

  function closeCryptoModal() {
    if (!dom.cryptoModal) return;
    dom.cryptoModal.hidden = true;
    cryptoModalState.pendingEnvelope = null;
    if (dom.cryptoPasswordInput) dom.cryptoPasswordInput.value = '';
    if (dom.cryptoConfirmInput) dom.cryptoConfirmInput.value = '';
  }

  function showCryptoError(msg) {
    if (!dom.cryptoErrorText) return;
    dom.cryptoErrorText.textContent = msg;
    dom.cryptoErrorText.hidden = false;
  }

  function promptConfirmImportSource(source, label = 'JSON') {
    if (!source || !Array.isArray(source.tasks)) {
      showToast('Sauvegarde invalide : aucune liste de tâches trouvée.');
      return;
    }
    const importedTasks = source.tasks.map(sanitizeTask).filter(Boolean);
    openConfirmDialog({
      title: 'Restaurer une sauvegarde',
      message: `Cette sauvegarde contient ${importedTasks.length} tâche(s). Souhaitez-vous remplacer vos données actuelles ou fusionner les tâches ?`,
      buttons: [
        { label: 'Annuler', className: 'btn-secondary' },
        {
          label: 'Fusionner',
          className: 'btn-secondary',
          onClick: () => applyImportedData(source, importedTasks, 'merge')
        },
        {
          label: 'Remplacer',
          className: 'btn-primary',
          onClick: () => applyImportedData(source, importedTasks, 'replace')
        }
      ]
    });
  }

  async function handleCryptoFormSubmit(event) {
    event.preventDefault();
    const pwd = dom.cryptoPasswordInput ? dom.cryptoPasswordInput.value : '';
    if (dom.cryptoErrorText) dom.cryptoErrorText.hidden = true;

    if (cryptoModalState.mode === 'encrypt') {
      const confirmPwd = dom.cryptoConfirmInput ? dom.cryptoConfirmInput.value : '';
      if (pwd.length < 6) {
        showCryptoError('Le mot de passe doit contenir au moins 6 caractères.');
        return;
      }
      if (pwd !== confirmPwd) {
        showCryptoError('Les deux mots de passe ne correspondent pas.');
        return;
      }
      if (dom.btnSubmitCrypto) {
        dom.btnSubmitCrypto.disabled = true;
        dom.btnSubmitCrypto.textContent = 'Chiffrement...';
      }
      try {
        const envelope = await encryptBackupPayload(buildSanitizedExportPayload(), pwd);
        downloadJsonBlob(envelope, `mizan-sauvegarde-protegee-${formatDateKey()}.json`);
        closeCryptoModal();
        showToast('Sauvegarde protégée téléchargée !');
        triggerVibration(22);
      } catch (err) {
        console.warn('Erreur chiffrement :', err);
        showCryptoError('Impossible de créer la sauvegarde protégée sur cet appareil.');
        if (dom.btnSubmitCrypto) {
          dom.btnSubmitCrypto.disabled = false;
          dom.btnSubmitCrypto.textContent = '🔒 Sauvegarder';
        }
      }
      return;
    }

    // Mode déchiffrement
    if (!pwd) {
      showCryptoError('Veuillez saisir votre mot de passe.');
      return;
    }
    if (dom.btnSubmitCrypto) {
      dom.btnSubmitCrypto.disabled = true;
      dom.btnSubmitCrypto.textContent = 'Vérification...';
    }
    try {
      const decrypted = await decryptBackupEnvelope(cryptoModalState.pendingEnvelope, pwd);
      const source = decrypted && decrypted.data && typeof decrypted.data === 'object' ? decrypted.data : decrypted;
      closeCryptoModal();
      promptConfirmImportSource(source, 'protégée');
    } catch (_) {
      showCryptoError('Mot de passe incorrect ou fichier endommagé.');
      if (dom.btnSubmitCrypto) {
        dom.btnSubmitCrypto.disabled = false;
        dom.btnSubmitCrypto.textContent = '🔓 Restaurer';
      }
    }
  }

  function exportDataAsJson() {
    const payload = buildSanitizedExportPayload();
    downloadJsonBlob(payload, `mizan-diagnostic-${formatDateKey()}.json`);
    showToast('Export JSON brut téléchargé (Admin · code PIN exclu).');
  }

  function handleImportFileSelected(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = ''; // Permet de réimporter le même fichier si besoin
    if (!file) return;

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      showToast('Fichier trop volumineux (limite de sécurité : 2 Mo).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = safeJsonParse(String(reader.result || ''));
        if (
          parsed &&
          (parsed.format === 'mizan-encrypted-v1' || parsed.format === 'ma-journee-encrypted-v1') &&
          typeof parsed.salt === 'string' &&
          typeof parsed.iv === 'string' &&
          typeof parsed.ciphertext === 'string'
        ) {
          openCryptoModal('decrypt', parsed);
          return;
        }
        const source = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        promptConfirmImportSource(source, 'JSON');
      } catch (error) {
        console.warn('Erreur import JSON :', error);
        showToast('Impossible de lire ce fichier de sauvegarde.');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  async function wipeAllLocalData(opts = {}) {
    stopAdhan();
    stopAmbientSound();
    stopDuaSpeech(true);
    stopCoachAudio();
    stopQuranRecitation(true);

    if (cloudAutoSyncTimer) {
      clearTimeout(cloudAutoSyncTimer);
      cloudAutoSyncTimer = null;
    }

    if (!opts.skipLogout && cloudSession?.access_token && navigator.onLine) {
      try {
        await supabaseAuthFetch('/auth/v1/logout', {
          headers: { Authorization: `Bearer ${cloudSession.access_token}` }
        });
      } catch (_) {}
    }

    cancelPendingStateSave();
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    try { localStorage.removeItem(PIN_GUARD_KEY); } catch (_) {}
    try { localStorage.removeItem(CLOUD_SESSION_KEY); } catch (_) {}
    try { localStorage.removeItem(CLOUD_META_KEY); } catch (_) {}
    cloudSession = null;
    cloudMeta = {
      localUpdatedAt: 0,
      lastSyncedAt: 0,
      lastSyncedUserId: null,
      dirty: false,
      guestDismissed: Boolean(opts.keepOfflineDismissed)
    };
    cloudSyncStatus = 'idle';
    if (opts.keepOfflineDismissed) {
      persistCloudMeta();
    }
    if (typeof caches !== 'undefined') {
      try { await caches.delete(QURAN_USER_CACHE_NAME); } catch (_) {}
      try { await caches.delete(QURAN_VERSES_CACHE_NAME); } catch (_) {}
    }

    quranReciter.cachedKeys.clear();
    quranReciter.cacheLoaded = false;
    state = createDefaultState();
    prayerCache.signature = '';
    invalidateSpiritualRenderCaches();
    saveState({ skipCloudSync: true });
    applyTheme();
    closePinOverlay();
    closeCloudEditNameForm();
    if (dom.privacyCurtain) dom.privacyCurtain.hidden = true;
    renderAll();
    renderCloudAccountUI();
    syncNativeAlarms(true);
    switchView('today');
    if (!opts.silent) {
      showToast('Toutes les données locales de cet appareil ont été effacées.');
      triggerVibration([25, 45, 25]);
    }
  }

  function promptWipeAllLocalData() {
    openConfirmDialog({
      title: 'Effacer les données locales ?',
      message: 'Cette action supprime toutes vos données stockées sur cet appareil (tâches, statistiques, réglages, code PIN et sourates hors ligne) et vous déconnecte. Votre compte cloud reste intact sauf suppression via « Supprimer mon compte ».',
      buttons: [
        { label: 'Annuler', className: 'btn-secondary' },
        {
          label: 'Tout effacer',
          className: 'btn-danger',
          onClick: () => wipeAllLocalData()
        }
      ]
    });
  }

  function applyImportedData(source, importedTasks, mode, opts = {}) {
    const boundedTasks = Array.isArray(importedTasks) ? importedTasks.slice(0, 300) : [];
    if (mode === 'replace') {
      state.tasks = boundedTasks;
      if (source.stats && typeof source.stats === 'object') {
        const mergedHistory = {};
        if (source.stats.completedByDate && typeof source.stats.completedByDate === 'object') {
          const entries = Object.entries(source.stats.completedByDate)
            .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(v))
            .slice(-450);
          for (const [k, v] of entries) {
            mergedHistory[k] = [...new Set(v.slice(0, 200).map((x) => String(x).slice(0, 64)))];
          }
        }
        state.stats.completedByDate = mergedHistory;
        const importedFocus = {};
        if (source.stats.focusSecondsByDate && typeof source.stats.focusSecondsByDate === 'object') {
          const entries = Object.entries(source.stats.focusSecondsByDate)
            .filter(([k, v]) => /^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(v) && v > 0)
            .slice(-450);
          for (const [k, v] of entries) {
            importedFocus[k] = Math.min(86400, Math.round(v));
          }
        }
        state.stats.focusSecondsByDate = importedFocus;
        state.stats.bestStreak = Number.isFinite(source.stats.bestStreak)
          ? Math.max(0, Math.floor(source.stats.bestStreak))
          : 0;
      }
      if (source.settings && typeof source.settings === 'object') {
        if (source.settings.theme === 'dark' || source.settings.theme === 'light') {
          state.settings.theme = source.settings.theme;
        }
        if (typeof source.settings.soundEnabled === 'boolean') {
          state.settings.soundEnabled = source.settings.soundEnabled;
        }
        if (typeof source.settings.voiceCheersEnabled === 'boolean') {
          state.settings.voiceCheersEnabled = source.settings.voiceCheersEnabled;
        }
        if (['voice', 'chime'].includes(source.settings.coachSoundStyle)) {
          state.settings.coachSoundStyle = source.settings.coachSoundStyle;
        }
        if (typeof source.settings.coachVoiceURI === 'string' && source.settings.coachVoiceURI) {
          state.settings.coachVoiceURI = source.settings.coachVoiceURI;
        }
        if (typeof source.settings.vibrationEnabled === 'boolean') {
          state.settings.vibrationEnabled = source.settings.vibrationEnabled;
        }
        if (typeof source.settings.wakeLockEnabled === 'boolean') {
          state.settings.wakeLockEnabled = source.settings.wakeLockEnabled;
        }
        if (['off', 'rain', 'brown', 'wind'].includes(source.settings.ambientSound)) {
          state.settings.ambientSound = source.settings.ambientSound;
        }
        if (Number.isFinite(source.settings.ambientVolume)) {
          state.settings.ambientVolume = Math.max(0.05, Math.min(1, Number(source.settings.ambientVolume)));
        }
        if (['full', 'fr', 'ar'].includes(source.settings.duaSpeechMode)) {
          state.settings.duaSpeechMode = source.settings.duaSpeechMode;
        }
        if ([0.85, 1, 1.15].includes(Number(source.settings.duaSpeechRate))) {
          state.settings.duaSpeechRate = Number(source.settings.duaSpeechRate);
        }
        if (typeof source.settings.duaLargeText === 'boolean') {
          state.settings.duaLargeText = source.settings.duaLargeText;
        }
        if (['normal', 'comfortable', 'large'].includes(source.settings.fontScale)) {
          state.settings.fontScale = source.settings.fontScale;
        }
        if (['husary', 'afasy', 'abdulbasit', 'sudais', 'minshawi', 'maher', 'ghamdi', 'dosari', 'kurdi', 'ajmi'].includes(source.settings.quranReciterId)) {
          state.settings.quranReciterId = source.settings.quranReciterId;
        }
        if ([0.85, 1, 1.15].includes(Number(source.settings.quranRecitRate))) {
          state.settings.quranRecitRate = Number(source.settings.quranRecitRate);
        }
        if (typeof source.settings.quranAutoplayNext === 'boolean') {
          state.settings.quranAutoplayNext = source.settings.quranAutoplayNext;
        }
        if (['immediate', '120', 'startup'].includes(source.settings.pinAutoLock)) {
          state.settings.pinAutoLock = source.settings.pinAutoLock;
        }
        if (typeof source.settings.privateNotifications === 'boolean') {
          state.settings.privateNotifications = source.settings.privateNotifications;
        }
      }
      if (source.prayers && typeof source.prayers === 'object') {
        state.prayers = sanitizePrayersState(source.prayers);
        prayerCache.signature = '';
      }
      if (source.tasbih && typeof source.tasbih === 'object') {
        state.tasbih = sanitizeTasbihState(source.tasbih);
      }
      if (source.duas && typeof source.duas === 'object') {
        state.duas = sanitizeDuasState(source.duas);
      }
      if (source.quran && typeof source.quran === 'object') {
        state.quran = sanitizeQuranState(source.quran);
      }
      if (source.adhkar && typeof source.adhkar === 'object') {
        state.adhkar = sanitizeAdhkarState(source.adhkar);
      }
      if (source.gratitudes && typeof source.gratitudes === 'object') {
        state.gratitudes = sanitizeGratitudes(source.gratitudes);
      }
    } else {
      // Mode fusion : évite les doublons d'identifiants et plafonne à 300 tâches
      const existingIds = new Set(state.tasks.map((t) => t.id));
      for (const task of boundedTasks) {
        if (state.tasks.length >= 300) break;
        if (existingIds.has(task.id)) {
          task.id = generateId();
        }
        existingIds.add(task.id);
        state.tasks.push(task);
      }

      if (source.stats?.completedByDate && typeof source.stats.completedByDate === 'object') {
        for (const [dateKey, ids] of Object.entries(source.stats.completedByDate)) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey) && Array.isArray(ids)) {
            const merged = new Set([...(state.stats.completedByDate[dateKey] || []), ...ids.map(String)]);
            state.stats.completedByDate[dateKey] = Array.from(merged);
          }
        }
      }
      if (Number.isFinite(source.stats?.bestStreak)) {
        state.stats.bestStreak = Math.max(state.stats.bestStreak, Math.floor(source.stats.bestStreak));
      }
      if (source.duas && Array.isArray(source.duas.favorites)) {
        const cleanImported = sanitizeDuasState(source.duas).favorites;
        state.duas.favorites = [...new Set([...(state.duas.favorites || []), ...cleanImported])];
      }
      if (source.gratitudes && typeof source.gratitudes === 'object') {
        state.gratitudes = { ...sanitizeGratitudes(source.gratitudes), ...(state.gratitudes || {}) };
      }
    }

    state.meta.lastActiveDate = formatDateKey();
    invalidateSpiritualRenderCaches();
    if (!opts.skipSave) {
      saveState();
    }
    if (!opts.skipRender) {
      applyTheme();
      renderAll();
    }
    if (!opts.silent) {
      showToast(`Import réussi (${importedTasks.length} tâche(s)).`);
    }
  }

  /* ==========================================================================
     11. RENDU DE L'INTERFACE
     ========================================================================== */

  function normalizeSearchText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  /** Trie et filtre les tâches (jour Aujourd'hui/Demain, statut, catégorie, recherche insensible aux accents). */
  /* ==========================================================================
     10C. COMPTE MIZAN & SYNCHRONISATION AUTOMATIQUE CLOUD (SUPABASE · OFFLINE-FIRST)
     ========================================================================== */

  const SUPABASE_URL = 'https://cjqflzuaguhpxucgnuvi.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_WcrCWUEyPXkU1tnrGafKwg_HK6sD2vg';
  const CLOUD_DELETE_ACCOUNT_URL = `${SUPABASE_URL}/functions/v1/delete-account`;
  const CLOUD_KHATMA_API_URL = `${SUPABASE_URL}/functions/v1/khatma-api`;
  const CLOUD_REDIRECT_URL = 'https://mouhametsow-hue.github.io/Mizan/';
  const CLOUD_SESSION_KEY = 'mizan_cloud_session_v1';
  const CLOUD_META_KEY = 'mizan_cloud_meta_v1';

  let cloudSession = null;
  let cloudMeta = { localUpdatedAt: 0, lastSyncedAt: 0, lastSyncedUserId: null, dirty: false, guestDismissed: false };
  let cloudSyncStatus = 'idle'; // 'idle' | 'syncing' | 'synced' | 'pending' | 'error'
  let cloudAutoSyncTimer = null;
  let cloudSyncInFlight = false;
  let cloudRefreshPromise = null;
  let cloudAuthMode = 'signup'; // 'signup' | 'signin'
  let cloudAuthMandatory = false;
  let cloudPasswordRecoveryActive = false;

  function loadCloudStorage() {
    try {
      const rawSession = localStorage.getItem(CLOUD_SESSION_KEY);
      if (rawSession) {
        const parsed = safeJsonParse(rawSession);
        if (parsed && parsed.access_token && parsed.user?.id) {
          cloudSession = parsed;
        }
      }
    } catch (_) {
      cloudSession = null;
    }
    try {
      const rawMeta = localStorage.getItem(CLOUD_META_KEY);
      if (rawMeta) {
        const parsed = safeJsonParse(rawMeta);
        if (parsed && typeof parsed === 'object') {
          cloudMeta = {
            localUpdatedAt: Number(parsed.localUpdatedAt) || 0,
            lastSyncedAt: Number(parsed.lastSyncedAt) || 0,
            lastSyncedUserId: typeof parsed.lastSyncedUserId === 'string' ? parsed.lastSyncedUserId : null,
            dirty: Boolean(parsed.dirty),
            guestDismissed: Boolean(parsed.guestDismissed)
          };
        }
      }
    } catch (_) {}
  }

  function persistCloudSession() {
    try {
      if (cloudSession) {
        localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(cloudSession));
      } else {
        localStorage.removeItem(CLOUD_SESSION_KEY);
      }
    } catch (_) {}
  }

  function persistCloudMeta() {
    try {
      localStorage.setItem(CLOUD_META_KEY, JSON.stringify(cloudMeta));
    } catch (_) {}
  }

  function normalizeSupabaseSession(payload) {
    if (!payload || !payload.access_token || !payload.user?.id) return null;
    const u = payload.user;
    const metaName = (u.user_metadata && typeof u.user_metadata.full_name === 'string')
      ? u.user_metadata.full_name.trim().slice(0, 40)
      : '';
    const expiresAt = Number(payload.expires_at)
      ? Number(payload.expires_at) * 1000
      : Date.now() + (Number(payload.expires_in) || 3600) * 1000;
    return {
      access_token: String(payload.access_token),
      refresh_token: payload.refresh_token ? String(payload.refresh_token) : '',
      expires_at: expiresAt,
      user: {
        id: String(u.id),
        email: String(u.email || ''),
        name: metaName
      }
    };
  }

  function translateSupabaseError(rawMsg) {
    const msg = String(rawMsg || '').toLowerCase();
    if (!navigator.onLine || msg.includes('failed to fetch') || msg.includes('network')) {
      return 'Connexion internet indisponible. Réessayez dès que vous êtes en ligne.';
    }
    if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
      return 'Adresse email ou mot de passe incorrect.';
    }
    if (msg.includes('email not confirmed')) {
      return 'Confirmez d\'abord votre adresse email via le lien reçu dans votre boîte mail (ou spams).';
    }
    if (msg.includes('user already registered') || msg.includes('already been registered')) {
      return 'Un compte existe déjà avec cet email. Passez sur l\'onglet « Connexion ».';
    }
    if (msg.includes('password should be at least') || msg.includes('weak_password')) {
      return 'Le mot de passe doit contenir au moins 6 caractères.';
    }
    if (msg.includes('unable to validate email') || msg.includes('invalid email')) {
      return 'Veuillez saisir une adresse email valide.';
    }
    if (msg.includes('rate limit') || msg.includes('too many requests')) {
      return 'Trop de tentatives. Patientez quelques instants avant de réessayer.';
    }
    return rawMsg || 'Une erreur est survenue. Réessayez dans un instant.';
  }

  async function supabaseAuthFetch(path, options = {}) {
    const headers = {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    const resp = await fetch(`${SUPABASE_URL}${path}`, {
      method: options.method || 'POST',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const text = await resp.text();
    let json = null;
    try { json = text ? safeJsonParse(text) : null; } catch (_) {}
    if (!resp.ok) {
      const errMsg = json?.msg || json?.error_description || json?.message || json?.error || `HTTP ${resp.status}`;
      const err = new Error(errMsg);
      err.status = resp.status;
      throw err;
    }
    return json;
  }

  async function getValidCloudSession() {
    if (!cloudSession) return null;
    if (Date.now() < (cloudSession.expires_at - 90000)) {
      return cloudSession;
    }
    if (!cloudSession.refresh_token) {
      return cloudSession;
    }
    // Verrou anti-course : évite deux refresh simultanés avec le même refresh_token à usage unique
    if (cloudRefreshPromise) {
      return cloudRefreshPromise;
    }
    cloudRefreshPromise = (async () => {
      try {
        const refreshed = await supabaseAuthFetch('/auth/v1/token?grant_type=refresh_token', {
          body: { refresh_token: cloudSession.refresh_token }
        });
        const normalized = normalizeSupabaseSession(refreshed);
        if (normalized) {
          cloudSession = normalized;
          persistCloudSession();
          return cloudSession;
        }
      } catch (err) {
        if (err && (err.status === 400 || err.status === 401)) {
          cloudSession = null;
          persistCloudSession();
          cloudSyncStatus = 'error';
          renderCloudAccountUI();
          return null;
        }
      } finally {
        cloudRefreshPromise = null;
      }
      return cloudSession;
    })();
    return cloudRefreshPromise;
  }

  function hasMeaningfulLocalProgress() {
    if (!state) return false;
    const hasTasks = Array.isArray(state.tasks) && state.tasks.length > 0;
    const hasStats = Object.keys(state.stats?.completedByDate || {}).length > 0;
    const hasPrayers = Object.keys(state.prayers?.completedByDate || {}).length > 0;
    const hasQuran = (state.quran?.page || 1) > 1 || (state.quran?.readDates || []).length > 0 || (state.quran?.favorites || []).length > 0;
    const hasTasbih = (state.tasbih?.totalToday || 0) > 0 || (state.tasbih?.count || 0) > 0;
    const hasDuas = (state.duas?.favorites || []).length > 0;
    const hasGratitude = Object.keys(state.gratitudes || {}).length > 0;
    return hasTasks || hasStats || hasPrayers || hasQuran || hasTasbih || hasDuas || hasGratitude;
  }

  function detectClientTelemetry() {
    const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
    const isNative = isNativeCapacitor();
    const isStandalone = Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || Boolean(window.navigator && window.navigator.standalone);
    let platform = 'Web PC';
    if (isNative) {
      platform = 'Android APK';
    } else if (/iPhone|iPad|iPod/i.test(ua)) {
      platform = isStandalone ? 'iPhone PWA' : 'iPhone Safari';
    } else if (/Android/i.test(ua)) {
      platform = isStandalone ? 'Android PWA' : 'Android Web';
    }
    const brand = (isNative && nativeNotifState.manufacturer)
      ? String(nativeNotifState.manufacturer).trim().slice(0, 32)
      : '';
    return {
      appVersion: APP_BUILD_VERSION,
      platform,
      brand: brand || null,
      updatedAt: Date.now()
    };
  }

  function buildCloudStateSnapshot() {
    const cloned = safeJsonParse(JSON.stringify(state));
    if (cloned?.settings) {
      delete cloned.settings.pinHash; // Le code PIN reste 100 % local sur l'appareil
    }
    if (cloned) {
      cloned.activeTimer = null; // Le chronomètre en cours est propre à l'appareil actif
      cloned.meta = { ...(cloned.meta || {}), client: detectClientTelemetry() };
    }
    return cloned;
  }

  /** Réinitialise l'état local de l'appareil pour éviter toute fuite entre deux comptes. */
  function resetLocalDeviceStateForAccountBoundary() {
    stopAdhan();
    stopAmbientSound();
    stopDuaSpeech(true);
    stopCoachAudio();
    stopQuranRecitation(true);
    cancelPendingStateSave();
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    try { localStorage.removeItem(PIN_GUARD_KEY); } catch (_) {}
    state = createDefaultState();
    prayerCache.signature = '';
    invalidateSpiritualRenderCaches();
    saveState({ skipCloudSync: true });
    closePinOverlay();
    if (dom.privacyCurtain) dom.privacyCurtain.hidden = true;
    applyTheme();
    renderAll();
    syncNativeAlarms(true);
  }

  function applyCloudStateSnapshot(remoteState, remoteTimestamp) {
    if (!remoteState || typeof remoteState !== 'object') return false;
    if (cloudAutoSyncTimer) {
      clearTimeout(cloudAutoSyncTimer);
      cloudAutoSyncTimer = null;
    }
    const importedTasks = Array.isArray(remoteState.tasks)
      ? remoteState.tasks.map(sanitizeTask).filter(Boolean)
      : [];
    applyImportedData(remoteState, importedTasks, 'replace', {
      silent: true,
      skipSave: true,
      skipRender: true
    });
    cloudMeta.localUpdatedAt = Number(remoteTimestamp) || Date.now();
    cloudMeta.lastSyncedAt = Date.now();
    cloudMeta.lastSyncedUserId = cloudSession?.user?.id || null;
    cloudMeta.dirty = false;
    cloudMeta.guestDismissed = false;
    persistCloudMeta();
    invalidateSpiritualRenderCaches();
    saveState({ skipCloudSync: true });
    applyTheme();
    renderAll();
    syncNativeAlarms(true);
    return true;
  }

  /** Envoie immédiatement une modification en attente si l'utilisateur ferme l'app avant le délai de 2,5 s. */
  function flushPendingCloudSyncKeepalive() {
    if (!cloudMeta.dirty || cloudSyncInFlight) return;
    if (!cloudSession?.user?.id || !cloudSession?.access_token || !navigator.onLine) return;
    if (Date.now() >= (cloudSession.expires_at - 15000)) return;
    if (cloudMeta.lastSyncedUserId && cloudMeta.lastSyncedUserId !== cloudSession.user.id) return;

    if (cloudAutoSyncTimer) {
      clearTimeout(cloudAutoSyncTimer);
      cloudAutoSyncTimer = null;
    }
    const uid = cloudSession.user.id;
    const nowTs = Math.max(Date.now(), cloudMeta.localUpdatedAt || 0);
    const snapshot = buildCloudStateSnapshot();
    try {
      fetch(`${SUPABASE_URL}/rest/v1/mizan_user_state?on_conflict=user_id`, {
        method: 'POST',
        keepalive: true,
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${cloudSession.access_token}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify({
          user_id: uid,
          state_json: snapshot,
          client_updated_at: nowTs,
          updated_at: new Date().toISOString()
        })
      }).then((res) => {
        if (res && res.ok) {
          cloudMeta.localUpdatedAt = nowTs;
          cloudMeta.lastSyncedAt = Date.now();
          cloudMeta.lastSyncedUserId = uid;
          cloudMeta.dirty = false;
          persistCloudMeta();
        }
      }).catch(() => {});
    } catch (_) {}
  }

  function formatSyncHourLabel(ts) {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    } catch (_) {
      return '';
    }
  }

  function renderCloudAccountUI() {
    const signedIn = Boolean(cloudSession && cloudSession.user?.id);
    const name = signedIn
      ? (cloudSession.user.name || (cloudSession.user.email || 'Mizan').split('@')[0])
      : '';
    const initial = signedIn ? (name.trim()[0] || 'M').toUpperCase() : 'M';

    // Bouton rapide Compte dans l'en-tête (affiche uniquement la première lettre du nom une fois connecté)
    if (dom.btnHeaderAccount) {
      dom.btnHeaderAccount.classList.toggle('is-signed-in', signedIn);
      dom.btnHeaderAccount.setAttribute(
        'aria-label',
        signedIn ? `Mon compte Mizan (${name})` : 'Créer un compte ou se connecter'
      );
      dom.btnHeaderAccount.title = signedIn ? `Compte connecté : ${name}` : 'Créer un compte / Connexion';
    }
    if (dom.headerAccountSvg) {
      dom.headerAccountSvg.style.display = signedIn ? 'none' : '';
    }
    if (dom.headerAccountInitial) {
      dom.headerAccountInitial.hidden = !signedIn;
      dom.headerAccountInitial.textContent = initial;
    }

    if (dom.cloudAccountCard) dom.cloudAccountCard.hidden = !signedIn;
    if (!signedIn) return;

    if (dom.cloudAvatarInitial) dom.cloudAvatarInitial.textContent = initial;
    if (dom.cloudUserName) dom.cloudUserName.textContent = name;
    if (dom.cloudUserEmail) dom.cloudUserEmail.textContent = cloudSession.user.email || '';

    if (dom.cloudSyncPill) {
      dom.cloudSyncPill.classList.remove('is-synced', 'is-syncing', 'is-pending', 'is-error');
      if (cloudSyncStatus === 'syncing') {
        dom.cloudSyncPill.classList.add('is-syncing');
        dom.cloudSyncPill.textContent = '↻ Synchronisation...';
      } else if (!navigator.onLine || cloudMeta.dirty) {
        dom.cloudSyncPill.classList.add('is-pending');
        dom.cloudSyncPill.textContent = !navigator.onLine
          ? '☁ Hors ligne · sync auto dès le retour internet'
          : '☁ Sauvegarde auto imminente...';
      } else if (cloudSyncStatus === 'error') {
        dom.cloudSyncPill.classList.add('is-error');
        dom.cloudSyncPill.textContent = '⚠ Reconnexion requise';
      } else {
        dom.cloudSyncPill.classList.add('is-synced');
        const t = formatSyncHourLabel(cloudMeta.lastSyncedAt);
        dom.cloudSyncPill.textContent = t ? `✓ Sauvegardé auto · ${t}` : '✓ Sauvegarde auto active';
      }
    }
  }

  function markCloudStateDirty() {
    cloudMeta.localUpdatedAt = Date.now();
    if (cloudSession?.user?.id) {
      cloudMeta.dirty = true;
      persistCloudMeta();
      renderCloudAccountUI();
      scheduleCloudAutoSync();
    } else {
      persistCloudMeta();
    }
  }

  function scheduleCloudAutoSync(delayMs = 2500) {
    if (!cloudSession?.user?.id) return;
    if (cloudAutoSyncTimer) clearTimeout(cloudAutoSyncTimer);
    cloudAutoSyncTimer = setTimeout(() => {
      cloudAutoSyncTimer = null;
      syncCloudState({ mode: 'push' });
    }, delayMs);
  }

  /**
   * Synchronisation bidirectionnelle automatique Offline-First avec Supabase (RLS).
   * - mode 'login'  : connexion sur un appareil (restaure le cloud s'il existe, sinon envoie le local)
   * - mode 'push'   : envoi silencieux après modification locale
   * - mode 'auto'   : démarrage / retour premier plan / retour réseau
   * - mode 'manual' : clic sur le bouton Synchroniser
   */
  async function syncCloudState({ mode = 'auto' } = {}) {
    if (!cloudSession?.user?.id) return false;
    if (!navigator.onLine) {
      cloudSyncStatus = 'pending';
      renderCloudAccountUI();
      if (mode === 'manual') showToast('Hors ligne : synchronisation automatique dès le retour d\'internet.');
      return false;
    }
    if (cloudSyncInFlight) return false;

    cloudSyncInFlight = true;
    cloudSyncStatus = 'syncing';
    renderCloudAccountUI();

    try {
      const session = await getValidCloudSession();
      if (!session) return false;
      const uid = session.user.id;
      const authHeaders = {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${session.access_token}`
      };

      const fetchRemote = async () => {
        const res = await fetch(
          `${SUPABASE_URL}/rest/v1/mizan_user_state?user_id=eq.${encodeURIComponent(uid)}&select=state_json,client_updated_at`,
          { method: 'GET', headers: authHeaders }
        );
        if (!res.ok) throw new Error(`Sync lecture HTTP ${res.status}`);
        const rows = await res.json();
        return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      };

      const pushLocal = async () => {
        const nowTs = Math.max(Date.now(), cloudMeta.localUpdatedAt || 0);
        const snapshot = buildCloudStateSnapshot();
        const res = await fetch(
          `${SUPABASE_URL}/rest/v1/mizan_user_state?on_conflict=user_id`,
          {
            method: 'POST',
            headers: {
              ...authHeaders,
              'Content-Type': 'application/json',
              Prefer: 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify({
              user_id: uid,
              state_json: snapshot,
              client_updated_at: nowTs,
              updated_at: new Date().toISOString()
            })
          }
        );
        if (!res.ok) throw new Error(`Sync écriture HTTP ${res.status}`);
        cloudMeta.localUpdatedAt = nowTs;
        cloudMeta.lastSyncedAt = Date.now();
        cloudMeta.lastSyncedUserId = uid;
        cloudMeta.dirty = false;
        persistCloudMeta();
      };

      if (mode === 'push' && cloudMeta.lastSyncedUserId === uid) {
        await pushLocal();
      } else {
        const remote = await fetchRemote();
        const remoteTs = Number(remote?.client_updated_at) || 0;
        const hasRemote = Boolean(remote && remote.state_json && typeof remote.state_json === 'object' && Object.keys(remote.state_json).length > 0);
        const sameUserDevice = cloudMeta.lastSyncedUserId === uid;
        const otherUserOnDevice = Boolean(cloudMeta.lastSyncedUserId && cloudMeta.lastSyncedUserId !== uid);
        const localHasData = hasMeaningfulLocalProgress();

        if (mode === 'login') {
          cloudMeta.guestDismissed = false;
          if (hasRemote && (otherUserOnDevice || !sameUserDevice || !localHasData || remoteTs >= (cloudMeta.localUpdatedAt || 0))) {
            applyCloudStateSnapshot(remote.state_json, remoteTs);
            const greetName = session.user.name ? ` ${session.user.name.split(/\s+/)[0]}` : '';
            showToast(`Bon retour${greetName} ! Votre progression a été restaurée.`);
          } else {
            // Sécurité isolation : ne jamais envoyer les données d'un ancien compte vers un nouveau compte
            if (otherUserOnDevice) {
              resetLocalDeviceStateForAccountBoundary();
            }
            await pushLocal();
            showToast('Compte connecté ! Sauvegarde automatique activée.');
          }
        } else {
          if (hasRemote && remoteTs > (cloudMeta.localUpdatedAt || 0) && (!cloudMeta.dirty || !sameUserDevice)) {
            applyCloudStateSnapshot(remote.state_json, remoteTs);
            if (mode === 'manual') showToast('Progression mise à jour depuis votre compte.');
          } else if (cloudMeta.dirty || !hasRemote || !sameUserDevice) {
            if (otherUserOnDevice && !hasRemote) {
              resetLocalDeviceStateForAccountBoundary();
            }
            await pushLocal();
            if (mode === 'manual') showToast('Progression synchronisée avec votre compte !');
          } else {
            cloudMeta.lastSyncedAt = Date.now();
            persistCloudMeta();
            if (mode === 'manual') showToast('Votre compte est déjà à jour.');
          }
        }
      }

      cloudSyncStatus = 'synced';
      renderCloudAccountUI();
      renderHeaderAndProgress();
      return true;
    } catch (err) {
      console.warn('Erreur synchronisation cloud :', err);
      cloudSyncStatus = 'pending';
      renderCloudAccountUI();
      if (mode === 'manual') {
        showToast('Synchronisation reportée — réessayez dans un instant.');
      }
      return false;
    } finally {
      cloudSyncInFlight = false;
    }
  }

  function setCloudAuthMode(mode) {
    cloudAuthMode = mode === 'signin' ? 'signin' : 'signup';
    const isSignup = cloudAuthMode === 'signup';
    if (dom.cloudAuthTabs) {
      dom.cloudAuthTabs.forEach((tab) => {
        const active = tab.dataset.cloudMode === cloudAuthMode;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
      });
    }
    if (dom.cloudNameGroup) dom.cloudNameGroup.hidden = !isSignup;
    if (dom.btnCloudForgot) dom.btnCloudForgot.hidden = isSignup;
    if (dom.cloudPasswordLabel) {
      dom.cloudPasswordLabel.textContent = isSignup ? 'Choisissez un mot de passe' : 'Votre mot de passe';
    }
    if (dom.cloudPasswordInput) {
      dom.cloudPasswordInput.autocomplete = isSignup ? 'new-password' : 'current-password';
    }
    if (dom.cloudAuthTitle) {
      dom.cloudAuthTitle.textContent = isSignup ? 'Bienvenue sur Mizan' : 'Bon retour sur Mizan';
    }
    if (dom.cloudAuthDesc) {
      dom.cloudAuthDesc.textContent = isSignup
        ? 'Votre compagnon quotidien : tâches, horaires de prière, Adhan et Coran.'
        : 'Connectez-vous pour retrouver immédiatement toute votre progression.';
    }
    if (dom.btnSubmitCloudAuth) {
      dom.btnSubmitCloudAuth.textContent = isSignup
        ? 'Créer mon compte et commencer →'
        : 'Entrer dans mon compte →';
    }
    if (dom.cloudSwitchText) {
      dom.cloudSwitchText.textContent = isSignup
        ? 'Vous avez déjà un compte ?'
        : 'Première visite sur Mizan ?';
    }
    if (dom.btnCloudSwitchMode) {
      dom.btnCloudSwitchMode.textContent = isSignup ? 'Se connecter' : 'Créer un compte gratuit';
    }
    if (dom.cloudAuthError) dom.cloudAuthError.hidden = true;
    if (dom.cloudAuthInfo) dom.cloudAuthInfo.hidden = true;
  }

  function openCloudAuthModal(defaultMode = 'signup', opts = {}) {
    if (!dom.cloudAuthModal) return;
    cloudAuthMandatory = Boolean(opts.mandatory);
    dom.cloudAuthModal.classList.toggle('is-onboarding', cloudAuthMandatory);
    if (dom.btnCancelCloudAuth) dom.btnCancelCloudAuth.hidden = cloudAuthMandatory;
    if (dom.btnCloudSkipOffline) dom.btnCloudSkipOffline.hidden = Boolean(cloudSession?.user?.id);

    setCloudAuthMode(defaultMode);
    if (dom.cloudPasswordInput) {
      dom.cloudPasswordInput.value = '';
      dom.cloudPasswordInput.type = 'password';
    }
    if (dom.btnSubmitCloudAuth) dom.btnSubmitCloudAuth.disabled = false;
    dom.cloudAuthModal.hidden = false;
    setTimeout(() => {
      if (cloudAuthMode === 'signup' && dom.cloudNameInput) {
        dom.cloudNameInput.focus();
      } else {
        dom.cloudEmailInput?.focus();
      }
    }, 60);
  }

  function closeCloudAuthModal(force = false) {
    if (!dom.cloudAuthModal) return;
    if (cloudAuthMandatory && !force) return;
    cloudAuthMandatory = false;
    dom.cloudAuthModal.classList.remove('is-onboarding');
    dom.cloudAuthModal.hidden = true;
    if (dom.cloudPasswordInput) dom.cloudPasswordInput.value = '';
    if (isNativeCapacitor()) {
      setTimeout(() => {
        maybeOpenAndroidAdhanSetup();
        maybePromptNativeNotificationPermission();
      }, 250);
    }
  }

  function openCloudPasswordModal(isRecovery = false) {
    if (!dom.cloudPasswordModal || !cloudSession?.user?.id) return;
    cloudPasswordRecoveryActive = Boolean(isRecovery);
    if (dom.cloudPwdModalTitle) {
      dom.cloudPwdModalTitle.textContent = isRecovery ? 'Définir un nouveau mot de passe' : 'Changer le mot de passe';
    }
    if (dom.cloudPwdModalDesc) {
      dom.cloudPwdModalDesc.textContent = isRecovery
        ? 'Votre connexion est rétablie. Choisissez maintenant votre nouveau mot de passe Mizan.'
        : 'Choisissez un nouveau mot de passe d\'au moins 6 caractères pour sécuriser votre compte.';
    }
    if (dom.cloudNewPwdInput) {
      dom.cloudNewPwdInput.value = '';
      dom.cloudNewPwdInput.type = 'password';
    }
    if (dom.cloudConfirmPwdInput) {
      dom.cloudConfirmPwdInput.value = '';
      dom.cloudConfirmPwdInput.type = 'password';
    }
    if (dom.cloudPwdError) {
      dom.cloudPwdError.hidden = true;
      dom.cloudPwdError.textContent = '';
    }
    if (dom.btnSubmitCloudPwd) {
      dom.btnSubmitCloudPwd.disabled = false;
      dom.btnSubmitCloudPwd.textContent = 'Enregistrer';
    }
    dom.cloudPasswordModal.hidden = false;
    setTimeout(() => dom.cloudNewPwdInput?.focus(), 60);
  }

  function closeCloudPasswordModal() {
    if (!dom.cloudPasswordModal) return;
    cloudPasswordRecoveryActive = false;
    dom.cloudPasswordModal.hidden = true;
    if (dom.cloudNewPwdInput) dom.cloudNewPwdInput.value = '';
    if (dom.cloudConfirmPwdInput) dom.cloudConfirmPwdInput.value = '';
  }

  async function handleCloudPasswordSubmit(e) {
    e.preventDefault();
    if (!cloudSession?.user?.id) return;
    const pwd = dom.cloudNewPwdInput?.value || '';
    const confirmPwd = dom.cloudConfirmPwdInput?.value || '';
    if (dom.cloudPwdError) dom.cloudPwdError.hidden = true;

    const showErr = (msg) => {
      if (dom.cloudPwdError) {
        dom.cloudPwdError.textContent = msg;
        dom.cloudPwdError.hidden = false;
      }
    };

    if (pwd.length < 6) {
      showErr('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (pwd !== confirmPwd) {
      showErr('Les deux mots de passe ne correspondent pas.');
      return;
    }
    if (!navigator.onLine) {
      showErr('Connexion internet requise pour modifier votre mot de passe.');
      return;
    }

    if (dom.btnSubmitCloudPwd) {
      dom.btnSubmitCloudPwd.disabled = true;
      dom.btnSubmitCloudPwd.textContent = 'Enregistrement...';
    }
    try {
      const session = await getValidCloudSession();
      if (!session) throw new Error('Session expirée. Reconnectez-vous.');
      await supabaseAuthFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: { password: pwd }
      });
      closeCloudPasswordModal();
      showToast('Mot de passe mis à jour avec succès !');
      triggerVibration(22);
    } catch (err) {
      showErr(translateSupabaseError(err?.message));
    } finally {
      if (dom.btnSubmitCloudPwd) {
        dom.btnSubmitCloudPwd.disabled = false;
        dom.btnSubmitCloudPwd.textContent = 'Enregistrer';
      }
    }
  }

  function promptDeleteCloudAccount() {
    if (!cloudSession?.user?.id) return;
    if (!navigator.onLine) {
      showToast('Connexion internet requise pour supprimer définitivement votre compte.');
      return;
    }
    const emailLabel = cloudSession.user.email || 'ce compte';
    openConfirmDialog({
      title: 'Supprimer définitivement mon compte ?',
      message: `Cette action supprime immédiatement et de manière irréversible le compte (${emailLabel}), sa sauvegarde cloud et toutes les données locales sur ce téléphone.`,
      buttons: [
        { label: 'Annuler', className: 'btn-secondary' },
        {
          label: 'Supprimer définitivement',
          className: 'btn-danger',
          onClick: () => deleteCloudAccount()
        }
      ]
    });
  }

  async function deleteCloudAccount() {
    if (!cloudSession?.user?.id) return;
    if (!navigator.onLine) {
      showToast('Connexion internet requise pour supprimer votre compte.');
      return;
    }
    if (dom.btnCloudDeleteAccount) {
      dom.btnCloudDeleteAccount.disabled = true;
      dom.btnCloudDeleteAccount.textContent = 'Suppression...';
    }
    try {
      const session = await getValidCloudSession();
      if (!session) throw new Error('Session expirée. Reconnectez-vous d\'abord.');
      const res = await fetch(CLOUD_DELETE_ACCOUNT_URL, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || `HTTP ${res.status}`);
      }
      await wipeAllLocalData({ skipLogout: true, silent: true });
      showToast('Votre compte et toutes vos données ont été supprimés définitivement.');
      triggerVibration([25, 45, 25]);
      openCloudAuthModal('signup', { mandatory: true });
    } catch (err) {
      showToast(translateSupabaseError(err?.message));
    } finally {
      if (dom.btnCloudDeleteAccount) {
        dom.btnCloudDeleteAccount.disabled = false;
        dom.btnCloudDeleteAccount.textContent = 'Supprimer mon compte';
      }
    }
  }

  function openCloudEditNameForm() {
    if (!dom.cloudEditNameForm || !cloudSession?.user?.id) return;
    const current = cloudSession.user.name || (cloudSession.user.email || '').split('@')[0];
    if (dom.cloudEditNameInput) {
      dom.cloudEditNameInput.value = current;
    }
    dom.cloudEditNameForm.hidden = false;
    if (dom.btnCloudEditName) dom.btnCloudEditName.hidden = true;
    setTimeout(() => {
      dom.cloudEditNameInput?.focus();
      dom.cloudEditNameInput?.select();
    }, 40);
  }

  function closeCloudEditNameForm() {
    if (dom.cloudEditNameForm) dom.cloudEditNameForm.hidden = true;
    if (dom.btnCloudEditName) dom.btnCloudEditName.hidden = false;
  }

  async function handleCloudSaveNameSubmit(e) {
    e.preventDefault();
    if (!cloudSession?.user?.id) return;
    const newName = (dom.cloudEditNameInput?.value || '').trim().slice(0, 40);
    if (newName.length < 2) {
      showToast('Veuillez saisir au moins 2 caractères pour votre nom.');
      return;
    }
    if (!navigator.onLine) {
      showToast('Connexion internet requise pour enregistrer le nouveau nom.');
      return;
    }
    if (dom.btnCloudSaveName) {
      dom.btnCloudSaveName.disabled = true;
      dom.btnCloudSaveName.textContent = '...';
    }
    try {
      const session = await getValidCloudSession();
      if (!session) throw new Error('Session expirée. Reconnectez-vous.');
      await supabaseAuthFetch('/auth/v1/user', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: { data: { full_name: newName } }
      });
      cloudSession.user.name = newName;
      persistCloudSession();
      closeCloudEditNameForm();
      renderCloudAccountUI();
      renderHeaderAndProgress();
      showToast(`Nom du compte mis à jour : ${newName}`);
      triggerVibration(18);
    } catch (err) {
      showToast(translateSupabaseError(err?.message));
    } finally {
      if (dom.btnCloudSaveName) {
        dom.btnCloudSaveName.disabled = false;
        dom.btnCloudSaveName.textContent = 'OK';
      }
    }
  }

  function showCloudAuthError(msg) {
    if (dom.cloudAuthInfo) dom.cloudAuthInfo.hidden = true;
    if (dom.cloudAuthError) {
      dom.cloudAuthError.textContent = msg;
      dom.cloudAuthError.hidden = false;
    }
  }

  function showCloudAuthInfo(msg) {
    if (dom.cloudAuthError) dom.cloudAuthError.hidden = true;
    if (dom.cloudAuthInfo) {
      dom.cloudAuthInfo.textContent = msg;
      dom.cloudAuthInfo.hidden = false;
    }
  }

  async function handleCloudAuthSubmit(e) {
    e.preventDefault();
    if (dom.cloudAuthError) dom.cloudAuthError.hidden = true;
    if (dom.cloudAuthInfo) dom.cloudAuthInfo.hidden = true;

    const email = (dom.cloudEmailInput?.value || '').trim().toLowerCase();
    const password = dom.cloudPasswordInput?.value || '';
    const fullName = (dom.cloudNameInput?.value || '').trim().slice(0, 40);

    if (cloudAuthMode === 'signup' && fullName.length < 2) {
      showCloudAuthError('Veuillez saisir votre nom ou prénom (2 caractères minimum).');
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showCloudAuthError('Veuillez saisir une adresse email valide.');
      return;
    }
    if (password.length < 6) {
      showCloudAuthError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (!navigator.onLine) {
      showCloudAuthError('Connexion internet requise pour vous connecter ou créer un compte.');
      return;
    }

    if (dom.btnSubmitCloudAuth) {
      dom.btnSubmitCloudAuth.disabled = true;
      dom.btnSubmitCloudAuth.textContent = cloudAuthMode === 'signup' ? 'Création...' : 'Connexion...';
    }

    try {
      if (cloudAuthMode === 'signup') {
        const res = await supabaseAuthFetch(`/auth/v1/signup?redirect_to=${encodeURIComponent(CLOUD_REDIRECT_URL)}`, {
          body: {
            email,
            password,
            data: fullName ? { full_name: fullName } : {}
          }
        });
        const session = normalizeSupabaseSession(res);
        if (session) {
          cloudSession = session;
          persistCloudSession();
          closeCloudAuthModal(true);
          renderCloudAccountUI();
          renderHeaderAndProgress();
          await syncCloudState({ mode: 'login' });
        } else {
          setCloudAuthMode('signin');
          showCloudAuthInfo('Compte créé ! Ouvrez l\'email de confirmation reçu (vérifiez aussi vos spams), cliquez sur le lien, puis connectez-vous ci-dessous.');
        }
      } else {
        const res = await supabaseAuthFetch('/auth/v1/token?grant_type=password', {
          body: { email, password }
        });
        const session = normalizeSupabaseSession(res);
        if (!session) throw new Error('Session invalide reçue.');
        cloudSession = session;
        persistCloudSession();
        closeCloudAuthModal(true);
        renderCloudAccountUI();
        renderHeaderAndProgress();
        await syncCloudState({ mode: 'login' });
      }
      triggerVibration(22);
    } catch (err) {
      showCloudAuthError(translateSupabaseError(err?.message));
    } finally {
      if (dom.btnSubmitCloudAuth) {
        dom.btnSubmitCloudAuth.disabled = false;
        dom.btnSubmitCloudAuth.textContent = cloudAuthMode === 'signup'
          ? 'Créer mon compte et commencer →'
          : 'Entrer dans mon compte →';
      }
    }
  }

  async function handleCloudForgotPassword() {
    const email = (dom.cloudEmailInput?.value || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showCloudAuthError('Saisissez d\'abord votre adresse email ci-dessus pour recevoir le lien.');
      return;
    }
    if (!navigator.onLine) {
      showCloudAuthError('Connexion internet requise pour réinitialiser votre mot de passe.');
      return;
    }
    try {
      await supabaseAuthFetch(`/auth/v1/recover?redirect_to=${encodeURIComponent(CLOUD_REDIRECT_URL)}`, {
        body: { email }
      });
      showCloudAuthInfo('Si un compte existe avec cet email, un lien de réinitialisation vient d\'être envoyé.');
    } catch (err) {
      showCloudAuthError(translateSupabaseError(err?.message));
    }
  }

  async function signOutCloudAccount() {
    if (cloudAutoSyncTimer) {
      clearTimeout(cloudAutoSyncTimer);
      cloudAutoSyncTimer = null;
    }
    // Dernière synchro silencieuse si des changements locaux attendent avant la déconnexion
    if (cloudSession?.user?.id && cloudMeta.dirty && navigator.onLine) {
      try {
        await syncCloudState({ mode: 'push' });
      } catch (_) {}
    }
    const session = cloudSession;
    if (session?.access_token && navigator.onLine) {
      try {
        await supabaseAuthFetch('/auth/v1/logout', {
          headers: { Authorization: `Bearer ${session.access_token}` }
        });
      } catch (_) {}
    }
    cloudSession = null;
    cloudSyncStatus = 'idle';
    cloudMeta = {
      localUpdatedAt: 0,
      lastSyncedAt: 0,
      lastSyncedUserId: null,
      dirty: false,
      guestDismissed: false
    };
    persistCloudSession();
    persistCloudMeta();
    closeCloudEditNameForm();
    closeCloudPasswordModal();
    // Isolation stricte : efface les données locales de l'appareil pour éviter tout mélange avec un autre compte
    resetLocalDeviceStateForAccountBoundary();
    renderCloudAccountUI();
    renderHeaderAndProgress();
    showToast('Déconnecté. Vos données restent sauvegardées dans votre compte.');
    openCloudAuthModal('signin', { mandatory: true });
  }

  /**
   * Traite automatiquement le retour depuis un email de confirmation Supabase
   * (#access_token=...&refresh_token=...&type=signup|recovery) et nettoie l'URL immédiatement.
   * Protection anti-Session Fixation / Login CSRF si un autre compte est déjà connecté.
   */
  async function handleCloudAuthHashCallback() {
    if (!window.location.hash || !window.location.hash.includes('access_token=')) return false;
    const rawHash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(rawHash);
    const accessToken = (params.get('access_token') || '').trim();
    const refreshToken = (params.get('refresh_token') || '').trim().slice(0, 512);
    const expiresIn = Math.max(60, Math.min(86400, Number(params.get('expires_in')) || 3600));
    const rawType = (params.get('type') || '').trim().toLowerCase();
    const type = ['signup', 'recovery', 'magiclink', 'email_change', 'invite'].includes(rawType) ? rawType : '';

    // Efface immédiatement les jetons de la barre d'adresse
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (_) {}

    if (!accessToken || accessToken.length > 4096 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(accessToken)) {
      return false;
    }

    try {
      const user = await supabaseAuthFetch('/auth/v1/user', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!user || !user.id) return false;

      const nextSession = normalizeSupabaseSession({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: expiresIn,
        user
      });
      if (!nextSession) return false;

      const applyAuthenticatedLink = async () => {
        if (cloudSession?.user?.id && cloudSession.user.id !== nextSession.user.id) {
          resetLocalDeviceStateForAccountBoundary();
        }
        cloudSession = nextSession;
        cloudMeta.guestDismissed = false;
        persistCloudSession();
        persistCloudMeta();
        closeCloudAuthModal(true);
        renderCloudAccountUI();
        renderHeaderAndProgress();
        await syncCloudState({ mode: 'login' });
        if (type === 'recovery') {
          openCloudPasswordModal(true);
        } else {
          showToast('Email confirmé ! Sauvegarde automatique activée.');
        }
      };

      // Anti-Session Fixation : si un autre compte est déjà connecté, demander confirmation explicite
      if (cloudSession?.user?.id && cloudSession.user.id !== nextSession.user.id) {
        openConfirmDialog({
          title: 'Changer de compte Mizan ?',
          message: `Ce lien de connexion concerne le compte (${nextSession.user.email || 'autre compte'}). Voulez-vous quitter votre session actuelle (${cloudSession.user.email || 'compte actif'}) pour ouvrir celui-ci ?`,
          buttons: [
            { label: 'Rester sur mon compte', className: 'btn-secondary' },
            { label: 'Changer de compte', className: 'btn-primary', onClick: () => applyAuthenticatedLink() }
          ]
        });
        return true;
      }

      await applyAuthenticatedLink();
      return true;
    } catch (err) {
      console.warn('Erreur retour lien email Supabase :', err);
      return false;
    }
  }

  function getSortedFilteredTasks() {
    const q = normalizeSearchText(currentSearchQuery.trim());
    const filtered = state.tasks.filter((task) => {
      const taskDay = task.scheduledFor === 'tomorrow' ? 'tomorrow' : 'today';
      if (taskDay !== currentDayScope) return false;
      if (currentFilter === 'todo' && task.completed) return false;
      if (currentFilter === 'done' && !task.completed) return false;
      if (currentCategoryFilter !== 'all' && task.category !== currentCategoryFilter) return false;
      if (q) {
        const hay = normalizeSearchText(
          `${task.title} ${task.note || ''} ${(task.subtasks || []).map((s) => s.text).join(' ')}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;

      const aTime = parseTimeToMinutes(getEffectiveTaskTime(a));
      const bTime = parseTimeToMinutes(getEffectiveTaskTime(b));
      if (aTime !== null && bTime !== null && aTime !== bTime) return aTime - bTime;
      if (aTime !== null && bTime === null) return -1;
      if (aTime === null && bTime !== null) return 1;

      // Pour les tâches sans heure fixe, respecte l'ordre manuel choisi par l'utilisateur
      const aOrder = Number.isFinite(a.sortOrder) ? a.sortOrder : -a.createdAt;
      const bOrder = Number.isFinite(b.sortOrder) ? b.sortOrder : -b.createdAt;
      if (aOrder !== bOrder) return aOrder - bOrder;

      const prioDiff = PRIORITY_META[a.priority].order - PRIORITY_META[b.priority].order;
      if (prioDiff !== 0) return prioDiff;

      return b.createdAt - a.createdAt;
    });
  }

  function renderHeaderAndProgress() {
    const now = new Date();
    dom.todayDate.textContent = formatFrenchLongDate(now);
    const baseGreeting = getFrenchGreeting(now);
    const firstName = cloudSession?.user?.name ? cloudSession.user.name.split(/\s+/)[0] : '';
    dom.greetingText.textContent = currentDayScope === 'tomorrow'
      ? 'Préparation de demain'
      : (firstName ? `${baseGreeting} ${firstName}` : baseGreeting);

    const todayTasks = state.tasks.filter((t) => (t.scheduledFor || 'today') === 'today');
    const tomorrowTasks = state.tasks.filter((t) => t.scheduledFor === 'tomorrow');
    const scopedTasks = currentDayScope === 'tomorrow' ? tomorrowTasks : todayTasks;

    const total = scopedTasks.length;
    const done = scopedTasks.filter((t) => t.completed).length;
    const todo = total - done;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;

    dom.progressPercent.textContent = `${percent} %`;
    dom.progressFill.style.width = `${percent}%`;
    if (dom.progressRingFill) {
      const circumference = 2 * Math.PI * 28;
      dom.progressRingFill.style.strokeDasharray = `${circumference.toFixed(2)}`;
      dom.progressRingFill.style.strokeDashoffset = `${(circumference * (1 - percent / 100)).toFixed(2)}`;
    }
    dom.progressBarRole.setAttribute('aria-valuenow', String(percent));
    dom.progressCard.classList.toggle('all-done', total > 0 && done === total);

    if (currentDayScope === 'tomorrow') {
      dom.progressSummary.textContent = total === 0
        ? 'Rien encore prévu pour demain'
        : `${total} tâche${total > 1 ? 's' : ''} planifiée${total > 1 ? 's' : ''} pour demain`;
    } else if (total === 0) {
      dom.progressSummary.textContent = 'Aucune tâche pour aujourd\'hui';
    } else if (done === total) {
      dom.progressSummary.textContent = `Tout est accompli (${done}/${total})`;
    } else {
      dom.progressSummary.textContent = `${done} tâche${done > 1 ? 's' : ''} terminée${done > 1 ? 's' : ''} sur ${total}`;
    }

    // Compteurs sur les filtres, badge Demain et badge de navigation (tâches d'aujourd'hui à faire)
    dom.countAll.textContent = String(total);
    dom.countTodo.textContent = String(todo);
    dom.countDone.textContent = String(done);

    if (dom.tomorrowCountBadge) {
      dom.tomorrowCountBadge.textContent = String(tomorrowTasks.length);
      dom.tomorrowCountBadge.hidden = tomorrowTasks.length === 0;
    }

    const todayTodoCount = todayTasks.filter((t) => !t.completed).length;
    dom.navTodoBadge.textContent = String(todayTodoCount);
    dom.navTodoBadge.hidden = todayTodoCount === 0;

    // Met en lumière le bouton Bilan le soir (dès 19h) si aucune note n'a encore été enregistrée
    if (dom.btnOpenEveningReview) {
      const hasNoteToday = Boolean(state.gratitudes && state.gratitudes[formatDateKey(now)]);
      dom.btnOpenEveningReview.classList.toggle('is-evening-prompt', now.getHours() >= 19 && !hasNoteToday);
    }

    const { current } = computeStreaks();
    dom.miniStreakCount.textContent = `${current} j`;
  }

  /** Attache les gestes tactiles natifs (glisser droite = cocher, gauche = reporter demain / supprimer). */
  function attachTaskSwipe(wrap, card, bg, leftHintEl, rightHintEl, task) {
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let mode = null; // null | 'horizontal' | 'vertical'

    const resetSwipe = () => {
      card.classList.remove('is-swiping');
      card.style.transform = '';
      bg.classList.remove('is-swipe-right', 'is-swipe-left', 'is-swipe-left-delete');
      mode = null;
      dx = 0;
    };

    card.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dx = 0;
      mode = null;
    }, { passive: true });

    card.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1) return;
      const curX = e.touches[0].clientX - startX;
      const curY = e.touches[0].clientY - startY;

      if (!mode) {
        if (Math.abs(curX) < 10 && Math.abs(curY) < 10) return;
        mode = Math.abs(curX) > Math.abs(curY) * 1.35 ? 'horizontal' : 'vertical';
      }
      if (mode !== 'horizontal') return;

      e.preventDefault();
      dx = Math.max(-135, Math.min(135, curX));
      card.classList.add('is-swiping');
      card.style.transform = `translateX(${dx}px)`;

      if (dx > 16) {
        leftHintEl.textContent = task.completed ? '↩ À faire' : '✓ Terminer';
        rightHintEl.textContent = '';
        bg.classList.add('is-swipe-right');
        bg.classList.remove('is-swipe-left', 'is-swipe-left-delete');
      } else if (dx < -16) {
        leftHintEl.textContent = '';
        if (task.completed) {
          rightHintEl.textContent = '🗑 Supprimer';
          bg.classList.add('is-swipe-left-delete');
          bg.classList.remove('is-swipe-right', 'is-swipe-left');
        } else {
          rightHintEl.textContent = (task.scheduledFor || 'today') === 'today' ? '→ Demain' : '← Aujourd\'hui';
          bg.classList.add('is-swipe-left');
          bg.classList.remove('is-swipe-right', 'is-swipe-left-delete');
        }
      } else {
        bg.classList.remove('is-swipe-right', 'is-swipe-left', 'is-swipe-left-delete');
      }
    }, { passive: false });

    card.addEventListener('touchend', () => {
      if (mode !== 'horizontal') {
        resetSwipe();
        return;
      }
      const finalDx = dx;
      const rect = card.getBoundingClientRect();
      resetSwipe();

      if (finalDx >= 76) {
        toggleTaskCompletion(task.id, null, { x: rect.left + rect.width * 0.25, y: rect.top + rect.height / 2 });
      } else if (finalDx <= -76) {
        if (task.completed) {
          deleteTask(task.id);
        } else {
          const targetDay = (task.scheduledFor || 'today') === 'today' ? 'tomorrow' : 'today';
          moveTaskDay(task.id, targetDay);
        }
      }
    });

    card.addEventListener('touchcancel', resetSwipe);
  }

  function renderTaskList(animateList = false) {
    const tasks = getSortedFilteredTasks();
    const scopedTotal = state.tasks.filter((t) => (t.scheduledFor || 'today') === currentDayScope).length;
    dom.taskList.classList.toggle('no-stagger', !animateList);
    dom.taskList.innerHTML = '';

    if (tasks.length === 0) {
      dom.emptyState.hidden = false;
      if (scopedTotal === 0) {
        if (currentDayScope === 'tomorrow') {
          dom.emptyTitle.textContent = 'Demain est encore libre';
          dom.emptyDesc.textContent = 'Préparez vos tâches de demain soir : elles passeront automatiquement dans Aujourd\'hui à minuit.';
        } else {
          dom.emptyTitle.textContent = 'Votre journée est libre';
          dom.emptyDesc.textContent = 'Appuyez sur le bouton + pour ajouter votre première tâche ou habitude quotidienne.';
        }
        dom.btnEmptyAdd.hidden = false;
      } else if (currentSearchQuery.trim() || currentCategoryFilter !== 'all') {
        dom.emptyTitle.textContent = 'Aucun résultat';
        dom.emptyDesc.textContent = 'Aucune tâche ne correspond à votre recherche ou à cette catégorie.';
        dom.btnEmptyAdd.hidden = true;
      } else if (currentFilter === 'todo') {
        dom.emptyTitle.textContent = 'Tout est terminé !';
        dom.emptyDesc.textContent = 'Vous n\'avez plus aucune tâche à faire pour le moment.';
        dom.btnEmptyAdd.hidden = true;
      } else {
        dom.emptyTitle.textContent = 'Aucune tâche terminée';
        dom.emptyDesc.textContent = 'Cochez une tâche pour suivre votre progression du jour.';
        dom.btnEmptyAdd.hidden = true;
      }
      return;
    }

    dom.emptyState.hidden = true;
    const untimedActiveIds = tasks
      .filter((t) => !t.completed && !getEffectiveTaskTime(t))
      .map((t) => t.id);
    const fragment = document.createDocumentFragment();

    tasks.forEach((task, idx) => {
      const wrap = document.createElement('div');
      wrap.className = 'task-swipe-wrap';
      wrap.setAttribute('role', 'listitem');

      const swipeBg = document.createElement('div');
      swipeBg.className = 'task-swipe-bg';
      swipeBg.setAttribute('aria-hidden', 'true');
      const leftHint = document.createElement('span');
      const rightHint = document.createElement('span');
      swipeBg.append(leftHint, rightHint);

      const card = document.createElement('article');
      card.className = `task-card prio-${task.priority}${task.completed ? ' is-completed' : ''}`;
      card.style.setProperty('--i', String(Math.min(idx, 10)));
      card.dataset.id = task.id;

      // 1. Bouton cocher / décocher
      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.className = 'task-check-btn';
      checkBtn.setAttribute('aria-label', task.completed ? `Décocher « ${task.title} »` : `Marquer « ${task.title} » comme terminée`);
      checkBtn.setAttribute('aria-pressed', String(task.completed));
      checkBtn.innerHTML = '<span class="check-circle"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg></span>';
      checkBtn.addEventListener('click', () => {
        const rect = checkBtn.getBoundingClientRect();
        toggleTaskCompletion(task.id, null, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      });

      // 2. Corps de la tâche
      const body = document.createElement('div');
      body.className = 'task-body';

      const titleEl = document.createElement('p');
      titleEl.className = 'task-title';
      titleEl.textContent = task.title;

      const meta = document.createElement('div');
      meta.className = 'task-meta';

      // Heure de rappel (fixe OU calculée automatiquement selon la prière du jour)
      const effectiveTime = getEffectiveTaskTime(task);
      if (task.prayerAnchor && effectiveTime) {
        const timeBadge = document.createElement('span');
        timeBadge.className = 'meta-badge badge-prayer-time';
        timeBadge.title = `S'ajuste automatiquement toute l'année (${formatPrayerAnchorLabel(task.prayerAnchor)})`;
        timeBadge.innerHTML = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg><span>${effectiveTime} · ${formatPrayerAnchorLabel(task.prayerAnchor, true)}</span>`;
        meta.appendChild(timeBadge);
      } else if (task.time) {
        const timeBadge = document.createElement('span');
        timeBadge.className = 'meta-badge badge-time';
        timeBadge.innerHTML = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 14"></polyline></svg><span>${task.time}</span>`;
        meta.appendChild(timeBadge);
      }

      // Récurrence "Tous les jours"
      if (task.recurrence === 'daily') {
        const dailyBadge = document.createElement('span');
        dailyBadge.className = 'meta-badge badge-daily';
        dailyBadge.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg><span>Tous les jours</span>';
        meta.appendChild(dailyBadge);
      }

      // Priorité
      const prioInfo = PRIORITY_META[task.priority];
      const prioBadge = document.createElement('span');
      prioBadge.className = `meta-badge ${prioInfo.badgeClass}`;
      prioBadge.textContent = prioInfo.label;
      meta.appendChild(prioBadge);

      // Catégorie
      const catInfo = CATEGORY_META[task.category];
      const catBadge = document.createElement('span');
      catBadge.className = 'meta-badge';
      catBadge.innerHTML = `${catInfo.icon}<span>${catInfo.label}</span>`;
      meta.appendChild(catBadge);

      // Durée & bouton Chronomètre si défini sur la tâche
      if (task.durationMinutes > 0) {
        const durBadge = document.createElement('span');
        durBadge.className = 'meta-badge badge-duration';
        durBadge.innerHTML = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"></circle><path d="M12 9v4l2 2M10 2h4"></path></svg><span>${formatShortDuration(task.durationMinutes)}</span>`;
        meta.appendChild(durBadge);

        if (task.pomodoroMode && task.pomodoroMode !== 'off') {
          const pomoBadge = document.createElement('span');
          pomoBadge.className = 'meta-badge badge-pomodoro';
          pomoBadge.textContent = `Pomodoro ${task.pomodoroMode.replace('-', '/')}`;
          meta.appendChild(pomoBadge);
        }

        if (!task.completed) {
          const isThisRunning = Boolean(state.activeTimer && state.activeTimer.taskId === task.id && state.activeTimer.running);
          const isThisPaused = Boolean(state.activeTimer && state.activeTimer.taskId === task.id && !state.activeTimer.running);
          const timerBtn = document.createElement('button');
          timerBtn.type = 'button';
          timerBtn.className = `task-timer-btn${isThisRunning ? ' is-running' : ''}`;
          timerBtn.textContent = isThisRunning ? '⏸ En cours' : (isThisPaused ? '▶ Reprendre' : '▶ Chrono');
          timerBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            startTaskTimer(task.id);
          });
          meta.appendChild(timerBtn);
        }
      }

      // Badge sous-tâches si présentes
      if (Array.isArray(task.subtasks) && task.subtasks.length > 0) {
        const subDone = task.subtasks.filter((s) => s.done).length;
        const subBadge = document.createElement('span');
        subBadge.className = 'meta-badge';
        subBadge.textContent = `✓ ${subDone}/${task.subtasks.length} étapes`;
        meta.appendChild(subBadge);
      }

      body.append(titleEl);

      // Note libre (aperçu discret)
      if (task.note) {
        const noteEl = document.createElement('p');
        noteEl.className = 'task-note-preview';
        noteEl.textContent = task.note;
        body.appendChild(noteEl);
      }

      body.appendChild(meta);

      // Sous-tâches cochables directement sur la carte
      if (Array.isArray(task.subtasks) && task.subtasks.length > 0) {
        const subWrap = document.createElement('div');
        subWrap.className = 'task-subtasks';
        for (const sub of task.subtasks) {
          const subBtn = document.createElement('button');
          subBtn.type = 'button';
          subBtn.className = `subtask-row${sub.done ? ' is-done' : ''}`;
          subBtn.setAttribute('aria-pressed', String(sub.done));
          subBtn.innerHTML = '<span class="subtask-box"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg></span>';
          const subTxt = document.createElement('span');
          subTxt.textContent = sub.text;
          subBtn.appendChild(subTxt);
          subBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleSubtask(task.id, sub.id);
          });
          subWrap.appendChild(subBtn);
        }
        body.appendChild(subWrap);
      }

      // 3. Actions (Réorganiser / Reporter demain / Modifier / Supprimer)
      const actions = document.createElement('div');
      actions.className = 'task-actions';

      const untimedIdx = untimedActiveIds.indexOf(task.id);
      if (reorderMode && untimedIdx !== -1 && untimedActiveIds.length > 1) {
        const reorderWrap = document.createElement('div');
        reorderWrap.className = 'reorder-controls';

        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'reorder-btn';
        upBtn.textContent = '↑';
        upBtn.disabled = untimedIdx === 0;
        upBtn.setAttribute('aria-label', `Monter « ${task.title} »`);
        upBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          moveTaskOrder(task.id, -1);
        });

        const downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'reorder-btn';
        downBtn.textContent = '↓';
        downBtn.disabled = untimedIdx === untimedActiveIds.length - 1;
        downBtn.setAttribute('aria-label', `Descendre « ${task.title} »`);
        downBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          moveTaskOrder(task.id, 1);
        });

        reorderWrap.append(upBtn, downBtn);
        actions.appendChild(reorderWrap);
      }

      if (!task.completed && !reorderMode) {
        const moveBtn = document.createElement('button');
        moveBtn.type = 'button';
        moveBtn.className = 'task-action-btn';
        const isTomorrow = task.scheduledFor === 'tomorrow';
        moveBtn.setAttribute('aria-label', isTomorrow ? `Déplacer « ${task.title} » sur aujourd'hui` : `Reporter « ${task.title} » à demain`);
        moveBtn.title = isTomorrow ? 'Passer à aujourd\'hui' : 'Reporter à demain';
        moveBtn.innerHTML = isTomorrow
          ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>'
          : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>';
        moveBtn.addEventListener('click', () => moveTaskDay(task.id, isTomorrow ? 'today' : 'tomorrow'));
        actions.appendChild(moveBtn);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'task-action-btn';
      editBtn.setAttribute('aria-label', `Modifier « ${task.title} »`);
      editBtn.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>';
      editBtn.addEventListener('click', () => openTaskModal(task));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'task-action-btn btn-delete';
      deleteBtn.setAttribute('aria-label', `Supprimer « ${task.title} »`);
      deleteBtn.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6M14 11v6"></path></svg>';
      deleteBtn.addEventListener('click', () => deleteTask(task.id));

      actions.append(editBtn, deleteBtn);
      card.append(checkBtn, body, actions);
      attachTaskSwipe(wrap, card, swipeBg, leftHint, rightHint, task);
      wrap.append(swipeBg, card);
      fragment.appendChild(wrap);
    });

    dom.taskList.appendChild(fragment);
  }

  function renderSettingsAndStats() {
    const completedToday = getCompletedTodayCount();
    const { current, best } = computeStreaks();

    dom.statTodayCompleted.textContent = String(completedToday);
    dom.statStreak.textContent = `${current} j`;
    dom.statBestStreak.textContent = `Série en cours · Record : ${best} j`;

    if (dom.statPrayersToday) {
      const donePrayers = getTodayCompletedPrayers().length;
      const pStreak = computePrayerStreak();
      dom.statPrayersToday.textContent = `${donePrayers} / 5`;
      dom.statPrayerStreak.textContent = `Prières du jour · Série 5/5 : ${pStreak} j`;
    }

    if (dom.statFocusToday) {
      const todayMin = getFocusMinutesToday();
      const weekMin = getFocusMinutesLast7Days();
      dom.statFocusToday.textContent = formatShortDuration(todayMin);
      dom.statFocusWeek.textContent = `Temps de focus · 7 j : ${formatShortDuration(weekMin)}`;
    }

    // Graphique en barres des 7 derniers jours
    dom.weekStrip.innerHTML = '';
    const todayKey = formatDateKey();
    const dayFormatter = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
    const weekPoints = [];
    let maxDayCount = 1;

    for (let offset = -6; offset <= 0; offset++) {
      const key = shiftDateKey(todayKey, offset);
      const count = (state.stats.completedByDate[key] || []).length;
      if (count > maxDayCount) maxDayCount = count;
      weekPoints.push({ key, offset, count });
    }

    for (const pt of weekPoints) {
      const [y, m, d] = pt.key.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const barPct = pt.count > 0 ? Math.max(18, Math.round((pt.count / maxDayCount) * 100)) : 0;

      const cell = document.createElement('div');
      cell.className = `week-day${pt.count > 0 ? ' has-activity' : ''}${pt.offset === 0 ? ' is-today' : ''}`;
      cell.title = `${pt.key} : ${pt.count} tâche(s) accomplie(s)`;

      const countEl = document.createElement('span');
      countEl.className = 'week-day-count';
      countEl.textContent = pt.count > 0 ? String(pt.count) : '0';

      const track = document.createElement('div');
      track.className = 'week-bar-track';
      const fill = document.createElement('div');
      fill.className = 'week-bar-fill';
      fill.style.height = `${barPct}%`;
      track.appendChild(fill);

      const name = document.createElement('span');
      name.className = 'week-day-name';
      name.textContent = dayFormatter.format(dt).replace('.', '').slice(0, 3);

      cell.append(countEl, track, name);
      dom.weekStrip.appendChild(cell);
    }

    // Réglages
    renderCloudAccountUI();
    dom.toggleDarkMode.checked = getEffectiveTheme() === 'dark';
    applyFontScale();
    dom.toggleSound.checked = state.settings.soundEnabled;
    dom.toggleVoiceCheers.checked = state.settings.voiceCheersEnabled;
    if (dom.selectCoachStyle) {
      dom.selectCoachStyle.value = state.settings.coachSoundStyle === 'chime' ? 'chime' : 'voice';
    }
    if (dom.coachStyleRow) {
      dom.coachStyleRow.hidden = !state.settings.voiceCheersEnabled;
    }
    dom.toggleVibration.checked = state.settings.vibrationEnabled;
    dom.toggleWakelock.checked = state.settings.wakeLockEnabled;
    if (dom.togglePrivateNotifs) dom.togglePrivateNotifs.checked = Boolean(state.settings.privateNotifications);
    renderPinSettingsUI();
    if (adminSessionUnlocked) refreshAdminDiagnostics();

    const completedCount = state.tasks.filter((t) => t.completed).length;
    dom.btnCleanLabel.textContent = completedCount > 0
      ? `Nettoyer les tâches terminées (${completedCount})`
      : 'Nettoyer les tâches terminées';

    dom.storageTasksCount.textContent = `${state.tasks.length} tâche${state.tasks.length > 1 ? 's' : ''}`;
    updateNotificationUI();
    updateConnectivityUI();
  }

  /* ==========================================================================
     11B. COMPTEUR TASBIH / DHIKR TACTILE 3D & BIBLIOTHÈQUE DE DUAS (HORS LIGNE)
     ========================================================================== */

  /** Petit clic acoustique très doux (style grain de chapelet) généré via Web Audio API. */
  function playTasbihBeadClick() {
    if (!state.settings.soundEnabled || adhanPlayer.playing) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(290, now + 0.045);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.075, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch (_) {}
  }

  function getActiveTasbihPreset() {
    return TASBIH_PRESETS.find((p) => p.id === state.tasbih?.dhikrId) || TASBIH_PRESETS[0];
  }

  let renderedTasbihPhraseId = null;
  let lastDuasRenderSig = '';
  let lastAdhkarRenderSig = '';
  let lastQuranQuickSurahsSig = '';

  function invalidateSpiritualRenderCaches() {
    renderedTasbihPhraseId = null;
    lastDuasRenderSig = '';
    lastAdhkarRenderSig = '';
    lastQuranQuickSurahsSig = '';
    if (typeof khatmaState !== 'undefined') {
      khatmaState.groups = [];
      khatmaState.loaded = false;
    }
  }

  function renderTasbih() {
    if (!dom.tasbihDhikrStrip || !state.tasbih) return;
    const t = state.tasbih;
    const preset = getActiveTasbihPreset();

    dom.tasbihTotalToday.textContent = `Aujourd'hui : ${t.totalToday || 0}`;

    const phraseChanged = renderedTasbihPhraseId !== preset.id || !duaSync.nodesByScope.tasbih.has(preset.id);
    // Ne reconstruit les spans dorés que lorsqu'on change de formule (évite de couper l'illumination pendant les appuis rapides)
    if (phraseChanged) {
      renderedTasbihPhraseId = preset.id;
      const arWordSpans = [];
      dom.tasbihAr.innerHTML = '';
      const arTokens = String(preset.ar || '').trim().split(/\s+/).filter(Boolean);
      arTokens.forEach((tok, idx) => {
        const sp = document.createElement('span');
        sp.className = 'quran-word dua-word';
        sp.textContent = tok;
        dom.tasbihAr.appendChild(sp);
        if (idx < arTokens.length - 1) dom.tasbihAr.appendChild(document.createTextNode(' '));
        arWordSpans.push(sp);
      });

      const phWordSpans = [];
      dom.tasbihPhonetic.innerHTML = '';
      const phText = adaptTransliterationToFrench(preset.ph || preset.phonetic || '');
      const phTokens = phText.split(/\s+/).filter(Boolean);
      phTokens.forEach((ptok, idx) => {
        const sp = document.createElement('span');
        sp.className = 'quran-ph-word dua-ph-word';
        sp.textContent = ptok;
        dom.tasbihPhonetic.appendChild(sp);
        if (idx < phTokens.length - 1) dom.tasbihPhonetic.appendChild(document.createTextNode(' '));
        phWordSpans.push(sp);
      });

      if (dom.tasbihFr) {
        dom.tasbihFr.textContent = preset.fr || '';
      }

      duaSync.nodesByScope.tasbih.clear();
      duaSync.nodesByScope.tasbih.set(preset.id, { arWords: arWordSpans, phWords: phWordSpans });

      // Pré-charge silencieusement l'audio du Tasbih actif en mémoire pour zéro latence au premier clic
      if (preset.audio && typeof resolveSpiritualAudioUrl === 'function') {
        resolveSpiritualAudioUrl(preset.audio).catch(() => {});
      }
    }

    dom.tasbihCount.textContent = String(t.count || 0);
    dom.tasbihTargetLabel.textContent = t.target > 0 ? `/ ${t.target}` : 'Libre';

    if (dom.btnTasbihVoiceTap) {
      const voiceOn = Boolean(t.voiceOnTap);
      dom.btnTasbihVoiceTap.classList.toggle('is-active', voiceOn);
      dom.btnTasbihVoiceTap.setAttribute('aria-pressed', String(voiceOn));
    }

    const circumference = 2 * Math.PI * 62; // 389.56
    const ratio = t.target > 0
      ? Math.max(0, Math.min(1, t.count / t.target))
      : Math.min(1, ((t.count % 33) || (t.count > 0 ? 33 : 0)) / 33);
    dom.tasbihRingFill.style.strokeDasharray = `${circumference.toFixed(2)}`;
    dom.tasbihRingFill.style.strokeDashoffset = `${(circumference * (1 - ratio)).toFixed(2)}`;

    const reached = t.target > 0 && t.count >= t.target;
    dom.btnTasbihTap.classList.toggle('is-milestone', reached);

    dom.tasbihTargetButtons.forEach((btn) => {
      const active = Number(btn.dataset.tasbihTarget) === t.target;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    // Construit la barre des 16 formules UNE SEULE FOIS pour préserver le défilement horizontal à chaque clic
    if (dom.tasbihDhikrStrip.children.length !== TASBIH_PRESETS.length) {
      dom.tasbihDhikrStrip.innerHTML = '';
      for (const item of TASBIH_PRESETS) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.dataset.tasbihId = item.id;
        chip.className = 'tasbih-dhikr-chip';
        chip.textContent = item.short;
        chip.addEventListener('click', () => {
          if (state.tasbih.dhikrId === item.id) return;
          if (duaSpeech.active && duaSpeech.mode === 'tasbih') {
            stopDuaSpeech(true);
          }
          state.tasbih.dhikrId = item.id;
          state.tasbih.count = 0;
          saveState({ skipAlarms: true });
          renderTasbih();
          triggerVibration(12);
        });
        dom.tasbihDhikrStrip.appendChild(chip);
      }
    }

    let activeChip = null;
    dom.tasbihDhikrStrip.querySelectorAll('.tasbih-dhikr-chip').forEach((chip) => {
      const isActive = chip.dataset.tasbihId === preset.id;
      chip.classList.toggle('active', isActive);
      chip.setAttribute('aria-pressed', String(isActive));
      if (isActive) activeChip = chip;
    });
    if (phraseChanged && activeChip && currentView === 'spiritual' && currentSpiritualSubtab === 'tasbih') {
      try { activeChip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (_) {}
    }

    syncDuaSpeechHighlightUI();
  }

  function tapTasbih(fxOrigin = null) {
    ensureAudioContext();
    const t = state.tasbih;
    const todayKey = formatDateKey();
    if (t.lastDate !== todayKey) {
      t.totalToday = 0;
      t.lastDate = todayKey;
    }

    if (t.target > 0 && t.count >= t.target) {
      t.count = 1;
    } else {
      t.count += 1;
    }
    t.totalToday = (t.totalToday || 0) + 1;

    saveState({ deferDisk: true, skipAlarms: true });
    renderTasbih();

    const preset = getActiveTasbihPreset();
    const isMilestone = t.target > 0 && t.count === t.target;
    const speakOnTap = Boolean(t.voiceOnTap && state.settings.soundEnabled && !adhanPlayer.playing);

    if (isMilestone) {
      if (speakOnTap) speakActiveTasbih(true);
      else playCompletionSparkle();
      triggerVibration([24, 45, 34]);
      if (fxOrigin) launchParticles(fxOrigin.x, fxOrigin.y, true);
      showToast(`Ma sha Allah ! ${t.target} × ${preset.short} accomplis.`);
    } else {
      if (speakOnTap) speakActiveTasbih(true);
      else playTasbihBeadClick();
      triggerVibration(14);
    }
  }

  function resetTasbih() {
    state.tasbih.count = 0;
    saveState({ skipAlarms: true });
    renderTasbih();
    triggerVibration(12);
    showToast('Compteur Tasbih remis à zéro (total du jour conservé).');
  }

  function toggleDuaFavorite(duaId) {
    const favs = new Set(state.duas?.favorites || []);
    const added = !favs.has(duaId);
    if (added) favs.add(duaId);
    else favs.delete(duaId);
    state.duas.favorites = Array.from(favs);
    saveState({ skipAlarms: true });
    renderDuas();
    triggerVibration(14);
    showToast(added ? 'Ajouté aux duas favoris.' : 'Retiré des favoris.');
  }

  async function copyDuaToClipboard(dua) {
    const text = `${dua.title}\n\n${dua.arabic}\n\n${dua.phonetic}\n\n${dua.french}\n\nEffet : ${dua.effect} (${dua.source})`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        showToast('Dua copié dans le presse-papiers.');
        triggerVibration(12);
        return;
      }
    } catch (_) {}
    showToast('Copie non disponible sur ce navigateur.');
  }

  /** Génère une carte HD Émeraude & Or (1080×1350 PNG, 100 % hors ligne) et ouvre le partage natif ou télécharge l'image. */
  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  async function generateAndShareSpiritualCard({ badge, title, arabic, phonetic, french, source, filename = 'mizan-carte.png' }) {
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    } catch (_) {}

    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      showToast('Partage image non supporté sur cet appareil.');
      return;
    }

    // 1. Fond dégradé nocturne Émeraude & Or
    const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, '#07221D');
    bg.addColorStop(0.5, '#0D4339');
    bg.addColorStop(1, '#061B17');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const topGlow = ctx.createRadialGradient(W / 2, 230, 30, W / 2, 230, 480);
    topGlow.addColorStop(0, 'rgba(229, 191, 106, 0.22)');
    topGlow.addColorStop(1, 'rgba(229, 191, 106, 0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, W, H);

    const botGlow = ctx.createRadialGradient(W * 0.2, H - 180, 20, W * 0.2, H - 180, 420);
    botGlow.addColorStop(0, 'rgba(44, 200, 155, 0.14)');
    botGlow.addColorStop(1, 'rgba(44, 200, 155, 0)');
    ctx.fillStyle = botGlow;
    ctx.fillRect(0, 0, W, H);

    // 2. Double cadre doré raffiné
    drawRoundedRectPath(ctx, 44, 44, W - 88, H - 88, 42);
    ctx.strokeStyle = 'rgba(229, 191, 106, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    drawRoundedRectPath(ctx, 60, 60, W - 120, H - 120, 32);
    ctx.strokeStyle = 'rgba(229, 191, 106, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 3. Emblème croissant de lune & étoile en haut
    ctx.save();
    ctx.translate(W / 2, 128);
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0.35 * Math.PI, 1.85 * Math.PI, false);
    ctx.arc(10, -4, 20, 1.82 * Math.PI, 0.42 * Math.PI, true);
    ctx.closePath();
    ctx.fillStyle = '#E5BF6A';
    ctx.fill();
    ctx.fillStyle = '#F7DF9B';
    ctx.beginPath();
    ctx.arc(18, -9, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Pastille catégorie / sourate
    const badgeText = String(badge || 'Mizan').toUpperCase();
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    const badgeW = Math.min(W - 180, ctx.measureText(badgeText).width + 58);
    drawRoundedRectPath(ctx, (W - badgeW) / 2, 178, badgeW, 48, 24);
    ctx.fillStyle = 'rgba(229, 191, 106, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 191, 106, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#F4D58D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, W / 2, 203);

    // 5. Titre (optionnel)
    let topContentY = 258;
    if (title) {
      ctx.font = '700 32px "Playfair Display", Georgia, serif';
      ctx.fillStyle = 'rgba(255, 253, 247, 0.92)';
      const titleLines = wrapCanvasText(ctx, title, W - 200).slice(0, 2);
      for (const tl of titleLines) {
        ctx.fillText(tl, W / 2, topContentY);
        topContentY += 42;
      }
      topContentY += 16;
    }

    // 6. Mise en page adaptative (Arabe + Phonétique + Traduction) pour tenir sans jamais déborder
    const maxTextW = W - 184;
    const availH = (H - 220) - topContentY;
    const cleanAr = String(arabic || '').trim();
    const cleanPh = String(phonetic || '').trim();
    const cleanFr = String(french || '').trim();

    let scale = 1.0;
    let arLines = [];
    let phLines = [];
    let frLines = [];
    let arSize = 54, phSize = 27, frSize = 29;
    let arLH = 88, phLH = 42, frLH = 44;
    let totalBlockH = 0;

    for (let attempt = 0; attempt < 9; attempt++) {
      arSize = Math.round(54 * scale);
      phSize = Math.round(27 * scale);
      frSize = Math.round(29 * scale);
      arLH = Math.round(arSize * 1.66);
      phLH = Math.round(phSize * 1.52);
      frLH = Math.round(frSize * 1.52);

      ctx.direction = 'rtl';
      ctx.font = `700 ${arSize}px "Amiri", serif`;
      arLines = wrapCanvasText(ctx, cleanAr, maxTextW);

      ctx.direction = 'ltr';
      ctx.font = `italic 500 ${phSize}px "Plus Jakarta Sans", sans-serif`;
      phLines = cleanPh ? wrapCanvasText(ctx, cleanPh, maxTextW) : [];

      ctx.font = `500 ${frSize}px "Plus Jakarta Sans", sans-serif`;
      frLines = cleanFr ? wrapCanvasText(ctx, `« ${cleanFr} »`, maxTextW) : [];

      const gap1 = phLines.length ? Math.round(28 * scale) : 0;
      const gap2 = frLines.length ? Math.round(26 * scale) : 0;
      totalBlockH = arLines.length * arLH + gap1 + phLines.length * phLH + gap2 + frLines.length * frLH;
      if (totalBlockH <= availH || scale <= 0.56) break;
      scale *= 0.90;
    }

    let y = topContentY + Math.max(8, Math.round((availH - totalBlockH) / 2)) + Math.round(arLH * 0.45);

    // Arabe calligraphié
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.font = `700 ${arSize}px "Amiri", serif`;
    ctx.fillStyle = '#FFFDF7';
    ctx.shadowColor = 'rgba(229, 191, 106, 0.25)';
    ctx.shadowBlur = 14;
    for (const ln of arLines) {
      ctx.fillText(ln, W / 2, y);
      y += arLH;
    }
    ctx.restore();

    // Lecture phonétique française
    if (phLines.length) {
      y += Math.round(14 * scale);
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.font = `italic 500 ${phSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = '#9CE5CD';
      for (const ln of phLines) {
        ctx.fillText(ln, W / 2, y);
        y += phLH;
      }
    }

    // Traduction française
    if (frLines.length) {
      y += Math.round(18 * scale);
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.font = `500 ${frSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = 'rgba(241, 247, 244, 0.94)';
      for (const ln of frLines) {
        ctx.fillText(ln, W / 2, y);
        y += frLH;
      }
    }

    // 7. Pied de carte doré : Source + Signature Mizan
    const footY = H - 172;
    const divGrad = ctx.createLinearGradient(220, footY, W - 220, footY);
    divGrad.addColorStop(0, 'rgba(229, 191, 106, 0)');
    divGrad.addColorStop(0.5, 'rgba(229, 191, 106, 0.65)');
    divGrad.addColorStop(1, 'rgba(229, 191, 106, 0)');
    ctx.strokeStyle = divGrad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(220, footY);
    ctx.lineTo(W - 220, footY);
    ctx.stroke();

    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    if (source) {
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = 'rgba(244, 213, 141, 0.88)';
      ctx.fillText(String(source), W / 2, footY + 38);
    }

    ctx.font = '700 26px "Playfair Display", Georgia, serif';
    ctx.fillStyle = '#E5BF6A';
    ctx.fillText('Mizan · Équilibre & Sérénité', W / 2, H - 96);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      showToast('Impossible de créer la carte image.');
      return;
    }

    const safeName = String(filename || 'mizan-carte.png').replace(/[^a-z0-9._-]/gi, '-');
    try {
      const file = new File([blob], safeName, { type: 'image/png' });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        triggerVibration(14);
        await navigator.share({
          files: [file],
          title: title || badge || 'Mizan',
          text: `${arabic}\n\n« ${french} »\n— ${source || 'Mizan'}`
        });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }

    // Repli universel : téléchargement direct du PNG HD dans la galerie / Téléchargements
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    triggerVibration(14);
    showToast('Carte image enregistrée ! Prête à partager sur WhatsApp.');
  }

  /* ---------- Lecteur vocal arabe doux & calme unifié (Duas, Tasbih & Adhkar · 100 % hors ligne) ---------- */
  const duaSpeech = {
    active: false,
    mode: 'dua', // 'dua' | 'tasbih' | 'adhkar'
    token: 0,
    audioEl: null,
    blobCache: {},
    currentDuaId: null,
    currentAudioSrc: null,
    currentAudioBounds: null,
    currentPart: null,
    isPlayAll: false,
    statusText: ''
  };

  function scoreArabicVoice(voice, preferLocalOnly = false) {
    const name = `${voice.name || ''} ${voice.voiceURI || ''}`.toLowerCase();
    const lang = (voice.lang || '').toLowerCase();
    let score = 0;

    if (/(natural|neural|premium|enhanced|siri|wavenet|am[ée]lior[ée])/i.test(name)) score += 130;
    if (/(shakir|maged|tarik|laila|mariam|hamed|zariyah|salma|google)/i.test(name)) score += 80;
    if (/^ar(-|_)(eg|sa|ae|ma|dz|tn)/.test(lang)) score += 15;
    if (preferLocalOnly) {
      score += voice.localService ? 200 : -200;
    } else if (voice.localService) {
      score += 8;
    }
    return score;
  }

  function findArabicSpeechVoice(forceLocalOffline = false) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const mustBeLocal = forceLocalOffline || !navigator.onLine;
    const voices = (window.speechSynthesis.getVoices() || [])
      .filter((v) => v.lang && v.lang.toLowerCase().startsWith('ar'))
      .sort((a, b) => scoreArabicVoice(b, mustBeLocal) - scoreArabicVoice(a, mustBeLocal));
    if (voices.length === 0) return null;
    if (mustBeLocal) return voices.find((v) => v.localService) || voices[0];
    return voices[0];
  }

  function getFilteredDuas() {
    const favSet = new Set(state.duas?.favorites || []);
    const q = normalizeSearchText(currentDuaSearch.trim());
    return DUAS_LIBRARY.filter((dua) => {
      if (currentDuaCategory === 'favorites' && !favSet.has(dua.id)) return false;
      if (currentDuaCategory !== 'all' && currentDuaCategory !== 'favorites' && dua.category !== currentDuaCategory) {
        return false;
      }
      if (q) {
        const hay = normalizeSearchText(
          `${dua.title} ${dua.categoryLabel} ${dua.phonetic} ${dua.french} ${dua.effect} ${dua.source} ${dua.keywords || ''}`
        );
        if (!hay.includes(q) && !dua.arabic.includes(currentDuaSearch.trim())) return false;
      }
      return true;
    });
  }

  function applyDuaA11ySettingsUI() {
    const rate = [0.85, 1, 1.15].includes(Number(state?.settings?.duaSpeechRate))
      ? Number(state.settings.duaSpeechRate)
      : 1;
    const large = Boolean(state?.settings?.duaLargeText);

    if (dom.selectDuaSpeechRate) dom.selectDuaSpeechRate.value = String(rate);
    if (dom.duasSection) dom.duasSection.classList.toggle('is-large-text', large);
    if (dom.btnDuaLargeText) {
      dom.btnDuaLargeText.classList.toggle('is-active', large);
      dom.btnDuaLargeText.setAttribute('aria-pressed', String(large));
    }
  }

  function syncDuaSpeechHighlightUI() {
    const isDuaMode = duaSpeech.active && duaSpeech.mode === 'dua';
    const isTasbihMode = duaSpeech.active && duaSpeech.mode === 'tasbih';
    const isAdhkarMode = duaSpeech.active && duaSpeech.mode === 'adhkar';

    if (dom.btnDuaStop) dom.btnDuaStop.hidden = !isDuaMode;
    if (dom.btnDuaPlayAllLabel) {
      dom.btnDuaPlayAllLabel.textContent = isDuaMode && duaSpeech.isPlayAll
        ? 'Récitation en cours...'
        : 'Tout écouter (Arabe)';
    }
    if (dom.duaSpeechStatus) {
      dom.duaSpeechStatus.hidden = !isDuaMode || !duaSpeech.statusText;
      dom.duaSpeechStatus.textContent = isDuaMode ? duaSpeech.statusText : '';
    }

    if (dom.duasList) {
      dom.duasList.querySelectorAll('.dua-card').forEach((card) => {
        const duaId = card.dataset.duaId;
        const isCurrent = isDuaMode && duaSpeech.currentDuaId === duaId;
        card.classList.toggle('is-reading', isCurrent);

        card.querySelectorAll('[data-speech-part]').forEach((seg) => {
          seg.classList.toggle('is-speaking-segment', isCurrent && seg.dataset.speechPart === 'arabic');
        });

        const btn = card.querySelector('.btn-dua-listen');
        if (btn) {
          btn.classList.toggle('is-speaking', isCurrent);
          btn.setAttribute('aria-pressed', String(isCurrent));
          const label = btn.dataset.duaTitle || 'ce dua';
          btn.setAttribute('aria-label', isCurrent ? `Arrêter la récitation de « ${label} »` : `Écouter « ${label} » en arabe`);
          btn.innerHTML = isCurrent
            ? '<span class="adhan-eq" aria-hidden="true"><span></span><span></span><span></span><span></span></span><span>Arrêter la récitation</span>'
            : '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg><span>Écouter en arabe</span>';
        }
      });
    }

    // Tasbih UI sync
    const activeTasbihId = state?.tasbih?.dhikrId;
    const isTasbihPlaying = Boolean(isTasbihMode && activeTasbihId && duaSpeech.currentDuaId === activeTasbihId);
    if (dom.tasbihPhraseBox) {
      dom.tasbihPhraseBox.classList.toggle('is-reading', isTasbihPlaying);
    }
    if (dom.btnTasbihListen) {
      dom.btnTasbihListen.classList.toggle('is-speaking', isTasbihPlaying);
      dom.btnTasbihListen.setAttribute('aria-pressed', String(isTasbihPlaying));
      if (dom.btnTasbihListenLabel) {
        dom.btnTasbihListenLabel.textContent = isTasbihPlaying ? 'Arrêter' : 'Écouter';
      }
    }

    // Adhkar UI sync
    if (dom.btnAdhkarPlayAll) {
      const playAllAdhkar = Boolean(isAdhkarMode && duaSpeech.isPlayAll);
      dom.btnAdhkarPlayAll.classList.toggle('is-speaking', playAllAdhkar);
      dom.btnAdhkarPlayAll.setAttribute('aria-pressed', String(playAllAdhkar));
      if (dom.btnAdhkarPlayAllLabel) {
        dom.btnAdhkarPlayAllLabel.textContent = playAllAdhkar ? 'Arrêter la série' : 'Tout écouter';
      }
    }
    if (dom.adhkarList) {
      dom.adhkarList.querySelectorAll('.adhkar-item').forEach((row) => {
        const aId = row.dataset.adhkarId;
        const isCurrent = isAdhkarMode && duaSpeech.currentDuaId === aId;
        row.classList.toggle('is-reading', isCurrent);
        const btn = row.querySelector('.adhkar-listen-btn');
        if (btn) {
          btn.classList.toggle('is-speaking', isCurrent);
          btn.setAttribute('aria-pressed', String(isCurrent));
          btn.innerHTML = isCurrent
            ? '<span class="adhan-eq" aria-hidden="true"><span></span><span></span><span></span><span></span></span><span>Stop</span>'
            : '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg><span>Écouter</span>';
        }
      });
    }
  }

  function updateDuaMediaSession(dua) {
    if (!('mediaSession' in navigator) || adhanPlayer.playing) return;
    try {
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: dua.title,
          artist: dua.reciter ? `Mizan · ${dua.reciter}` : 'Mizan · Dua (Arabe)',
          album: dua.categoryLabel,
          artwork: [
            { src: './icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: './icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      }
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => stopDuaSpeech());
      navigator.mediaSession.setActionHandler('stop', () => stopDuaSpeech());
    } catch (_) {}
  }

  // Bornes vocales exactes [débutMs, finMs] mesurées sur les 41 fichiers MP3 locaux (voix humaines) duas-audio/*.mp3
  const DUA_AUDIO_BOUNDS = {
    'after-adhan': [35, 14545],
    'apres-wudu': [35, 5613],
    'entre-prosternations': [35, 9617],
    'apres-salam': [35, 6031],
    'apres-priere-gloire': [35, 17102],
    'constance-coeur': [35, 15311],
    'science-revision': [35, 3078],
    'facilite-moussa': [35, 13205],
    'tache-difficile': [35, 8221],
    'secours-gestion': [35, 10976],
    'dette-suffisance': [35, 6260],
    'matin-confiance': [35, 7985],
    'soir-serenite': [35, 7220],
    'matin-royaute': [35, 12518],
    'sante-corps': [35, 18659],
    'satisfaction-allah': [35, 8519],
    'ayat-kursi': [35, 60902],
    'nuit-reveil': [35, 10712],
    'protection-matin-soir': [35, 7651],
    'contre-anxiete': [35, 11613],
    'detresse-younous': [35, 6295],
    'esperance-misericorde': [35, 10397],
    'grande-detresse': [35, 16997],
    'hasbiyallah': [35, 6850],
    'protection-lieu': [35, 5509],
    'sayyid-istighfar': [35, 19591],
    'rizq-fajr': [35, 7113],
    'pardon-assemblee': [35, 8937],
    'protection-ame': [35, 21749],
    'pardon-allegement': [93, 45379],
    'bien-ici-au-dela': [35, 8984],
    'sortie-maison': [35, 7295],
    'protection-sortie': [35, 11722],
    'avant-dormir': [35, 2993],
    'au-reveil': [35, 6747],
    'pour-parents': [35, 5681],
    'pour-famille': [35, 12750],
    'apres-repas': [35, 8741],
    'en-voiture': [35, 27302],
    'pluie-benefique': [35, 3009],
    'visite-malade': [35, 4945]
  };
  const DUA_SYNC_LOOKAHEAD_MS = 165;

  // Repères exacts par phrase (ms, mesurés à l'oreille) pour les 8 pistes longues : zéro dérive du début à la fin
  const SPIRITUAL_CLAUSE_ANCHORS = {
    './duas-audio/ayat-kursi.mp3': [35, 8300, 13900, 19600, 29000, 35100, 46800, 52200, 56900, 60902],
    './duas-audio/pardon-allegement.mp3': [93, 10700, 23900, 31600, 37600, 45379],
    './duas-audio/en-voiture.mp3': [35, 5800, 9400, 10900, 12400, 14100, 15600, 17200, 19300, 23800, 27302],
    './duas-audio/protection-ame.mp3': [35, 2600, 5800, 9400, 12000, 14500, 17200, 21749],
    './duas-audio/sayyid-istighfar.mp3': [35, 3350, 5650, 8500, 10900, 13400, 15200, 19591],
    './dhikr-audio/pardon-securite.mp3': [35, 5500, 11400, 15600, 19100, 21400, 22900, 26897],
    './dhikr-audio/fitra-islam.mp3': [35, 3800, 7500, 13400, 18092],
    './dhikr-audio/muawwidhat.mp3': [
      35, 5700, 8900, 11500, 14300, 18000,
      23500, 26900, 30300, 35400, 40800, 45000,
      50300, 54800, 58000, 61200, 67600, 73600, 79980
    ]
  };

  const duaSync = {
    rafId: null,
    activeKey: null,
    activeSpanMs: 3000,
    nodesByScope: {
      dua: new Map(),
      tasbih: new Map(),
      adhkar: new Map()
    },
    arTimeline: null,
    phTimeline: null,
    lastArIdx: -1,
    lastArProg: -1,
    lastPhIdx: -1,
    lastPhProg: -1
  };

  function estimateDuaWordWeight(word, isArabic) {
    const str = String(word || '');
    const pauseBonus = /[،؛.,!?]$/.test(str) ? 3.0 : 0;
    if (isArabic) {
      const letters = str.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED،؛.,!?\s]/g, '').length;
      const maddBonus = (str.match(/[\u0653\u0670]/g) || []).length * 1.4;
      const shaddahBonus = (str.match(/\u0651/g) || []).length * 0.5;
      return Math.max(2, letters + maddBonus + shaddahBonus + 1.1) + pauseBonus;
    }
    const cleanLen = str.replace(/[^A-Za-zÀ-ÿ]/g, '').length;
    return Math.max(2, cleanLen * 0.72 + 1.1) + pauseBonus;
  }

  function distributeWordWeights(wordSpans, startMs, endMs, isArabic) {
    const spanMs = Math.max(120, endMs - startMs);
    const weights = wordSpans.map((sp) => estimateDuaWordWeight(sp.textContent, isArabic));
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = startMs;
    return weights.map((w) => {
      const dur = (w / total) * spanMs;
      const sMs = cursor;
      const eMs = cursor + dur;
      cursor = eMs;
      return [sMs, eMs];
    });
  }

  function buildDuaWordTimeline(wordSpans, startMs, endMs, isArabic, clauseAnchors = null) {
    if (!wordSpans || !wordSpans.length) return [];
    if (Array.isArray(clauseAnchors) && clauseAnchors.length >= 3) {
      const clauses = [];
      let bucket = [];
      for (const sp of wordSpans) {
        bucket.push(sp);
        if (/[،.,]$/.test(String(sp.textContent || '').trim())) {
          clauses.push(bucket);
          bucket = [];
        }
      }
      if (bucket.length) clauses.push(bucket);
      if (clauses.length === clauseAnchors.length - 1) {
        const out = [];
        for (let c = 0; c < clauses.length; c++) {
          const seg = distributeWordWeights(clauses[c], clauseAnchors[c], clauseAnchors[c + 1], isArabic);
          for (const pair of seg) out.push(pair);
        }
        return out;
      }
    }
    return distributeWordWeights(wordSpans, startMs, endMs, isArabic);
  }

  function clearDuaWordHighlight(scope = null, itemId = null) {
    const clearEntry = (entry) => {
      if (!entry) return;
      for (const sp of entry.arWords) {
        sp.classList.remove('is-word-passed', 'is-word-active');
        sp.style.removeProperty('--word-prog');
      }
      for (const sp of entry.phWords) {
        sp.classList.remove('is-word-passed', 'is-word-active');
        sp.style.removeProperty('--word-prog');
      }
    };
    if (scope && itemId && duaSync.nodesByScope[scope]) {
      clearEntry(duaSync.nodesByScope[scope].get(itemId));
    } else if (scope && duaSync.nodesByScope[scope]) {
      duaSync.nodesByScope[scope].forEach(clearEntry);
    } else {
      Object.values(duaSync.nodesByScope).forEach((map) => map.forEach(clearEntry));
    }
    duaSync.lastArIdx = -1;
    duaSync.lastArProg = -1;
    duaSync.lastPhIdx = -1;
    duaSync.lastPhProg = -1;
  }

  function stopDuaSyncLoop() {
    if (duaSync.rafId !== null) {
      cancelAnimationFrame(duaSync.rafId);
      duaSync.rafId = null;
    }
    duaSync.activeKey = null;
    duaSync.arTimeline = null;
    duaSync.phTimeline = null;
  }

  function applyWordTimelineAtTime(wordSpans, timeline, timeMs, lastIdxKey, lastProgKey) {
    if (!wordSpans.length || !timeline || !timeline.length) return;
    let idx = 0;
    for (let i = 0; i < timeline.length; i++) {
      if (timeMs >= timeline[i][0]) idx = i;
      else break;
    }
    const [sMs, eMs] = timeline[idx];
    const activeDur = Math.max(70, (eMs - sMs) * 0.82);
    let prog = 6;
    if (timeMs >= sMs + activeDur) {
      prog = 100;
    } else if (timeMs > sMs) {
      const t = Math.max(0, Math.min(1, (timeMs - sMs) / activeDur));
      prog = Math.max(6, Math.min(100, Math.round((1 - Math.pow(1 - t, 1.35)) * 100)));
    }

    if (idx !== duaSync[lastIdxKey]) {
      for (let i = 0; i < wordSpans.length; i++) {
        const sp = wordSpans[i];
        const passed = i < idx;
        const active = i === idx;
        sp.classList.toggle('is-word-passed', passed);
        sp.classList.toggle('is-word-active', active);
        if (!active) sp.style.removeProperty('--word-prog');
      }
      duaSync[lastIdxKey] = idx;
      duaSync[lastProgKey] = -1;
    }

    if (prog !== duaSync[lastProgKey]) {
      wordSpans[idx].style.setProperty('--word-prog', `${prog}%`);
      duaSync[lastProgKey] = prog;
    }
  }

  function updateDuaWordHighlight() {
    const scope = duaSpeech.mode || 'dua';
    const itemId = duaSpeech.currentDuaId;
    const audio = duaSpeech.audioEl;
    if (!duaSpeech.active || !itemId || !audio) return;
    const scopeMap = duaSync.nodesByScope[scope];
    const entry = scopeMap ? scopeMap.get(itemId) : null;
    if (!entry) return;

    const activeKey = `${scope}:${itemId}`;
    if (duaSync.activeKey !== activeKey || !duaSync.arTimeline) {
      const durMs = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 0;
      const bounds = duaSpeech.currentAudioBounds || (scope === 'dua' ? DUA_AUDIO_BOUNDS[itemId] : null);
      const startMs = bounds ? bounds[0] : 35;
      const endMs = bounds ? bounds[1] : (durMs > 500 ? durMs - 100 : 3000);
      if (!bounds && durMs <= 0) return;
      const anchors = duaSpeech.currentAudioSrc ? SPIRITUAL_CLAUSE_ANCHORS[duaSpeech.currentAudioSrc] : null;
      duaSync.activeKey = activeKey;
      duaSync.activeSpanMs = Math.max(300, endMs - startMs);
      duaSync.arTimeline = buildDuaWordTimeline(entry.arWords, startMs, endMs, true, anchors);
      duaSync.phTimeline = buildDuaWordTimeline(entry.phWords, startMs, endMs, false, anchors);
      duaSync.lastArIdx = -1;
      duaSync.lastArProg = -1;
      duaSync.lastPhIdx = -1;
      duaSync.lastPhProg = -1;
    }

    const rate = Number.isFinite(audio.playbackRate) ? audio.playbackRate : 1;
    const adaptiveLookahead = Math.min(DUA_SYNC_LOOKAHEAD_MS, Math.max(55, Math.round(duaSync.activeSpanMs * 0.055))) * rate;
    const timeMs = (Number.isFinite(audio.currentTime) ? audio.currentTime * 1000 : 0) + adaptiveLookahead;
    applyWordTimelineAtTime(entry.arWords, duaSync.arTimeline, timeMs, 'lastArIdx', 'lastArProg');
    applyWordTimelineAtTime(entry.phWords, duaSync.phTimeline, timeMs, 'lastPhIdx', 'lastPhProg');
  }

  function startDuaSyncLoop() {
    stopDuaSyncLoop();
    const tick = () => {
      if (!duaSpeech.active || !duaSpeech.audioEl) {
        duaSync.rafId = null;
        return;
      }
      const modeMatchesTab =
        (duaSpeech.mode === 'dua' && currentSpiritualSubtab === 'duas') ||
        (duaSpeech.mode === 'tasbih' && currentSpiritualSubtab === 'tasbih') ||
        (duaSpeech.mode === 'adhkar' && currentSpiritualSubtab === 'adhkar');
      if (!document.hidden && currentView === 'spiritual' && modeMatchesTab) {
        updateDuaWordHighlight();
      }
      duaSync.rafId = requestAnimationFrame(tick);
    };
    duaSync.rafId = requestAnimationFrame(tick);
  }

  function stopDuaSpeech(silent = false) {
    const wasActive = duaSpeech.active;
    duaSpeech.token += 1;
    duaSpeech.active = false;
    duaSpeech.currentDuaId = null;
    duaSpeech.currentAudioSrc = null;
    duaSpeech.currentAudioBounds = null;
    duaSpeech.currentPart = null;
    duaSpeech.isPlayAll = false;
    duaSpeech.statusText = '';
    stopDuaSyncLoop();
    clearDuaWordHighlight();

    if (duaSpeech.audioEl) {
      try {
        duaSpeech.audioEl.pause();
        duaSpeech.audioEl.currentTime = 0;
        duaSpeech.audioEl.src = '';
      } catch (_) {}
      duaSpeech.audioEl = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }

    if (!adhanPlayer.playing) clearAdhanMediaSession();
    syncDuaSpeechHighlightUI();
    if (wasActive && !silent) {
      triggerVibration(12);
    }
  }

  async function resolveSpiritualAudioUrl(srcPath) {
    if (!srcPath) return '';
    if (duaSpeech.blobCache[srcPath]) return duaSpeech.blobCache[srcPath];
    try {
      const resp = await fetch(srcPath);
      if (resp.ok) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        duaSpeech.blobCache[srcPath] = url;
        return url;
      }
    } catch (_) {
      // Secours direct par chemin relatif si ouvert en file://
    }
    return srcPath;
  }

  async function resolveDuaAudioUrl(duaId) {
    return resolveSpiritualAudioUrl(`./duas-audio/${duaId}.mp3`);
  }

  /** Secours synthèse vocale arabe uniquement si le fichier MP3 local ne peut pas être lu. */
  function playDuaFallbackTTS(dua, baseRate, token, onDone) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onDone();
      return;
    }
    const arVoice = findArabicSpeechVoice(false);
    const utter = new SpeechSynthesisUtterance(arVoice ? (dua.arabic || dua.ar || '') : (dua.phonetic || dua.ph || ''));
    if (arVoice) {
      utter.voice = arVoice;
      utter.lang = arVoice.lang || 'ar-EG';
    } else {
      const frVoice = findFrenchSpeechVoice(false);
      if (frVoice) utter.voice = frVoice;
      utter.lang = 'fr-FR';
    }
    utter.rate = Math.max(0.68, Math.min(1.05, baseRate * 0.78));
    utter.onend = () => { if (duaSpeech.token === token) onDone(); };
    utter.onerror = () => { if (duaSpeech.token === token) onDone(); };
    try { window.speechSynthesis.speak(utter); } catch (_) { onDone(); }
  }

  /** Récite un ou plusieurs Duas uniquement en arabe avec voix humaine douce & calme (100 % hors ligne). */
  function speakDuaList(duas, isPlayAll = false) {
    if (!Array.isArray(duas) || duas.length === 0) {
      showToast('Aucun dua à réciter dans cette sélection.');
      return;
    }
    if (adhanPlayer.playing) {
      showToast('L\'Adhan est en cours de lecture.');
      return;
    }
    if (!state.settings.soundEnabled) {
      showToast('Activez « Son des rappels » dans Réglages pour écouter les duas.');
      return;
    }

    stopAmbientSound();
    stopDuaSpeech(true);
    stopQuranRecitation(true);
    ensureAudioContext();

    const token = duaSpeech.token;
    const baseRate = [0.85, 1, 1.15].includes(Number(state.settings.duaSpeechRate))
      ? Number(state.settings.duaSpeechRate)
      : 1;

    duaSpeech.active = true;
    duaSpeech.mode = 'dua';
    duaSpeech.isPlayAll = isPlayAll;
    triggerVibration(16);

    const playDuaAt = async (duaIdx) => {
      if (duaSpeech.token !== token || adhanPlayer.playing) return;
      if (duaIdx >= duas.length) {
        stopDuaSpeech(true);
        if (isPlayAll) showToast('Récitation des duas terminée.');
        return;
      }

      const dua = duas[duaIdx];
      const prefixLabel = isPlayAll ? `(${duaIdx + 1}/${duas.length}) ` : '';
      stopDuaSyncLoop();
      clearDuaWordHighlight();
      duaSpeech.currentDuaId = dua.id;
      duaSpeech.currentAudioSrc = `./duas-audio/${dua.id}.mp3`;
      duaSpeech.currentAudioBounds = DUA_AUDIO_BOUNDS[dua.id] || null;
      duaSpeech.currentPart = 'arabic';
      duaSpeech.statusText = `${prefixLabel}Récitation en arabe · ${dua.title}`;
      syncDuaSpeechHighlightUI();

      if (isPlayAll) {
        if (!document.getElementById(`dua-card-${dua.id}`) && duaIdx >= duasVisibleLimit) {
          duasVisibleLimit = duaIdx + 1;
          renderDuas();
        }
        const cardEl = document.getElementById(`dua-card-${dua.id}`);
        if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      const advanceNext = () => {
        if (duaSpeech.token !== token) return;
        setTimeout(() => playDuaAt(duaIdx + 1), isPlayAll ? 900 : 80);
      };

      const audioUrl = await resolveDuaAudioUrl(dua.id);
      if (duaSpeech.token !== token || adhanPlayer.playing) return;

      const audio = new Audio(audioUrl);
      audio.preload = 'auto';
      audio.playbackRate = [0.85, 1, 1.15].includes(Number(state.settings.duaSpeechRate))
        ? Number(state.settings.duaSpeechRate)
        : baseRate;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      else if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
      duaSpeech.audioEl = audio;

      let finishedThis = false;
      const finishTrack = () => {
        if (finishedThis || duaSpeech.token !== token) return;
        finishedThis = true;
        try { audio.pause(); } catch (_) {}
        advanceNext();
      };

      audio.addEventListener('ended', finishTrack);
      audio.addEventListener('error', () => {
        if (duaSpeech.token !== token || finishedThis) return;
        finishedThis = true;
        playDuaFallbackTTS(dua, baseRate, token, advanceNext);
      });

      try {
        await audio.play();
        updateDuaMediaSession(dua);
        startDuaSyncLoop();
      } catch (_) {
        if (duaSpeech.token === token && !finishedThis) {
          finishedThis = true;
          playDuaFallbackTTS(dua, baseRate, token, advanceNext);
        }
      }
    };

    playDuaAt(0);
  }

  function speakSingleDua(dua) {
    if (duaSpeech.active && duaSpeech.mode === 'dua' && !duaSpeech.isPlayAll && duaSpeech.currentDuaId === dua.id) {
      stopDuaSpeech();
      return;
    }
    speakDuaList([dua], false);
  }

  function speakAllFilteredDuas() {
    if (duaSpeech.active && duaSpeech.mode === 'dua' && duaSpeech.isPlayAll) {
      stopDuaSpeech();
      return;
    }
    const list = getFilteredDuas();
    speakDuaList(list, true);
  }

  /** Récite la formule Tasbih active par la vraie voix du Cheikh avec illumination dorée mot par mot. */
  async function speakActiveTasbih(forceRestart = false) {
    const preset = getActiveTasbihPreset();
    if (!preset || !preset.audio) return;
    if (!forceRestart && duaSpeech.active && duaSpeech.mode === 'tasbih' && duaSpeech.currentDuaId === preset.id) {
      stopDuaSpeech();
      return;
    }
    if (adhanPlayer.playing) {
      if (!forceRestart) showToast('L\'Adhan est en cours de lecture.');
      return;
    }
    if (!state.settings.soundEnabled) {
      if (!forceRestart) showToast('Activez « Son des rappels » dans Réglages pour écouter le Tasbih.');
      return;
    }

    const baseRate = [0.85, 1, 1.15].includes(Number(state.settings.duaSpeechRate))
      ? Number(state.settings.duaSpeechRate)
      : 1;

    // Redémarrage instantané (< 10 ms) sur les clics rapides de la même formule sans recréer le décodeur Audio
    if (forceRestart && duaSpeech.active && duaSpeech.mode === 'tasbih' && duaSpeech.currentDuaId === preset.id && duaSpeech.audioEl) {
      try {
        duaSpeech.audioEl.playbackRate = baseRate;
        duaSpeech.audioEl.currentTime = 0;
        clearDuaWordHighlight('tasbih', preset.id);
        await duaSpeech.audioEl.play();
        if (duaSync.rafId === null) startDuaSyncLoop();
        return;
      } catch (_) {}
    }

    stopAmbientSound();
    stopDuaSpeech(true);
    stopQuranRecitation(true);
    ensureAudioContext();

    const token = duaSpeech.token;

    duaSpeech.active = true;
    duaSpeech.mode = 'tasbih';
    duaSpeech.isPlayAll = false;
    duaSpeech.currentDuaId = preset.id;
    duaSpeech.currentAudioSrc = preset.audio;
    duaSpeech.currentAudioBounds = preset.bounds || null;
    duaSpeech.currentPart = 'arabic';
    syncDuaSpeechHighlightUI();
    if (!forceRestart) triggerVibration(14);

    const audioUrl = await resolveSpiritualAudioUrl(preset.audio);
    if (duaSpeech.token !== token || adhanPlayer.playing) return;

    const audio = new Audio(audioUrl);
    audio.preload = 'auto';
    audio.playbackRate = baseRate;
    if ('preservesPitch' in audio) audio.preservesPitch = true;
    else if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
    duaSpeech.audioEl = audio;

    let finished = false;
    const onDone = () => {
      if (finished || duaSpeech.token !== token) return;
      finished = true;
      stopDuaSpeech(true);
    };

    audio.addEventListener('ended', onDone);
    audio.addEventListener('error', () => {
      if (finished || duaSpeech.token !== token) return;
      finished = true;
      playDuaFallbackTTS(preset, baseRate, token, onDone);
    });

    try {
      await audio.play();
      updateDuaMediaSession({ title: preset.short, reciter: preset.reciter, categoryLabel: 'Tasbih & Dhikr' });
      startDuaSyncLoop();
    } catch (_) {
      if (!finished && duaSpeech.token === token) {
        finished = true;
        stopDuaSpeech(true);
      }
    }
  }

  /** Récite un ou plusieurs Adhkar Matin/Soir par la vraie voix du Cheikh et valide automatiquement +1 sur le compteur à la fin. */
  function speakAdhkarList(items, isPlayAll = false) {
    if (!Array.isArray(items) || items.length === 0) return;
    if (adhanPlayer.playing) {
      showToast('L\'Adhan est en cours de lecture.');
      return;
    }
    if (!state.settings.soundEnabled) {
      showToast('Activez « Son des rappels » dans Réglages pour écouter les Adhkar.');
      return;
    }

    stopAmbientSound();
    stopDuaSpeech(true);
    stopQuranRecitation(true);
    ensureAudioContext();

    const token = duaSpeech.token;
    const periodAtStart = currentAdhkarPeriod;
    const baseRate = [0.85, 1, 1.15].includes(Number(state.settings.duaSpeechRate))
      ? Number(state.settings.duaSpeechRate)
      : 1;

    duaSpeech.active = true;
    duaSpeech.mode = 'adhkar';
    duaSpeech.isPlayAll = isPlayAll;
    triggerVibration(16);

    const playAt = async (idx) => {
      if (duaSpeech.token !== token || adhanPlayer.playing) return;
      if (idx >= items.length) {
        stopDuaSpeech(true);
        if (isPlayAll) showToast(`Écoute des Adhkar du ${periodAtStart === 'morning' ? 'matin' : 'soir'} terminée.`);
        return;
      }

      const rawItem = items[idx];
      const item = resolveAdhkarEntry(rawItem, periodAtStart);
      stopDuaSyncLoop();
      clearDuaWordHighlight();
      duaSpeech.currentDuaId = item.id;
      duaSpeech.currentAudioSrc = item.audio;
      duaSpeech.currentAudioBounds = item.bounds || null;
      duaSpeech.currentPart = 'arabic';
      syncDuaSpeechHighlightUI();

      if (isPlayAll) {
        const rowEl = document.getElementById(`adhkar-item-${item.id}`);
        if (rowEl) rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      const advanceNext = (completedNaturally) => {
        if (duaSpeech.token !== token) return;
        if (completedNaturally) {
          incrementAdhkarCountAfterAudio(rawItem, periodAtStart);
        }
        setTimeout(() => playAt(idx + 1), isPlayAll ? 950 : 90);
      };

      const audioUrl = await resolveSpiritualAudioUrl(item.audio);
      if (duaSpeech.token !== token || adhanPlayer.playing) return;

      const audio = new Audio(audioUrl);
      audio.preload = 'auto';
      audio.playbackRate = baseRate;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      else if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
      duaSpeech.audioEl = audio;

      let finishedThis = false;
      const finishTrack = () => {
        if (finishedThis || duaSpeech.token !== token) return;
        finishedThis = true;
        try { audio.pause(); } catch (_) {}
        advanceNext(true);
      };

      audio.addEventListener('ended', finishTrack);
      audio.addEventListener('error', () => {
        if (duaSpeech.token !== token || finishedThis) return;
        finishedThis = true;
        playDuaFallbackTTS(item, baseRate, token, () => advanceNext(true));
      });

      try {
        await audio.play();
        updateDuaMediaSession({
          title: item.title,
          reciter: item.reciter,
          categoryLabel: periodAtStart === 'morning' ? 'Adhkar du matin' : 'Adhkar du soir'
        });
        startDuaSyncLoop();
      } catch (_) {
        if (duaSpeech.token === token && !finishedThis) {
          finishedThis = true;
          playDuaFallbackTTS(item, baseRate, token, () => advanceNext(true));
        }
      }
    };

    playAt(0);
  }

  function speakSingleAdhkar(item) {
    if (duaSpeech.active && duaSpeech.mode === 'adhkar' && !duaSpeech.isPlayAll && duaSpeech.currentDuaId === item.id) {
      stopDuaSpeech();
      return;
    }
    speakAdhkarList([item], false);
  }

  function speakAllAdhkar() {
    if (duaSpeech.active && duaSpeech.mode === 'adhkar' && duaSpeech.isPlayAll) {
      stopDuaSpeech();
      return;
    }
    speakAdhkarList(ADHKAR_ITEMS, true);
  }

  function renderDuas(force = false) {
    if (!dom.duasList) return;
    applyDuaA11ySettingsUI();
    const favArr = Array.isArray(state.duas?.favorites) ? state.duas.favorites : [];
    const favSet = new Set(favArr);
    const q = normalizeSearchText(currentDuaSearch.trim());
    const renderSig = `${currentDuaCategory}|${q}|${duasVisibleLimit}|${favArr.join(',')}`;
    if (!force && renderSig === lastDuasRenderSig && dom.duasList.childElementCount > 0) {
      syncDuaSpeechHighlightUI();
      return;
    }
    lastDuasRenderSig = renderSig;
    const filtered = getFilteredDuas();

    dom.duasList.innerHTML = '';
    duaSync.nodesByScope.dua.clear();
    if (duaSpeech.mode === 'dua') {
      duaSync.activeKey = null;
      duaSync.arTimeline = null;
      duaSync.phTimeline = null;
      duaSync.lastArIdx = -1;
      duaSync.lastArProg = -1;
      duaSync.lastPhIdx = -1;
      duaSync.lastPhProg = -1;
    }
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'duas-empty';
      empty.textContent = currentDuaCategory === 'favorites'
        ? 'Aucun dua en favori pour l\'instant. Appuyez sur ★ sur un dua pour l\'épingler ici.'
        : 'Aucune invocation ne correspond à votre recherche.';
      dom.duasList.appendChild(empty);
      if (dom.duasPagination) dom.duasPagination.hidden = true;
      syncDuaSpeechHighlightUI();
      return;
    }

    // Affiche seulement les 3 premiers duas par défaut (sauf recherche active) pour éviter un long défilement
    const visibleDuas = q ? filtered : filtered.slice(0, duasVisibleLimit);
    const remaining = Math.max(0, filtered.length - visibleDuas.length);

    const fragment = document.createDocumentFragment();
    for (const dua of visibleDuas) {
      const isFav = favSet.has(dua.id);
      const card = document.createElement('article');
      card.className = 'dua-card';
      card.id = `dua-card-${dua.id}`;
      card.dataset.duaId = dua.id;
      card.setAttribute('role', 'listitem');

      const head = document.createElement('div');
      head.className = 'dua-card-head';

      const catBadge = document.createElement('span');
      catBadge.className = 'dua-cat-badge';
      catBadge.textContent = dua.categoryLabel;

      const headActions = document.createElement('div');
      headActions.className = 'dua-head-actions';

      const shareImgBtn = document.createElement('button');
      shareImgBtn.type = 'button';
      shareImgBtn.className = 'dua-icon-btn';
      shareImgBtn.setAttribute('aria-label', `Partager « ${dua.title} » en carte image`);
      shareImgBtn.title = 'Partager en belle carte image (WhatsApp)';
      shareImgBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>';
      shareImgBtn.addEventListener('click', () => {
        generateAndShareSpiritualCard({
          badge: dua.categoryLabel,
          title: dua.title,
          arabic: dua.arabic,
          phonetic: adaptTransliterationToFrench(dua.phonetic),
          french: dua.french,
          source: dua.source,
          filename: `mizan-dua-${dua.id}.png`
        });
      });

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'dua-icon-btn';
      copyBtn.setAttribute('aria-label', `Copier « ${dua.title} »`);
      copyBtn.title = 'Copier ce dua';
      copyBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
      copyBtn.addEventListener('click', () => copyDuaToClipboard(dua));

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `dua-icon-btn dua-fav-btn${isFav ? ' is-fav' : ''}`;
      favBtn.setAttribute('aria-label', isFav ? `Retirer « ${dua.title} » des favoris` : `Ajouter « ${dua.title} » aux favoris`);
      favBtn.setAttribute('aria-pressed', String(isFav));
      favBtn.textContent = isFav ? '★' : '☆';
      favBtn.addEventListener('click', () => toggleDuaFavorite(dua.id));

      headActions.append(shareImgBtn, copyBtn, favBtn);
      head.append(catBadge, headActions);

      const titleEl = document.createElement('h3');
      titleEl.className = 'dua-title';
      titleEl.textContent = dua.title;

      // Gros bouton d'écoute accessible pour personnes malvoyantes & mains libres
      const listenBtn = document.createElement('button');
      listenBtn.type = 'button';
      listenBtn.className = 'btn-dua-listen';
      listenBtn.dataset.duaTitle = dua.title;
      listenBtn.setAttribute('aria-label', `Écouter « ${dua.title} » en arabe`);
      listenBtn.setAttribute('aria-pressed', 'false');
      listenBtn.addEventListener('click', () => speakSingleDua(dua));

      const arabicEl = document.createElement('p');
      arabicEl.className = 'dua-arabic';
      arabicEl.dataset.speechPart = 'arabic';
      arabicEl.setAttribute('dir', 'rtl');
      arabicEl.setAttribute('lang', 'ar');
      const arWordSpans = [];
      const arTokens = String(dua.arabic || '').trim().split(/\s+/).filter(Boolean);
      arTokens.forEach((tok, idx) => {
        const sp = document.createElement('span');
        sp.className = 'quran-word dua-word';
        sp.textContent = tok;
        arabicEl.appendChild(sp);
        if (idx < arTokens.length - 1) arabicEl.appendChild(document.createTextNode(' '));
        arWordSpans.push(sp);
      });

      const phoneticEl = document.createElement('p');
      phoneticEl.className = 'dua-phonetic';
      const phWordSpans = [];
      const phText = adaptTransliterationToFrench(dua.phonetic);
      const phTokens = phText.split(/\s+/).filter(Boolean);
      phTokens.forEach((ptok, idx) => {
        const sp = document.createElement('span');
        sp.className = 'quran-ph-word dua-ph-word';
        sp.textContent = ptok;
        phoneticEl.appendChild(sp);
        if (idx < phTokens.length - 1) phoneticEl.appendChild(document.createTextNode(' '));
        phWordSpans.push(sp);
      });

      duaSync.nodesByScope.dua.set(dua.id, { arWords: arWordSpans, phWords: phWordSpans });

      const frenchEl = document.createElement('p');
      frenchEl.className = 'dua-french';
      frenchEl.dataset.speechPart = 'french';
      frenchEl.textContent = `« ${dua.french} »`;

      const effectBox = document.createElement('div');
      effectBox.className = 'dua-effect-box';
      effectBox.dataset.speechPart = 'effect';

      const effectLabel = document.createElement('span');
      effectLabel.className = 'dua-effect-label';
      effectLabel.textContent = 'Effet & bienfait';

      const effectText = document.createElement('p');
      effectText.className = 'dua-effect-text';
      effectText.textContent = dua.effect;

      const sourceEl = document.createElement('span');
      sourceEl.className = 'dua-source';
      sourceEl.textContent = `Source : ${dua.source}`;

      effectBox.append(effectLabel, effectText, sourceEl);
      card.append(head, titleEl, listenBtn, arabicEl, phoneticEl, frenchEl, effectBox);
      fragment.appendChild(card);
    }

    dom.duasList.appendChild(fragment);

    if (dom.duasPagination) {
      const canExpand = !q && remaining > 0;
      const canCollapse = !q && duasVisibleLimit > DUAS_INITIAL_VISIBLE && filtered.length > DUAS_INITIAL_VISIBLE;
      dom.duasPagination.hidden = !canExpand && !canCollapse;
      if (dom.btnDuasMore) {
        dom.btnDuasMore.hidden = !canExpand;
        if (canExpand) {
          dom.btnDuasMore.textContent = `Voir plus de duas (${remaining} restant${remaining > 1 ? 's' : ''})`;
        }
      }
      if (dom.btnDuasLess) {
        dom.btnDuasLess.hidden = !canCollapse;
      }
    }

    syncDuaSpeechHighlightUI();
  }

  /** Ouvre l'espace Prières directement sur un dua précis (ex : Dou'a après l'Adhan). */
  function openDuaById(duaId) {
    currentDuaCategory = 'all';
    currentDuaSearch = '';
    const idx = DUAS_LIBRARY.findIndex((d) => d.id === duaId);
    if (idx >= duasVisibleLimit) {
      duasVisibleLimit = idx + 1;
    }
    if (dom.duaSearch) dom.duaSearch.value = '';
    if (dom.btnClearDuaSearch) dom.btnClearDuaSearch.hidden = true;
    dom.duaCatButtons.forEach((b) => {
      const active = b.dataset.duaCat === 'all';
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });

    if (currentView !== 'spiritual') {
      switchView('spiritual');
    }
    switchSpiritualSubtab('duas');
    renderDuas();

    setTimeout(() => {
      const target = document.getElementById(`dua-card-${duaId}`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('is-highlighted');
        setTimeout(() => target.classList.remove('is-highlighted'), 3500);
      }
    }, 120);
  }

  /* ==========================================================================
     11C. WIRD CORAN (114 SOURATES), ADHKAR GUIDÉS, BILAN DU SOIR, PIN & iOS
     ========================================================================== */

  /* ---------- Lecteur de récitation du Coran — 10 Grands Récitateurs (114 sourates) ---------- */
  const QURAN_USER_CACHE_NAME = 'ma-journee-quran-cache-v1';

  const QURAN_RECITERS = [
    {
      id: 'husary',
      qdcId: 6,
      name: 'Cheikh Mahmoud Khalil Al-Husary',
      shortName: 'Al-Husary',
      style: 'Lent & Tajwîd',
      bundled: {
        1: './quran-audio/001.mp3',
        108: './quran-audio/108.mp3',
        109: './quran-audio/109.mp3',
        110: './quran-audio/110.mp3',
        111: './quran-audio/111.mp3',
        112: './quran-audio/112.mp3',
        113: './quran-audio/113.mp3',
        114: './quran-audio/114.mp3'
      },
      primaryBase: 'https://download.quranicaudio.com/qdc/khalil_al_husary/murattal/',
      primaryPad: false,
      fallbackBase: 'https://download.quranicaudio.com/quran/mahmood_khaleel_al-husaree/',
      fallbackPad: true
    },
    {
      id: 'afasy',
      qdcId: 7,
      name: 'Cheikh Mishary Rashid Al-Afasy',
      shortName: 'Al-Afasy',
      style: 'Claire & mélodieuse',
      bundled: { 1: './quran-audio/afasy-001.mp3' },
      primaryBase: 'https://download.quranicaudio.com/qdc/mishari_al_afasy/murattal/',
      primaryPad: false,
      fallbackBase: 'https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/',
      fallbackPad: true
    },
    {
      id: 'abdulbasit',
      qdcId: 2,
      name: 'Cheikh Abdul Basit Abdus Samad',
      shortName: 'Abdul Basit',
      style: 'Profonde & classique',
      bundled: { 1: './quran-audio/abdulbasit-001.mp3' },
      primaryBase: 'https://download.quranicaudio.com/qdc/abdul_baset/murattal/',
      primaryPad: false,
      fallbackBase: 'https://download.quranicaudio.com/quran/abdul_basit_murattal/',
      fallbackPad: true
    },
    {
      id: 'sudais',
      qdcId: 3,
      name: 'Cheikh Abdul Rahman Al-Sudais',
      shortName: 'As-Sudais',
      style: 'Imam de La Mecque',
      bundled: { 1: './quran-audio/sudais-001.mp3' },
      primaryBase: 'https://download.quranicaudio.com/qdc/abdurrahmaan_as_sudais/murattal/',
      primaryPad: false,
      fallbackBase: 'https://download.quranicaudio.com/quran/abdurrahmaan_as-sudays/',
      fallbackPad: true
    },
    {
      id: 'minshawi',
      qdcId: 9,
      name: 'Cheikh Mohamed Siddiq Al-Minshawi',
      shortName: 'Al-Minshawi',
      style: 'Douce & émouvante',
      bundled: { 1: './quran-audio/minshawi-001.mp3' },
      primaryBase: 'https://download.quranicaudio.com/qdc/siddiq_minshawi/murattal/',
      primaryPad: false,
      fallbackBase: 'https://download.quranicaudio.com/quran/muhammad_siddeeq_al-minshaawee/',
      fallbackPad: true
    },
    {
      id: 'maher',
      qdcId: null,
      mp3quranReadId: 102,
      name: 'Cheikh Maher Al-Muaiqly',
      shortName: 'Al-Muaiqly',
      style: 'Apaisante & fluide',
      bundled: { 1: './quran-audio/maher-001.mp3' },
      primaryBase: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/',
      primaryPad: true,
      fallbackBase: 'https://download.quranicaudio.com/quran/maher_256/',
      fallbackPad: true
    },
    {
      id: 'ghamdi',
      qdcId: null,
      mp3quranReadId: 30,
      name: 'Cheikh Saad Al-Ghamdi',
      shortName: 'Al-Ghamdi',
      style: 'Douce & sereine',
      bundled: { 1: './quran-audio/ghamdi-001.mp3' },
      primaryBase: 'https://cdn.mp3quran.net/audio/saad-ghamdi/r1/',
      primaryPad: true,
      fallbackBase: 'https://download.quranicaudio.com/quran/sa3d_al-ghaamidi/complete/',
      fallbackPad: true
    },
    {
      id: 'dosari',
      qdcId: null,
      mp3quranReadId: 92,
      name: 'Cheikh Yasser Al-Dosari',
      shortName: 'Al-Dosari',
      style: 'Imam de La Mecque',
      bundled: { 1: './quran-audio/dosari-001.mp3' },
      primaryBase: 'https://cdn.mp3quran.net/audio/yasser-dosari/r1/',
      primaryPad: true,
      fallbackBase: 'https://download.quranicaudio.com/quran/yasser_ad-dussary/',
      fallbackPad: true
    },
    {
      id: 'kurdi',
      qdcId: null,
      mp3quranReadId: 221,
      name: 'Cheikh Raad Al-Kurdi',
      shortName: 'Raad Al-Kurdi',
      style: 'Profonde & apaisante',
      bundled: { 1: './quran-audio/kurdi-001.mp3' },
      primaryBase: 'https://cdn.mp3quran.net/audio/raad-kurdi/r1/',
      primaryPad: true,
      fallbackBase: 'https://cdn.mp3quran.net/audio/raad-kurdi/r1/',
      fallbackPad: true
    },
    {
      id: 'ajmi',
      qdcId: null,
      mp3quranReadId: 5,
      name: 'Cheikh Ahmed Al-Ajmi',
      shortName: 'Al-Ajmi',
      style: 'Puissante & émouvante',
      bundled: { 1: './quran-audio/ajmi-001.mp3' },
      primaryBase: 'https://cdn.mp3quran.net/audio/ahmad-ajmi/r1/',
      primaryPad: true,
      fallbackBase: 'https://download.quranicaudio.com/quran/ahmed_ibn_3ali_al-3ajamy/',
      fallbackPad: true
    }
  ];

  const quranReciter = {
    reciterId: null,
    surahNum: null,
    playing: false,
    paused: false,
    loading: false,
    downloadingKey: null,
    token: 0,
    audioEl: null,
    blobUrl: null,
    isSeeking: false,
    cachedKeys: new Set(),
    cacheLoaded: false,
    statusText: ''
  };

  function padSurah3(num) {
    return String(Math.max(1, Math.min(114, Math.floor(Number(num) || 1)))).padStart(3, '0');
  }

  function getQuranReciterById(id) {
    return QURAN_RECITERS.find((r) => r.id === id) || QURAN_RECITERS[0];
  }

  function getActiveQuranReciter() {
    return getQuranReciterById(state?.settings?.quranReciterId);
  }

  function getQuranCacheKey(reciterId, surahNum) {
    return `${reciterId}:${surahNum}`;
  }

  function getQuranBundledUrl(reciterId, num) {
    const rec = getQuranReciterById(reciterId);
    return rec.bundled[num] || null;
  }

  function getQuranRemoteUrls(reciterId, num) {
    const rec = getQuranReciterById(reciterId);
    const clean = Math.max(1, Math.min(114, Math.floor(Number(num) || 1)));
    const p1 = rec.primaryPad ? padSurah3(clean) : String(clean);
    const p2 = rec.fallbackPad ? padSurah3(clean) : String(clean);
    return [`${rec.primaryBase}${p1}.mp3`, `${rec.fallbackBase}${p2}.mp3`];
  }

  function isSurahBundled(reciterId, num) {
    return Boolean(getQuranBundledUrl(reciterId, num));
  }

  function isSurahOfflineReady(reciterId, num) {
    return isSurahBundled(reciterId, num) || quranReciter.cachedKeys.has(getQuranCacheKey(reciterId, num));
  }

  function formatAudioTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
    const total = Math.floor(seconds);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function revokeQuranReciterBlob() {
    if (quranReciter.blobUrl) {
      try { URL.revokeObjectURL(quranReciter.blobUrl); } catch (_) {}
      quranReciter.blobUrl = null;
    }
  }

  async function hydrateQuranOfflineCacheIndex() {
    if (quranReciter.cacheLoaded || typeof caches === 'undefined') return;
    quranReciter.cacheLoaded = true;
    try {
      const cache = await caches.open(QURAN_USER_CACHE_NAME);
      const keys = await cache.keys();
      keys.forEach((req) => {
        const matchedRec = QURAN_RECITERS.find(
          (r) => req.url.startsWith(r.primaryBase) || req.url.startsWith(r.fallbackBase)
        );
        if (!matchedRec) return;
        const m = /\/0*(\d{1,3})\.mp3(?:$|\?)/.exec(req.url);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n >= 1 && n <= 114) {
            quranReciter.cachedKeys.add(getQuranCacheKey(matchedRec.id, n));
          }
        }
      });
      syncQuranReciterUI();
    } catch (_) {}
  }

  async function findCachedSurahResponse(reciterId, surahNum) {
    if (typeof caches === 'undefined') return null;
    try {
      const cache = await caches.open(QURAN_USER_CACHE_NAME);
      const urls = getQuranRemoteUrls(reciterId, surahNum);
      for (const u of urls) {
        const hit = await cache.match(u);
        if (hit) return hit;
      }
    } catch (_) {}
    return null;
  }

  function updateQuranStatusBanner() {
    if (!dom.quranGuideStatus) return;
    const text = (quranReciter.playing || quranReciter.paused || quranReciter.loading || quranReciter.downloadingKey !== null)
      ? quranReciter.statusText
      : '';
    dom.quranGuideStatus.hidden = !text;
    dom.quranGuideStatus.textContent = text;
  }

  function updateQuranSeekUI() {
    if (!dom.rangeQuranSeek || !dom.quranRecitCurrent || !dom.quranRecitDuration) return;
    const curSurah = state.quran?.surah || 1;
    const rec = getActiveQuranReciter();
    const audio = quranReciter.audioEl;
    const isSameTrack = Boolean(
      audio &&
      quranReciter.surahNum === curSurah &&
      quranReciter.reciterId === rec.id &&
      (quranReciter.playing || quranReciter.paused)
    );

    if (!isSameTrack) {
      if (!quranReciter.isSeeking) {
        dom.rangeQuranSeek.value = '0';
        dom.rangeQuranSeek.style.setProperty('--seek-pct', '0%');
        dom.quranRecitCurrent.textContent = '00:00';
      }
      dom.quranRecitDuration.textContent = '--:--';
      return;
    }

    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const cur = Number.isFinite(audio.currentTime) && audio.currentTime >= 0 ? audio.currentTime : 0;
    dom.quranRecitDuration.textContent = dur > 0 ? formatAudioTime(dur) : '--:--';
    if (!quranReciter.isSeeking) {
      const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
      dom.quranRecitCurrent.textContent = formatAudioTime(cur);
      dom.rangeQuranSeek.value = String(Math.round(pct * 10));
      dom.rangeQuranSeek.style.setProperty('--seek-pct', `${pct.toFixed(2)}%`);
    }
    syncFloatingQuranPill();
  }

  function syncFloatingQuranPill() {
    const isActive = quranReciter.playing || quranReciter.paused || quranReciter.loading;
    if (dom.navQuranLiveDot) {
      dom.navQuranLiveDot.hidden = !quranReciter.playing;
    }
    if (!dom.floatingQuranPill) return;

    const showPill = isActive && (currentView !== 'quran' || currentQuranSubtab !== 'recite');
    dom.floatingQuranPill.hidden = !showPill;
    dom.floatingQuranPill.classList.toggle('is-paused', quranReciter.paused && !quranReciter.playing);
    if (!showPill) return;

    const surahNum = quranReciter.surahNum || state.quran?.surah || 1;
    const [fr] = QURAN_SURAHS[surahNum - 1] || ['Coran'];
    const rec = getQuranReciterById(quranReciter.reciterId || state?.settings?.quranReciterId);
    const audio = quranReciter.audioEl;
    const curSec = audio && Number.isFinite(audio.currentTime) ? formatAudioTime(audio.currentTime) : '00:00';
    const durSec = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? ` / ${formatAudioTime(audio.duration)}` : '';

    if (dom.floatingQuranTitle) {
      dom.floatingQuranTitle.textContent = `Sourate ${surahNum} · ${fr}`;
    }
    if (dom.floatingQuranSub) {
      const subState = quranReciter.loading
        ? 'Chargement...'
        : (quranReciter.paused ? `En pause · ${curSec}` : `${curSec}${durSec}`);
      dom.floatingQuranSub.textContent = `${rec.shortName} · ${subState}`;
    }
    if (dom.btnFloatingQuranToggle) {
      dom.btnFloatingQuranToggle.textContent = quranReciter.playing ? '⏸' : '▶';
      dom.btnFloatingQuranToggle.setAttribute('aria-label', quranReciter.playing ? 'Mettre en pause la récitation' : 'Reprendre la récitation');
    }
  }

  let lastCenteredQuranReciterId = null;

  function syncQuranReciterUI() {
    const curSurah = Math.max(1, Math.min(114, state.quran?.surah || 1));
    const rec = getActiveQuranReciter();
    const cacheKey = getQuranCacheKey(rec.id, curSurah);
    const isThisTrack = quranReciter.surahNum === curSurah && quranReciter.reciterId === rec.id;
    const isThisPlaying = quranReciter.playing && isThisTrack;
    const isThisPaused = quranReciter.paused && isThisTrack;
    const isThisLoading = quranReciter.loading && isThisTrack;
    const isBundled = isSurahBundled(rec.id, curSurah);
    const isUserCached = quranReciter.cachedKeys.has(cacheKey);
    const isOffline = isBundled || isUserCached;
    const isDownloading = quranReciter.downloadingKey === cacheKey;

    if (dom.quranReciterActiveName) {
      dom.quranReciterActiveName.textContent = rec.name;
    }
    if (dom.quranReciterChips && dom.quranReciterChips.length) {
      let activeChip = null;
      dom.quranReciterChips.forEach((chip) => {
        const isSelected = chip.dataset.reciterId === rec.id;
        chip.classList.toggle('active', isSelected);
        chip.setAttribute('aria-checked', String(isSelected));
        if (isSelected) activeChip = chip;
      });
      if (activeChip && currentView === 'quran' && currentQuranSubtab === 'recite' && lastCenteredQuranReciterId !== rec.id) {
        lastCenteredQuranReciterId = rec.id;
        try { activeChip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (_) {}
      }
    }
    if (dom.quranSurahSpotlight) {
      dom.quranSurahSpotlight.classList.toggle('is-reciting', quranReciter.playing);
    }
    if (dom.quranRecitEq) {
      dom.quranRecitEq.hidden = !quranReciter.playing;
    }
    if (dom.btnQuranReciteToggle) {
      dom.btnQuranReciteToggle.classList.toggle('is-playing', isThisPlaying);
      dom.btnQuranReciteToggle.classList.toggle('is-loading', isThisLoading);
      const ariaState = isThisLoading
        ? 'Chargement de la récitation'
        : (isThisPlaying ? 'Mettre en pause la récitation' : (isThisPaused ? 'Reprendre la récitation' : 'Écouter la récitation'));
      dom.btnQuranReciteToggle.setAttribute('aria-label', ariaState);
    }
    if (dom.quranReciteIconPlay) dom.quranReciteIconPlay.hidden = isThisPlaying;
    if (dom.quranReciteIconPause) dom.quranReciteIconPause.hidden = !isThisPlaying;
    if (dom.btnQuranReciteLabel) {
      if (isThisLoading) dom.btnQuranReciteLabel.textContent = 'Chargement...';
      else if (isThisPlaying) dom.btnQuranReciteLabel.textContent = 'Pause';
      else if (isThisPaused) dom.btnQuranReciteLabel.textContent = 'Reprendre';
      else dom.btnQuranReciteLabel.textContent = 'Écouter';
    }
    if (dom.quranRecitOfflinePill) {
      dom.quranRecitOfflinePill.classList.toggle('is-offline', isOffline);
      dom.quranRecitOfflinePill.textContent = isOffline ? '✓ Hors ligne' : '☁ En ligne';
    }
    if (dom.btnQuranSaveOffline) {
      dom.btnQuranSaveOffline.classList.toggle('is-saved', isOffline && !isDownloading);
      dom.btnQuranSaveOffline.classList.toggle('is-downloading', isDownloading);
      dom.btnQuranSaveOffline.disabled = isDownloading;
      if (isDownloading) {
        dom.btnQuranSaveOffline.textContent = 'Téléchargement...';
      } else if (isBundled) {
        dom.btnQuranSaveOffline.textContent = '✓ Intégrée hors ligne';
      } else if (isUserCached) {
        dom.btnQuranSaveOffline.textContent = '✓ Hors ligne · Suppr.';
      } else {
        dom.btnQuranSaveOffline.textContent = '⬇ Hors ligne';
      }
    }
    if (dom.selectQuranRecitRate) {
      const rate = [0.85, 1, 1.15].includes(Number(state?.settings?.quranRecitRate))
        ? Number(state.settings.quranRecitRate)
        : 1;
      dom.selectQuranRecitRate.value = String(rate);
    }
    if (dom.toggleQuranAutoplayNext) {
      dom.toggleQuranAutoplayNext.checked = state?.settings?.quranAutoplayNext !== false;
    }

    updateQuranSeekUI();
    updateQuranStatusBanner();
    syncFloatingQuranPill();
  }

  function updateQuranMediaSession(reciterId, surahNum) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const [fr, , meaning] = QURAN_SURAHS[surahNum - 1] || ['Coran', '', ''];
    const rec = getQuranReciterById(reciterId);
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `Sourate ${surahNum} · ${fr} (${meaning})`,
        artist: rec.name,
        album: 'Le Saint Coran · Mizan',
        artwork: [
          { src: './icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: './icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      });
      navigator.mediaSession.setActionHandler('play', () => {
        playQuranRecitation(state.quran?.surah || surahNum, { resumeIfSame: true });
      });
      navigator.mediaSession.setActionHandler('pause', () => pauseQuranRecitation());
      navigator.mediaSession.setActionHandler('stop', () => stopQuranRecitation());
      navigator.mediaSession.setActionHandler('previoustrack', () => stepQuranSurah(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => stepQuranSurah(1));
    } catch (_) {}
  }

  function getOrCreateQuranReciterAudio() {
    if (quranReciter.audioEl) return quranReciter.audioEl;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.addEventListener('timeupdate', () => {
      updateQuranSeekUI();
      if (quranReciter.playing) syncQuranWordHighlight(false);
    });
    audio.addEventListener('loadedmetadata', () => {
      updateQuranSeekUI();
      quranSync.estimatedCacheKey = '';
      if (quranReciter.playing || quranReciter.paused) syncQuranWordHighlight(false);
    });
    audio.addEventListener('durationchange', () => {
      updateQuranSeekUI();
      quranSync.estimatedCacheKey = '';
    });
    quranReciter.audioEl = audio;
    return audio;
  }

  function stopQuranRecitation(silent = false) {
    const wasActive = quranReciter.playing || quranReciter.paused || quranReciter.loading;
    quranReciter.token += 1;
    quranReciter.playing = false;
    quranReciter.paused = false;
    quranReciter.loading = false;
    quranReciter.reciterId = null;
    quranReciter.surahNum = null;
    quranReciter.statusText = '';
    stopQuranSyncLoop();
    clearQuranWordHighlight();
    if (quranReciter.audioEl) {
      try {
        quranReciter.audioEl.pause();
        quranReciter.audioEl.onended = null;
        quranReciter.audioEl.onerror = null;
        quranReciter.audioEl.removeAttribute('src');
        quranReciter.audioEl.load();
      } catch (_) {}
    }
    revokeQuranReciterBlob();
    syncQuranReciterUI();
    if (wasActive && !silent) triggerVibration(12);
  }

  function pauseQuranRecitation() {
    if (!quranReciter.playing || !quranReciter.audioEl) return;
    try { quranReciter.audioEl.pause(); } catch (_) {}
    quranReciter.playing = false;
    quranReciter.paused = true;
    stopQuranSyncLoop();
    const cur = quranReciter.surahNum || state.quran?.surah || 1;
    const rec = getQuranReciterById(quranReciter.reciterId);
    const [fr] = QURAN_SURAHS[cur - 1] || ['Coran'];
    quranReciter.statusText = `En pause · Sourate ${cur} (${fr}) — ${rec.shortName}`;
    syncQuranReciterUI();
    triggerVibration(10);
  }

  async function playQuranRecitation(surahNum, { resumeIfSame = false, reciterId = null, startAtSec = null } = {}) {
    const cleanNum = Math.max(1, Math.min(114, Math.floor(Number(surahNum) || 1)));
    const rec = reciterId ? getQuranReciterById(reciterId) : getActiveQuranReciter();
    const cacheKey = getQuranCacheKey(rec.id, cleanNum);

    if (adhanPlayer.playing) {
      showToast('L\'Adhan est en cours de lecture.');
      return;
    }
    if (!state.settings.soundEnabled) {
      showToast('Activez « Son des rappels » dans Réglages pour écouter la récitation.');
      return;
    }

    const [fr] = QURAN_SURAHS[cleanNum - 1];
    const rate = [0.85, 1, 1.15].includes(Number(state.settings.quranRecitRate))
      ? Number(state.settings.quranRecitRate)
      : 1;

    // Option A : ouvre automatiquement le panneau des versets pour suivre l'illumination mot par mot
    if (currentView === 'quran' && currentQuranSubtab === 'recite' && !quranVerses.userClosedManually) {
      if (!quranVerses.open) {
        toggleQuranVersesPanel(true, { autoOpened: true });
      } else if (quranVerses.loadedSurah !== cleanNum) {
        loadAndRenderQuranVerses(cleanNum);
      }
    } else if (quranVerses.open && quranVerses.loadedSurah !== cleanNum) {
      loadAndRenderQuranVerses(cleanNum);
    }

    // Reprise directe au même endroit si même sourate & même récitateur en pause
    if (
      resumeIfSame &&
      quranReciter.paused &&
      quranReciter.surahNum === cleanNum &&
      quranReciter.reciterId === rec.id &&
      quranReciter.audioEl
    ) {
      stopAmbientSound();
      stopDuaSpeech(true);
      ensureAudioContext();
      try {
        quranReciter.audioEl.volume = 1;
        quranReciter.audioEl.playbackRate = rate;
        if (Number.isFinite(startAtSec) && startAtSec >= 0) {
          quranReciter.audioEl.currentTime = startAtSec;
        }
        await quranReciter.audioEl.play();
        quranReciter.playing = true;
        quranReciter.paused = false;
        quranReciter.loading = false;
        const modeLabel = isSurahOfflineReady(rec.id, cleanNum) ? 'Hors ligne' : 'En ligne';
        quranReciter.statusText = `Récitation · Sourate ${cleanNum} (${fr}) · ${rec.shortName} (${modeLabel})`;
        updateQuranMediaSession(rec.id, cleanNum);
        prepareQuranSyncForTrack(rec.id, cleanNum);
        startQuranSyncLoop();
        syncQuranReciterUI();
        return;
      } catch (_) {
        // Si la reprise échoue, on relance proprement
      }
    }

    stopAmbientSound();
    stopDuaSpeech(true);
    stopQuranRecitation(true);
    ensureAudioContext();

    const token = quranReciter.token;
    const audio = getOrCreateQuranReciterAudio();
    quranReciter.reciterId = rec.id;
    quranReciter.surahNum = cleanNum;
    quranReciter.loading = true;
    quranReciter.playing = false;
    quranReciter.paused = false;
    quranReciter.statusText = `Chargement · Sourate ${cleanNum} (${fr}) — ${rec.shortName}...`;
    prepareQuranSyncForTrack(rec.id, cleanNum);
    syncQuranReciterUI();

    const bundledUrl = getQuranBundledUrl(rec.id, cleanNum);
    const remoteUrls = getQuranRemoteUrls(rec.id, cleanNum);
    let sourceLabel = 'Hors ligne';
    let fallbackUrl = null;
    let chosenSrc = null;

    if (bundledUrl) {
      chosenSrc = bundledUrl;
      sourceLabel = 'Hors ligne (intégré)';
    } else if (quranReciter.cachedKeys.has(cacheKey)) {
      const cachedResp = await findCachedSurahResponse(rec.id, cleanNum);
      if (quranReciter.token !== token || adhanPlayer.playing) return;
      if (cachedResp) {
        try {
          const blob = await cachedResp.blob();
          if (quranReciter.token !== token || adhanPlayer.playing) return;
          revokeQuranReciterBlob();
          quranReciter.blobUrl = URL.createObjectURL(blob);
          chosenSrc = quranReciter.blobUrl;
          sourceLabel = 'Hors ligne (sauvegardé)';
        } catch (_) {
          quranReciter.cachedKeys.delete(cacheKey);
        }
      } else {
        quranReciter.cachedKeys.delete(cacheKey);
      }
    }

    if (!chosenSrc) {
      if (!navigator.onLine) {
        stopQuranRecitation(true);
        showToast(`Sourate ${cleanNum} (${fr}) par ${rec.shortName} non téléchargée hors ligne. Al-Fâtiha est déjà hors ligne pour les 10 récitateurs (et 108–114 pour Al-Husary).`);
        return;
      }
      chosenSrc = remoteUrls[0];
      fallbackUrl = remoteUrls[1];
      sourceLabel = 'En ligne · ⬇ pour sauver hors ligne';
    }

    const startWithUrl = (srcUrl, nextFallback) => {
      if (quranReciter.token !== token || adhanPlayer.playing) return;
      audio.onended = () => {
        if (quranReciter.token !== token) return;
        if (quranSleep.mode === 'surah') {
          setQuranSleepTimer('off', true);
          stopQuranRecitation(true);
          showToast(`Fin de la sourate ${fr} atteinte · bonne nuit !`);
          return;
        }
        const shouldChain = state.settings.quranAutoplayNext !== false && cleanNum < 114;
        if (shouldChain) {
          const nextNum = cleanNum + 1;
          state.quran.surah = nextNum;
          state.quran.page = QURAN_SURAHS[nextNum - 1][4];
          saveState({ skipAlarms: true });
          renderQuranWird();
          setTimeout(() => {
            if (quranReciter.token === token && !adhanPlayer.playing) {
              playQuranRecitation(nextNum, { reciterId: rec.id });
            }
          }, 650);
        } else {
          stopQuranRecitation(true);
          showToast(`Récitation de la sourate ${fr} (${rec.shortName}) terminée.`);
        }
      };

      audio.onerror = () => {
        if (quranReciter.token !== token) return;
        if (nextFallback) {
          startWithUrl(nextFallback, null);
          return;
        }
        stopQuranRecitation(true);
        showToast(`Impossible de charger ${fr} (${rec.shortName}). Vérifiez votre connexion ou essayez Al-Fâtiha (hors ligne).`);
      };

      audio.src = srcUrl;
      audio.volume = 1;
      audio.playbackRate = rate;
      if (Number.isFinite(startAtSec) && startAtSec > 0) {
        const applyPendingStart = () => {
          audio.removeEventListener('loadedmetadata', applyPendingStart);
          if (quranReciter.token !== token) return;
          try {
            audio.currentTime = Math.min(startAtSec, Math.max(0, (audio.duration || startAtSec) - 0.1));
          } catch (_) {}
        };
        audio.addEventListener('loadedmetadata', applyPendingStart);
      }
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(() => {
          if (quranReciter.token !== token || adhanPlayer.playing) {
            try { audio.pause(); } catch (_) {}
            return;
          }
          quranReciter.loading = false;
          quranReciter.playing = true;
          quranReciter.paused = false;
          quranReciter.statusText = `Récitation · Sourate ${cleanNum} (${fr}) · ${rec.shortName} (${sourceLabel})`;
          updateQuranMediaSession(rec.id, cleanNum);
          startQuranSyncLoop();
          syncQuranReciterUI();
        }).catch(() => {
          if (quranReciter.token !== token) return;
          if (nextFallback) {
            startWithUrl(nextFallback, null);
          } else {
            stopQuranRecitation(true);
            showToast('Appuyez à nouveau sur « Écouter » pour lancer la récitation.');
          }
        });
      }
    };

    startWithUrl(chosenSrc, fallbackUrl);
  }

  function toggleQuranRecitation() {
    const cur = Math.max(1, Math.min(114, state.quran?.surah || 1));
    const rec = getActiveQuranReciter();
    const isSame = quranReciter.surahNum === cur && quranReciter.reciterId === rec.id;
    if (quranReciter.playing && isSame) {
      pauseQuranRecitation();
    } else if (quranReciter.loading && isSame) {
      stopQuranRecitation();
    } else if (quranReciter.paused && isSame) {
      playQuranRecitation(cur, { resumeIfSame: true, reciterId: rec.id });
    } else {
      playQuranRecitation(cur, { reciterId: rec.id });
    }
  }

  async function toggleSurahOfflineStorage() {
    const cur = Math.max(1, Math.min(114, state.quran?.surah || 1));
    const rec = getActiveQuranReciter();
    const cacheKey = getQuranCacheKey(rec.id, cur);
    const [fr] = QURAN_SURAHS[cur - 1];

    if (isSurahBundled(rec.id, cur)) {
      showToast(`${fr} par ${rec.shortName} est déjà intégrée en permanence hors ligne.`);
      return;
    }
    if (quranReciter.downloadingKey !== null) {
      showToast('Un téléchargement hors ligne est déjà en cours...');
      return;
    }
    if (typeof caches === 'undefined') {
      showToast('Le stockage hors ligne n\'est pas disponible sur ce navigateur.');
      return;
    }

    // Si déjà sauvegardée pour ce récitateur, permettre de libérer l'espace
    if (quranReciter.cachedKeys.has(cacheKey)) {
      try {
        const cache = await caches.open(QURAN_USER_CACHE_NAME);
        for (const u of getQuranRemoteUrls(rec.id, cur)) {
          await cache.delete(u);
        }
        quranReciter.cachedKeys.delete(cacheKey);
        syncQuranReciterUI();
        showToast(`${fr} (${rec.shortName}) retirée du cache hors ligne.`);
      } catch (_) {
        showToast('Impossible de supprimer cette sourate du cache.');
      }
      return;
    }

    if (!navigator.onLine) {
      showToast('Connectez-vous une fois à internet pour sauvegarder cette sourate hors ligne.');
      return;
    }

    quranReciter.downloadingKey = cacheKey;
    if (!quranReciter.playing) {
      quranReciter.statusText = `Téléchargement hors ligne · Sourate ${cur} (${fr}) — ${rec.shortName}...`;
    }
    syncQuranReciterUI();

    try {
      const urls = getQuranRemoteUrls(rec.id, cur);
      let fetchedResp = null;
      let chosenUrl = null;
      for (const u of urls) {
        try {
          const r = await fetch(u, { mode: 'cors' });
          if (r && r.ok) {
            fetchedResp = r;
            chosenUrl = u;
            break;
          }
        } catch (_) {}
      }

      if (!fetchedResp || !chosenUrl) {
        throw new Error('download_failed');
      }

      const contentLen = Number(fetchedResp.headers.get('content-length') || 0);
      const cache = await caches.open(QURAN_USER_CACHE_NAME);
      await cache.put(chosenUrl, fetchedResp);
      quranReciter.cachedKeys.add(cacheKey);
      // Pré-cache aussi silencieusement les horodatages mot par mot pour l'écoute hors ligne
      loadQuranTimings(rec.id, cur).catch(() => {});

      const sizeText = contentLen > 0
        ? (contentLen >= 1024 * 1024
            ? ` (${(contentLen / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo)`
            : ` (${Math.round(contentLen / 1024)} Ko)`)
        : '';
      showToast(`Sourate ${cur} (${fr}) par ${rec.shortName} sauvegardée hors ligne${sizeText} !`);
    } catch (_) {
      showToast(`Échec du téléchargement de ${fr} (${rec.shortName}). Vérifiez votre connexion ou l'espace disponible.`);
    } finally {
      quranReciter.downloadingKey = null;
      if (!quranReciter.playing && !quranReciter.paused && !quranReciter.loading) {
        quranReciter.statusText = '';
      }
      syncQuranReciterUI();
    }
  }

  /* ---------- Minuteur de sommeil Coran, Favoris ★, Recherche 114 sourates & Versets Mushaf ---------- */
  const QURAN_VERSES_CACHE_NAME = 'ma-journee-quran-verses-v2';
  const QURAN_TIMINGS_CACHE_NAME = 'mizan-quran-timings-v1';
  const QURAN_VERSES_API_BASE = 'https://api.alquran.cloud/v1/surah/';
  const QURAN_TIMINGS_API_BASE = 'https://api.quran.com/api/v4/chapter_recitations/';
  const QURAN_FEATURED_SURAHS = [1, 18, 36, 55, 56, 67];
  const BISMILLAH_PREFIX_RE = /^\uFEFF?\s*بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s+/;
  const STANDALONE_WAQF_RE = /^[\u06D6-\u06ED\u06DE\u06E9]+$/;

  const quranSleep = {
    mode: 'off', // 'off' | '10' | '20' | '30' | '60' | 'surah'
    endsAt: 0,
    fading: false
  };

  const quranVerses = {
    open: false,
    userClosedManually: false,
    loadedSurah: null,
    loadedVerses: [],
    displayMode: 'all', // 'all' (Arabe + Lecture + Trad.) | 'ar-ph' (Arabe + Lecture) | 'ar' (Arabe seul)
    fontSizeRem: 1.58,
    bundledData: null,
    fetchToken: 0
  };

  const quranSync = {
    bundledTimings: null,
    timingsMem: new Map(), // "reciterId:surah" -> [[fromMs, toMs, [[wIdx, sMs, eMs], ...]], ...]
    activeTrackKey: '',
    activeExactTimings: null,
    estimatedCacheKey: '',
    estimatedTimings: null,
    fetchToken: 0,
    rafId: null,
    verseNodes: [], // [{ el, words: [span, ...], phWords: [span, ...] }]
    lastVerseIdx: -1,
    lastWordIdx: -1,
    lastProg: -1,
    lastPhWordIdx: -1,
    lastPhProg: -1,
    lastManualScrollAt: 0
  };

  /** Adapte une translittération latine standard vers une lecture phonétique naturelle en français. */
  function adaptTransliterationToFrench(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    s = s
      .replace(/\bIyyaa/g, 'Iyyâ')
      .replace(/\blyyaa/g, 'Iyyâ')
      .replace(/ee+/g, 'î')
      .replace(/EE+/g, 'Î')
      .replace(/oo+/g, 'oû')
      .replace(/OO+/g, 'OÛ')
      .replace(/aa+/g, 'â')
      .replace(/AA+/g, 'Â')
      .replace(/Sh/g, 'Ch')
      .replace(/sh/g, 'ch')
      .replace(/([A-Za-zÀ-ÿ'’\-])u/g, (m, prev) => (prev === 'o' || prev === 'O') ? m : prev + 'ou')
      .replace(/\bU/g, 'Ou')
      .replace(/\bu/g, 'ou')
      .replace(/oou/g, 'oû')
      .replace(/Oou/g, 'Oû')
      .replace(/([^oO])û/g, '$1oû')
      .replace(/ai/g, 'ay')
      .replace(/\s+/g, ' ')
      .trim();
    return s;
  }

  function applyQuranVersesDisplayMode() {
    if (!dom.quranVersesList) return;
    const mode = quranVerses.displayMode || 'all';
    dom.quranVersesList.classList.toggle('is-arabic-only', mode === 'ar');
    dom.quranVersesList.classList.toggle('is-no-fr', mode === 'ar-ph');
    if (dom.btnQuranVersesLang) {
      if (mode === 'ar') dom.btnQuranVersesLang.textContent = 'Arabe seul';
      else if (mode === 'ar-ph') dom.btnQuranVersesLang.textContent = 'Arabe + Lecture';
      else dom.btnQuranVersesLang.textContent = 'Arabe + Lecture + Trad.';
    }
  }

  function tokenizeQuranVerseArabic(rawAr, surahNum, verseNum) {
    let clean = String(rawAr || '').replace(/^\uFEFF/, '').trim();
    if (surahNum !== 1 && surahNum !== 9 && verseNum === 1) {
      clean = clean.replace(BISMILLAH_PREFIX_RE, '').trim();
    }
    const rawTokens = clean.split(/\s+/).filter(Boolean);
    const words = [];
    for (const tok of rawTokens) {
      if (STANDALONE_WAQF_RE.test(tok) && words.length > 0) {
        words[words.length - 1] += ' ' + tok;
      } else {
        words.push(tok);
      }
    }
    return words;
  }

  function compactQdcTimestamps(timestamps) {
    if (!Array.isArray(timestamps) || !timestamps.length) return null;
    return timestamps.map((t) => {
      const segs = Array.isArray(t?.segments)
        ? t.segments
          .filter((s) => Array.isArray(s) && s.length >= 3 && Number.isFinite(Number(s[0])) && Number.isFinite(Number(s[1])) && Number.isFinite(Number(s[2])))
          .map((s) => [Math.round(Number(s[0])), Math.round(Number(s[1])), Math.round(Number(s[2]))])
        : [];
      return [Math.round(Number(t?.timestamp_from) || 0), Math.round(Number(t?.timestamp_to) || 0), segs];
    });
  }

  function compactMp3QuranTimestamps(rows) {
    if (!Array.isArray(rows) || !rows.length) return null;
    const valid = rows
      .filter((r) => r && Number(r.ayah) >= 1 && Number.isFinite(Number(r.start_time)) && Number.isFinite(Number(r.end_time)))
      .sort((a, b) => Number(a.ayah) - Number(b.ayah));
    if (!valid.length) return null;
    return valid.map((r) => [Math.round(Number(r.start_time)), Math.round(Number(r.end_time)), []]);
  }

  async function ensureBundledQuranTimings() {
    if (quranSync.bundledTimings) return quranSync.bundledTimings;
    try {
      const resp = await fetch('./quran-timings-short.json');
      if (resp && resp.ok) {
        quranSync.bundledTimings = await resp.json();
      }
    } catch (_) {}
    return quranSync.bundledTimings || {};
  }

  async function loadQuranTimings(reciterId, surahNum) {
    const clean = Math.max(1, Math.min(114, Math.floor(Number(surahNum) || 1)));
    const rec = getQuranReciterById(reciterId);
    const key = `${rec.id}:${clean}`;
    if (quranSync.timingsMem.has(key)) {
      return quranSync.timingsMem.get(key);
    }

    const bundled = await ensureBundledQuranTimings();
    if (Array.isArray(bundled[key]) && bundled[key].length) {
      quranSync.timingsMem.set(key, bundled[key]);
      return bundled[key];
    }

    const isQdc = Boolean(rec.qdcId);
    const isMp3Q = !isQdc && Boolean(rec.mp3quranReadId);
    if (!isQdc && !isMp3Q) return null;

    const apiUrl = isQdc
      ? `${QURAN_TIMINGS_API_BASE}${rec.qdcId}/${clean}?segments=true`
      : `https://www.mp3quran.net/api/v3/ayat_timing?surah=${clean}&read=${rec.mp3quranReadId}`;

    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(QURAN_TIMINGS_CACHE_NAME);
        const cached = await cache.match(apiUrl);
        if (cached) {
          const parsed = await cached.json();
          const compact = Array.isArray(parsed)
            ? (Array.isArray(parsed[0]) ? parsed : compactMp3QuranTimestamps(parsed))
            : compactQdcTimestamps(parsed?.audio_file?.timestamps);
          if (compact && compact.length) {
            quranSync.timingsMem.set(key, compact);
            return compact;
          }
        }
      } catch (_) {}
    }

    if (!navigator.onLine) return null;

    try {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 10000) : null;
      const resp = await fetch(apiUrl, { mode: 'cors', signal: controller ? controller.signal : undefined });
      if (timeoutId) clearTimeout(timeoutId);
      if (!resp.ok) return null;
      const parsed = await resp.json();
      const compact = isQdc
        ? compactQdcTimestamps(parsed?.audio_file?.timestamps)
        : compactMp3QuranTimestamps(parsed);
      if (!compact || !compact.length) return null;
      quranSync.timingsMem.set(key, compact);
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(QURAN_TIMINGS_CACHE_NAME);
          await cache.put(apiUrl, new Response(JSON.stringify(compact), {
            headers: { 'Content-Type': 'application/json' }
          }));
        } catch (_) {}
      }
      return compact;
    } catch (_) {
      return null;
    }
  }

  function estimateArabicWordWeight(word) {
    const letters = String(word || '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\s]/g, '').length;
    const maddBonus = (String(word || '').match(/[\u0653\u0670]/g) || []).length * 1.4;
    const shaddahBonus = (String(word || '').match(/\u0651/g) || []).length * 0.5;
    return Math.max(2, letters + maddBonus + shaddahBonus + 1.2);
  }

  function buildEstimatedQuranTimings(surahNum, durationMs) {
    if (!quranSync.verseNodes.length || !Number.isFinite(durationMs) || durationMs <= 0) return null;
    const cacheKey = `${surahNum}:${Math.round(durationMs / 250)}`;
    if (quranSync.estimatedCacheKey === cacheKey && quranSync.estimatedTimings) {
      return quranSync.estimatedTimings;
    }

    const verseWeights = quranSync.verseNodes.map((vn) => {
      const wordWeights = vn.words.map((sp) => estimateArabicWordWeight(sp.textContent));
      const sum = wordWeights.reduce((a, b) => a + b, 0) + 3.2; // Petite pause respiratoire en fin de verset
      return { wordWeights, sum };
    });
    const totalWeight = verseWeights.reduce((a, b) => a + b.sum, 0) || 1;
    let cursorMs = 0;
    const result = verseWeights.map((vw) => {
      const vFrom = Math.round(cursorMs);
      const vDur = (vw.sum / totalWeight) * durationMs;
      const vTo = Math.round(cursorMs + vDur);
      const speechDur = vDur * 0.90;
      const wordsSum = vw.wordWeights.reduce((a, b) => a + b, 0) || 1;
      let wCursor = vFrom;
      const segs = vw.wordWeights.map((ww, idx) => {
        const wDur = (ww / wordsSum) * speechDur;
        const sMs = Math.round(wCursor);
        const eMs = Math.round(wCursor + wDur);
        wCursor += wDur;
        return [idx + 1, sMs, eMs];
      });
      cursorMs += vDur;
      return [vFrom, vTo, segs];
    });

    quranSync.estimatedCacheKey = cacheKey;
    quranSync.estimatedTimings = result;
    return result;
  }

  async function prepareQuranSyncForTrack(reciterId, surahNum) {
    const key = `${reciterId}:${surahNum}`;
    const token = ++quranSync.fetchToken;
    quranSync.activeTrackKey = key;
    quranSync.activeExactTimings = quranSync.timingsMem.get(key) || null;
    if (quranSync.activeExactTimings) {
      syncQuranWordHighlight(false);
      return;
    }
    const timings = await loadQuranTimings(reciterId, surahNum);
    if (quranSync.fetchToken !== token || quranSync.activeTrackKey !== key) return;
    quranSync.activeExactTimings = timings;
    syncQuranWordHighlight(false);
  }

  function getActiveQuranTimings(durationMs) {
    const surahNum = quranReciter.surahNum;
    const recId = quranReciter.reciterId;
    if (!surahNum || !recId || quranVerses.loadedSurah !== surahNum || !quranSync.verseNodes.length) {
      return null;
    }
    const trackKey = `${recId}:${surahNum}`;
    if (quranSync.activeTrackKey === trackKey && Array.isArray(quranSync.activeExactTimings) && quranSync.activeExactTimings.length) {
      return quranSync.activeExactTimings;
    }
    return buildEstimatedQuranTimings(surahNum, durationMs);
  }

  function clearQuranWordHighlight() {
    if (quranSync.lastVerseIdx >= 0 && quranSync.verseNodes[quranSync.lastVerseIdx]) {
      const prev = quranSync.verseNodes[quranSync.lastVerseIdx];
      prev.el.classList.remove('is-active-verse');
      for (const sp of prev.words) {
        sp.classList.remove('is-word-passed', 'is-word-active');
        sp.style.removeProperty('--word-prog');
      }
      for (const sp of (prev.phWords || [])) {
        sp.classList.remove('is-word-passed', 'is-word-active');
        sp.style.removeProperty('--word-prog');
      }
    }
    quranSync.lastVerseIdx = -1;
    quranSync.lastWordIdx = -1;
    quranSync.lastProg = -1;
    quranSync.lastPhWordIdx = -1;
    quranSync.lastPhProg = -1;
  }

  const QURAN_SYNC_LOOKAHEAD_MS = 220;

  function updateQuranHighlightForTime(rawTimeMs, forceScroll = false) {
    const audio = quranReciter.audioEl;
    const durMs = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 0;
    const timings = getActiveQuranTimings(durMs);
    if (!timings || !timings.length) return;

    // Compensation de latence audio + avance visuelle naturelle (adaptée à la vitesse 0.85x / 1x / 1.15x)
    const rate = audio && Number.isFinite(audio.playbackRate) ? audio.playbackRate : 1;
    let timeMs = rawTimeMs + (QURAN_SYNC_LOOKAHEAD_MS * rate);

    // Si un miroir audio de secours QDC a une durée différente des horodatages QDC, recale proportionnellement
    const rec = getQuranReciterById(quranReciter.reciterId);
    const lastToMs = timings[timings.length - 1]?.[1] || 0;
    if (rec.qdcId && durMs > 1000 && lastToMs > 1000 && Math.abs(durMs - lastToMs) > 800) {
      timeMs = (rawTimeMs / durMs) * lastToMs + (QURAN_SYNC_LOOKAHEAD_MS * rate);
    }

    // Recherche rapide du verset actif à l'instant timeMs
    let vIdx = -1;
    const len = Math.min(timings.length, quranSync.verseNodes.length);
    if (quranSync.lastVerseIdx >= 0 && quranSync.lastVerseIdx < len) {
      const curT = timings[quranSync.lastVerseIdx];
      if (timeMs >= curT[0] && timeMs < curT[1]) {
        vIdx = quranSync.lastVerseIdx;
      } else if (quranSync.lastVerseIdx + 1 < len) {
        const nextT = timings[quranSync.lastVerseIdx + 1];
        if (timeMs >= nextT[0] && timeMs < nextT[1]) {
          vIdx = quranSync.lastVerseIdx + 1;
        }
      }
    }
    if (vIdx === -1) {
      let lo = 0;
      let hi = len - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (timeMs < timings[mid][0]) {
          hi = mid - 1;
        } else if (timeMs >= timings[mid][1]) {
          lo = mid + 1;
        } else {
          vIdx = mid;
          break;
        }
      }
      if (vIdx === -1) {
        vIdx = Math.max(0, Math.min(len - 1, hi >= 0 ? hi : 0));
      }
    }

    const vNode = quranSync.verseNodes[vIdx];
    const vTime = timings[vIdx];
    if (!vNode || !vTime) return;
    const wordCount = vNode.words.length;
    if (!wordCount) return;

    // Recherche du mot actif + pourcentage de progression droite → gauche (0..100%)
    const segs = Array.isArray(vTime[2]) ? vTime[2] : [];
    let wIdx = 0;
    let wordProg = 100;

    if (segs.length > 0) {
      let maxSegWord = 0;
      let matchedSeg = null;
      let lastStartedSeg = null;
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        if (seg[0] > maxSegWord) maxSegWord = seg[0];
        if (timeMs >= seg[1] && timeMs < seg[2]) {
          matchedSeg = seg;
        }
        if (timeMs >= seg[1]) {
          if (!lastStartedSeg || seg[1] >= lastStartedSeg[1]) {
            lastStartedSeg = seg;
          }
        }
      }
      const chosen = matchedSeg || lastStartedSeg || segs[0];
      const rawWordOneBased = chosen[0];
      if (maxSegWord > 0 && maxSegWord !== wordCount) {
        wIdx = Math.max(0, Math.min(wordCount - 1, Math.floor(((rawWordOneBased - 1) / maxSegWord) * wordCount)));
      } else {
        wIdx = Math.max(0, Math.min(wordCount - 1, rawWordOneBased - 1));
      }
      const segDur = Math.max(80, (chosen[2] - chosen[1]) * 0.80);
      if (timeMs <= chosen[1]) {
        wordProg = 6;
      } else if (timeMs >= chosen[1] + segDur) {
        wordProg = 100;
      } else {
        const t = Math.max(0, Math.min(1, (timeMs - chosen[1]) / segDur));
        const eased = 1 - Math.pow(1 - t, 1.35);
        wordProg = Math.max(6, Math.min(100, Math.round(eased * 100)));
      }
    } else {
      const vDur = Math.max(100, vTime[1] - vTime[0]);
      const frac = Math.max(0, Math.min(0.9999, (timeMs - vTime[0]) / vDur));
      const exactPos = frac * wordCount;
      wIdx = Math.floor(exactPos);
      const t = Math.max(0, Math.min(1, exactPos - wIdx));
      wordProg = Math.max(6, Math.min(100, Math.round((1 - Math.pow(1 - t, 1.35)) * 100)));
    }

    const verseChanged = vIdx !== quranSync.lastVerseIdx;
    const wordChanged = verseChanged || wIdx !== quranSync.lastWordIdx;

    if (verseChanged) {
      if (quranSync.lastVerseIdx >= 0 && quranSync.verseNodes[quranSync.lastVerseIdx]) {
        const prev = quranSync.verseNodes[quranSync.lastVerseIdx];
        prev.el.classList.remove('is-active-verse');
        for (const sp of prev.words) {
          sp.classList.remove('is-word-passed', 'is-word-active');
          sp.style.removeProperty('--word-prog');
        }
        for (const sp of (prev.phWords || [])) {
          sp.classList.remove('is-word-passed', 'is-word-active');
          sp.style.removeProperty('--word-prog');
        }
      }
      vNode.el.classList.add('is-active-verse');
      quranSync.lastVerseIdx = vIdx;
      quranSync.lastWordIdx = -1;
      quranSync.lastProg = -1;
      quranSync.lastPhWordIdx = -1;
      quranSync.lastPhProg = -1;

      // Défilement automatique fluide si l'utilisateur ne scrolle pas à la main
      const userBusyScrolling = (Date.now() - quranSync.lastManualScrollAt) < 4000;
      if (
        quranVerses.open &&
        currentView === 'quran' &&
        currentQuranSubtab === 'recite' &&
        !document.hidden &&
        (forceScroll || !userBusyScrolling)
      ) {
        try {
          vNode.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch (_) {}
      }
    }

    if (wordChanged) {
      for (let i = 0; i < wordCount; i++) {
        const sp = vNode.words[i];
        const passed = i < wIdx;
        const active = i === wIdx;
        sp.classList.toggle('is-word-passed', passed);
        sp.classList.toggle('is-word-active', active);
        if (!active) sp.style.removeProperty('--word-prog');
      }
      quranSync.lastWordIdx = wIdx;
      quranSync.lastProg = -1;
    }

    if (wordProg !== quranSync.lastProg) {
      vNode.words[wIdx].style.setProperty('--word-prog', `${wordProg}%`);
      quranSync.lastProg = wordProg;
    }

    // Illumination progressive synchronisée de gauche à droite sur la lecture phonétique en français
    const phWords = vNode.phWords || [];
    if (phWords.length > 0) {
      const overallFrac = Math.max(0, Math.min(0.9999, (wIdx + (wordProg / 100)) / wordCount));
      const exactPh = overallFrac * phWords.length;
      const phIdx = Math.max(0, Math.min(phWords.length - 1, Math.floor(exactPh)));
      const phProg = Math.max(6, Math.min(100, Math.round((exactPh - phIdx) * 100)));

      if (verseChanged || phIdx !== quranSync.lastPhWordIdx) {
        for (let i = 0; i < phWords.length; i++) {
          const sp = phWords[i];
          const passed = i < phIdx;
          const active = i === phIdx;
          sp.classList.toggle('is-word-passed', passed);
          sp.classList.toggle('is-word-active', active);
          if (!active) sp.style.removeProperty('--word-prog');
        }
        quranSync.lastPhWordIdx = phIdx;
        quranSync.lastPhProg = -1;
      }
      if (phProg !== quranSync.lastPhProg) {
        phWords[phIdx].style.setProperty('--word-prog', `${phProg}%`);
        quranSync.lastPhProg = phProg;
      }
    }
  }

  function syncQuranWordHighlight(forceScroll = false) {
    const audio = quranReciter.audioEl;
    if (!audio || (!quranReciter.playing && !quranReciter.paused)) return;
    if (quranVerses.loadedSurah !== quranReciter.surahNum) return;
    const ms = Number.isFinite(audio.currentTime) ? audio.currentTime * 1000 : 0;
    updateQuranHighlightForTime(ms, forceScroll);
  }

  function stopQuranSyncLoop() {
    if (quranSync.rafId !== null) {
      cancelAnimationFrame(quranSync.rafId);
      quranSync.rafId = null;
    }
  }

  function startQuranSyncLoop() {
    stopQuranSyncLoop();
    const tick = () => {
      if (!quranReciter.playing) {
        quranSync.rafId = null;
        return;
      }
      if (!document.hidden && quranVerses.open && currentView === 'quran' && currentQuranSubtab === 'recite') {
        syncQuranWordHighlight(false);
      }
      quranSync.rafId = requestAnimationFrame(tick);
    };
    quranSync.rafId = requestAnimationFrame(tick);
  }

  async function seekQuranToVerseOrWord(vIdx, wIdx = -1) {
    const surahNum = quranVerses.loadedSurah || state.quran?.surah || 1;
    const rec = getActiveQuranReciter();
    const isSameTrack = quranReciter.surahNum === surahNum && quranReciter.reciterId === rec.id;

    let timings = null;
    if (isSameTrack) {
      const audio = quranReciter.audioEl;
      const durMs = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 0;
      timings = getActiveQuranTimings(durMs);
    }
    if (!timings) {
      timings = await loadQuranTimings(rec.id, surahNum);
    }

    let targetMs = 0;
    if (timings && timings[vIdx]) {
      targetMs = timings[vIdx][0];
      if (wIdx >= 0 && Array.isArray(timings[vIdx][2]) && timings[vIdx][2].length) {
        const seg = timings[vIdx][2].find((s) => s[0] === wIdx + 1) || timings[vIdx][2][wIdx];
        if (seg && Number.isFinite(seg[1])) targetMs = seg[1];
      }
    } else if (quranSync.verseNodes.length > 0) {
      const audio = quranReciter.audioEl;
      const durMs = isSameTrack && audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 0;
      if (durMs > 0) {
        const est = buildEstimatedQuranTimings(surahNum, durMs);
        if (est && est[vIdx]) targetMs = est[vIdx][0];
      }
    }

    const targetSec = Math.max(0, targetMs / 1000);
    if (isSameTrack && quranReciter.audioEl && (quranReciter.playing || quranReciter.paused)) {
      try {
        quranReciter.audioEl.currentTime = targetSec;
      } catch (_) {}
      updateQuranSeekUI();
      updateQuranHighlightForTime(targetMs, false);
      if (quranReciter.paused) {
        playQuranRecitation(surahNum, { resumeIfSame: true, reciterId: rec.id, startAtSec: targetSec });
      }
    } else {
      playQuranRecitation(surahNum, { reciterId: rec.id, startAtSec: targetSec });
    }
    triggerVibration(10);
  }

  function syncQuranSleepUI() {
    if (dom.selectQuranSleep) {
      dom.selectQuranSleep.value = quranSleep.mode;
    }
    if (!dom.quranSleepBadge) return;
    if (quranSleep.mode === 'off') {
      dom.quranSleepBadge.hidden = true;
      return;
    }
    dom.quranSleepBadge.hidden = false;
    if (quranSleep.mode === 'surah') {
      dom.quranSleepBadge.textContent = '🌙 Fin sourate';
    } else {
      const remainSec = Math.max(0, Math.ceil((quranSleep.endsAt - Date.now()) / 1000));
      dom.quranSleepBadge.textContent = `🌙 ${formatAudioTime(remainSec)}`;
    }
  }

  function setQuranSleepTimer(mode, silent = false) {
    const valid = ['off', '10', '20', '30', '60', 'surah'];
    const clean = valid.includes(String(mode)) ? String(mode) : 'off';
    quranSleep.mode = clean;
    quranSleep.fading = false;
    if (clean === 'off' || clean === 'surah') {
      quranSleep.endsAt = 0;
    } else {
      quranSleep.endsAt = Date.now() + Number(clean) * 60 * 1000;
    }
    syncQuranSleepUI();
    if (!silent) {
      if (clean === 'off') showToast('Minuteur de sommeil désactivé.');
      else if (clean === 'surah') showToast('La récitation s\'arrêtera automatiquement à la fin de cette sourate.');
      else showToast(`Minuteur de sommeil réglé sur ${clean} minutes.`);
    }
  }

  function fadeOutAndPauseQuranForSleep() {
    if (quranSleep.fading) return;
    quranSleep.fading = true;
    const audio = quranReciter.audioEl;
    if (!audio || !quranReciter.playing) {
      setQuranSleepTimer('off', true);
      return;
    }
    let step = 0;
    const totalSteps = 10;
    const startVol = Number.isFinite(audio.volume) ? audio.volume : 1;
    const fadeId = setInterval(() => {
      step += 1;
      try {
        audio.volume = Math.max(0, startVol * (1 - step / totalSteps));
      } catch (_) {}
      if (step >= totalSteps) {
        clearInterval(fadeId);
        pauseQuranRecitation();
        try { audio.volume = 1; } catch (_) {}
        setQuranSleepTimer('off', true);
        showToast('Minuteur de sommeil écoulé · bonne nuit !');
      }
    }, 200);
  }

  function tickQuranSleepTimer() {
    if (quranSleep.mode === 'off') return;
    if (quranSleep.mode === 'surah') {
      syncQuranSleepUI();
      return;
    }
    if (quranSleep.endsAt > 0 && Date.now() >= quranSleep.endsAt) {
      fadeOutAndPauseQuranForSleep();
    } else {
      syncQuranSleepUI();
    }
  }

  function jumpToQuranSurah(surahNum) {
    const clean = Math.max(1, Math.min(114, Math.floor(Number(surahNum) || 1)));
    const wasReciting = quranReciter.playing || quranReciter.loading;
    state.quran.surah = clean;
    state.quran.page = QURAN_SURAHS[clean - 1][4];
    quranVerses.userClosedManually = false;
    saveState({ skipAlarms: true });
    renderQuranWird();
    syncKhatmaProgressDebounced();
    triggerVibration(12);
    if (wasReciting) {
      playQuranRecitation(clean);
    } else if (quranReciter.paused) {
      stopQuranRecitation(true);
    }
  }

  function toggleQuranSurahFavorite() {
    const cur = Math.max(1, Math.min(114, state.quran?.surah || 1));
    if (!Array.isArray(state.quran.favorites)) state.quran.favorites = [];
    const idx = state.quran.favorites.indexOf(cur);
    const [fr] = QURAN_SURAHS[cur - 1];
    if (idx >= 0) {
      state.quran.favorites.splice(idx, 1);
      showToast(`Sourate ${fr} retirée des favoris.`);
    } else {
      state.quran.favorites.unshift(cur);
      state.quran.favorites = [...new Set(state.quran.favorites)].slice(0, 20);
      showToast(`Sourate ${fr} ajoutée aux favoris ★`);
    }
    saveState({ skipAlarms: true });
    triggerVibration(12);
    renderQuranQuickSurahs();
    syncQuranFavoriteBtn();
  }

  function syncQuranFavoriteBtn() {
    if (!dom.btnQuranFavSurah) return;
    const cur = Math.max(1, Math.min(114, state.quran?.surah || 1));
    const isFav = Array.isArray(state.quran?.favorites) && state.quran.favorites.includes(cur);
    dom.btnQuranFavSurah.classList.toggle('is-fav', isFav);
    dom.btnQuranFavSurah.setAttribute('aria-pressed', String(isFav));
    dom.btnQuranFavSurah.textContent = isFav ? '★' : '☆';
    dom.btnQuranFavSurah.setAttribute('aria-label', isFav ? 'Retirer cette sourate des favoris' : 'Ajouter cette sourate aux favoris');
  }

  function renderQuranQuickSurahs() {
    if (!dom.quranQuickSurahsStrip || !state.quran) return;
    const cur = Math.max(1, Math.min(114, state.quran.surah || 1));
    const favs = Array.isArray(state.quran.favorites) ? state.quran.favorites : [];
    const isFriday = new Date().getDay() === 5;
    const listSig = `${isFriday ? 1 : 0}|${favs.join(',')}`;

    if (listSig === lastQuranQuickSurahsSig && dom.quranQuickSurahsStrip.childElementCount > 0) {
      const favSet = new Set(favs);
      dom.quranQuickSurahsStrip.querySelectorAll('.quran-quick-chip').forEach((chip) => {
        const num = Number(chip.dataset.surahNum);
        const isActive = num === cur;
        const isFridayKahf = isFriday && num === 18;
        const isFav = favSet.has(num);
        chip.classList.toggle('is-active', isActive);
        chip.classList.toggle('is-friday-kahf', !isActive && isFridayKahf);
        chip.classList.toggle('is-fav-chip', !isActive && !isFridayKahf && isFav);
      });
      return;
    }
    lastQuranQuickSurahsSig = listSig;

    const ordered = [];
    const seen = new Set();
    // Si vendredi, mettre Al-Kahf (18) tout devant pour un accès Jumu'ah en 1 tap
    if (isFriday) {
      ordered.push({ num: 18, isFav: favs.includes(18), fridayKahf: true });
      seen.add(18);
    }
    for (const f of favs) {
      if (!seen.has(f)) {
        ordered.push({ num: f, isFav: true, fridayKahf: false });
        seen.add(f);
      }
    }
    for (const feat of QURAN_FEATURED_SURAHS) {
      if (!seen.has(feat)) {
        ordered.push({ num: feat, isFav: false, fridayKahf: false });
        seen.add(feat);
      }
    }

    dom.quranQuickSurahsStrip.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const item of ordered) {
      const [fr] = QURAN_SURAHS[item.num - 1];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.dataset.surahNum = String(item.num);
      chip.className = 'quran-quick-chip';
      if (item.num === cur) chip.classList.add('is-active');
      else if (item.fridayKahf) chip.classList.add('is-friday-kahf');
      else if (item.isFav) chip.classList.add('is-fav-chip');

      const prefix = item.fridayKahf ? '☀ Vendredi · ' : (item.isFav ? '★ ' : '');
      chip.textContent = `${prefix}${fr}`;
      chip.addEventListener('click', () => jumpToQuranSurah(item.num));
      frag.appendChild(chip);
    }
    dom.quranQuickSurahsStrip.appendChild(frag);
  }

  function normalizeQuranSearchText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/['’\-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function renderQuranSearchResults(rawQuery) {
    if (!dom.quranSearchResults) return;
    const q = String(rawQuery || '').trim();
    if (dom.btnClearQuranSearch) dom.btnClearQuranSearch.hidden = !q;
    if (!q) {
      dom.quranSearchResults.hidden = true;
      dom.quranSearchResults.innerHTML = '';
      return;
    }
    const normQ = normalizeQuranSearchText(q);
    const matches = [];
    for (let i = 0; i < QURAN_SURAHS.length; i++) {
      const num = i + 1;
      const [fr, ar, meaning, verses] = QURAN_SURAHS[i];
      const haystack = `${num} ${normalizeQuranSearchText(fr)} ${normalizeQuranSearchText(meaning)}`;
      if (haystack.includes(normQ) || ar.includes(q)) {
        matches.push({ num, fr, ar, meaning, verses });
        if (matches.length >= 12) break;
      }
    }

    dom.quranSearchResults.innerHTML = '';
    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'quran-verses-loading';
      empty.textContent = 'Aucune sourate trouvée.';
      dom.quranSearchResults.appendChild(empty);
      dom.quranSearchResults.hidden = false;
      return;
    }

    for (const m of matches) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quran-search-item';
      const left = document.createElement('span');
      left.className = 'quran-search-item-main';
      const title = document.createElement('strong');
      title.textContent = `${m.num}. ${m.fr}`;
      const sub = document.createElement('span');
      sub.textContent = `${m.meaning} · ${m.verses} versets`;
      left.append(title, sub);
      const arSpan = document.createElement('span');
      arSpan.className = 'quran-search-item-ar';
      arSpan.setAttribute('dir', 'rtl');
      arSpan.setAttribute('lang', 'ar');
      arSpan.textContent = m.ar;
      btn.append(left, arSpan);
      btn.addEventListener('click', () => {
        if (dom.inputQuranSearch) dom.inputQuranSearch.value = '';
        renderQuranSearchResults('');
        jumpToQuranSurah(m.num);
      });
      dom.quranSearchResults.appendChild(btn);
    }
    dom.quranSearchResults.hidden = false;
  }

  async function ensureBundledQuranVerses() {
    if (quranVerses.bundledData) return quranVerses.bundledData;
    try {
      const resp = await fetch('./quran-verses-short.json');
      if (resp && resp.ok) {
        quranVerses.bundledData = await resp.json();
      }
    } catch (_) {}
    return quranVerses.bundledData || {};
  }

  function renderQuranVersesList(surahNum, verses, sourceBadge) {
    if (!dom.quranVersesList || !dom.quranVersesTitle) return;
    const [fr, , meaning] = QURAN_SURAHS[surahNum - 1];
    dom.quranVersesTitle.textContent = `Sourate ${surahNum} · ${fr} (${meaning})`;
    if (dom.quranVersesBadge) dom.quranVersesBadge.textContent = sourceBadge;
    dom.quranVersesList.style.setProperty('--verse-ar-size', `${quranVerses.fontSizeRem.toFixed(2)}rem`);
    applyQuranVersesDisplayMode();

    clearQuranWordHighlight();
    quranSync.verseNodes = [];
    quranSync.estimatedCacheKey = '';
    quranSync.estimatedTimings = null;

    dom.quranVersesList.innerHTML = '';
    const frag = document.createDocumentFragment();

    // En-tête calligraphique Bismillah pour les sourates 2 à 114 (sauf At-Tawbah 9)
    if (surahNum !== 1 && surahNum !== 9) {
      const bismillah = document.createElement('div');
      bismillah.className = 'quran-bismillah-banner';
      const bisAr = document.createElement('span');
      bisAr.className = 'quran-bismillah-ar';
      bisAr.setAttribute('dir', 'rtl');
      bisAr.setAttribute('lang', 'ar');
      bisAr.textContent = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
      const bisPh = document.createElement('span');
      bisPh.className = 'quran-bismillah-ph';
      bisPh.textContent = 'Bismi Llâhi r-Rahmâni r-Rahîm';
      bismillah.append(bisAr, bisPh);
      frag.appendChild(bismillah);
    }

    verses.forEach((v, vIdx) => {
      const item = document.createElement('article');
      item.className = 'quran-verse-item';
      item.setAttribute('role', 'listitem');
      item.dataset.vIdx = String(vIdx);

      const arP = document.createElement('p');
      arP.className = 'quran-verse-ar';
      arP.setAttribute('dir', 'rtl');
      arP.setAttribute('lang', 'ar');

      const wordTokens = tokenizeQuranVerseArabic(v.ar, surahNum, v.n);
      const wordSpans = [];
      wordTokens.forEach((tok, wIdx) => {
        const sp = document.createElement('span');
        sp.className = 'quran-word';
        sp.dataset.vIdx = String(vIdx);
        sp.dataset.wIdx = String(wIdx);
        sp.textContent = tok;
        arP.appendChild(sp);
        arP.appendChild(document.createTextNode(' '));
        wordSpans.push(sp);
      });

      const numBadge = document.createElement('span');
      numBadge.className = 'quran-verse-num';
      numBadge.textContent = String(v.n);
      arP.appendChild(numBadge);

      // Lecture phonétique en français juste sous l'arabe (lettres dorées progressives gauche → droite)
      const phWordSpans = [];
      let phP = null;
      const phText = String(v.ph || '').trim();
      if (phText) {
        phP = document.createElement('p');
        phP.className = 'quran-verse-ph';
        const phTokens = phText.split(/\s+/).filter(Boolean);
        phTokens.forEach((ptok, pIdx) => {
          const sp = document.createElement('span');
          sp.className = 'quran-ph-word';
          sp.textContent = ptok;
          phP.appendChild(sp);
          if (pIdx < phTokens.length - 1) {
            phP.appendChild(document.createTextNode(' '));
          }
          phWordSpans.push(sp);
        });
      }

      const footerRow = document.createElement('div');
      footerRow.className = 'quran-verse-footer';

      const frP = document.createElement('p');
      frP.className = 'quran-verse-fr';
      frP.textContent = `${v.n}. ${v.fr}`;

      const shareVerseBtn = document.createElement('button');
      shareVerseBtn.type = 'button';
      shareVerseBtn.className = 'quran-verse-share-btn';
      shareVerseBtn.setAttribute('aria-label', `Partager le verset ${v.n} de Sourate ${fr} en image`);
      shareVerseBtn.title = 'Partager ce verset en belle carte image';
      shareVerseBtn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>';
      shareVerseBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const cleanVerseAr = tokenizeQuranVerseArabic(v.ar, surahNum, v.n).join(' ');
        generateAndShareSpiritualCard({
          badge: `Sourate ${fr} · Verset ${v.n}`,
          title: '',
          arabic: cleanVerseAr,
          phonetic: phText,
          french: v.fr,
          source: `Le Saint Coran — Sourate ${fr} (${surahNum}:${v.n})`,
          filename: `mizan-coran-${surahNum}-${v.n}.png`
        });
      });

      footerRow.append(frP, shareVerseBtn);
      if (phP) item.append(arP, phP, footerRow);
      else item.append(arP, footerRow);

      frag.appendChild(item);
      quranSync.verseNodes.push({ el: item, words: wordSpans, phWords: phWordSpans });
    });

    dom.quranVersesList.appendChild(frag);
    quranVerses.loadedSurah = surahNum;
    quranVerses.loadedVerses = verses;

    // Si cette sourate est déjà en train de jouer ou en pause, synchronise immédiatement l'illumination
    if (quranReciter.surahNum === surahNum && (quranReciter.playing || quranReciter.paused)) {
      syncQuranWordHighlight(true);
    }
  }

  async function loadAndRenderQuranVerses(surahNum) {
    if (!dom.quranVersesList || !dom.quranVersesPanel) return;
    const clean = Math.max(1, Math.min(114, Math.floor(Number(surahNum) || 1)));
    const token = ++quranVerses.fetchToken;
    const [fr] = QURAN_SURAHS[clean - 1];
    if (dom.quranVersesTitle) dom.quranVersesTitle.textContent = `Sourate ${clean} · ${fr}`;

    // 1. Sourates courtes pré-intégrées hors ligne (1, 108-114)
    const bundled = await ensureBundledQuranVerses();
    if (quranVerses.fetchToken !== token) return;
    if (Array.isArray(bundled[String(clean)]) && bundled[String(clean)].length) {
      renderQuranVersesList(clean, bundled[String(clean)], '✓ Intégrée hors ligne');
      return;
    }

    // 2. Cache hors ligne utilisateur (ma-journee-quran-verses-v2 : Arabe + Lecture phonétique + Français)
    const apiUrl = `${QURAN_VERSES_API_BASE}${clean}/editions/quran-uthmani,en.transliteration,fr.hamidullah`;
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(QURAN_VERSES_CACHE_NAME);
        const cached = await cache.match(apiUrl);
        if (quranVerses.fetchToken !== token) return;
        if (cached) {
          const parsed = await cached.json();
          const arAyahs = parsed?.data?.[0]?.ayahs || [];
          const phAyahs = parsed?.data?.[1]?.ayahs || [];
          const frAyahs = parsed?.data?.[2]?.ayahs || [];
          if (arAyahs.length) {
            const list = arAyahs.map((a, idx) => ({
              n: a.numberInSurah,
              ar: a.text,
              ph: adaptTransliterationToFrench(phAyahs[idx]?.text || ''),
              fr: frAyahs[idx]?.text || ''
            }));
            renderQuranVersesList(clean, list, '✓ En cache hors ligne');
            return;
          }
        }
      } catch (_) {}
    }

    // 3. Chargement en ligne + mise en cache hors ligne automatique
    if (!navigator.onLine) {
      dom.quranVersesList.innerHTML = '';
      const msg = document.createElement('div');
      msg.className = 'quran-verses-loading';
      msg.textContent = 'Connectez-vous une fois pour charger les versets de cette sourate hors ligne (Al-Fâtiha et les sourates 108 à 114 sont déjà intégrées).';
      dom.quranVersesList.appendChild(msg);
      if (dom.quranVersesBadge) dom.quranVersesBadge.textContent = 'Hors ligne';
      return;
    }

    dom.quranVersesList.innerHTML = '';
    const loadingEl = document.createElement('div');
    loadingEl.className = 'quran-verses-loading';
    loadingEl.textContent = `Chargement des versets de ${fr}...`;
    dom.quranVersesList.appendChild(loadingEl);
    if (dom.quranVersesBadge) dom.quranVersesBadge.textContent = 'Chargement...';

    try {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;
      const resp = await fetch(apiUrl, { mode: 'cors', signal: controller ? controller.signal : undefined });
      if (timeoutId) clearTimeout(timeoutId);
      if (!resp.ok) throw new Error('verses_http');
      const parsed = await resp.clone().json();
      if (quranVerses.fetchToken !== token) return;
      const arAyahs = Array.isArray(parsed?.data?.[0]?.ayahs) ? parsed.data[0].ayahs : [];
      const phAyahs = Array.isArray(parsed?.data?.[1]?.ayahs) ? parsed.data[1].ayahs : [];
      const frAyahs = Array.isArray(parsed?.data?.[2]?.ayahs) ? parsed.data[2].ayahs : [];
      if (!arAyahs.length || arAyahs.length > 300) throw new Error('verses_invalid');
      const list = arAyahs.map((a, idx) => ({
        n: Math.max(1, Math.min(300, Math.floor(Number(a?.numberInSurah) || (idx + 1)))),
        ar: String(a?.text || '').slice(0, 2000),
        ph: adaptTransliterationToFrench(String(phAyahs[idx]?.text || '').slice(0, 2000)),
        fr: String(frAyahs[idx]?.text || '').slice(0, 2000)
      }));
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(QURAN_VERSES_CACHE_NAME);
          await cache.put(apiUrl, resp);
        } catch (_) {}
      }
      renderQuranVersesList(clean, list, '✓ Sauvegardée hors ligne');
    } catch (_) {
      if (quranVerses.fetchToken !== token) return;
      dom.quranVersesList.innerHTML = '';
      const errEl = document.createElement('div');
      errEl.className = 'quran-verses-loading';
      errEl.textContent = 'Impossible de charger les versets pour le moment. Vérifiez votre connexion.';
      dom.quranVersesList.appendChild(errEl);
      if (dom.quranVersesBadge) dom.quranVersesBadge.textContent = 'Erreur';
    }
  }

  function toggleQuranVersesPanel(forceState = null, { autoOpened = false, fromUserToggle = false } = {}) {
    if (!dom.quranVersesPanel || !dom.btnQuranToggleVerses) return;
    const nextOpen = typeof forceState === 'boolean' ? forceState : !quranVerses.open;
    quranVerses.open = nextOpen;
    if (fromUserToggle) {
      quranVerses.userClosedManually = !nextOpen;
    } else if (nextOpen) {
      quranVerses.userClosedManually = false;
    }
    dom.quranVersesPanel.hidden = !quranVerses.open;
    dom.btnQuranToggleVerses.classList.toggle('is-open', quranVerses.open);
    dom.btnQuranToggleVerses.setAttribute('aria-expanded', String(quranVerses.open));
    dom.btnQuranToggleVerses.textContent = quranVerses.open ? '📖 Masquer les versets' : '📖 Lire les versets';
    if (quranVerses.open) {
      const targetSurah = state.quran?.surah || 1;
      if (quranVerses.loadedSurah !== targetSurah) {
        loadAndRenderQuranVerses(targetSurah);
      } else if (quranReciter.playing || quranReciter.paused) {
        syncQuranWordHighlight(true);
      }
      if (!autoOpened) {
        setTimeout(() => {
          if (dom.quranVersesPanel && !dom.quranVersesPanel.hidden) {
            dom.quranVersesPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }, 90);
      }
    }
  }

  function getJuzForPage(page) {
    if (page <= 21) return 1;
    if (page >= 582) return 30;
    return Math.min(30, Math.floor((page - 2) / 20) + 1);
  }

  function findSurahForPage(page) {
    let found = 1;
    for (let i = 0; i < QURAN_SURAHS.length; i++) {
      if (QURAN_SURAHS[i][4] <= page) found = i + 1;
      else break;
    }
    return found;
  }

  function stepQuranSurah(delta) {
    const wasReciting = quranReciter.playing || quranReciter.loading;
    const cur = state.quran?.surah || 1;
    const next = cur + delta < 1 ? 114 : (cur + delta > 114 ? 1 : cur + delta);
    state.quran.surah = next;
    state.quran.page = QURAN_SURAHS[next - 1][4];
    quranVerses.userClosedManually = false;
    saveState({ skipAlarms: true });
    renderQuranWird();
    syncKhatmaProgressDebounced();
    triggerVibration(14);
    if (wasReciting) {
      playQuranRecitation(next);
    } else if (quranReciter.paused) {
      stopQuranRecitation(true);
    }
  }

  let quranSurahsPopulated = false;

  function populateQuranSurahSelect() {
    if (quranSurahsPopulated || !dom.selectQuranSurah) return;
    quranSurahsPopulated = true;
    const frag = document.createDocumentFragment();
    QURAN_SURAHS.forEach(([fr, ar, meaning, verses], idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx + 1);
      opt.textContent = `${idx + 1}. ${fr} (${meaning}) — ${ar} · ${verses} v.`;
      frag.appendChild(opt);
    });
    dom.selectQuranSurah.innerHTML = '';
    dom.selectQuranSurah.appendChild(frag);
  }

  function computeQuranStreak() {
    const dates = new Set(state.quran?.readDates || []);
    const todayKey = formatDateKey();
    const yesterdayKey = shiftDateKey(todayKey, -1);
    let cursor = dates.has(todayKey) ? todayKey : (dates.has(yesterdayKey) ? yesterdayKey : null);
    let streak = 0;
    while (cursor && dates.has(cursor)) {
      streak++;
      cursor = shiftDateKey(cursor, -1);
    }
    return streak;
  }

  function renderQuranWird() {
    if (!dom.quranDailyPill || !state.quran) return;
    populateQuranSurahSelect();
    const q = state.quran;
    const todayKey = formatDateKey();
    if (q.lastDate !== todayKey) {
      q.pagesToday = 0;
      q.lastDate = todayKey;
    }

    const surahNum = Math.max(1, Math.min(114, q.surah || 1));
    const [fr, ar, meaning, verses, startPage, rev] = QURAN_SURAHS[surahNum - 1];
    const revLabel = rev === 'D' ? 'Médinoise' : 'Mecquoise';
    const juz = getJuzForPage(q.page || startPage);

    if (dom.quranSurahNumBadge) dom.quranSurahNumBadge.textContent = `Sourate ${surahNum} / 114`;
    if (dom.quranSurahRevBadge) dom.quranSurahRevBadge.textContent = `${revLabel} · ${verses} versets`;
    if (dom.quranSurahAr) dom.quranSurahAr.textContent = `سُورَةُ ${ar}`;
    if (dom.quranSurahFr) dom.quranSurahFr.textContent = `${fr} — ${meaning}`;
    if (dom.quranSurahMeta) dom.quranSurahMeta.textContent = `Début page ${startPage} · Juz ${juz}`;

    const pct = Math.min(100, Math.round((q.page / 604) * 100));
    const streak = computeQuranStreak();

    dom.quranDailyPill.textContent = `${q.pagesToday} / ${q.dailyGoal} pages`;
    dom.quranKhatmaLabel.textContent = `Page ${q.page} / 604 · ${pct} % de la Khatma`;
    dom.quranStreakLabel.textContent = `Série : ${streak} j`;
    dom.quranKhatmaFill.style.width = `${pct}%`;

    if (dom.selectQuranSurah) dom.selectQuranSurah.value = String(surahNum);
    if (dom.inputQuranPage) dom.inputQuranPage.value = String(q.page);
    if (dom.selectQuranGoal) dom.selectQuranGoal.value = String(q.dailyGoal);
    if (dom.quranWirdSurahSummary) {
      dom.quranWirdSurahSummary.textContent = `Sourate ${surahNum} · ${fr} (Page ${q.page} · Juz ${juz})`;
    }
    hydrateQuranOfflineCacheIndex();
    syncQuranReciterUI();
    updateQuranStatusBanner();
    syncQuranFavoriteBtn();
    syncQuranSleepUI();
    renderQuranQuickSurahs();
    if (quranVerses.open && quranVerses.loadedSurah !== surahNum) {
      loadAndRenderQuranVerses(surahNum);
    }
  }

  function advanceQuranPages(delta, fxOrigin = null) {
    const q = state.quran;
    const todayKey = formatDateKey();
    if (q.lastDate !== todayKey) {
      q.pagesToday = 0;
      q.lastDate = todayKey;
    }

    const prevToday = q.pagesToday;
    const rawNextPage = q.page + delta;
    let completedKhatma = false;
    if (rawNextPage > 604) {
      q.page = ((rawNextPage - 1) % 604) + 1;
      completedKhatma = true;
    } else {
      q.page = rawNextPage;
    }
    q.surah = findSurahForPage(q.page);

    q.pagesToday = Math.min(604, q.pagesToday + delta);
    if (!q.readDates.includes(todayKey)) {
      q.readDates.push(todayKey);
      q.readDates = [...new Set(q.readDates)].sort().slice(-400);
    }

    saveState({ skipAlarms: true });
    renderQuranWird();
    syncKhatmaProgressDebounced();

    if (completedKhatma) {
      playCompletionSparkle();
      triggerVibration([25, 50, 35]);
      if (fxOrigin) launchParticles(fxOrigin.x, fxOrigin.y, true);
      showToast('Ma sha Allah ! Khatma complète (604 pages) — qu\'Allah accepte votre lecture !');
    } else if (prevToday < q.dailyGoal && q.pagesToday >= q.dailyGoal) {
      playCompletionSparkle();
      triggerVibration([22, 40, 28]);
      if (fxOrigin) launchParticles(fxOrigin.x, fxOrigin.y, true);
      showToast(`Bravo ! Objectif Coran du jour atteint (${q.pagesToday} pages).`);
    } else {
      playTasbihBeadClick();
      triggerVibration(14);
      showToast(`+${delta} page${delta > 1 ? 's' : ''} enregistrée${delta > 1 ? 's' : ''} (Page ${q.page}).`);
    }
  }

  function resolveAdhkarEntry(rawItem, period = currentAdhkarPeriod) {
    if (period === 'evening' && rawItem && rawItem.evening) {
      return { ...rawItem, ...rawItem.evening, id: rawItem.id };
    }
    return rawItem;
  }

  function updateAdhkarRowCounterUI(itemId, period = currentAdhkarPeriod) {
    if (period !== currentAdhkarPeriod || !dom.adhkarList) return;
    const rawItem = ADHKAR_ITEMS.find((it) => it.id === itemId);
    if (!rawItem) return;
    const item = resolveAdhkarEntry(rawItem, period);
    const periodMap = state.adhkar[period] || {};
    const cur = Math.min(item.target, periodMap[item.id] || 0);
    const isDone = cur >= item.target;

    const row = document.getElementById(`adhkar-item-${item.id}`);
    if (row) {
      row.classList.toggle('is-done', isDone);
      const tapBtn = row.querySelector('.adhkar-tap-btn');
      if (tapBtn) {
        tapBtn.textContent = isDone ? `✓ ${item.target}/${item.target}` : `${cur} / ${item.target}`;
        tapBtn.setAttribute('aria-label', `${item.title} : ${cur} sur ${item.target}`);
      }
    }

    if (dom.adhkarProgressPill) {
      let doneCount = 0;
      for (const raw of ADHKAR_ITEMS) {
        const res = resolveAdhkarEntry(raw, period);
        if ((periodMap[raw.id] || 0) >= res.target) doneCount++;
      }
      dom.adhkarProgressPill.textContent = `${doneCount} / ${ADHKAR_ITEMS.length}`;
    }
  }

  function incrementAdhkarCountAfterAudio(rawItem, period = currentAdhkarPeriod) {
    const todayKey = formatDateKey();
    if (state.adhkar.lastDate !== todayKey) {
      state.adhkar = createDefaultAdhkarState();
    }
    const item = resolveAdhkarEntry(rawItem, period);
    const map = state.adhkar[period];
    const cur = map[item.id] || 0;
    if (cur >= item.target) return;

    map[item.id] = cur + 1;
    saveState({ deferDisk: true, skipAlarms: true });
    updateAdhkarRowCounterUI(item.id, period);

    const allDone = ADHKAR_ITEMS.every((it) => {
      const r = resolveAdhkarEntry(it, period);
      return (map[it.id] || 0) >= r.target;
    });
    if (allDone && map[item.id] === item.target) {
      playCompletionSparkle();
      triggerVibration([24, 45, 34]);
      showToast(`Ma sha Allah ! Tous les Adhkar du ${period === 'morning' ? 'matin' : 'soir'} sont terminés.`);
    } else if (map[item.id] === item.target) {
      playCompletionSparkle();
      triggerVibration(18);
    } else {
      triggerVibration(10);
    }
  }

  function renderAdhkar(force = false) {
    if (!dom.adhkarList || !state.adhkar) return;
    const todayKey = formatDateKey();
    if (state.adhkar.lastDate !== todayKey) {
      state.adhkar = createDefaultAdhkarState();
    }

    const periodMap = state.adhkar[currentAdhkarPeriod] || {};
    dom.adhkarPeriodBtns.forEach((btn) => {
      const active = btn.dataset.adhkarPeriod === currentAdhkarPeriod;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const renderSig = `${todayKey}|${currentAdhkarPeriod}`;
    if (!force && renderSig === lastAdhkarRenderSig && dom.adhkarList.childElementCount === ADHKAR_ITEMS.length) {
      let doneCount = 0;
      for (const rawItem of ADHKAR_ITEMS) {
        const item = resolveAdhkarEntry(rawItem, currentAdhkarPeriod);
        const cur = Math.min(item.target, periodMap[item.id] || 0);
        const isDone = cur >= item.target;
        if (isDone) doneCount++;
        const row = document.getElementById(`adhkar-item-${item.id}`);
        if (row) {
          row.classList.toggle('is-done', isDone);
          const tapBtn = row.querySelector('.adhkar-tap-btn');
          if (tapBtn) {
            tapBtn.textContent = isDone ? `✓ ${item.target}/${item.target}` : `${cur} / ${item.target}`;
            tapBtn.setAttribute('aria-label', `${item.title} : ${cur} sur ${item.target}`);
          }
        }
      }
      if (dom.adhkarProgressPill) {
        dom.adhkarProgressPill.textContent = `${doneCount} / ${ADHKAR_ITEMS.length}`;
      }
      syncDuaSpeechHighlightUI();
      return;
    }
    lastAdhkarRenderSig = renderSig;

    let doneCount = 0;
    dom.adhkarList.innerHTML = '';
    duaSync.nodesByScope.adhkar.clear();
    if (duaSpeech.mode === 'adhkar') {
      duaSync.activeKey = null;
      duaSync.arTimeline = null;
      duaSync.phTimeline = null;
      duaSync.lastArIdx = -1;
      duaSync.lastArProg = -1;
      duaSync.lastPhIdx = -1;
      duaSync.lastPhProg = -1;
    }

    const fragment = document.createDocumentFragment();

    for (const rawItem of ADHKAR_ITEMS) {
      const item = resolveAdhkarEntry(rawItem, currentAdhkarPeriod);
      const cur = Math.min(item.target, periodMap[item.id] || 0);
      const isDone = cur >= item.target;
      if (isDone) doneCount++;

      const row = document.createElement('article');
      row.className = `adhkar-item${isDone ? ' is-done' : ''}`;
      row.id = `adhkar-item-${item.id}`;
      row.dataset.adhkarId = item.id;
      row.setAttribute('role', 'listitem');

      const arEl = document.createElement('p');
      arEl.className = 'adhkar-ar';
      arEl.setAttribute('dir', 'rtl');
      arEl.setAttribute('lang', 'ar');
      const arWordSpans = [];
      const arTokens = String(item.ar || '').trim().split(/\s+/).filter(Boolean);
      arTokens.forEach((tok, idx) => {
        const sp = document.createElement('span');
        sp.className = 'quran-word dua-word';
        sp.textContent = tok;
        arEl.appendChild(sp);
        if (idx < arTokens.length - 1) arEl.appendChild(document.createTextNode(' '));
        arWordSpans.push(sp);
      });

      const phEl = document.createElement('p');
      phEl.className = 'adhkar-ph';
      const phWordSpans = [];
      const phText = adaptTransliterationToFrench(item.ph || '');
      const phTokens = phText.split(/\s+/).filter(Boolean);
      phTokens.forEach((ptok, idx) => {
        const sp = document.createElement('span');
        sp.className = 'quran-ph-word dua-ph-word';
        sp.textContent = ptok;
        phEl.appendChild(sp);
        if (idx < phTokens.length - 1) phEl.appendChild(document.createTextNode(' '));
        phWordSpans.push(sp);
      });

      duaSync.nodesByScope.adhkar.set(item.id, { arWords: arWordSpans, phWords: phWordSpans });

      const frEl = document.createElement('p');
      frEl.className = 'adhkar-fr';
      frEl.textContent = item.fr;

      const bottom = document.createElement('div');
      bottom.className = 'adhkar-row-bottom';

      const titleEl = document.createElement('span');
      titleEl.className = 'adhkar-title';
      titleEl.textContent = item.title;

      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'adhkar-row-actions';

      const listenBtn = document.createElement('button');
      listenBtn.type = 'button';
      listenBtn.className = 'adhkar-listen-btn';
      listenBtn.setAttribute('aria-pressed', 'false');
      listenBtn.setAttribute('aria-label', `Écouter « ${item.title} » en arabe`);
      listenBtn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg><span>Écouter</span>';
      listenBtn.addEventListener('click', () => speakSingleAdhkar(rawItem));

      const tapBtn = document.createElement('button');
      tapBtn.type = 'button';
      tapBtn.className = 'adhkar-tap-btn';
      tapBtn.textContent = isDone ? `✓ ${item.target}/${item.target}` : `${cur} / ${item.target}`;
      tapBtn.setAttribute('aria-label', `${item.title} : ${cur} sur ${item.target}`);
      tapBtn.addEventListener('click', () => {
        const rect = tapBtn.getBoundingClientRect();
        tapAdhkarItem(rawItem, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      });

      actionsWrap.append(listenBtn, tapBtn);
      bottom.append(titleEl, actionsWrap);
      if (item.ph) row.append(arEl, phEl, frEl, bottom);
      else row.append(arEl, frEl, bottom);
      fragment.appendChild(row);
    }

    dom.adhkarList.appendChild(fragment);
    if (dom.adhkarProgressPill) {
      dom.adhkarProgressPill.textContent = `${doneCount} / ${ADHKAR_ITEMS.length}`;
    }
    syncDuaSpeechHighlightUI();
  }

  function tapAdhkarItem(rawItem, fxOrigin = null) {
    ensureAudioContext();
    const todayKey = formatDateKey();
    if (state.adhkar.lastDate !== todayKey) {
      state.adhkar = createDefaultAdhkarState();
    }
    const item = resolveAdhkarEntry(rawItem, currentAdhkarPeriod);
    const map = state.adhkar[currentAdhkarPeriod];
    const cur = map[item.id] || 0;
    if (cur >= item.target) {
      map[item.id] = 0;
      saveState({ deferDisk: true, skipAlarms: true });
      updateAdhkarRowCounterUI(item.id, currentAdhkarPeriod);
      triggerVibration(10);
      return;
    }

    map[item.id] = cur + 1;
    saveState({ deferDisk: true, skipAlarms: true });
    updateAdhkarRowCounterUI(item.id, currentAdhkarPeriod);

    const allDone = ADHKAR_ITEMS.every((it) => {
      const r = resolveAdhkarEntry(it, currentAdhkarPeriod);
      return (map[it.id] || 0) >= r.target;
    });
    if (allDone && map[item.id] === item.target) {
      playCompletionSparkle();
      triggerVibration([24, 45, 34]);
      if (fxOrigin) launchParticles(fxOrigin.x, fxOrigin.y, true);
      showToast(`Ma sha Allah ! Adhkar du ${currentAdhkarPeriod === 'morning' ? 'matin' : 'soir'} terminés.`);
    } else if (map[item.id] === item.target) {
      playCompletionSparkle();
      triggerVibration(20);
      if (fxOrigin) launchParticles(fxOrigin.x, fxOrigin.y, false);
    } else {
      playTasbihBeadClick();
      triggerVibration(12);
    }
  }

  function resetAdhkarPeriod() {
    if (duaSpeech.active && duaSpeech.mode === 'adhkar') {
      stopDuaSpeech(true);
    }
    state.adhkar[currentAdhkarPeriod] = {};
    saveState({ skipAlarms: true });
    renderAdhkar();
    triggerVibration(12);
    showToast(`Adhkar du ${currentAdhkarPeriod === 'morning' ? 'matin' : 'soir'} réinitialisés.`);
  }

  /* ---------- Bilan du soir & Gratitude privée (100 % hors ligne) ---------- */
  function openEveningReviewModal() {
    if (!dom.eveningReviewModal) return;
    const todayKey = formatDateKey();
    const todayTasks = state.tasks.filter((t) => (t.scheduledFor || 'today') === 'today');
    const doneTasks = todayTasks.filter((t) => t.completed).length;
    const remainingOnce = todayTasks.filter((t) => !t.completed && t.recurrence === 'once').length;
    const donePrayers = getTodayCompletedPrayers().length;
    const focusMin = getFocusMinutesToday();

    dom.eveningTasksStat.textContent = `${doneTasks} / ${todayTasks.length}`;
    dom.eveningPrayersStat.textContent = `${donePrayers} / 5`;
    dom.eveningFocusStat.textContent = formatShortDuration(focusMin);

    if (dom.btnCarryoverTomorrow) {
      dom.btnCarryoverTomorrow.hidden = remainingOnce === 0;
      dom.btnCarryoverTomorrow.textContent = `→ Reporter les ${remainingOnce} tâche${remainingOnce > 1 ? 's' : ''} restante${remainingOnce > 1 ? 's' : ''} à demain`;
    }

    if (dom.eveningGratitudeInput) {
      dom.eveningGratitudeInput.value = state.gratitudes?.[todayKey] || '';
    }

    // Affiche les 5 dernières notes de gratitude privées
    const entries = Object.entries(state.gratitudes || {})
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 5);
    if (dom.gratitudeHistoryWrap && dom.gratitudeHistoryList) {
      dom.gratitudeHistoryWrap.hidden = entries.length === 0;
      dom.gratitudeHistoryList.innerHTML = '';
      for (const [dateKey, text] of entries) {
        const card = document.createElement('div');
        card.className = 'gratitude-entry';
        const dEl = document.createElement('span');
        dEl.className = 'gratitude-entry-date';
        const [y, m, d] = dateKey.split('-').map(Number);
        dEl.textContent = formatFrenchLongDate(new Date(y, m - 1, d));
        const pEl = document.createElement('p');
        pEl.textContent = text;
        card.append(dEl, pEl);
        dom.gratitudeHistoryList.appendChild(card);
      }
    }

    dom.eveningReviewModal.hidden = false;
  }

  function closeEveningReviewModal() {
    if (dom.eveningReviewModal) dom.eveningReviewModal.hidden = true;
  }

  function saveEveningReview() {
    const todayKey = formatDateKey();
    const txt = (dom.eveningGratitudeInput?.value || '').trim().slice(0, 320);
    if (!state.gratitudes) state.gratitudes = {};
    if (txt) {
      state.gratitudes[todayKey] = txt;
      showToast('Bilan et gratitude du jour enregistrés.');
    } else {
      delete state.gratitudes[todayKey];
      showToast('Note du jour effacée.');
    }
    saveState();
    renderHeaderAndProgress();
    closeEveningReviewModal();
    triggerVibration(16);
  }

  /* ---------- Sécurité, Code PIN utilisateur & Espace Admin caché (PBKDF2-SHA256 + anti-force brute) ---------- */
  const PIN_GUARD_KEY = 'ma_journee_pin_guard_v1';
  const ADMIN_HASH_KEY = 'ma_journee_admin_hash_v1';
  const PIN_PBKDF2_ITERATIONS = 100000;
  let lastHiddenAt = 0;
  let adminSessionUnlocked = false;
  let adminTapCount = 0;
  let adminTapResetTimer = null;

  const pinState = {
    mode: 'unlock', // 'unlock' | 'verify-change' | 'setup' | 'confirm' | 'disable' | 'admin-setup' | 'admin-confirm' | 'admin-unlock' | 'admin-verify-change'
    buffer: '',
    firstEntry: '',
    busy: false,
    lockTimer: null
  };

  function getStoredAdminHash() {
    try {
      const h = localStorage.getItem(ADMIN_HASH_KEY);
      return typeof h === 'string' && h.length >= 8 ? h : null;
    } catch (_) {
      return null;
    }
  }

  function setStoredAdminHash(hash) {
    try {
      if (hash) localStorage.setItem(ADMIN_HASH_KEY, hash);
      else localStorage.removeItem(ADMIN_HASH_KEY);
    } catch (_) {}
  }

  function closeAdminSession(silent = false) {
    adminSessionUnlocked = false;
    if (dom.adminPanelCard) dom.adminPanelCard.hidden = true;
    if (!silent) showToast('Mode Admin fermé.');
  }

  async function refreshAdminDiagnostics() {
    if (!dom.adminPanelCard) return;
    dom.adminPanelCard.hidden = !adminSessionUnlocked;
    if (!adminSessionUnlocked) return;

    updateConnectivityUI();

    // Taille localStorage + nombre de tâches
    let storageKb = 0;
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || '';
      storageKb = (new Blob([raw]).size / 1024).toFixed(1);
    } catch (_) {}
    if (dom.storageTasksCount) {
      dom.storageTasksCount.textContent = `${state.tasks.length} tâches · ${storageKb} Ko`;
    }

    // Diagnostic Prières (coordonnées GPS & UTC)
    if (dom.adminPrayerDiagText && state.prayers) {
      const p = state.prayers;
      const tz = prayerCache.today ? prayerCache.today.tzHours : (-new Date().getTimezoneOffset() / 60);
      const tzSign = tz >= 0 ? '+' : '';
      const cityLabel = p.label || 'Position actuelle';
      dom.adminPrayerDiagText.textContent = `${cityLabel} (${Number(p.lat).toFixed(2)}°, ${Number(p.lng).toFixed(2)}° · UTC${tzSign}${tz} · ${p.method})`;
    }

    // Diagnostic Sécurité & Crypto
    if (dom.adminSecurityDiagText) {
      const guard = loadPinGuard();
      const pinStatus = state.settings.pinHash ? 'PIN actif' : 'PIN inactif';
      dom.adminSecurityDiagText.textContent = `${hasWebCrypto() ? 'PBKDF2/AES OK' : 'Repli local'} · ${pinStatus} · ${guard.fails} échec(s)`;
    }

    // Diagnostic Cache Coran utilisateur
    if (dom.adminQuranCacheText) {
      if (typeof caches === 'undefined') {
        dom.adminQuranCacheText.textContent = 'Indisponible';
      } else {
        dom.adminQuranCacheText.textContent = 'Calcul...';
        try {
          const cache = await caches.open(QURAN_USER_CACHE_NAME);
          const keys = await cache.keys();
          let totalBytes = 0;
          for (const req of keys) {
            const resp = await cache.match(req);
            if (!resp) continue;
            const cl = Number(resp.headers.get('content-length') || 0);
            if (cl > 0) totalBytes += cl;
            else {
              try { totalBytes += (await resp.clone().arrayBuffer()).byteLength; } catch (_) {}
            }
          }
          const sizeLabel = totalBytes >= 1024 * 1024
            ? `${(totalBytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`
            : `${Math.round(totalBytes / 1024)} Ko`;
          dom.adminQuranCacheText.textContent = `${keys.length} sourate${keys.length > 1 ? 's' : ''} (${sizeLabel})`;
        } catch (_) {
          dom.adminQuranCacheText.textContent = 'Erreur lecture';
        }
      }
    }
  }

  function handleVersionFooterTap() {
    clearTimeout(adminTapResetTimer);
    adminTapCount += 1;
    if (adminTapCount >= 3 && adminTapCount < 5) {
      triggerVibration(8);
    }
    if (adminTapCount >= 5) {
      adminTapCount = 0;
      triggerVibration(20);
      if (adminSessionUnlocked) {
        refreshAdminDiagnostics();
        if (dom.adminPanelCard) {
          dom.adminPanelCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } else {
        openPinOverlay(getStoredAdminHash() ? 'admin-unlock' : 'admin-setup');
      }
      return;
    }
    adminTapResetTimer = setTimeout(() => {
      adminTapCount = 0;
    }, 1800);
  }

  function hasWebCrypto() {
    return Boolean(typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.getRandomValues === 'function');
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function constantTimeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  /** Repli synchrone uniquement si Web Crypto est absent (ex: contexte HTTP non sécurisé). */
  function hashPinLocal(pinStr) {
    const salted = `MaJournee_PIN_v1::${pinStr}::offline_salt_913`;
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < salted.length; i++) {
      const ch = salted.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }

  /** Hachage cryptographique PBKDF2-SHA256 (100 000 itérations + sel aléatoire unique). */
  async function hashPinCrypto(pinStr, saltBytes = null, iterations = PIN_PBKDF2_ITERATIONS) {
    if (!hasWebCrypto()) {
      return hashPinLocal(pinStr);
    }
    const salt = saltBytes || crypto.getRandomValues(new Uint8Array(16));
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(pinStr),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    return `pbkdf2$${iterations}$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(derivedBits))}`;
  }

  /** Vérifie un code PIN (PBKDF2 ou migration transparente depuis ancien hash, isolé user vs admin). */
  async function verifyPinCode(pinStr, storedHash, target = 'user') {
    if (!storedHash || typeof storedHash !== 'string') return false;
    if (storedHash.startsWith('pbkdf2$')) {
      const parts = storedHash.split('$');
      if (parts.length !== 4 || !hasWebCrypto()) return false;
      const iters = Math.max(10000, Math.min(500000, parseInt(parts[1], 10) || PIN_PBKDF2_ITERATIONS));
      try {
        const salt = base64ToBytes(parts[2]);
        const computed = await hashPinCrypto(pinStr, salt, iters);
        return constantTimeEqual(computed, storedHash);
      } catch (_) {
        return false;
      }
    }
    // Ancien format v1 : vérification puis migration automatique vers PBKDF2 sur la bonne cible
    const legacyOk = constantTimeEqual(hashPinLocal(pinStr), storedHash);
    if (legacyOk && hasWebCrypto()) {
      try {
        const upgraded = await hashPinCrypto(pinStr);
        if (target === 'admin') {
          setStoredAdminHash(upgraded);
        } else {
          state.settings.pinHash = upgraded;
          saveState({ skipCloudSync: true });
        }
      } catch (_) {}
    }
    return legacyOk;
  }

  function loadPinGuard() {
    try {
      const raw = safeJsonParse(localStorage.getItem(PIN_GUARD_KEY) || '{}') || {};
      return {
        fails: Math.max(0, Math.min(999, Number(raw.fails) || 0)),
        lockUntil: Math.max(0, Number(raw.lockUntil) || 0)
      };
    } catch (_) {
      return { fails: 0, lockUntil: 0 };
    }
  }

  function savePinGuard(guard) {
    try {
      localStorage.setItem(PIN_GUARD_KEY, JSON.stringify({
        fails: Math.max(0, Number(guard.fails) || 0),
        lockUntil: Math.max(0, Number(guard.lockUntil) || 0)
      }));
    } catch (_) {}
  }

  function resetPinGuard() {
    savePinGuard({ fails: 0, lockUntil: 0 });
  }

  function registerPinFailure() {
    const g = loadPinGuard();
    g.fails += 1;
    let penaltySec = 0;
    if (g.fails >= 10) penaltySec = 300;
    else if (g.fails >= 8) penaltySec = 120;
    else if (g.fails >= 5) penaltySec = 30;
    if (penaltySec > 0) {
      g.lockUntil = Date.now() + penaltySec * 1000;
    }
    savePinGuard(g);
    return { fails: g.fails, penaltySec };
  }

  function refreshPinLockoutUI() {
    if (pinState.lockTimer) {
      clearInterval(pinState.lockTimer);
      pinState.lockTimer = null;
    }
    const update = () => {
      const g = loadPinGuard();
      const remainMs = g.lockUntil - Date.now();
      const locked = remainMs > 0 && !['setup', 'confirm', 'admin-setup', 'admin-confirm'].includes(pinState.mode);
      if (dom.pinKeypad) dom.pinKeypad.classList.toggle('is-locked', locked);
      if (dom.pinLockoutBanner) {
        dom.pinLockoutBanner.hidden = !locked;
        if (locked) {
          const secs = Math.ceil(remainMs / 1000);
          dom.pinLockoutBanner.textContent = `Protection anti-force brute : patientez ${secs} s.`;
        }
      }
      if (!locked && pinState.lockTimer) {
        clearInterval(pinState.lockTimer);
        pinState.lockTimer = null;
      }
      return locked;
    };
    if (update()) {
      pinState.lockTimer = setInterval(update, 500);
    }
  }

  function renderPinSettingsUI() {
    const hasPin = Boolean(state?.settings?.pinHash);
    if (dom.togglePinLock) dom.togglePinLock.checked = hasPin;
    if (dom.pinActionsRow) dom.pinActionsRow.hidden = !hasPin;
    if (dom.pinAutolockRow) dom.pinAutolockRow.hidden = !hasPin;
    if (dom.selectPinAutolock) {
      dom.selectPinAutolock.value = ['immediate', '120', 'startup'].includes(state?.settings?.pinAutoLock)
        ? state.settings.pinAutoLock
        : '120';
    }
  }

  function renderPinDots() {
    if (!dom.pinDots) return;
    const spans = dom.pinDots.querySelectorAll('span');
    spans.forEach((sp, i) => sp.classList.toggle('filled', i < pinState.buffer.length));
  }

  function openPinOverlay(mode = 'unlock') {
    if (!dom.pinLockOverlay) return;
    pinState.mode = mode;
    pinState.buffer = '';
    pinState.firstEntry = '';
    pinState.busy = false;
    dom.pinErrorText.hidden = true;
    if (dom.privacyCurtain) dom.privacyCurtain.hidden = true;

    const canCancel = mode !== 'unlock';
    if (dom.btnPinCancel) dom.btnPinCancel.hidden = !canCancel;
    if (dom.pinKeySpacer) dom.pinKeySpacer.hidden = canCancel;
    if (dom.btnPinForgot) dom.btnPinForgot.hidden = mode !== 'unlock';

    if (mode === 'unlock') {
      dom.pinLockTitle.textContent = 'Mizan verrouillé';
      dom.pinLockSubtitle.textContent = 'Entrez votre code PIN à 4 chiffres';
    } else if (mode === 'verify-change') {
      dom.pinLockTitle.textContent = 'Modifier le code PIN';
      dom.pinLockSubtitle.textContent = 'Entrez d\'abord votre code PIN actuel';
    } else if (mode === 'setup') {
      dom.pinLockTitle.textContent = 'Créer un code PIN';
      dom.pinLockSubtitle.textContent = 'Choisissez 4 chiffres pour protéger vos données';
    } else if (mode === 'disable') {
      dom.pinLockTitle.textContent = 'Désactiver le code PIN';
      dom.pinLockSubtitle.textContent = 'Entrez votre code PIN actuel pour confirmer';
    } else if (mode === 'admin-unlock') {
      dom.pinLockTitle.textContent = 'Accès Administrateur';
      dom.pinLockSubtitle.textContent = 'Entrez votre code Admin à 4 chiffres';
    } else if (mode === 'admin-setup') {
      dom.pinLockTitle.textContent = 'Créer un code Admin';
      dom.pinLockSubtitle.textContent = 'Choisissez un code secret Admin (4 chiffres)';
    } else if (mode === 'admin-verify-change') {
      dom.pinLockTitle.textContent = 'Modifier le code Admin';
      dom.pinLockSubtitle.textContent = 'Entrez votre code Admin actuel';
    }

    renderPinDots();
    refreshPinLockoutUI();
    dom.pinLockOverlay.hidden = false;
  }

  function closePinOverlay() {
    if (!dom.pinLockOverlay) return;
    if (pinState.lockTimer) {
      clearInterval(pinState.lockTimer);
      pinState.lockTimer = null;
    }
    dom.pinLockOverlay.hidden = true;
    pinState.buffer = '';
    pinState.firstEntry = '';
    pinState.busy = false;
    renderPinSettingsUI();
    if (isNativeCapacitor()) {
      setTimeout(() => maybeOpenAndroidAdhanSetup(), 250);
    }
  }

  function showPinError(msg) {
    dom.pinErrorText.textContent = msg;
    dom.pinErrorText.hidden = false;
    dom.pinDots.classList.remove('is-shake');
    void dom.pinDots.offsetWidth;
    dom.pinDots.classList.add('is-shake');
    triggerVibration([60, 40, 60]);
    pinState.buffer = '';
    renderPinDots();
  }

  function handlePinKey(key) {
    if (!dom.pinLockOverlay || dom.pinLockOverlay.hidden || pinState.busy) return;
    const guard = loadPinGuard();
    if (guard.lockUntil > Date.now() && !['setup', 'confirm', 'admin-setup', 'admin-confirm'].includes(pinState.mode)) {
      refreshPinLockoutUI();
      return;
    }
    dom.pinErrorText.hidden = true;

    if (key === 'del') {
      pinState.buffer = pinState.buffer.slice(0, -1);
      renderPinDots();
      return;
    }

    if (!/^\d$/.test(key) || pinState.buffer.length >= 4) return;
    pinState.buffer += key;
    renderPinDots();
    triggerVibration(10);

    if (pinState.buffer.length < 4) return;

    const code = pinState.buffer;
    pinState.busy = true;
    setTimeout(async () => {
      try {
        if (pinState.mode === 'unlock') {
          const ok = await verifyPinCode(code, state.settings.pinHash);
          if (ok) {
            resetPinGuard();
            closePinOverlay();
            triggerVibration(18);
          } else {
            const { fails, penaltySec } = registerPinFailure();
            const remainTries = Math.max(0, 5 - fails);
            showPinError(
              penaltySec > 0
                ? `Trop de tentatives. Clavier bloqué ${penaltySec} s.`
                : `Code PIN incorrect${remainTries > 0 && fails >= 3 ? ` (${remainTries} essai${remainTries > 1 ? 's' : ''} restant${remainTries > 1 ? 's' : ''})` : ''}.`
            );
            refreshPinLockoutUI();
          }
        } else if (pinState.mode === 'verify-change') {
          const ok = await verifyPinCode(code, state.settings.pinHash);
          if (ok) {
            resetPinGuard();
            pinState.mode = 'setup';
            pinState.buffer = '';
            pinState.firstEntry = '';
            dom.pinLockTitle.textContent = 'Nouveau code PIN';
            dom.pinLockSubtitle.textContent = 'Choisissez 4 nouveaux chiffres';
            renderPinDots();
          } else {
            registerPinFailure();
            showPinError('Code PIN actuel incorrect.');
            refreshPinLockoutUI();
          }
        } else if (pinState.mode === 'setup') {
          pinState.firstEntry = code;
          pinState.mode = 'confirm';
          pinState.buffer = '';
          dom.pinLockTitle.textContent = 'Confirmer le code PIN';
          dom.pinLockSubtitle.textContent = 'Saisissez une seconde fois vos 4 chiffres';
          renderPinDots();
        } else if (pinState.mode === 'confirm') {
          if (code === pinState.firstEntry) {
            state.settings.pinHash = await hashPinCrypto(code);
            resetPinGuard();
            saveState();
            closePinOverlay();
            showToast('Code PIN activé ! Vos données sont protégées.');
            triggerVibration(22);
          } else {
            pinState.mode = 'setup';
            pinState.firstEntry = '';
            dom.pinLockTitle.textContent = 'Créer un code PIN';
            dom.pinLockSubtitle.textContent = 'Choisissez 4 chiffres pour protéger vos données';
            showPinError('Les deux codes ne correspondent pas.');
          }
        } else if (pinState.mode === 'disable') {
          const ok = await verifyPinCode(code, state.settings.pinHash);
          if (ok) {
            resetPinGuard();
            state.settings.pinHash = null;
            saveState();
            closePinOverlay();
            showToast('Code PIN désactivé.');
          } else {
            registerPinFailure();
            showPinError('Code PIN incorrect.');
            refreshPinLockoutUI();
          }
        } else if (pinState.mode === 'admin-setup') {
          pinState.firstEntry = code;
          pinState.mode = 'admin-confirm';
          pinState.buffer = '';
          dom.pinLockTitle.textContent = 'Confirmer le code Admin';
          dom.pinLockSubtitle.textContent = 'Saisissez une seconde fois votre code Admin';
          renderPinDots();
        } else if (pinState.mode === 'admin-confirm') {
          if (code === pinState.firstEntry) {
            setStoredAdminHash(await hashPinCrypto(code));
            resetPinGuard();
            adminSessionUnlocked = true;
            closePinOverlay();
            refreshAdminDiagnostics();
            if (dom.adminPanelCard) dom.adminPanelCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
            showToast('Code Admin enregistré · Mode Admin activé.');
            triggerVibration(22);
          } else {
            pinState.mode = 'admin-setup';
            pinState.firstEntry = '';
            dom.pinLockTitle.textContent = 'Créer un code Admin';
            dom.pinLockSubtitle.textContent = 'Choisissez un code secret Admin (4 chiffres)';
            showPinError('Les deux codes ne correspondent pas.');
          }
        } else if (pinState.mode === 'admin-unlock') {
          const ok = await verifyPinCode(code, getStoredAdminHash(), 'admin');
          if (ok) {
            resetPinGuard();
            adminSessionUnlocked = true;
            closePinOverlay();
            refreshAdminDiagnostics();
            if (dom.adminPanelCard) dom.adminPanelCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
            showToast('Mode Admin activé.');
            triggerVibration(18);
          } else {
            registerPinFailure();
            showPinError('Code Admin incorrect.');
            refreshPinLockoutUI();
          }
        } else if (pinState.mode === 'admin-verify-change') {
          const ok = await verifyPinCode(code, getStoredAdminHash(), 'admin');
          if (ok) {
            resetPinGuard();
            pinState.mode = 'admin-setup';
            pinState.buffer = '';
            pinState.firstEntry = '';
            dom.pinLockTitle.textContent = 'Nouveau code Admin';
            dom.pinLockSubtitle.textContent = 'Choisissez 4 nouveaux chiffres Admin';
            renderPinDots();
          } else {
            registerPinFailure();
            showPinError('Code Admin actuel incorrect.');
            refreshPinLockoutUI();
          }
        }
      } finally {
        pinState.busy = false;
      }
    }, 90);
  }

  function promptForgotPinReset() {
    openConfirmDialog({
      title: 'Code PIN oublié ?',
      message: 'Par sécurité, un code PIN chiffré ne peut pas être récupéré. Vous pouvez réinitialiser l\'application pour supprimer le PIN et repartir à zéro (vos tâches et notes locales actuelles seront effacées).',
      buttons: [
        { label: 'Annuler', className: 'btn-secondary' },
        {
          label: 'Tout réinitialiser',
          className: 'btn-danger',
          onClick: () => wipeAllLocalData()
        }
      ]
    });
  }

  /* ---------- Aide d'installation iPhone / iPad (Safari iOS) ---------- */
  function checkIosInstallHint() {
    if (!dom.iosInstallBanner) return;
    const ua = navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone = Boolean(window.navigator.standalone)
      || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    dom.iosInstallBanner.hidden = !(isIos && !isStandalone && !state.settings.iosInstallDismissed);
  }

  function switchDayScope(scope) {
    currentDayScope = scope === 'tomorrow' ? 'tomorrow' : 'today';
    dom.dayScopeBtns.forEach((btn) => {
      const active = btn.dataset.dayScope === currentDayScope;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    renderHeaderAndProgress();
    renderTaskList(true);
  }

  function renderAll() {
    renderHeaderAndProgress();
    renderActiveTimer();
    updatePrayerCountdownTick(true);
    updateNotificationUI();
    updateConnectivityUI();

    // Rendu paresseux : ne construit que la vue actuellement visible (les autres se rendent à l'ouverture d'onglet)
    if (currentView === 'today') {
      renderTaskList();
    } else if (currentView === 'prayers') {
      renderPrayerSummaryAndView();
    } else if (currentView === 'quran') {
      renderQuranWird();
    } else if (currentView === 'spiritual') {
      renderActiveSpiritualSubtab();
    } else if (currentView === 'settings') {
      renderSettingsAndStats();
    }
  }

  /* ==========================================================================
     12. NAVIGATION & MODALES
     ========================================================================== */

  function updateSearchToggleIndicator() {
    if (!dom.btnToggleSearch) return;
    const hasFilter = Boolean(currentSearchQuery.trim() || currentCategoryFilter !== 'all');
    const isOpen = !dom.taskTools.hidden;
    dom.btnToggleSearch.classList.toggle('has-filter', hasFilter);
    dom.btnToggleSearch.classList.toggle('is-open', isOpen);
    dom.btnToggleSearch.setAttribute('aria-expanded', String(isOpen));
    if (dom.searchActiveDot) dom.searchActiveDot.hidden = !hasFilter;
  }

  function switchPrayerSubtab(tabName) {
    currentPrayerSubtab = tabName === 'qibla' ? 'qibla' : 'schedule';
    const isQibla = currentPrayerSubtab === 'qibla';
    if (dom.prayerSubviewSchedule) dom.prayerSubviewSchedule.hidden = isQibla;
    if (dom.prayerSubviewQibla) dom.prayerSubviewQibla.hidden = !isQibla;
    dom.prayerSubtabBtns.forEach((btn) => {
      const active = btn.dataset.prayerSubtab === currentPrayerSubtab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    if (!isQibla && qiblaCompassState.active) {
      stopLiveQiblaCompass();
    }
    if (isQibla) renderQiblaCard();
  }

  function switchQuranSubtab(tabName) {
    currentQuranSubtab = tabName === 'wird' ? 'wird' : 'recite';
    const isWird = currentQuranSubtab === 'wird';
    if (dom.quranSubviewRecite) dom.quranSubviewRecite.hidden = isWird;
    if (dom.quranSubviewWird) dom.quranSubviewWird.hidden = !isWird;
    dom.quranSubtabBtns.forEach((btn) => {
      const active = btn.dataset.quranSubtab === currentQuranSubtab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    renderQuranWird();
    if (isWird) loadKhatmaCircles(false);
    syncFloatingQuranPill();
  }

  function renderActiveSpiritualSubtab(force = false) {
    if (currentSpiritualSubtab === 'tasbih') renderTasbih();
    else if (currentSpiritualSubtab === 'adhkar') renderAdhkar(force);
    else renderDuas(force);
  }

  function switchSpiritualSubtab(tabName) {
    currentSpiritualSubtab = ['duas', 'tasbih', 'adhkar'].includes(tabName) ? tabName : 'duas';
    const isDuas = currentSpiritualSubtab === 'duas';
    const isTasbih = currentSpiritualSubtab === 'tasbih';
    const isAdhkar = currentSpiritualSubtab === 'adhkar';
    if (dom.spiritualSubviewDuas) dom.spiritualSubviewDuas.hidden = !isDuas;
    if (dom.spiritualSubviewTasbih) dom.spiritualSubviewTasbih.hidden = !isTasbih;
    if (dom.spiritualSubviewAdhkar) dom.spiritualSubviewAdhkar.hidden = !isAdhkar;
    dom.spiritualSubtabBtns.forEach((btn) => {
      const active = btn.dataset.spiritualSubtab === currentSpiritualSubtab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    renderActiveSpiritualSubtab();
  }

  function switchSettingsSubtab(tabName) {
    currentSettingsSubtab = tabName === 'prefs' ? 'prefs' : 'stats';
    const isPrefs = currentSettingsSubtab === 'prefs';
    if (dom.settingsSubviewStats) dom.settingsSubviewStats.hidden = isPrefs;
    if (dom.settingsSubviewPrefs) dom.settingsSubviewPrefs.hidden = !isPrefs;
    dom.settingsSubtabBtns.forEach((btn) => {
      const active = btn.dataset.settingsSubtab === currentSettingsSubtab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function openPrayerSettingsModal() {
    if (!dom.prayerSettingsModal) return;
    renderPrayerSummaryAndView();
    if (isNativeCapacitor()) refreshNativeAdhanStatus();
    dom.prayerSettingsModal.hidden = false;
  }

  function closePrayerSettingsModal() {
    if (!dom.prayerSettingsModal) return;
    dom.prayerSettingsModal.hidden = true;
  }

  function switchView(viewName) {
    const validViews = ['today', 'prayers', 'quran', 'spiritual', 'settings'];
    currentView = validViews.includes(viewName) ? viewName : 'today';
    const isToday = currentView === 'today';
    const isPrayers = currentView === 'prayers';
    const isQuran = currentView === 'quran';
    const isSpiritual = currentView === 'spiritual';
    const isSettings = currentView === 'settings';

    dom.viewToday.hidden = !isToday;
    dom.viewPrayers.hidden = !isPrayers;
    if (dom.viewQuran) dom.viewQuran.hidden = !isQuran;
    if (dom.viewSpiritual) dom.viewSpiritual.hidden = !isSpiritual;
    dom.viewSettings.hidden = !isSettings;
    dom.fabAdd.hidden = !isToday;

    if (isToday) dom.headerTitle.textContent = 'Mizan';
    else if (isPrayers) dom.headerTitle.textContent = 'Heures de prière';
    else if (isQuran) dom.headerTitle.textContent = 'Le Saint Coran';
    else if (isSpiritual) dom.headerTitle.textContent = 'Dhikr & Invocations';
    else dom.headerTitle.textContent = 'Bilan & Réglages';

    dom.navItems.forEach((btn) => {
      const active = btn.dataset.view === currentView;
      btn.classList.toggle('active', active);
      if (active) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    if (!isPrayers && qiblaCompassState.active) {
      stopLiveQiblaCompass();
    }
    if (isToday) {
      renderHeaderAndProgress();
      renderTaskList();
      updatePrayerCountdownTick(true);
    } else if (isPrayers) {
      renderPrayerSummaryAndView();
    } else if (isQuran) {
      renderQuranWird();
    } else if (isSpiritual) {
      renderActiveSpiritualSubtab();
    } else if (isSettings) {
      renderSettingsAndStats();
    }
    renderActiveTimer();
    syncFloatingQuranPill();
    window.scrollTo(0, 0);
  }

  function setModalDuration(totalMinutes) {
    const mins = Math.max(0, Math.min(720, Math.round(Number(totalMinutes) || 0)));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    dom.taskDurationHours.value = String(h);
    dom.taskDurationMins.value = String(m);
    dom.timerVoiceGroup.hidden = mins <= 0;

    dom.durationChips.forEach((chip) => {
      const active = Number(chip.dataset.duration) === mins;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  }

  function getModalDurationMinutes() {
    const h = Math.max(0, Math.min(12, parseInt(dom.taskDurationHours.value, 10) || 0));
    const m = Math.max(0, Math.min(59, parseInt(dom.taskDurationMins.value, 10) || 0));
    return Math.min(720, h * 60 + m);
  }

  function setChoiceGroup(field, value) {
    formSelection[field] = value;
    dom.choiceButtons.forEach((btn) => {
      if (btn.dataset.field !== field) return;
      const isSelected = btn.dataset.value === value;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    });
  }

  function renderModalSubtasks() {
    if (!dom.modalSubtaskList) return;
    dom.modalSubtaskList.innerHTML = '';
    modalSubtasks.forEach((sub, idx) => {
      const li = document.createElement('li');
      li.className = 'modal-subtask-item';
      const txt = document.createElement('span');
      txt.textContent = sub.text;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'modal-subtask-remove';
      rm.setAttribute('aria-label', `Retirer « ${sub.text} »`);
      rm.textContent = '✕';
      rm.addEventListener('click', () => {
        modalSubtasks.splice(idx, 1);
        renderModalSubtasks();
      });
      li.append(txt, rm);
      dom.modalSubtaskList.appendChild(li);
    });
  }

  function addModalSubtaskFromInput() {
    const val = (dom.subtaskNewInput?.value || '').trim().slice(0, 100);
    if (!val) return;
    if (modalSubtasks.length >= 15) {
      showToast('Maximum 15 étapes par tâche.');
      return;
    }
    modalSubtasks.push({ id: generateId(), text: val, done: false });
    dom.subtaskNewInput.value = '';
    renderModalSubtasks();
    dom.subtaskNewInput.focus();
  }

  function updatePrayerAnchorPreview() {
    if (!dom.taskPrayerPreview) return;
    const anchor = {
      prayerKey: dom.taskAnchorPrayer.value || 'fajr',
      relation: dom.taskAnchorRelation.value === 'before' ? 'before' : 'after',
      offsetMinutes: Number(dom.taskAnchorOffset.value) || 0
    };
    const calculated = computePrayerAnchorTime(anchor);
    const desc = formatPrayerAnchorLabel(anchor, false);
    dom.taskPrayerPreview.textContent = calculated
      ? `Aujourd'hui : ${calculated} (${desc} · s'ajuste auto toute l'année)`
      : 'Calcul en cours...';
  }

  function setModalReminderMode(mode) {
    modalReminderMode = mode === 'prayer' ? 'prayer' : 'fixed';
    const isPrayer = modalReminderMode === 'prayer';
    if (dom.btnReminderFixed) {
      dom.btnReminderFixed.classList.toggle('active', !isPrayer);
      dom.btnReminderFixed.setAttribute('aria-pressed', String(!isPrayer));
    }
    if (dom.btnReminderPrayer) {
      dom.btnReminderPrayer.classList.toggle('active', isPrayer);
      dom.btnReminderPrayer.setAttribute('aria-pressed', String(isPrayer));
    }
    if (dom.taskFixedTimeBox) dom.taskFixedTimeBox.hidden = isPrayer;
    if (dom.taskPrayerAnchorBox) dom.taskPrayerAnchorBox.hidden = !isPrayer;
    if (isPrayer) {
      // Actualise les noms locaux dans le sélecteur de prière si activés
      if (dom.taskAnchorPrayer) {
        for (const opt of dom.taskAnchorPrayer.options) {
          opt.textContent = getPrayerDisplayName(opt.value) || opt.value;
        }
      }
      updatePrayerAnchorPreview();
    }
  }

  function openTaskModal(task = null) {
    dom.taskTitleError.hidden = true;

    if (task) {
      dom.taskModalTitle.textContent = 'Modifier la tâche';
      dom.btnSaveTask.textContent = 'Enregistrer';
      dom.taskIdInput.value = task.id;
      dom.taskTitleInput.value = task.title;
      dom.taskTimeInput.value = task.time || '';
      if (task.prayerAnchor) {
        dom.taskAnchorOffset.value = String(task.prayerAnchor.offsetMinutes ?? 15);
        dom.taskAnchorRelation.value = task.prayerAnchor.relation === 'before' ? 'before' : 'after';
        dom.taskAnchorPrayer.value = task.prayerAnchor.prayerKey || 'fajr';
        setModalReminderMode('prayer');
      } else {
        dom.taskAnchorOffset.value = '15';
        dom.taskAnchorRelation.value = 'after';
        dom.taskAnchorPrayer.value = 'fajr';
        setModalReminderMode('fixed');
      }
      setChoiceGroup('scheduledFor', task.scheduledFor === 'tomorrow' ? 'tomorrow' : 'today');
      setChoiceGroup('recurrence', task.recurrence);
      setChoiceGroup('priority', task.priority);
      setChoiceGroup('category', task.category);
      setModalDuration(task.durationMinutes || 0);
      dom.taskVoiceInterval.value = String([0, 10, 30, 60].includes(task.voiceInterval) ? task.voiceInterval : 30);
      if (dom.taskPomodoroMode) {
        dom.taskPomodoroMode.value = ['off', '25-5', '50-10'].includes(task.pomodoroMode) ? task.pomodoroMode : 'off';
      }
      dom.taskNoteInput.value = task.note || '';
      modalSubtasks = (task.subtasks || []).map((s) => ({ ...s }));
    } else {
      dom.taskModalTitle.textContent = currentDayScope === 'tomorrow' ? 'Nouvelle tâche (Demain)' : 'Nouvelle tâche';
      dom.btnSaveTask.textContent = 'Ajouter la tâche';
      dom.taskIdInput.value = '';
      dom.taskTitleInput.value = '';
      dom.taskTimeInput.value = '';
      dom.taskAnchorOffset.value = '15';
      dom.taskAnchorRelation.value = 'after';
      dom.taskAnchorPrayer.value = 'fajr';
      setModalReminderMode('fixed');
      setChoiceGroup('scheduledFor', currentDayScope);
      setChoiceGroup('recurrence', 'once');
      setChoiceGroup('priority', 'medium');
      setChoiceGroup('category', currentCategoryFilter !== 'all' ? currentCategoryFilter : 'perso');
      setModalDuration(0);
      dom.taskVoiceInterval.value = '30';
      if (dom.taskPomodoroMode) dom.taskPomodoroMode.value = 'off';
      dom.taskNoteInput.value = '';
      modalSubtasks = [];
    }

    dom.subtaskNewInput.value = '';
    renderModalSubtasks();
    dom.btnClearTime.hidden = !dom.taskTimeInput.value;
    dom.taskModal.hidden = false;
    setTimeout(() => dom.taskTitleInput.focus(), 60);
  }

  function closeTaskModal() {
    dom.taskModal.hidden = true;
  }

  function openConfirmDialog({ title, message, buttons }) {
    dom.confirmTitle.textContent = title;
    dom.confirmMessage.textContent = message;
    dom.confirmActions.innerHTML = '';

    buttons.forEach((btnConfig) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = btnConfig.className || 'btn-secondary';
      btn.textContent = btnConfig.label;
      btn.addEventListener('click', () => {
        dom.confirmModal.hidden = true;
        if (typeof btnConfig.onClick === 'function') {
          btnConfig.onClick();
        }
      });
      dom.confirmActions.appendChild(btn);
    });

    dom.confirmModal.hidden = false;
  }

  function showToast(message, actionLabel = '', actionHandler = null) {
    clearTimeout(toastTimer);
    dom.toastMessage.textContent = message;

    if (actionLabel && typeof actionHandler === 'function') {
      dom.toastAction.textContent = actionLabel;
      dom.toastAction.hidden = false;
      dom.toastAction.onclick = () => {
        clearTimeout(toastTimer);
        dom.toast.hidden = true;
        actionHandler();
      };
    } else {
      dom.toastAction.hidden = true;
      dom.toastAction.onclick = null;
    }

    dom.toast.hidden = false;
    toastTimer = setTimeout(() => {
      dom.toast.hidden = true;
      undoPayload = null;
    }, actionLabel ? 5000 : 3200);
  }

  /* ==========================================================================
     13. SERVICE WORKER & ÉTAT HORS LIGNE
     ========================================================================== */

  function updateConnectivityUI() {
    const isOnline = navigator.onLine;
    const swReady = Boolean(swRegistration && (swRegistration.active || navigator.serviceWorker?.controller));

    if (dom.networkStatusText) {
      dom.networkStatusText.textContent = isOnline ? 'En ligne' : 'Hors ligne (autonome)';
    }

    // Pour l'utilisateur final : la pilule "Hors ligne" ne s'affiche QUE sans connexion internet
    if (dom.offlinePill) {
      dom.offlinePill.hidden = isOnline;
      dom.offlinePill.classList.toggle('is-offline', !isOnline);
    }
    if (dom.offlinePillText) {
      dom.offlinePillText.textContent = 'Hors ligne';
    }

    if (dom.swStatusText) {
      if (isNativeCapacitor()) {
        dom.swStatusText.textContent = 'Application Android native (100 % embarquée)';
      } else if (swReady) {
        dom.swStatusText.textContent = 'Actif (16 cœur + 96 audio · v73)';
      } else if ('serviceWorker' in navigator && window.isSecureContext) {
        dom.swStatusText.textContent = 'Mise en cache...';
      } else {
        dom.swStatusText.textContent = 'Requiert HTTPS';
      }
    }
  }

  const APP_BUILD_VERSION = 76;

  /* ---------- Cercles Khatma partagés entre amis (Supabase Edge Function khatma-api) ---------- */
  const khatmaState = {
    groups: [],
    loaded: false,
    loading: false,
    syncTimer: null
  };

  function getKhatmaDisplayName() {
    const raw = cloudSession?.user?.user_metadata?.full_name
      || cloudSession?.user?.user_metadata?.name
      || (cloudSession?.user?.email ? cloudSession.user.email.split('@')[0] : '')
      || 'Ami Mizan';
    return String(raw).trim().slice(0, 40) || 'Ami Mizan';
  }

  async function callKhatmaApi(action, payload = {}) {
    const valid = await getValidCloudSession();
    if (!valid?.access_token) {
      throw new Error('Connectez-vous à votre compte Mizan pour utiliser les Cercles Khatma.');
    }
    const resp = await fetch(CLOUD_KHATMA_API_URL, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${valid.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ action, payload })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error || 'Impossible de contacter les Cercles Khatma.');
    }
    return data;
  }

  function renderKhatmaCirclesUI() {
    if (!dom.khatmaCirclesCard) return;
    const isSignedIn = Boolean(cloudSession?.user?.id);
    if (dom.khatmaGuestBox) dom.khatmaGuestBox.hidden = isSignedIn;
    if (dom.khatmaAuthContent) dom.khatmaAuthContent.hidden = !isSignedIn;
    if (!isSignedIn || !dom.khatmaCirclesList) return;

    dom.khatmaCirclesList.innerHTML = '';
    if (khatmaState.loading && !khatmaState.loaded) {
      const p = document.createElement('p');
      p.className = 'khatma-empty';
      p.textContent = 'Chargement de vos cercles Khatma...';
      dom.khatmaCirclesList.appendChild(p);
      return;
    }

    if (!khatmaState.groups.length) {
      const p = document.createElement('p');
      p.className = 'khatma-empty';
      p.textContent = 'Aucun cercle pour l\'instant. Créez un cercle ou rejoignez un ami avec son code à 6 caractères !';
      dom.khatmaCirclesList.appendChild(p);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const g of khatmaState.groups) {
      const box = document.createElement('div');
      box.className = 'khatma-group-box';

      const head = document.createElement('div');
      head.className = 'khatma-group-head';
      const headInfo = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'khatma-group-title';
      title.textContent = g.name;
      const meta = document.createElement('div');
      meta.className = 'khatma-group-meta';
      meta.textContent = `${g.memberCount} membre${g.memberCount > 1 ? 's' : ''} · Moyenne ${g.avgPct} %`;
      headInfo.append(title, meta);

      const codePill = document.createElement('span');
      codePill.className = 'khatma-code-pill';
      codePill.textContent = g.code;
      head.append(headInfo, codePill);

      const membersList = document.createElement('div');
      membersList.className = 'khatma-members-list';
      for (const m of (g.members || [])) {
        const pct = Math.min(100, Math.round((m.currentPage / 604) * 100));
        const row = document.createElement('div');
        row.className = `khatma-member-row${m.isMe ? ' is-me' : ''}`;

        const top = document.createElement('div');
        top.className = 'khatma-member-top';
        const nm = document.createElement('span');
        nm.className = 'khatma-member-name';
        nm.textContent = m.isMe ? `${m.displayName} (Vous)` : m.displayName;
        const st = document.createElement('span');
        st.className = 'khatma-member-stat';
        st.textContent = `p. ${m.currentPage}/604 · ${pct} %${m.pagesToday > 0 ? ` (+${m.pagesToday} auj.)` : ''}`;
        top.append(nm, st);

        const track = document.createElement('div');
        track.className = 'khatma-member-track';
        const fill = document.createElement('div');
        fill.className = 'khatma-member-fill';
        fill.style.width = `${Math.max(2, pct)}%`;
        track.appendChild(fill);

        row.append(top, track);
        membersList.appendChild(row);
      }

      const actions = document.createElement('div');
      actions.className = 'khatma-group-actions';

      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'btn-small btn-secondary';
      shareBtn.textContent = '📤 Inviter un ami';
      shareBtn.addEventListener('click', async () => {
        const inviteText = `Rejoins notre cercle Khatma « ${g.name} » sur Mizan !\nCode d'invitation : ${g.code}\nTélécharger Mizan : https://mizan-serenite.vercel.app/download.html`;
        try {
          if (navigator.share) {
            await navigator.share({ title: `Cercle Khatma · ${g.name}`, text: inviteText });
            return;
          }
        } catch (_) {}
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(inviteText);
            showToast(`Invitation copiée (code ${g.code}) !`);
            return;
          }
        } catch (_) {}
        showToast(`Code du cercle : ${g.code}`);
      });

      const leaveBtn = document.createElement('button');
      leaveBtn.type = 'button';
      leaveBtn.className = 'btn-small btn-ghost';
      leaveBtn.textContent = 'Quitter';
      leaveBtn.addEventListener('click', () => {
        openConfirmDialog({
          title: `Quitter « ${g.name} » ?`,
          message: 'Votre lecture personnelle du Coran restera intacte sur votre compte.',
          buttons: [
            { label: 'Annuler', className: 'btn-secondary' },
            {
              label: 'Quitter le cercle',
              className: 'btn-danger',
              onClick: async () => {
                try {
                  const res = await callKhatmaApi('leave', { groupId: g.id });
                  khatmaState.groups = Array.isArray(res.groups) ? res.groups : [];
                  renderKhatmaCirclesUI();
                  showToast('Vous avez quitté ce cercle Khatma.');
                } catch (err) {
                  showToast(err.message || 'Impossible de quitter ce cercle.');
                }
              }
            }
          ]
        });
      });

      actions.append(shareBtn, leaveBtn);
      box.append(head, membersList, actions);
      frag.appendChild(box);
    }

    dom.khatmaCirclesList.appendChild(frag);
  }

  async function loadKhatmaCircles(force = false) {
    renderKhatmaCirclesUI();
    if (!cloudSession?.user?.id || !navigator.onLine) return;
    if (khatmaState.loading || (khatmaState.loaded && !force)) return;
    khatmaState.loading = true;
    renderKhatmaCirclesUI();
    try {
      const res = await callKhatmaApi('list_mine');
      khatmaState.groups = Array.isArray(res.groups) ? res.groups : [];
      khatmaState.loaded = true;
    } catch (_) {
      // Silencieux si hors ligne temporaire
    } finally {
      khatmaState.loading = false;
      renderKhatmaCirclesUI();
    }
  }

  function syncKhatmaProgressDebounced() {
    if (!cloudSession?.user?.id || !navigator.onLine || !khatmaState.groups.length) return;
    if (khatmaState.syncTimer) clearTimeout(khatmaState.syncTimer);
    khatmaState.syncTimer = setTimeout(async () => {
      khatmaState.syncTimer = null;
      try {
        const res = await callKhatmaApi('sync_progress', {
          displayName: getKhatmaDisplayName(),
          currentPage: state.quran?.page || 1,
          pagesToday: state.quran?.pagesToday || 0
        });
        if (Array.isArray(res.groups)) {
          khatmaState.groups = res.groups;
          renderKhatmaCirclesUI();
        }
      } catch (_) {}
    }, 900);
  }
  const REMOTE_ADMIN_DISMISSED_KEY = 'mizan_dismissed_ann_v1';
  let lastRemoteAdminFeedAt = 0;

  function getDismissedAnnouncementIds() {
    try {
      const parsed = safeJsonParse(localStorage.getItem(REMOTE_ADMIN_DISMISSED_KEY) || '[]');
      return new Set(Array.isArray(parsed) ? parsed.slice(-30) : []);
    } catch (_) {
      return new Set();
    }
  }

  function dismissRemoteAnnouncementId(id) {
    if (!id) return;
    try {
      const set = getDismissedAnnouncementIds();
      set.add(String(id));
      localStorage.setItem(REMOTE_ADMIN_DISMISSED_KEY, JSON.stringify(Array.from(set).slice(-30)));
    } catch (_) {}
  }

  async function fetchAndRenderRemoteAdminFeed(force = false) {
    if (!navigator.onLine) return;
    const now = Date.now();
    if (!force && (now - lastRemoteAdminFeedAt) < 300000) return;
    lastRemoteAdminFeedAt = now;

    try {
      const headers = { apikey: SUPABASE_PUBLISHABLE_KEY };
      const [annResp, cfgResp] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/mizan_announcements?select=id,title,message,kind,cta_label,cta_url,pinned,expires_at&order=pinned.desc,created_at.desc&limit=5`, { headers }).catch(() => null),
        fetch(`${SUPABASE_URL}/rest/v1/mizan_app_config?id=eq.1&select=maintenance_mode,maintenance_message,daily_wisdom_text,daily_wisdom_source,min_recommended_version`, { headers }).catch(() => null)
      ]);

      const cfgArr = (cfgResp && cfgResp.ok) ? await cfgResp.json().catch(() => []) : [];
      const cfg = Array.isArray(cfgArr) && cfgArr[0] ? cfgArr[0] : null;
      const announcements = (annResp && annResp.ok) ? await annResp.json().catch(() => []) : [];

      // 1. Sagesse / rappel du jour piloté à distance (masqué si vide)
      if (dom.mizanRemoteWisdom && dom.remoteWisdomText) {
        const wText = typeof cfg?.daily_wisdom_text === 'string' ? cfg.daily_wisdom_text.trim() : '';
        const wSource = typeof cfg?.daily_wisdom_source === 'string' ? cfg.daily_wisdom_source.trim() : '';
        if (wText) {
          dom.remoteWisdomText.textContent = `« ${wText} »`;
          if (dom.remoteWisdomSource) {
            dom.remoteWisdomSource.textContent = wSource ? `— ${wSource}` : '';
            dom.remoteWisdomSource.hidden = !wSource;
          }
          dom.mizanRemoteWisdom.hidden = false;
        } else {
          dom.mizanRemoteWisdom.hidden = true;
        }
      }

      // 2. Bannière maintenance ou annonce active en direct
      if (dom.mizanRemoteBanner) {
        const kindLabels = {
          spiritual: '✨ Message Mizan',
          info: 'ℹ Information',
          update: '🚀 Nouveauté Mizan',
          alert: '⚠ Avis important'
        };

        if (cfg?.maintenance_mode && typeof cfg.maintenance_message === 'string' && cfg.maintenance_message.trim()) {
          dom.mizanRemoteBanner.className = 'remote-announce-banner kind-alert';
          dom.mizanRemoteBanner.dataset.announcementId = '';
          if (dom.remoteAnnounceBadge) dom.remoteAnnounceBadge.textContent = '⚠ Avis technique';
          if (dom.remoteAnnounceTitle) dom.remoteAnnounceTitle.textContent = 'Information de service';
          if (dom.remoteAnnounceMsg) dom.remoteAnnounceMsg.textContent = cfg.maintenance_message.trim();
          if (dom.remoteAnnounceCta) dom.remoteAnnounceCta.hidden = true;
          dom.mizanRemoteBanner.hidden = false;
        } else {
          const dismissed = getDismissedAnnouncementIds();
          const candidate = Array.isArray(announcements)
            ? announcements.find((a) => a && a.id && !dismissed.has(String(a.id)))
            : null;
          if (candidate) {
            const safeKind = ['spiritual', 'info', 'update', 'alert'].includes(candidate.kind) ? candidate.kind : 'spiritual';
            dom.mizanRemoteBanner.className = `remote-announce-banner kind-${safeKind}`;
            dom.mizanRemoteBanner.dataset.announcementId = String(candidate.id);
            if (dom.remoteAnnounceBadge) dom.remoteAnnounceBadge.textContent = kindLabels[safeKind] || '✨ Annonce';
            if (dom.remoteAnnounceTitle) dom.remoteAnnounceTitle.textContent = String(candidate.title || '');
            if (dom.remoteAnnounceMsg) dom.remoteAnnounceMsg.textContent = String(candidate.message || '');
            const safeUrl = typeof candidate.cta_url === 'string' && /^https:\/\/.+/.test(candidate.cta_url.trim())
              ? candidate.cta_url.trim()
              : '';
            if (dom.remoteAnnounceCta) {
              if (safeUrl && candidate.cta_label) {
                dom.remoteAnnounceCta.href = safeUrl;
                dom.remoteAnnounceCta.textContent = `${String(candidate.cta_label).trim()} →`;
                dom.remoteAnnounceCta.hidden = false;
              } else {
                dom.remoteAnnounceCta.hidden = true;
              }
            }
            dom.mizanRemoteBanner.hidden = false;
          } else {
            dom.mizanRemoteBanner.hidden = true;
          }
        }
      }

      // 3. Version minimale conseillée
      const minVer = Number(cfg?.min_recommended_version) || 1;
      if (minVer > APP_BUILD_VERSION) {
        checkNativeApkUpdate(true);
        checkPwaServiceWorkerUpdate(true);
      }
    } catch (_) {}
  }
  const REMOTE_VERSION_URL = 'https://mizan-dl.zaram-abonnements.workers.dev/version.json';
  const REMOTE_VERSION_FALLBACK_URL = 'https://mizan-serenite.vercel.app/version.json';
  const SAFE_DOWNLOAD_FALLBACK_URL = 'https://mizan-serenite.vercel.app/download.html';
  let pendingNativeApkUrl = '';
  let pendingNativeApkFallbackUrl = '';
  let nativeApkUpdateInFlight = false;
  let pendingNativeInstallAwaitingPerm = false;
  let lastUpdateCheckAt = 0;

  /** Liste blanche stricte des URLs de mise à jour APK (anti-Open Redirect / anti-détournement). */
  function isTrustedMizanUpdateUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || rawUrl.length > 300) return false;
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== 'https:') return false;
      if (u.hostname === 'mizan-dl.zaram-abonnements.workers.dev' && u.pathname === '/Mizan.apk') return true;
      if (u.hostname === 'github.com' && u.pathname.startsWith('/mouhametsow-hue/Mizan/releases/')) return true;
      if (u.hostname === 'mizan-serenite.vercel.app') return true;
      if (u.hostname === 'mouhametsow-hue.github.io' && u.pathname.startsWith('/Mizan/')) return true;
      return false;
    } catch (_) {
      return false;
    }
  }

  function checkPwaServiceWorkerUpdate(force = false) {
    if (isNativeCapacitor() || !swRegistration || !navigator.onLine) return;
    const now = Date.now();
    if (!force && (now - lastUpdateCheckAt) < 60000) return;
    lastUpdateCheckAt = now;
    try {
      swRegistration.update().catch(() => {});
    } catch (_) {}
  }

  /** Vérifie discrètement si une nouvelle version de Mizan.apk est disponible sur GitHub. */
  async function checkNativeApkUpdate(force = false) {
    if (!isNativeCapacitor() || !navigator.onLine) return;
    const now = Date.now();
    if (!force && (now - lastUpdateCheckAt) < 600000) return;
    lastUpdateCheckAt = now;
    try {
      let res = await fetch(`${REMOTE_VERSION_URL}?t=${now}`, { cache: 'no-store' }).catch(() => null);
      if (!res || !res.ok) {
        res = await fetch(`${REMOTE_VERSION_FALLBACK_URL}?t=${now}`, { cache: 'no-store' }).catch(() => null);
      }
      if (!res || !res.ok) return;
      const data = safeJsonParse(await res.text());
      const remoteCode = Number(data?.versionCode) || 0;
      if (remoteCode > APP_BUILD_VERSION) {
        const primaryUrl = isTrustedMizanUpdateUrl(data?.mirrorApkUrl)
          ? data.mirrorApkUrl
          : (isTrustedMizanUpdateUrl(data?.apkUrl) ? data.apkUrl : SAFE_DOWNLOAD_FALLBACK_URL);
        const backupUrl = isTrustedMizanUpdateUrl(data?.apkUrl) && data.apkUrl !== primaryUrl
          ? data.apkUrl
          : '';
        pendingNativeApkUrl = primaryUrl;
        pendingNativeApkFallbackUrl = backupUrl;
        if (dom.updateBannerTitle) {
          dom.updateBannerTitle.textContent = `Mise à jour Mizan prête (v${data.versionName || remoteCode})`;
        }
        if (dom.updateBannerDesc) {
          dom.updateBannerDesc.textContent = typeof data.notes === 'string' && data.notes.trim()
            ? data.notes.trim()
            : 'Téléchargez la nouvelle version Android en un clic.';
        }
        if (dom.btnReloadUpdate && !nativeApkUpdateInFlight) {
          dom.btnReloadUpdate.textContent = pendingNativeInstallAwaitingPerm ? 'Installer maintenant' : '⬇ Mettre à jour';
        }
        if (dom.updateBanner) {
          dom.updateBanner.hidden = false;
        }
      }
    } catch (_) {
      // Hors ligne ou réseau indisponible : ignoré silencieusement
    }
  }

  /** Télécharge la nouvelle version directement dans Mizan et lance l'écran Android « Mettre à jour ». */
  async function startNativeInAppUpdate() {
    if (!pendingNativeApkUrl) return;
    const updater = getNativeAppUpdater();
    if (!updater || typeof updater.downloadAndInstall !== 'function') {
      window.open(pendingNativeApkUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (nativeApkUpdateInFlight) return;

    if (pendingNativeInstallAwaitingPerm && typeof updater.resumePendingInstall === 'function') {
      try {
        const res = await updater.resumePendingInstall();
        if (res?.status === 'installing') {
          pendingNativeInstallAwaitingPerm = false;
          if (dom.btnReloadUpdate) dom.btnReloadUpdate.textContent = '⬇ Mettre à jour';
          return;
        }
      } catch (_) {}
    }

    nativeApkUpdateInFlight = true;
    if (dom.btnReloadUpdate) {
      dom.btnReloadUpdate.disabled = true;
      dom.btnReloadUpdate.textContent = 'Téléchargement… 0 %';
    }

    try {
      let res = null;
      try {
        res = await updater.downloadAndInstall({ url: pendingNativeApkUrl });
      } catch (primaryErr) {
        if (pendingNativeApkFallbackUrl && pendingNativeApkFallbackUrl !== pendingNativeApkUrl) {
          res = await updater.downloadAndInstall({ url: pendingNativeApkFallbackUrl });
        } else {
          throw primaryErr;
        }
      }
      if (res?.status === 'permission_required') {
        pendingNativeInstallAwaitingPerm = true;
        if (dom.btnReloadUpdate) {
          dom.btnReloadUpdate.disabled = false;
          dom.btnReloadUpdate.textContent = 'Installer maintenant';
        }
        showToast('Activez « Autoriser depuis cette source » pour Mizan puis revenez : la mise à jour s\'ouvrira aussitôt !');
      } else {
        pendingNativeInstallAwaitingPerm = false;
        if (dom.btnReloadUpdate) {
          dom.btnReloadUpdate.disabled = false;
          dom.btnReloadUpdate.textContent = '⬇ Mettre à jour';
        }
      }
    } catch (err) {
      console.warn('Mise à jour intégrée échouée :', err);
      if (dom.btnReloadUpdate) {
        dom.btnReloadUpdate.disabled = false;
        dom.btnReloadUpdate.textContent = '⬇ Mettre à jour';
      }
      showToast('Téléchargement interrompu. Vérifiez votre connexion puis réessayez.');
    } finally {
      nativeApkUpdateInFlight = false;
    }
  }

  function registerServiceWorker() {
    if (isNativeCapacitor()) {
      updateConnectivityUI();
      setTimeout(() => checkNativeApkUpdate(true), 2200);
      return;
    }
    if (!('serviceWorker' in navigator)) {
      updateConnectivityUI();
      return;
    }

    window.addEventListener('load', async () => {
      try {
        const hadController = Boolean(navigator.serviceWorker.controller);
        swRegistration = await navigator.serviceWorker.register('./sw.js', {
          scope: './',
          updateViaCache: 'none'
        });

        if (swRegistration.waiting && hadController && dom.updateBanner) {
          dom.updateBanner.hidden = false;
        }

        // Détecte une nouvelle version du Service Worker pour proposer un rechargement en 1 clic
        swRegistration.addEventListener('updatefound', () => {
          const installing = swRegistration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && hadController && dom.updateBanner) {
              dom.updateBanner.hidden = false;
            }
          });
        });

        const readyReg = await navigator.serviceWorker.ready;
        updateConnectivityUI();
        checkPwaServiceWorkerUpdate(true);

        // Pré-cache en douceur les 31 audios locaux 1,5s après le chargement (sans bloquer l'interface)
        setTimeout(() => {
          const worker = navigator.serviceWorker.controller || readyReg.active;
          if (worker) worker.postMessage({ type: 'WARM_AUDIO_CACHE' });
        }, 1500);
      } catch (error) {
        console.warn('Service Worker non enregistré (normal hors HTTPS/localhost) :', error);
        updateConnectivityUI();
      }
    });

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (dom.updateBanner && swRegistration?.active) {
        dom.updateBanner.hidden = false;
      }
    });

    // Écoute les actions envoyées par le Service Worker (validation stricte de la source et des paramètres)
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (navigator.serviceWorker.controller && event.source && event.source !== navigator.serviceWorker.controller) {
        return;
      }
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'COMPLETE_TASK' && typeof event.data.taskId === 'string' && event.data.taskId.length <= 64) {
        toggleTaskCompletion(event.data.taskId, true);
      } else if (event.data.type === 'OPEN_VIEW' && ['today', 'prayers', 'quran', 'spiritual', 'settings'].includes(event.data.view)) {
        switchView(event.data.view);
      }
    });
  }

  /** Gère l'action éventuelle transmise via ?complete=<taskId> ou ?view=prayers depuis une notification. */
  function handleLaunchUrlAction() {
    const params = new URLSearchParams(window.location.search);
    const completeId = params.get('complete');
    const viewParam = params.get('view');
    const actionParam = params.get('action');
    let mutated = false;

    if (completeId) {
      toggleTaskCompletion(completeId, true);
      params.delete('complete');
      mutated = true;
    }
    if (['today', 'prayers', 'quran', 'spiritual', 'settings'].includes(viewParam)) {
      switchView(viewParam);
      params.delete('view');
      mutated = true;
    }
    if (actionParam === 'new-task') {
      switchView('today');
      setTimeout(() => {
        if (!state.settings.pinHash || dom.pinLockOverlay?.hidden) openTaskModal();
      }, 150);
      params.delete('action');
      mutated = true;
    }
    if (mutated) {
      const cleanUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
      window.history.replaceState({}, '', cleanUrl);
    }
  }

  /* ==========================================================================
     14. ÉCOUTEURS D'ÉVÉNEMENTS & INITIALISATION
     ========================================================================== */

  function bindEvents() {
    // Navigation inférieure & accès rapide Prières depuis Aujourd'hui
    dom.navItems.forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    dom.todayNextPrayer.addEventListener('click', () => switchView('prayers'));

    // Sélecteur Aujourd'hui | Demain & Bilan du soir
    dom.dayScopeBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchDayScope(btn.dataset.dayScope));
    });
    if (dom.btnOpenEveningReview) {
      dom.btnOpenEveningReview.addEventListener('click', openEveningReviewModal);
    }
    if (dom.btnCloseEveningReview) {
      dom.btnCloseEveningReview.addEventListener('click', closeEveningReviewModal);
    }
    if (dom.eveningReviewModal) {
      dom.eveningReviewModal.addEventListener('click', (e) => {
        if (e.target === dom.eveningReviewModal) closeEveningReviewModal();
      });
    }
    if (dom.btnCarryoverTomorrow) {
      dom.btnCarryoverTomorrow.addEventListener('click', carryOverTodayRemainingToTomorrow);
    }
    if (dom.btnSaveEveningReview) {
      dom.btnSaveEveningReview.addEventListener('click', saveEveningReview);
    }

    // Mode réorganisation manuelle (flèches ↑/↓)
    if (dom.btnToggleReorder) {
      dom.btnToggleReorder.addEventListener('click', () => {
        reorderMode = !reorderMode;
        dom.btnToggleReorder.classList.toggle('active', reorderMode);
        dom.btnToggleReorder.setAttribute('aria-pressed', String(reorderMode));
        renderTaskList(false);
        showToast(reorderMode ? 'Mode réorganisation actif : utilisez ↑ et ↓ sur les tâches sans heure.' : 'Mode réorganisation fermé.');
      });
    }

    // Marque-page Coran (Wird), Récitation 10 Grands Récitateurs & Guide vocal sourate par sourate
    if (dom.quranReciterChips && dom.quranReciterChips.length) {
      dom.quranReciterChips.forEach((chip) => {
        chip.addEventListener('click', () => {
          const rec = getQuranReciterById(chip.dataset.reciterId);
          const wasReciting = quranReciter.playing || quranReciter.loading;
          state.settings.quranReciterId = rec.id;
          saveState();
          triggerVibration(12);
          try { chip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (_) {}
          if (wasReciting) {
            playQuranRecitation(state.quran?.surah || 1, { reciterId: rec.id });
          } else {
            if (quranReciter.paused) stopQuranRecitation(true);
            syncQuranReciterUI();
            showToast(`Voix sélectionnée : ${rec.name}.`);
          }
        });
      });
    }
    if (dom.btnQuranPrevSurah) {
      dom.btnQuranPrevSurah.addEventListener('click', () => stepQuranSurah(-1));
    }
    if (dom.btnQuranNextSurah) {
      dom.btnQuranNextSurah.addEventListener('click', () => stepQuranSurah(1));
    }
    if (dom.btnQuranReciteToggle) {
      dom.btnQuranReciteToggle.addEventListener('click', () => toggleQuranRecitation());
    }
    if (dom.rangeQuranSeek) {
      dom.rangeQuranSeek.addEventListener('input', () => {
        const audio = quranReciter.audioEl;
        const curSurah = state.quran?.surah || 1;
        const curRecId = getActiveQuranReciter().id;
        if (!audio || quranReciter.surahNum !== curSurah || quranReciter.reciterId !== curRecId || !Number.isFinite(audio.duration) || audio.duration <= 0) {
          dom.rangeQuranSeek.value = '0';
          dom.rangeQuranSeek.style.setProperty('--seek-pct', '0%');
          return;
        }
        quranReciter.isSeeking = true;
        const val = Number(dom.rangeQuranSeek.value);
        dom.rangeQuranSeek.style.setProperty('--seek-pct', `${(val / 10).toFixed(2)}%`);
        const previewSec = (val / 1000) * audio.duration;
        if (dom.quranRecitCurrent) dom.quranRecitCurrent.textContent = formatAudioTime(previewSec);
      });
      const commitQuranSeek = () => {
        if (!quranReciter.isSeeking) return;
        quranReciter.isSeeking = false;
        const audio = quranReciter.audioEl;
        const curSurah = state.quran?.surah || 1;
        const curRecId = getActiveQuranReciter().id;
        if (audio && quranReciter.surahNum === curSurah && quranReciter.reciterId === curRecId && Number.isFinite(audio.duration) && audio.duration > 0) {
          try {
            audio.currentTime = Math.max(0, Math.min(audio.duration - 0.1, (Number(dom.rangeQuranSeek.value) / 1000) * audio.duration));
            updateQuranHighlightForTime(audio.currentTime * 1000, true);
          } catch (_) {}
        }
        updateQuranSeekUI();
      };
      dom.rangeQuranSeek.addEventListener('change', commitQuranSeek);
      dom.rangeQuranSeek.addEventListener('pointerup', commitQuranSeek);
      dom.rangeQuranSeek.addEventListener('touchend', commitQuranSeek);
    }
    if (dom.btnQuranSaveOffline) {
      dom.btnQuranSaveOffline.addEventListener('click', () => toggleSurahOfflineStorage());
    }
    if (dom.selectQuranRecitRate) {
      dom.selectQuranRecitRate.addEventListener('change', () => {
        const val = Number(dom.selectQuranRecitRate.value);
        if ([0.85, 1, 1.15].includes(val)) {
          state.settings.quranRecitRate = val;
          saveState();
          if (quranReciter.audioEl) {
            try { quranReciter.audioEl.playbackRate = val; } catch (_) {}
          }
          showToast(`Vitesse de récitation réglée sur ${val}×.`);
        }
      });
    }
    if (dom.toggleQuranAutoplayNext) {
      dom.toggleQuranAutoplayNext.addEventListener('change', () => {
        state.settings.quranAutoplayNext = dom.toggleQuranAutoplayNext.checked;
        saveState();
      });
    }
    if (dom.btnQuranFavSurah) {
      dom.btnQuranFavSurah.addEventListener('click', toggleQuranSurahFavorite);
    }
    if (dom.selectQuranSleep) {
      dom.selectQuranSleep.addEventListener('change', () => {
        setQuranSleepTimer(dom.selectQuranSleep.value);
      });
    }
    if (dom.btnQuranToggleVerses) {
      dom.btnQuranToggleVerses.addEventListener('click', () => toggleQuranVersesPanel(null, { fromUserToggle: true }));
    }
    if (dom.btnQuranVersesClose) {
      dom.btnQuranVersesClose.addEventListener('click', () => toggleQuranVersesPanel(false, { fromUserToggle: true }));
    }
    if (dom.quranVersesList) {
      dom.quranVersesList.addEventListener('click', (e) => {
        const wordEl = e.target.closest('.quran-word');
        if (wordEl && wordEl.dataset.vIdx !== undefined) {
          seekQuranToVerseOrWord(Number(wordEl.dataset.vIdx), Number(wordEl.dataset.wIdx));
          return;
        }
        const verseEl = e.target.closest('.quran-verse-item');
        if (verseEl && verseEl.dataset.vIdx !== undefined) {
          seekQuranToVerseOrWord(Number(verseEl.dataset.vIdx), -1);
        }
      });
    }
    const markQuranManualScroll = () => {
      if (quranVerses.open && currentView === 'quran') {
        quranSync.lastManualScrollAt = Date.now();
      }
    };
    window.addEventListener('wheel', markQuranManualScroll, { passive: true });
    window.addEventListener('touchmove', markQuranManualScroll, { passive: true });
    if (dom.btnQuranVersesLang) {
      dom.btnQuranVersesLang.addEventListener('click', () => {
        const order = ['all', 'ar-ph', 'ar'];
        const curIdx = order.indexOf(quranVerses.displayMode || 'all');
        quranVerses.displayMode = order[(curIdx + 1) % order.length];
        applyQuranVersesDisplayMode();
      });
    }
    if (dom.btnQuranFontMinus) {
      dom.btnQuranFontMinus.addEventListener('click', () => {
        quranVerses.fontSizeRem = Math.max(1.25, Number((quranVerses.fontSizeRem - 0.14).toFixed(2)));
        if (dom.quranVersesList) dom.quranVersesList.style.setProperty('--verse-ar-size', `${quranVerses.fontSizeRem}rem`);
      });
    }
    if (dom.btnQuranFontPlus) {
      dom.btnQuranFontPlus.addEventListener('click', () => {
        quranVerses.fontSizeRem = Math.min(2.35, Number((quranVerses.fontSizeRem + 0.14).toFixed(2)));
        if (dom.quranVersesList) dom.quranVersesList.style.setProperty('--verse-ar-size', `${quranVerses.fontSizeRem}rem`);
      });
    }
    if (dom.inputQuranSearch) {
      dom.inputQuranSearch.addEventListener('input', () => {
        renderQuranSearchResults(dom.inputQuranSearch.value);
      });
    }
    if (dom.btnClearQuranSearch) {
      dom.btnClearQuranSearch.addEventListener('click', () => {
        if (dom.inputQuranSearch) {
          dom.inputQuranSearch.value = '';
          dom.inputQuranSearch.focus();
        }
        renderQuranSearchResults('');
      });
    }
    if (dom.btnQuranPlus1) {
      dom.btnQuranPlus1.addEventListener('click', () => {
        const r = dom.btnQuranPlus1.getBoundingClientRect();
        advanceQuranPages(1, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      });
    }
    if (dom.btnQuranPlus2) {
      dom.btnQuranPlus2.addEventListener('click', () => {
        const r = dom.btnQuranPlus2.getBoundingClientRect();
        advanceQuranPages(2, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      });
    }
    if (dom.btnQuranPlus10) {
      dom.btnQuranPlus10.addEventListener('click', () => {
        const r = dom.btnQuranPlus10.getBoundingClientRect();
        advanceQuranPages(10, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      });
    }
    if (dom.selectQuranSurah) {
      dom.selectQuranSurah.addEventListener('change', () => {
        const wasReciting = quranReciter.playing || quranReciter.loading;
        const nextNum = Math.max(1, Math.min(114, Number(dom.selectQuranSurah.value) || 1));
        state.quran.surah = nextNum;
        state.quran.page = QURAN_SURAHS[nextNum - 1][4];
        saveState({ skipAlarms: true });
        renderQuranWird();
        if (wasReciting) {
          playQuranRecitation(nextNum);
        } else {
          if (quranReciter.paused) stopQuranRecitation(true);
          showToast(`Sourate ${nextNum} · ${QURAN_SURAHS[nextNum - 1][0]} (page ${state.quran.page}).`);
        }
      });
    }
    if (dom.inputQuranPage) {
      dom.inputQuranPage.addEventListener('change', () => {
        const p = Math.max(1, Math.min(604, Math.floor(Number(dom.inputQuranPage.value) || 1)));
        state.quran.page = p;
        state.quran.surah = findSurahForPage(p);
        saveState({ skipAlarms: true });
        renderQuranWird();
      });
    }
    if (dom.selectQuranGoal) {
      dom.selectQuranGoal.addEventListener('change', () => {
        const g = Number(dom.selectQuranGoal.value);
        if ([2, 4, 10, 20].includes(g)) {
          state.quran.dailyGoal = g;
          saveState({ skipAlarms: true });
          renderQuranWird();
          showToast(`Objectif quotidien : ${g} pages / jour.`);
        }
      });
    }
    dom.adhkarPeriodBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPeriod = btn.dataset.adhkarPeriod === 'evening' ? 'evening' : 'morning';
        if (nextPeriod === currentAdhkarPeriod) return;
        if (duaSpeech.active && duaSpeech.mode === 'adhkar') {
          stopDuaSpeech(true);
        }
        currentAdhkarPeriod = nextPeriod;
        renderAdhkar();
      });
    });
    if (dom.btnAdhkarPlayAll) {
      dom.btnAdhkarPlayAll.addEventListener('click', speakAllAdhkar);
    }
    if (dom.btnAdhkarReset) {
      dom.btnAdhkarReset.addEventListener('click', resetAdhkarPeriod);
    }

    // Code PIN de confidentialité & Aide iOS
    if (dom.togglePinLock) {
      dom.togglePinLock.addEventListener('change', () => {
        if (dom.togglePinLock.checked) {
          dom.togglePinLock.checked = false;
          openPinOverlay('setup');
        } else {
          dom.togglePinLock.checked = true;
          openPinOverlay('disable');
        }
      });
    }
    if (dom.btnChangePin) {
      dom.btnChangePin.addEventListener('click', () => {
        if (state.settings.pinHash) openPinOverlay('verify-change');
        else openPinOverlay('setup');
      });
    }
    if (dom.btnLockNow) {
      dom.btnLockNow.addEventListener('click', () => {
        if (state.settings.pinHash) openPinOverlay('unlock');
      });
    }
    if (dom.selectPinAutolock) {
      dom.selectPinAutolock.addEventListener('change', () => {
        const val = dom.selectPinAutolock.value;
        if (['immediate', '120', 'startup'].includes(val)) {
          state.settings.pinAutoLock = val;
          saveState();
          showToast('Délai de reverrouillage enregistré.');
        }
      });
    }
    if (dom.togglePrivateNotifs) {
      dom.togglePrivateNotifs.addEventListener('change', () => {
        state.settings.privateNotifications = dom.togglePrivateNotifs.checked;
        saveState();
        showToast(
          state.settings.privateNotifications
            ? 'Notifications discrètes activées : vos tâches restent masquées sur l\'écran verrouillé.'
            : 'Notifications détaillées rétablies.'
        );
      });
    }
    dom.pinKeys.forEach((btn) => {
      btn.addEventListener('click', () => handlePinKey(btn.dataset.pinKey));
    });
    if (dom.btnPinCancel) {
      dom.btnPinCancel.addEventListener('click', closePinOverlay);
    }
    if (dom.btnPinForgot) {
      dom.btnPinForgot.addEventListener('click', promptForgotPinReset);
    }
    if (dom.cryptoForm) {
      dom.cryptoForm.addEventListener('submit', handleCryptoFormSubmit);
    }
    if (dom.btnCancelCrypto) {
      dom.btnCancelCrypto.addEventListener('click', closeCryptoModal);
    }
    if (dom.cryptoModal) {
      dom.cryptoModal.addEventListener('click', (e) => {
        if (e.target === dom.cryptoModal) closeCryptoModal();
      });
    }
    if (dom.btnToggleCryptoEye) {
      dom.btnToggleCryptoEye.addEventListener('click', () => {
        const show = dom.cryptoPasswordInput && dom.cryptoPasswordInput.type === 'password';
        if (dom.cryptoPasswordInput) dom.cryptoPasswordInput.type = show ? 'text' : 'password';
        if (dom.cryptoConfirmInput) dom.cryptoConfirmInput.type = show ? 'text' : 'password';
      });
    }
    if (dom.btnDismissIosInstall) {
      dom.btnDismissIosInstall.addEventListener('click', () => {
        state.settings.iosInstallDismissed = true;
        saveState({ skipAlarms: true });
        if (dom.iosInstallBanner) dom.iosInstallBanner.hidden = true;
      });
    }

    // Sous-onglets Prières (Horaires | Qibla), Coran (Récitation | Wird), Dhikr (Duas | Tasbih | Adhkar), Réglages (Stats | Paramètres)
    dom.prayerSubtabBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchPrayerSubtab(btn.dataset.prayerSubtab));
    });
    dom.quranSubtabBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchQuranSubtab(btn.dataset.quranSubtab));
    });
    dom.spiritualSubtabBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchSpiritualSubtab(btn.dataset.spiritualSubtab));
    });
    dom.settingsSubtabBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchSettingsSubtab(btn.dataset.settingsSubtab));
    });

    // Pont rapide Wird -> Récitation + Mini-lecteur Coran flottant
    if (dom.btnQuranJumpRecite) {
      dom.btnQuranJumpRecite.addEventListener('click', () => {
        switchQuranSubtab('recite');
        playQuranRecitation(state.quran?.surah || 1);
      });
    }
    if (dom.btnFloatingQuranOpen) {
      dom.btnFloatingQuranOpen.addEventListener('click', () => {
        switchView('quran');
        switchQuranSubtab('recite');
      });
    }
    if (dom.btnFloatingQuranToggle) {
      dom.btnFloatingQuranToggle.addEventListener('click', () => {
        if (quranReciter.playing) {
          pauseQuranRecitation();
        } else {
          const targetSurah = quranReciter.surahNum || state.quran?.surah || 1;
          const targetRec = quranReciter.reciterId || getActiveQuranReciter().id;
          playQuranRecitation(targetSurah, { resumeIfSame: true, reciterId: targetRec });
        }
      });
    }
    if (dom.btnFloatingQuranNext) {
      dom.btnFloatingQuranNext.addEventListener('click', () => {
        const cur = quranReciter.surahNum || state.quran?.surah || 1;
        const next = cur >= 114 ? 1 : cur + 1;
        const targetRec = quranReciter.reciterId || getActiveQuranReciter().id;
        state.quran.surah = next;
        state.quran.page = QURAN_SURAHS[next - 1][4];
        saveState();
        renderQuranWird();
        playQuranRecitation(next, { reciterId: targetRec });
      });
    }
    if (dom.btnFloatingQuranClose) {
      dom.btnFloatingQuranClose.addEventListener('click', () => stopQuranRecitation());
    }

    // Tiroir Réglages Prières & Adhan
    if (dom.btnOpenPrayerSettings) {
      dom.btnOpenPrayerSettings.addEventListener('click', openPrayerSettingsModal);
    }
    if (dom.btnClosePrayerSettings) {
      dom.btnClosePrayerSettings.addEventListener('click', closePrayerSettingsModal);
    }
    if (dom.btnDonePrayerSettings) {
      dom.btnDonePrayerSettings.addEventListener('click', closePrayerSettingsModal);
    }
    if (dom.prayerSettingsModal) {
      dom.prayerSettingsModal.addEventListener('click', (e) => {
        if (e.target === dom.prayerSettingsModal) closePrayerSettingsModal();
      });
    }

    // Contrôles de l'espace Prières (recalcul automatique immédiat)
    dom.togglePrayerReminders.addEventListener('change', () => {
      state.prayers.remindersEnabled = dom.togglePrayerReminders.checked;
      saveState();
      renderPrayerSummaryAndView();
      updateNotificationUI();
      showToast(
        state.prayers.remindersEnabled
          ? 'Rappels automatiques de prière activés.'
          : 'Rappels de prière mis en pause.'
      );
    });

    dom.selectPrayerLead.addEventListener('change', () => {
      state.prayers.leadMinutes = Number(dom.selectPrayerLead.value) || 0;
      state.prayers.remindedKeys = {};
      saveState();
      renderPrayerSummaryAndView();
      showToast(
        state.prayers.leadMinutes > 0
          ? `Rappel programmé ${state.prayers.leadMinutes} min avant chaque prière.`
          : 'Rappel programmé à l\'heure exacte de chaque prière.'
      );
    });

    dom.btnTestPrayerReminder.addEventListener('click', testPrayerReminder);
    dom.btnStopAdhan.addEventListener('click', () => {
      stopAdhan();
      showToast('Adhan arrêté.');
    });

    // Écran guidé 1er pas Android : autorisations Réveil Adhan (notifications, batterie, démarrage auto)
    if (dom.adhanStepNotif) {
      dom.adhanStepNotif.addEventListener('click', () => runAndroidAdhanSetupStep('notif'));
    }
    if (dom.adhanStepBattery) {
      dom.adhanStepBattery.addEventListener('click', () => runAndroidAdhanSetupStep('battery'));
    }
    if (dom.adhanStepAutostart) {
      dom.adhanStepAutostart.addEventListener('click', () => runAndroidAdhanSetupStep('autostart'));
    }
    if (dom.btnAdhanSetupPrimary) {
      dom.btnAdhanSetupPrimary.addEventListener('click', () => {
        if (nativeNotifState.permission !== 'granted') {
          runAndroidAdhanSetupStep('notif');
        } else if (!nativeNotifState.batteryIgnored) {
          runAndroidAdhanSetupStep('battery');
        } else if (!nativeNotifState.autostartVisited) {
          runAndroidAdhanSetupStep('autostart');
        } else {
          runAndroidAdhanSetupStep('ready');
        }
      });
    }
    if (dom.btnAdhanSetupSkip && dom.androidAdhanOnboardingModal) {
      dom.btnAdhanSetupSkip.addEventListener('click', () => {
        nativeNotifState.setupModalDismissedThisSession = true;
        dom.androidAdhanOnboardingModal.hidden = true;
        showToast('Vous pourrez activer le Réveil Adhan complet au prochain lancement.');
      });
    }

    dom.rangeAdhanVolume.addEventListener('input', () => {
      const pct = Number(dom.rangeAdhanVolume.value) || 85;
      state.prayers.adhanVolume = Math.max(0.1, Math.min(1, pct / 100));
      dom.adhanVolumeLabel.textContent = `${pct} % · Adhan intégré hors ligne`;
      if (adhanPlayer.audioEl) {
        adhanPlayer.audioEl.volume = state.prayers.adhanVolume;
      }
    });
    dom.rangeAdhanVolume.addEventListener('change', () => saveState());

    dom.btnPrayerGps.addEventListener('click', () => requestPrayerGpsLocation(false));
    if (dom.btnQiblaCompass) {
      dom.btnQiblaCompass.addEventListener('click', toggleLiveQiblaCompass);
    }
    if (dom.toggleLocalPrayerNames) {
      dom.toggleLocalPrayerNames.addEventListener('change', () => {
        state.prayers.useLocalNames = dom.toggleLocalPrayerNames.checked;
        saveState();
        renderPrayerSummaryAndView();
        renderTaskList(false);
        showToast(
          state.prayers.useLocalNames
            ? 'Noms locaux activés (Sobh, Tisbar, Takusaan, Timis, Guéwé).'
            : 'Noms standards affichés.'
        );
      });
    }

    dom.selectPrayerCity.addEventListener('change', () => {
      const city = PRAYER_CITIES.find((c) => c.id === dom.selectPrayerCity.value);
      if (!city) return;
      state.prayers.mode = 'city';
      state.prayers.cityId = city.id;
      state.prayers.lat = city.lat;
      state.prayers.lng = city.lng;
      state.prayers.label = city.name;
      state.prayers.timeZone = city.tz;
      state.prayers.method = city.method;
      state.prayers.remindedKeys = {};
      prayerCache.signature = '';
      saveState();
      renderPrayerSummaryAndView();
      renderTaskList(false);
      showToast(`Horaires actualisés pour ${city.name}.`);
    });

    dom.togglePrayerAutogps.addEventListener('change', () => {
      state.prayers.autoGps = dom.togglePrayerAutogps.checked;
      saveState();
      if (state.prayers.autoGps) {
        requestPrayerGpsLocation(false);
      } else {
        showToast('Mise à jour GPS en voyage désactivée.');
      }
    });

    dom.selectPrayerMethod.addEventListener('change', () => {
      const val = dom.selectPrayerMethod.value;
      if (!PRAYER_METHODS[val]) return;
      state.prayers.method = val;
      state.prayers.remindedKeys = {};
      prayerCache.signature = '';
      saveState();
      renderPrayerSummaryAndView();
      renderTaskList(false);
      showToast(`Méthode : ${PRAYER_METHODS[val].label}.`);
    });

    dom.selectPrayerAsr.addEventListener('change', () => {
      state.prayers.asrFactor = Number(dom.selectPrayerAsr.value) === 2 ? 2 : 1;
      state.prayers.remindedKeys = {};
      prayerCache.signature = '';
      saveState();
      renderPrayerSummaryAndView();
      renderTaskList(false);
      showToast('Calcul d\'Asr mis à jour.');
    });

    const adjustPrayerOffset = (delta) => {
      const next = Math.max(-10, Math.min(10, (state.prayers.offsetMinutes || 0) + delta));
      if (next === state.prayers.offsetMinutes) return;
      state.prayers.offsetMinutes = next;
      state.prayers.remindedKeys = {};
      prayerCache.signature = '';
      saveState();
      renderPrayerSummaryAndView();
      renderTaskList(false);
      triggerVibration(12);
    };
    dom.btnOffsetMinus.addEventListener('click', () => adjustPrayerOffset(-1));
    dom.btnOffsetPlus.addEventListener('click', () => adjustPrayerOffset(1));

    // Compteur Tasbih / Dhikr tactile 3D
    if (dom.btnTasbihTap) {
      dom.btnTasbihTap.addEventListener('click', () => {
        const rect = dom.btnTasbihTap.getBoundingClientRect();
        tapTasbih({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      });
    }
    dom.tasbihTargetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.tasbihTarget);
        if (![0, 33, 99, 100].includes(target)) return;
        state.tasbih.target = target;
        saveState({ skipAlarms: true });
        renderTasbih();
        triggerVibration(12);
      });
    });
    if (dom.btnTasbihReset) {
      dom.btnTasbihReset.addEventListener('click', resetTasbih);
    }
    if (dom.btnTasbihListen) {
      dom.btnTasbihListen.addEventListener('click', () => speakActiveTasbih(false));
    }
    if (dom.btnTasbihVoiceTap) {
      dom.btnTasbihVoiceTap.addEventListener('click', () => {
        state.tasbih.voiceOnTap = !state.tasbih.voiceOnTap;
        saveState({ skipAlarms: true });
        renderTasbih();
        triggerVibration(12);
        showToast(state.tasbih.voiceOnTap
          ? 'Voix du Cheikh activée à chaque appui sur le Tasbih.'
          : 'Mode clic silencieux / perle rétabli.');
      });
    }

    // Bibliothèque complète de Duas (lecture vocale malvoyants + recherche + filtres)
    if (dom.btnDuaPlayAll) {
      dom.btnDuaPlayAll.addEventListener('click', speakAllFilteredDuas);
    }
    if (dom.btnDuaStop) {
      dom.btnDuaStop.addEventListener('click', () => {
        stopDuaSpeech();
        showToast('Lecture vocale arrêtée.');
      });
    }
    if (dom.btnDuaLargeText) {
      dom.btnDuaLargeText.addEventListener('click', () => {
        state.settings.duaLargeText = !state.settings.duaLargeText;
        saveState({ skipAlarms: true });
        applyDuaA11ySettingsUI();
        triggerVibration(14);
        showToast(state.settings.duaLargeText ? 'Mode grand texte activé.' : 'Taille de texte standard rétablie.');
      });
    }
    if (dom.selectDuaSpeechRate) {
      dom.selectDuaSpeechRate.addEventListener('change', () => {
        const val = Number(dom.selectDuaSpeechRate.value);
        if (![0.85, 1, 1.15].includes(val)) return;
        state.settings.duaSpeechRate = val;
        saveState({ skipAlarms: true });
        if (duaSpeech.active && duaSpeech.audioEl) {
          duaSpeech.audioEl.playbackRate = val;
        }
      });
    }
    if (dom.duaSearch) {
      let duaSearchTimer = null;
      dom.duaSearch.addEventListener('input', () => {
        currentDuaSearch = dom.duaSearch.value;
        if (dom.btnClearDuaSearch) dom.btnClearDuaSearch.hidden = !currentDuaSearch;
        if (duaSearchTimer) clearTimeout(duaSearchTimer);
        duaSearchTimer = setTimeout(() => {
          duaSearchTimer = null;
          renderDuas();
        }, 80);
      });
    }
    if (dom.btnClearDuaSearch) {
      dom.btnClearDuaSearch.addEventListener('click', () => {
        currentDuaSearch = '';
        dom.duaSearch.value = '';
        dom.btnClearDuaSearch.hidden = true;
        renderDuas();
        dom.duaSearch.focus();
      });
    }
    dom.duaCatButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        currentDuaCategory = btn.dataset.duaCat || 'all';
        duasVisibleLimit = DUAS_INITIAL_VISIBLE;
        dom.duaCatButtons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        renderDuas();
      });
    });
    if (dom.btnDuasMore) {
      dom.btnDuasMore.addEventListener('click', () => {
        duasVisibleLimit += DUAS_PAGE_STEP;
        renderDuas();
        triggerVibration(12);
      });
    }
    if (dom.btnDuasLess) {
      dom.btnDuasLess.addEventListener('click', () => {
        duasVisibleLimit = DUAS_INITIAL_VISIBLE;
        renderDuas();
        if (dom.duasSection) dom.duasSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        triggerVibration(12);
      });
    }

    // Filtres rapides (Toutes / À faire / Terminées)
    dom.filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        currentFilter = btn.dataset.filter;
        dom.filterButtons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        renderTaskList(true);
      });
    });

    // Bouton loupe repliable + recherche rapide & filtres par catégorie
    if (dom.btnToggleSearch) {
      dom.btnToggleSearch.addEventListener('click', () => {
        const willOpen = dom.taskTools.hidden;
        dom.taskTools.hidden = !willOpen;
        updateSearchToggleIndicator();
        if (willOpen) {
          setTimeout(() => dom.taskSearch.focus(), 40);
        }
      });
    }

    dom.taskSearch.addEventListener('input', () => {
      currentSearchQuery = dom.taskSearch.value;
      dom.btnClearSearch.hidden = !currentSearchQuery;
      updateSearchToggleIndicator();
      renderTaskList(false);
    });

    dom.btnClearSearch.addEventListener('click', () => {
      currentSearchQuery = '';
      dom.taskSearch.value = '';
      dom.btnClearSearch.hidden = true;
      updateSearchToggleIndicator();
      renderTaskList(false);
      dom.taskSearch.focus();
    });

    dom.catFilterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        currentCategoryFilter = btn.dataset.catFilter || 'all';
        dom.catFilterButtons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        updateSearchToggleIndicator();
        renderTaskList(true);
      });
    });

    // Sous-tâches dans la modale
    dom.btnAddSubtask.addEventListener('click', addModalSubtaskFromInput);
    dom.subtaskNewInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addModalSubtaskFromInput();
      }
    });

    // Contrôles du chronomètre de tâche & sons d'ambiance hors ligne
    dom.floatingTimerPill.addEventListener('click', () => switchView('today'));
    dom.btnTimerClose.addEventListener('click', closeActiveTimer);
    dom.btnTimerToggle.addEventListener('click', toggleActiveTimer);
    dom.btnTimerSpeak.addEventListener('click', announceRemainingNow);
    dom.btnTimerPlus5.addEventListener('click', () => extendActiveTimer(5));
    dom.btnTimerReset.addEventListener('click', () => resetActiveTimer(false));
    dom.btnTimerFinish.addEventListener('click', finishActiveTimerTask);

    dom.ambientChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        ensureAudioContext();
        const mode = chip.dataset.ambient || 'off';
        if (!['off', 'rain', 'brown', 'wind'].includes(mode)) return;
        state.settings.ambientSound = mode;
        saveState();
        renderAmbientSoundUI();
        syncAmbientSoundWithTimer();
        triggerVibration(12);
        if (mode !== 'off' && !state.settings.soundEnabled) {
          showToast('Activez « Son des rappels » dans Réglages pour entendre l\'ambiance.');
        }
      });
    });

    if (dom.rangeAmbientVolume) {
      dom.rangeAmbientVolume.addEventListener('input', () => {
        const pct = Number(dom.rangeAmbientVolume.value) || 45;
        state.settings.ambientVolume = Math.max(0.05, Math.min(1, pct / 100));
        setAmbientVolume(state.settings.ambientVolume);
      });
      dom.rangeAmbientVolume.addEventListener('change', () => saveState());
    }

    // Sélecteur de durée rapide & personnalisée dans la modale tâche
    dom.durationChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        setModalDuration(Number(chip.dataset.duration) || 0);
      });
    });

    const syncCustomDurationInputs = () => {
      const mins = getModalDurationMinutes();
      dom.timerVoiceGroup.hidden = mins <= 0;
      dom.durationChips.forEach((chip) => {
        const active = Number(chip.dataset.duration) === mins;
        chip.classList.toggle('active', active);
        chip.setAttribute('aria-pressed', String(active));
      });
    };
    dom.taskDurationHours.addEventListener('input', syncCustomDurationInputs);
    dom.taskDurationMins.addEventListener('input', syncCustomDurationInputs);

    // Bouton flottant (+) & bouton état vide
    dom.fabAdd.addEventListener('click', () => openTaskModal(null));
    dom.btnEmptyAdd.addEventListener('click', () => openTaskModal(null));

    // Modale de tâche
    dom.btnCloseTaskModal.addEventListener('click', closeTaskModal);
    dom.btnCancelTask.addEventListener('click', closeTaskModal);
    dom.taskModal.addEventListener('click', (e) => {
      if (e.target === dom.taskModal) closeTaskModal();
    });

    dom.confirmModal.addEventListener('click', (e) => {
      if (e.target === dom.confirmModal) dom.confirmModal.hidden = true;
    });

    document.addEventListener('keydown', (e) => {
      if (dom.pinLockOverlay && !dom.pinLockOverlay.hidden) {
        if (/^\d$/.test(e.key)) {
          e.preventDefault();
          handlePinKey(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          handlePinKey('del');
        } else if (e.key === 'Escape' && pinState.mode !== 'unlock') {
          closePinOverlay();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (!dom.confirmModal.hidden) dom.confirmModal.hidden = true;
        else if (dom.cloudPasswordModal && !dom.cloudPasswordModal.hidden) closeCloudPasswordModal();
        else if (dom.cloudAuthModal && !dom.cloudAuthModal.hidden && !cloudAuthMandatory) closeCloudAuthModal(false);
        else if (dom.cryptoModal && !dom.cryptoModal.hidden) closeCryptoModal();
        else if (dom.eveningReviewModal && !dom.eveningReviewModal.hidden) closeEveningReviewModal();
        else if (dom.prayerSettingsModal && !dom.prayerSettingsModal.hidden) closePrayerSettingsModal();
        else if (!dom.taskModal.hidden) closeTaskModal();
        else if (duaSpeech.active) stopDuaSpeech();
        else if (coachAudio.playing) stopCoachAudio();
        else if (quranReciter.playing || quranReciter.loading) stopQuranRecitation();
      }
    });

    // Sélecteurs récurrence / priorité / catégorie
    dom.choiceButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        setChoiceGroup(btn.dataset.field, btn.dataset.value);
      });
    });

    // Mode de rappel : Heure fixe OU Lié à une prière
    if (dom.btnReminderFixed) {
      dom.btnReminderFixed.addEventListener('click', () => setModalReminderMode('fixed'));
    }
    if (dom.btnReminderPrayer) {
      dom.btnReminderPrayer.addEventListener('click', () => setModalReminderMode('prayer'));
    }
    if (dom.taskAnchorOffset) dom.taskAnchorOffset.addEventListener('change', updatePrayerAnchorPreview);
    if (dom.taskAnchorRelation) dom.taskAnchorRelation.addEventListener('change', updatePrayerAnchorPreview);
    if (dom.taskAnchorPrayer) dom.taskAnchorPrayer.addEventListener('change', updatePrayerAnchorPreview);

    // Champ heure + bouton effacer
    dom.taskTimeInput.addEventListener('input', () => {
      dom.btnClearTime.hidden = !dom.taskTimeInput.value;
    });
    dom.btnClearTime.addEventListener('click', () => {
      dom.taskTimeInput.value = '';
      dom.btnClearTime.hidden = true;
    });

    dom.taskTitleInput.addEventListener('input', () => {
      if (dom.taskTitleInput.value.trim()) {
        dom.taskTitleError.hidden = true;
      }
    });

    // Soumission du formulaire tâche
    dom.taskForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = dom.taskTitleInput.value.trim();
      if (!title) {
        dom.taskTitleError.hidden = false;
        dom.taskTitleInput.focus();
        return;
      }

      // Ajoute automatiquement une sous-tâche encore dans le champ si l'utilisateur a oublié de cliquer "+"
      if (dom.subtaskNewInput.value.trim()) {
        addModalSubtaskFromInput();
      }

      const prayerAnchor = modalReminderMode === 'prayer'
        ? {
            prayerKey: dom.taskAnchorPrayer.value || 'fajr',
            relation: dom.taskAnchorRelation.value === 'before' ? 'before' : 'after',
            offsetMinutes: Number(dom.taskAnchorOffset.value) || 0
          }
        : null;

      const ok = upsertTask({
        id: dom.taskIdInput.value || null,
        title,
        time: modalReminderMode === 'fixed' ? (dom.taskTimeInput.value || '') : '',
        prayerAnchor,
        scheduledFor: formSelection.scheduledFor,
        recurrence: formSelection.recurrence,
        priority: formSelection.priority,
        category: formSelection.category,
        durationMinutes: getModalDurationMinutes(),
        voiceInterval: Number(dom.taskVoiceInterval.value),
        pomodoroMode: dom.taskPomodoroMode ? dom.taskPomodoroMode.value : 'off',
        note: dom.taskNoteInput.value,
        subtasks: modalSubtasks
      });

      if (ok) closeTaskModal();
    });

    // Thème Clair / Sombre (en-tête + interrupteur réglages)
    dom.btnHeaderTheme.addEventListener('click', () => {
      const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
      setTheme(next);
    });

    dom.toggleDarkMode.addEventListener('change', () => {
      setTheme(dom.toggleDarkMode.checked ? 'dark' : 'light');
    });

    // Taille d'écriture globale (Normal / Confort / Grand)
    if (dom.fontScaleBtns) {
      dom.fontScaleBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const scale = btn.dataset.fontScale;
          if (!['normal', 'comfortable', 'large'].includes(scale)) return;
          state.settings.fontScale = scale;
          saveState({ skipAlarms: true });
          applyFontScale();
          triggerVibration(12);
        });
      });
    }

    // Suivi du thème système tant que l'utilisateur n'a pas choisi manuellement
    if (window.matchMedia) {
      const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
      const onSystemThemeChange = () => {
        if (state.settings.theme === null) applyTheme();
      };
      if (typeof darkMedia.addEventListener === 'function') {
        darkMedia.addEventListener('change', onSystemThemeChange);
      }
    }

    // Son, félicitations vocales & vibration
    dom.toggleSound.addEventListener('change', () => {
      state.settings.soundEnabled = dom.toggleSound.checked;
      saveState();
      if (state.settings.soundEnabled) {
        playGentleChime();
        syncAmbientSoundWithTimer();
      } else {
        stopAdhan();
        stopAmbientSound();
        stopDuaSpeech(true);
        stopCoachAudio();
        stopQuranRecitation(true);
      }
    });

    dom.toggleVoiceCheers.addEventListener('change', () => {
      state.settings.voiceCheersEnabled = dom.toggleVoiceCheers.checked;
      saveState({ skipAlarms: true });
      if (dom.coachStyleRow) dom.coachStyleRow.hidden = !state.settings.voiceCheersEnabled;
      if (state.settings.voiceCheersEnabled && state.settings.soundEnabled) {
        playCoachClip('cheers-on');
      }
    });

    if (dom.selectCoachStyle) {
      dom.selectCoachStyle.addEventListener('change', () => {
        const val = dom.selectCoachStyle.value === 'chime' ? 'chime' : 'voice';
        state.settings.coachSoundStyle = val;
        saveState({ skipAlarms: true });
        if (state.settings.voiceCheersEnabled && state.settings.soundEnabled) {
          if (val === 'chime') playZenCoachChime();
          else playCoachClip('cheers-on');
        }
        showToast(val === 'chime' ? 'Carillon zen activé pour les encouragements.' : 'Voix douce activée pour les encouragements.');
      });
    }

    dom.toggleVibration.addEventListener('change', () => {
      state.settings.vibrationEnabled = dom.toggleVibration.checked;
      saveState({ skipAlarms: true });
      if (state.settings.vibrationEnabled) triggerVibration(20);
    });

    dom.toggleWakelock.addEventListener('change', () => {
      state.settings.wakeLockEnabled = dom.toggleWakelock.checked;
      saveState({ skipAlarms: true });
      syncWakeLock();
      showToast(
        state.settings.wakeLockEnabled
          ? 'L\'écran restera allumé pendant le chronomètre.'
          : 'Mise en veille standard rétablie.'
      );
    });

    if (dom.btnReloadUpdate) {
      dom.btnReloadUpdate.addEventListener('click', () => {
        if (isNativeCapacitor() && pendingNativeApkUrl) {
          startNativeInAppUpdate();
          return;
        }
        window.location.reload();
      });
    }
    if (dom.btnDismissUpdate && dom.updateBanner) {
      dom.btnDismissUpdate.addEventListener('click', () => {
        dom.updateBanner.hidden = true;
      });
    }

    // Notifications locales
    dom.btnEnableNotif.addEventListener('click', requestNotificationPermission);
    dom.btnTestReminder.addEventListener('click', testLocalReminder);

    // Nettoyage, Sauvegarde & Outils Admin
    dom.btnCleanCompleted.addEventListener('click', promptCleanCompleted);
    dom.btnExportJson.addEventListener('click', exportDataAsJson);
    if (dom.inputImportFile) {
      dom.inputImportFile.addEventListener('change', handleImportFileSelected);
    }
    if (dom.btnWipeAllData) {
      dom.btnWipeAllData.addEventListener('click', promptWipeAllLocalData);
    }
    if (dom.btnAppVersionFooter) {
      dom.btnAppVersionFooter.addEventListener('click', handleVersionFooterTap);
    }
    if (dom.btnAdminLogout) {
      dom.btnAdminLogout.addEventListener('click', () => closeAdminSession(false));
    }
    // Soutenir Mizan (Sadaqah · modale + copie en 1 clic Wave & Orange Money)
    const sadaqahModal = document.getElementById('sadaqah-modal');
    const closeSadaqahModal = () => {
      if (sadaqahModal) sadaqahModal.hidden = true;
    };
    document.querySelectorAll('[data-open-sadaqah-modal]').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        if (sadaqahModal) {
          sadaqahModal.hidden = false;
          vibrateFeedback(12);
        }
      });
    });
    const btnCloseSadaqah = document.getElementById('btn-close-sadaqah-modal');
    if (btnCloseSadaqah) btnCloseSadaqah.addEventListener('click', closeSadaqahModal);
    if (sadaqahModal) {
      sadaqahModal.addEventListener('click', (ev) => {
        if (ev.target === sadaqahModal) closeSadaqahModal();
      });
    }
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && sadaqahModal && !sadaqahModal.hidden) {
        closeSadaqahModal();
      }
    });
    document.querySelectorAll('.sadaqah-btn[data-copy-sadaqah]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rawNum = btn.getAttribute('data-copy-sadaqah') || '762967919';
        const provider = btn.getAttribute('data-provider') || 'Mobile Money';
        const formatted = rawNum.replace(/(\d{2})(\d{3})(\d{2})(\d{2})/, '$1 $2 $3 $4');
        let copied = false;
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(rawNum);
            copied = true;
          }
        } catch (_) {}
        if (!copied) {
          try {
            const ta = document.createElement('textarea');
            ta.value = rawNum;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand('copy');
            document.body.removeChild(ta);
          } catch (_) {}
        }
        vibrateFeedback(18);
        const tag = btn.querySelector('.sadaqah-copy-tag');
        btn.classList.add('is-copied');
        if (tag) tag.textContent = 'Copié ✓';
        setTimeout(() => {
          btn.classList.remove('is-copied');
          if (tag) tag.textContent = 'Copier';
        }, 2200);
        showToast(copied
          ? `Numéro ${provider} copié (${formatted}) — BarakAllahu fik !`
          : `Numéro ${provider} : ${formatted}`);
      });
    });
    // Cercles Khatma entre amis
    if (dom.btnKhatmaRefresh) {
      dom.btnKhatmaRefresh.addEventListener('click', async () => {
        await loadKhatmaCircles(true);
        showToast('Cercles Khatma actualisés.');
      });
    }
    if (dom.btnKhatmaLogin) {
      dom.btnKhatmaLogin.addEventListener('click', () => openCloudAuthModal('signin'));
    }
    if (dom.btnKhatmaOpenCreate) {
      dom.btnKhatmaOpenCreate.addEventListener('click', () => {
        if (dom.khatmaJoinForm) dom.khatmaJoinForm.hidden = true;
        if (dom.khatmaCreateForm) {
          dom.khatmaCreateForm.hidden = !dom.khatmaCreateForm.hidden;
          if (!dom.khatmaCreateForm.hidden && dom.inputKhatmaName) dom.inputKhatmaName.focus();
        }
      });
    }
    if (dom.btnKhatmaOpenJoin) {
      dom.btnKhatmaOpenJoin.addEventListener('click', () => {
        if (dom.khatmaCreateForm) dom.khatmaCreateForm.hidden = true;
        if (dom.khatmaJoinForm) {
          dom.khatmaJoinForm.hidden = !dom.khatmaJoinForm.hidden;
          if (!dom.khatmaJoinForm.hidden && dom.inputKhatmaCode) dom.inputKhatmaCode.focus();
        }
      });
    }
    if (dom.btnKhatmaCreateCancel && dom.khatmaCreateForm) {
      dom.btnKhatmaCreateCancel.addEventListener('click', () => { dom.khatmaCreateForm.hidden = true; });
    }
    if (dom.btnKhatmaJoinCancel && dom.khatmaJoinForm) {
      dom.btnKhatmaJoinCancel.addEventListener('click', () => { dom.khatmaJoinForm.hidden = true; });
    }
    if (dom.khatmaCreateForm) {
      dom.khatmaCreateForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const name = dom.inputKhatmaName ? dom.inputKhatmaName.value.trim() : '';
        if (name.length < 2) { showToast('Saisissez un nom de cercle (2 caractères min.).'); return; }
        if (dom.btnKhatmaCreateSubmit) dom.btnKhatmaCreateSubmit.disabled = true;
        try {
          const res = await callKhatmaApi('create', {
            name,
            displayName: getKhatmaDisplayName(),
            currentPage: state.quran?.page || 1,
            pagesToday: state.quran?.pagesToday || 0
          });
          khatmaState.groups = Array.isArray(res.groups) ? res.groups : [];
          khatmaState.loaded = true;
          if (dom.inputKhatmaName) dom.inputKhatmaName.value = '';
          dom.khatmaCreateForm.hidden = true;
          renderKhatmaCirclesUI();
          triggerVibration(20);
          showToast(`Cercle créé ! Partagez le code ${res.code} à vos amis.`);
        } catch (err) {
          showToast(err.message || 'Impossible de créer ce cercle.');
        } finally {
          if (dom.btnKhatmaCreateSubmit) dom.btnKhatmaCreateSubmit.disabled = false;
        }
      });
    }
    if (dom.khatmaJoinForm) {
      dom.khatmaJoinForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const code = dom.inputKhatmaCode ? dom.inputKhatmaCode.value.trim().toUpperCase() : '';
        if (code.length !== 6) { showToast('Le code doit contenir 6 caractères.'); return; }
        if (dom.btnKhatmaJoinSubmit) dom.btnKhatmaJoinSubmit.disabled = true;
        try {
          const res = await callKhatmaApi('join', {
            code,
            displayName: getKhatmaDisplayName(),
            currentPage: state.quran?.page || 1,
            pagesToday: state.quran?.pagesToday || 0
          });
          khatmaState.groups = Array.isArray(res.groups) ? res.groups : [];
          khatmaState.loaded = true;
          if (dom.inputKhatmaCode) dom.inputKhatmaCode.value = '';
          dom.khatmaJoinForm.hidden = true;
          renderKhatmaCirclesUI();
          triggerVibration(20);
          showToast(`Vous avez rejoint « ${res.joinedName || 'le cercle'} » !`);
        } catch (err) {
          showToast(err.message || 'Code introuvable ou connexion indisponible.');
        } finally {
          if (dom.btnKhatmaJoinSubmit) dom.btnKhatmaJoinSubmit.disabled = false;
        }
      });
    }
    if (dom.btnOpenAdminDashboard) {
      dom.btnOpenAdminDashboard.addEventListener('click', () => {
        const targetUrl = isNativeCapacitor()
          ? 'https://mizan-serenite.vercel.app/admin.html'
          : './admin.html';
        const opened = window.open(targetUrl, '_blank', 'noopener');
        if (!opened) window.location.href = targetUrl;
      });
    }
    if (dom.btnDismissRemoteBanner) {
      dom.btnDismissRemoteBanner.addEventListener('click', () => {
        const annId = dom.mizanRemoteBanner?.dataset?.announcementId;
        if (annId) dismissRemoteAnnouncementId(annId);
        if (dom.mizanRemoteBanner) dom.mizanRemoteBanner.hidden = true;
      });
    }
    if (dom.btnAdminClearQuranCache) {
      dom.btnAdminClearQuranCache.addEventListener('click', async () => {
        if (typeof caches !== 'undefined') {
          try { await caches.delete(QURAN_USER_CACHE_NAME); } catch (_) {}
        }
        quranReciter.cachedKeys.clear();
        quranReciter.cacheLoaded = false;
        syncQuranReciterUI();
        refreshAdminDiagnostics();
        showToast('Cache audio Coran vidé (les 10 Al-Fâtiha intégrées restent disponibles).');
      });
    }
    if (dom.btnAdminUnlockUserPin) {
      dom.btnAdminUnlockUserPin.addEventListener('click', () => {
        if (!state.settings.pinHash) {
          showToast('Aucun code PIN utilisateur n\'est actif.');
          return;
        }
        openConfirmDialog({
          title: 'Retirer le PIN utilisateur ?',
          message: 'Le code PIN de l\'utilisateur sera désactivé sans effacer ses tâches ni ses notes.',
          buttons: [
            { label: 'Annuler', className: 'btn-secondary' },
            {
              label: 'Retirer le PIN',
              className: 'btn-danger',
              onClick: () => {
                state.settings.pinHash = null;
                resetPinGuard();
                saveState();
                renderPinSettingsUI();
                refreshAdminDiagnostics();
                showToast('Code PIN utilisateur retiré.');
              }
            }
          ]
        });
      });
    }
    if (dom.btnAdminChangeCode) {
      dom.btnAdminChangeCode.addEventListener('click', () => openPinOverlay('admin-verify-change'));
    }

    // Installation PWA (Android / Chrome)
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      dom.installBanner.hidden = false;
    });

    dom.btnInstallPwa.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      dom.installBanner.hidden = true;
      if (outcome === 'accepted') {
        showToast('Mizan est installé sur votre écran d\'accueil !');
      }
    });

    dom.btnDismissInstall.addEventListener('click', () => {
      dom.installBanner.hidden = true;
    });

    window.addEventListener('appinstalled', () => {
      dom.installBanner.hidden = true;
      deferredInstallPrompt = null;
    });

    // Compte Mizan & Synchronisation automatique cloud
    if (dom.btnHeaderAccount) {
      dom.btnHeaderAccount.addEventListener('click', () => {
        if (cloudSession?.user?.id) {
          switchView('settings');
          switchSettingsSubtab('prefs');
        } else {
          openCloudAuthModal('signup');
        }
      });
    }
    if (dom.btnCloudEditName) {
      dom.btnCloudEditName.addEventListener('click', openCloudEditNameForm);
    }
    if (dom.btnCloudCancelName) {
      dom.btnCloudCancelName.addEventListener('click', closeCloudEditNameForm);
    }
    if (dom.cloudEditNameForm) {
      dom.cloudEditNameForm.addEventListener('submit', handleCloudSaveNameSubmit);
    }
    if (dom.btnCloudSyncNow) {
      dom.btnCloudSyncNow.addEventListener('click', () => syncCloudState({ mode: 'manual' }));
    }
    if (dom.btnCloudLogout) {
      dom.btnCloudLogout.addEventListener('click', () => {
        const offlineWarning = (!navigator.onLine && cloudMeta.dirty)
          ? ' Attention : vous êtes hors ligne et des modifications récentes n\'ont pas encore été envoyées au cloud.'
          : '';
        openConfirmDialog({
          title: 'Se déconnecter du compte ?',
          message: `Votre progression reste sauvegardée dans votre compte et sera effacée de cet appareil pour protéger votre confidentialité.${offlineWarning}`,
          buttons: [
            { label: 'Annuler', className: 'btn-secondary' },
            { label: 'Déconnexion', className: 'btn-danger', onClick: () => signOutCloudAccount() }
          ]
        });
      });
    }
    if (dom.btnCloudChangePassword) {
      dom.btnCloudChangePassword.addEventListener('click', () => openCloudPasswordModal(false));
    }
    if (dom.btnCloudDeleteAccount) {
      dom.btnCloudDeleteAccount.addEventListener('click', promptDeleteCloudAccount);
    }
    if (dom.btnCloudSkipOffline) {
      dom.btnCloudSkipOffline.addEventListener('click', () => {
        cloudMeta.guestDismissed = true;
        persistCloudMeta();
        closeCloudAuthModal(true);
        showToast('Mode hors ligne activé. Créez un compte à tout moment via l\'icône en haut.');
      });
    }
    if (dom.btnToggleNewPwdEye && dom.cloudNewPwdInput) {
      dom.btnToggleNewPwdEye.addEventListener('click', () => {
        const nextType = dom.cloudNewPwdInput.type === 'password' ? 'text' : 'password';
        dom.cloudNewPwdInput.type = nextType;
        if (dom.cloudConfirmPwdInput) dom.cloudConfirmPwdInput.type = nextType;
      });
    }
    if (dom.btnCancelCloudPwd) {
      dom.btnCancelCloudPwd.addEventListener('click', closeCloudPasswordModal);
    }
    if (dom.cloudPasswordModal) {
      dom.cloudPasswordModal.addEventListener('click', (e) => {
        if (e.target === dom.cloudPasswordModal) closeCloudPasswordModal();
      });
    }
    if (dom.cloudPwdForm) {
      dom.cloudPwdForm.addEventListener('submit', handleCloudPasswordSubmit);
    }
    if (dom.cloudAuthTabs) {
      dom.cloudAuthTabs.forEach((tab) => {
        tab.addEventListener('click', () => setCloudAuthMode(tab.dataset.cloudMode));
      });
    }
    if (dom.btnCloudSwitchMode) {
      dom.btnCloudSwitchMode.addEventListener('click', () => {
        setCloudAuthMode(cloudAuthMode === 'signup' ? 'signin' : 'signup');
      });
    }
    if (dom.btnToggleCloudEye && dom.cloudPasswordInput) {
      dom.btnToggleCloudEye.addEventListener('click', () => {
        dom.cloudPasswordInput.type = dom.cloudPasswordInput.type === 'password' ? 'text' : 'password';
      });
    }
    if (dom.btnCloudForgot) {
      dom.btnCloudForgot.addEventListener('click', handleCloudForgotPassword);
    }
    if (dom.btnCancelCloudAuth) {
      dom.btnCancelCloudAuth.addEventListener('click', () => closeCloudAuthModal(false));
    }
    if (dom.cloudAuthModal) {
      dom.cloudAuthModal.addEventListener('click', (e) => {
        if (e.target === dom.cloudAuthModal && !cloudAuthMandatory) closeCloudAuthModal(false);
      });
    }
    if (dom.cloudAuthForm) {
      dom.cloudAuthForm.addEventListener('submit', handleCloudAuthSubmit);
    }

    // État en ligne / hors ligne, rideau de confidentialité & reverrouillage automatique
    window.addEventListener('online', () => {
      updateConnectivityUI();
      renderCloudAccountUI();
      if (cloudSession?.user?.id) syncCloudState({ mode: 'auto' });
      checkPwaServiceWorkerUpdate(true);
      checkNativeApkUpdate(false);
    });
    window.addEventListener('offline', () => {
      updateConnectivityUI();
      renderCloudAccountUI();
    });
    window.addEventListener('blur', () => {
      if (state.settings.pinHash && dom.privacyCurtain && dom.pinLockOverlay?.hidden) {
        dom.privacyCurtain.hidden = false;
      }
    });
    document.addEventListener('visibilitychange', () => {
      syncWakeLock();
      if (document.hidden) {
        lastHiddenAt = Date.now();
        flushPendingStateSave();
        flushPendingCloudSyncKeepalive();
        if (adminSessionUnlocked) closeAdminSession(true);
        if (state.settings.pinHash && dom.privacyCurtain && dom.pinLockOverlay?.hidden) {
          dom.privacyCurtain.hidden = false;
        }
      } else {
        if (dom.privacyCurtain) dom.privacyCurtain.hidden = true;
        if (state.settings.pinHash && dom.pinLockOverlay?.hidden && lastHiddenAt > 0) {
          const awayMs = Date.now() - lastHiddenAt;
          const policy = state.settings.pinAutoLock || '120';
          if (policy === 'immediate' || (policy === '120' && awayMs >= 120000)) {
            openPinOverlay('unlock');
          }
        }
        checkDueReminders();
        tickActiveTimer();
        renderHeaderAndProgress();
        renderPrayerSummaryAndView();
        if (state.prayers.autoGps) requestPrayerGpsLocation(true);
        if (cloudSession?.user?.id && navigator.onLine) syncCloudState({ mode: 'auto' });
        checkPwaServiceWorkerUpdate(false);
        checkNativeApkUpdate(false);
        fetchAndRenderRemoteAdminFeed(false);
      }
    });
    window.addEventListener('pagehide', () => {
      flushPendingStateSave();
      flushPendingCloudSyncKeepalive();
    });
    window.addEventListener('beforeunload', flushPendingStateSave);
    window.addEventListener('focus', () => {
      if (dom.privacyCurtain) dom.privacyCurtain.hidden = true;
      if (isNativeCapacitor() && dom.androidAdhanOnboardingModal && !dom.androidAdhanOnboardingModal.hidden) {
        refreshNativeAdhanStatus();
      }
      checkDueReminders();
      tickActiveTimer();
      renderHeaderAndProgress();
      updatePrayerCountdownTick();
    });
  }

  function init() {
    // Défense anti-Clickjacking : empêche l'intégration malveillante de Mizan dans une iframe tierce
    try {
      if (window.top && window.top !== window.self) {
        window.top.location.replace(window.self.location.href);
      }
    } catch (_) {}

    loadCloudStorage();
    state = loadState();
    applyTheme();
    generateLocalAppleTouchIcon();
    setupAudioUnlock();
    setupPressRipples();
    handleDateRollover(false);
    bindEvents();
    handleLaunchUrlAction();
    renderAll();
    renderCloudAccountUI();
    checkIosInstallHint();
    if (state.settings.pinHash) {
      openPinOverlay('unlock');
    }
    registerServiceWorker();
    initNativeCapacitorBridge();
    const hasAuthHash = Boolean(window.location.hash && window.location.hash.includes('access_token='));
    if (hasAuthHash) {
      handleCloudAuthHashCallback().then((ok) => {
        if (!ok && !cloudSession?.user?.id) {
          openCloudAuthModal('signin', { mandatory: true });
        }
      });
    } else if (!cloudSession?.user?.id && !cloudMeta.guestDismissed) {
      openCloudAuthModal('signup', { mandatory: true });
    } else if (cloudSession?.user?.id && navigator.onLine) {
      setTimeout(() => syncCloudState({ mode: 'auto' }), 1200);
    }

    if (state.prayers.autoGps) {
      requestPrayerGpsLocation(true);
    }

    // Préchauffage discret des listes secondaires après le premier affichage
    const deferWarmup = typeof window.requestIdleCallback === 'function'
      ? (fn) => window.requestIdleCallback(fn, { timeout: 1200 })
      : (fn) => setTimeout(fn, 250);
    deferWarmup(() => {
      populatePrayerCitySelect();
      populateQuranSurahSelect();
      fetchAndRenderRemoteAdminFeed(true);
      // Charge Vercel Web Analytics uniquement sur le miroir Vercel (zéro requête sur GitHub Pages / APK)
      try {
        if (window.location.hostname.endsWith('.vercel.app') && !document.querySelector('script[src="/_vercel/insights/script.js"]')) {
          const va = document.createElement('script');
          va.defer = true;
          va.src = '/_vercel/insights/script.js';
          document.head.appendChild(va);
        }
      } catch (_) {}
    });

    // Boucle locale des rappels (tâches + prières) et compte à rebours temps réel (pause automatique si app cachée)
    checkDueReminders();
    tickActiveTimer();
    setInterval(checkDueReminders, REMINDER_CHECK_INTERVAL_MS);
    setInterval(() => {
      if (document.hidden) return;
      updatePrayerCountdownTick();
      tickActiveTimer();
      tickQuranSleepTimer();
    }, 1000);
  }

  init();
})();
