# Mizan — Équilibre & Sérénité

Application Web Progressive (PWA) **100 % hors ligne** combinant organisation quotidienne et sérénité spirituelle, sans dépendance externe ni suivi publicitaire.

## Fonctionnalités principales
- **Tâches & Focus** : gestion Aujourd'hui / Demain, sous-tâches, ancrage sur les horaires de prière, chronomètre Pomodoro avec coach vocal, sons d'ambiance et bilan du soir.
- **Horaires de prière automatiques** : calcul astronomique local à l'année (sans internet), Adhan intégré, noms locaux en option et boussole Qibla.
- **Le Saint Coran** : 6 grands récitateurs, 114 sourates avec mise en cache hors ligne, lecture Mushaf (Arabe + Français), minuterie de sommeil, Wird & Khatma.
- **Dhikr & Invocations** : 16 Duas avec audio arabe, Tasbih tactile 3D et Adhkar matin & soir.
- **Confidentialité** : stockage 100 % local, verrouillage PIN (PBKDF2-SHA256), rideau flouté et sauvegardes chiffrées (AES-256-GCM).

## Déploiement GitHub Pages
Publiée directement depuis la branche `main` (dossier racine `/`). Tous les chemins sont relatifs (`./`) et le Service Worker pré-cache les 45 fichiers essentiels pour un fonctionnement complet hors connexion.
