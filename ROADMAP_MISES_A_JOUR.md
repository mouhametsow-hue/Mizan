# Mizan — Feuille de route des prochaines mises à jour

> Document de suivi conservé pour les futures versions de **Mizan** (après la `v49`).
> Déjà livré : **Lot 1** (signature Release permanente Android, isolation comptes, Service Worker, accès hors ligne), **Lot 2** (mot de passe oublié, suppression de compte RGPD/Store, -3 Mo), **Voix humaine studio** (`coach-audio/`, `v48`) et **Durcissement sécurité complet** (`v49`).

---

## Lot 3 — Finition Pro & Fiabilité longue durée

- [ ] **Alarmes Adhan Android sur 14 jours** (au lieu de 7 jours) : 70 alarmes programmées d'avance pour garantir l'Adhan écran éteint même après deux semaines sans ouvrir l'application.
- [ ] **Correction du calcul `triggerMin < 0`** dans `syncNativeAlarms()` : utilisation de `new Date(y, m, d, 0, triggerMin, 0, 0)` pour gérer exactement les hautes latitudes où Fajr tombe juste après minuit avec rappel anticipé.
- [ ] **Protection du stockage hors ligne (`navigator.storage.persist()`)** : éviter l'effacement automatique des sourates téléchargées et des données locales par iOS / Android sous pression mémoire.
- [ ] **Accessibilité renforcée** :
  - Ajouter `<label for>` / `aria-label` sur les 8 derniers champs (`#toggle-quran-autoplay-next`, `#input-quran-page`, `#select-quran-goal`, `#task-time`, `#task-duration-hours`, `#task-duration-mins`, `#subtask-new-input`, `#input-import-file`).
  - Ajouter un piège de focus clavier (*focus trap*) dans les modales ouvertes.
- [ ] **Journal d'erreurs caché (panneau Admin uniquement)** : capturer `window.onerror` et `unhandledrejection` (10 dernières erreurs locales) pour diagnostiquer facilement un éventuel bug sur téléphone.
- [ ] **Aide batterie Android** (dans les réglages Adhan sur APK uniquement) : courte astuce pour désactiver la restriction batterie sur Xiaomi / Samsung / Huawei / Oppo.

---

## Lot 4 — Nouvelles fonctionnalités utiles au quotidien

### Prières & Spiritualité
- [ ] **Badge « Jumu'ah » (Vendredi)** affiché automatiquement sur Dhuhr chaque vendredi.
- [ ] **Dernier tiers de la nuit (Tahajjud) & Imsak** : calculés automatiquement hors ligne et affichés discrètement sous les 5 prières.
- [ ] **Mode sonore au choix par prière** : *Adhan complet*, *Rappel discret (carillon)* ou *Vibreur seul*.

### Le Saint Coran
- [ ] **Marque-page précis au verset** : mémoriser la sourate + le numéro exact du verset et reprendre en 1 clic.
- [ ] **Planificateur de Khatm** : ex. *« Finir le Coran en 30 jours = 20 pages/jour »* avec date estimée de fin.
- [ ] **Gestionnaire de stockage Coran** : voir l'espace occupé en Mo par les sourates téléchargées hors ligne et libérer sourate par sourate.

### Tâches & Synchronisation multi-appareils
- [ ] **Récurrence par jours de la semaine** : ex. Vendredi, Lundis & Jeudis, ou jours ouvrés (en plus de *Une fois* / *Tous les jours*).
- [ ] **Fusion intelligente multi-appareils** : fusionner les tâches, prières et progression modifiées hors ligne sur deux appareils différents au lieu d'écraser tout le JSON par le plus récent.
