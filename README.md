# Programme scientifique — Fédération Algérienne de Pharmacie

Plateforme de construction, de validation et de publication du programme scientifique du 10e Congrès de la FAP (22–23 décembre 2026, Alger). Elle est conçue pour servir aux éditions suivantes.

Phase 1 : constructeur 5 salles, 3 formats de session, symposiums, cérémonies, conflits, publication contrôlée, annuaire des intervenants, journal et programme public en direct.
L'architecture et le schéma de base de données sont décrits dans `docs/ARCHITECTURE.md`.

```
index.html          Application (programme public + administration)
lib/programme.js    Règles métier partagées navigateur / serveur
api/index.js        API Vercel
config.js           "/api" = production · "" = démonstration
assets/             Logos FAP (même identité que la plateforme des résumés)
docs/ARCHITECTURE.md
```

## Mise en ligne (même méthode que la plateforme des résumés)

1. **GitHub** : créez un nouveau dépôt, par exemple `FAP-PROGRAMME`. Avec **Add file › Upload files**, glissez **le contenu** du dossier, y compris les dossiers `api`, `lib`, `assets` et `docs`, puis faites un **Commit**.
   Vérifiez que les dossiers s'appellent bien `api` et `lib`, en minuscules.
2. **Vercel** : **Add New › Project**, choisissez le dépôt, Framework **Other**, puis **Deploy**.
3. **Base de données** : projet › **Storage** › **Connect Database**. Choisissez la base **Upstash** déjà créée pour les résumés (ou créez-en une, offre gratuite), puis **Connect**.
   Les données du programme utilisent le préfixe `prog10:`. Elles ne se mélangent pas avec celles des résumés.
4. **Variables** : **Settings › Environment Variables**, puis ajoutez :
   - `ADMIN_PASSWORD` : le mot de passe du comité ;
   - `SESSION_SECRET` : une longue suite aléatoire.
5. **Deployments › ⋯ › Redeploy**.
6. **Vérification** : `https://<projet>.vercel.app/api` doit afficher `"db":true,"admin":true`.

## Premiers pas

1. Ouvrez le site, cliquez sur **Administration**, saisissez votre nom (il apparaît dans le journal) et le mot de passe.
2. Pour tester le programme, ouvrez **Configuration** et cliquez sur **Charger les données de démonstration**. Pour repartir de zéro, ouvrez le **Constructeur**, choisissez un jour, puis **Générer la trame horaire du jour**.
3. Cliquez sur un créneau pour le compléter : titre, modérateurs, conférences et orateurs. Glissez un bloc pour le déplacer.
4. Faites avancer chaque session : Brouillon → En préparation → À valider → Validé → **Publier**.
5. Avant le lancement réel, utilisez **Configuration › Vider le programme** pour effacer la démonstration.

Le programme public est accessible sans connexion à l'adresse du site. Le lien direct vers l'administration se termine par `#admin`.

## Ce qui reste simulé en phase 1

- Un **mot de passe unique** protège l'administration. Le nom saisi à la connexion trace les modifications. Les comptes individuels et les 11 rôles arrivent en phase 4.
- Les **e-mails**, les **attestations PDF** et l'**import des résumés** arrivent en phases 5 et 6.
- Le **mode démonstration** (`config.js` vide) garde les données dans le navigateur uniquement.

## Propositions des présidents de section (v4)

- La rubrique « Proposer une session » a été retirée (v8) : le lien #proposer renvoie au programme public.
- Le président choisit le format (conférences, panel, atelier), saisit le titre, les modérateurs et les orateurs (ou panélistes / animateurs).
- Administration › **Propositions** : liste, détail, repérage des intervenants déjà présents dans l'annuaire, puis **Importer dans le programme** (dans un créneau vide ou un nouveau créneau). Les fiches manquantes sont créées automatiquement et la session passe « En préparation ».
- Interrupteur « Formulaire ouvert » et liste facultative des sections dans le même onglet.
- Variable facultative `PROPOSAL_CODE` (Vercel › Settings › Environment Variables) : si elle est définie, le formulaire demande ce code d'accès.

## Application mobile installable (v5)

- `manifest.webmanifest`, `sw.js`, `assets/app/` (icônes) et `lib/qrcode.min.js` font de la plateforme une application installable (PWA) sur Android et iPhone, sans store.
- Android : bannière « Installer » dans le programme public. iPhone : Safari › Partager › « Sur l'écran d'accueil » (un guide s'affiche).
- Hors connexion : l'application s'ouvre et affiche le dernier programme téléchargé, avec un bandeau « Hors connexion ».
- Administration › Configuration › **Application mobile** : QR code et affiche A6 (PNG, 300 dpi) à imprimer.
- Après une grosse mise à jour, modifiez `VERSION` en haut de `sw.js` pour renouveler le cache des téléphones.

## Import des résumés par référence (v6)

- Dans le constructeur, une session de conférences propose **Importer depuis la plateforme des résumés** : saisissez une ou plusieurs références (`FAP10-0078`, `0078` ou `78`) puis **Importer**. Le titre, l'orateur (auteur présentateur) et la référence sont remplis ; l'orateur est retrouvé dans l'annuaire (même e-mail, ou même prénom + nom) ou créé.
- Bouton **↧** à côté de chaque « Réf. résumé » : remplit cette seule ligne.
- **Sessions proposées par le comité…** : liste les sessions enregistrées dans la plateforme des résumés (Évaluation › Sessions proposées) et les importe d'un clic (8 conférences au maximum par session).
- Configuration, dans les deux projets Vercel :
  - projet **programme** : `ABSTRACTS_URL` = adresse du site des résumés (sans `/api`) et `ABSTRACTS_LINK_KEY` = une longue chaîne au choix ;
  - projet **résumés** : `ABSTRACTS_LINK_KEY` = **la même** chaîne.
  - Redéployez les deux projets.

## Inscriptions au congrès (v7)

- Lien public : `https://<votre-site>.vercel.app/#inscription` (bouton « S'inscrire » dans l'en-tête).
- Tarifs (modifiables dans Administration › Inscriptions › Réglages), deux formules au choix — sans déjeuner / avec déjeuner J1 + J2 : étudiant, membre FAP, communicant poster 2 000 / 4 000 DA ; non membre 3 000 / 5 000 DA ; communicant oral et boursier gratuits. Chacun paie le tarif le plus avantageux auquel il a droit, dans la formule choisie.
- Communicants : ils saisissent la référence de leur résumé et l'e-mail du dépôt ; la plateforme des résumés vérifie que l'e-mail est celui de l'auteur correspondant et que le résumé est accepté (orale ou poster ; bourse « retenu » → gratuit), puis remplit le formulaire.
- Chaque inscrit reçoit un numéro (I001…) et un badge avec QR code (lien `#badge/…`), envoyé par e-mail via la plateforme des résumés (même configuration e-mail que celle-ci).
- Administration › **Inscriptions** : liste, recherche, filtres, encaissement (espèces, virement, CCP, chèque), pointage des présences, annulation, export CSV.
- **Mode accueil** : grande recherche (nom, n° de badge), scan du QR code avec la caméra (Chrome Android), inscription sur place avec encaissement et pointage immédiats.
- Nécessite la liaison avec la plateforme des résumés (ABSTRACTS_URL, ABSTRACTS_LINK_KEY) et la dernière version de son `api/index.js`.

## v9 — Programme en PDF et tarifs
- Bouton « Programme PDF » sur le programme public : document A4 de tout le programme publié (page de garde, journées, salles, modérateurs, communications, index des intervenants). Le navigateur propose « Enregistrer en PDF ».
- Visibilité : Administration > Configuration > « Programme complet en PDF » > « Bouton visible par le public ». Masqué, il reste visible pour les administrateurs connectés.
- v37 : Logistique des intervenants (visa, billet d'avion, transfert aéroport, hôtel : détails modifiables, lettre d'invitation pour visa FR/EN, listes d'hébergement et des billets/transferts en PDF et Excel, suivi des visas) ; rubrique Sponsors (paliers et conditions : montant, superficie, badges, atelier, symposium ; fiches sponsors, contrat de sponsoring PDF numéroté, grille des paliers, suivi contrat/paiement).
- v36 : Attestations — mention complémentaire par attestation (encadreur, co-encadreur, n° de poster…), imprimée sous le titre et affichée sur la page de vérification ; recherche par référence de résumé.
- v35 : rubrique « Comité d'organisation » — lien public à code pour que chaque membre enregistre ses coordonnées et sa photo, annuaire admin (photos, export CSV, copie dans le livret PDF).
- v34 : Attestations › liste des participants : import direct d'un fichier Excel (.xlsx) ou CSV, colonne « A participé » reconnue (seuls les « Oui » sont retenus).
- v33 : Attestations — colonne WhatsApp (même texte que l'e-mail, numéro au format international, suivi « ouvert »).
- v32 : adresse e-mail des intervenants modifiable d'un clic (Intervenants, Évaluation posters, Attestations).
- v31 : envois d'e-mails espacés (2,5 s entre paquets de 5).
- v30 : Attestations — envoi direct individuel ou groupé (cocher, 50 premières non envoyées), statut d'envoi par attestation (non envoyé / envoyé / échec) et filtre, colonne Jury pour les posters (présent / absent / note) et filtre, import de la liste des participants effectifs (n°, e-mail, téléphone ou nom) ; programme public sans grisé ; bandeau rouge « Merci pour votre participation » après le congrès.
- v29 : programme public et PDF servis via le cache CDN de Vercel (lectures Upstash fortement réduites).
- v28 : Communication — filtres « Résultats du jury » pour les présentateurs de posters (présence, note minimale, n premiers), liste des destinataires avec colonnes Poster / Présence / Note / Rang, variables {presence_poster} {note_poster} {rang_poster}, modèle « Posters · résultat du jury ».
- v27 : attestations — ligne des co-auteurs (petite taille) sous le nom, tirée du champ Auteurs des résumés (cache) ; mention imprimée « Président de la FAP : » et croix (+) retirées des modèles, remplacées par la signature électronique ; sessions passées grisées (avant la ligne rouge).
- v26 : une attestation par communication (orateur : par conférence ; poster : par poster ; modérateur : par session), regroupées dans un seul e-mail par personne ; signature électronique (signataire réglable) + QR code renvoyant à une page de vérification (nom, titre, session du programme en ligne, lien ?session=…).
- v25 : attestations orateur et communication affichée : nom + titre de la communication (sans référence de résumé) ; motif d'échec d'envoi des e-mails affiché en clair.
- v24 : numéro de version affiché dans l'admin (sous « Connecté »).
- v23 : motif du PDF sans les croix (+).
- v22 : PDF aux couleurs de l'affiche 10·CNFAP (bordeaux, motif, logos, photo du Sheraton) ; rubrique admin « Attestations » (téléchargement individuel ou groupé, lien, envoi par e-mail) ; liens d'attestation et d'évaluation en ?attestation=… (robustes dans les messageries) ; onglet « Sessions proposées » rétabli ; service worker : scripts toujours rechargés depuis le réseau.
- v21 : attestations (participation, orateur, modérateur, communication affichée) sur les modèles FAP, lien personnel signé par e-mail (PDF A4 paysage) ; bandeau « programme définitif » retiré ; encadré déjeuner en rouge (horaires mis en avant) ; publication directe : enregistrer une session publiée la republie aussitôt, bouton « Enregistrer et publier », bouton « Publier les sessions validées / modifiées ».
- v20 : modérateur + orateur dans une même session acceptés sans alerte ; sessions de plus de 1 h 30 acceptées (dépassement = simple alerte, non bloquante) ; bouton « Reporter » (décaler de x min ou changer de jour) dans Sessions ; jury des posters : champ « Évaluateurs » des sessions posters, lien personnel signé (#eval/…) pour noter présent/absent + note /20, onglet admin « Évaluation posters » (liens, avancement, classement décroissant, export CSV, ouverture/clôture), modèle d'e-mail aux évaluateurs.
- v19 : horaires du déjeuner (servi 11h30–14h30, pause du programme 12h30–13h30) réglables dans Configuration › Déjeuner, affichés sur le programme public, la grille, l'inscription et le PDF.
- v18 : sessions posters exclues des conflits ; bouton « cérémonie de clôture » (toutes salles fermées à partir de 17 h) ; mention programme provisoire / définitif (définitif dès la veille) ; synopsis PDF avec intitulés complets ; lieu Hôtel Sheraton Club des Pins, Alger ; symposium à plusieurs intervenants ; doublons d'inscription signalés ; ligne rouge « maintenant » + bandeau En direct (simulation d'heure dans l'aperçu) ; modèles d'e-mails aux modérateurs (désignation, respect du temps, synthèse des recommandations).
- v17 : livret PDF — page de garde avec haut patronage (ministères), mot du président, bureau et comités, page des sponsors par palier (logos du plus grand au plus petit), tout se saisit dans Configuration › Livret PDF ; synopsis redessiné (une page par jour, texte centré dans les cases) ; programme détaillé par salle et par demi-journée (une page chacune), posters à la fin (une session par page) ; colonne N° élargie dans la liste des participants.
- v16 : Inscriptions › onglets « Statistiques » (indicateurs, évolution, catégorie × formule, profession, wilaya, paiements, présence, export CSV) et « Communication » (e-mails personnalisés par groupe, personnes choisies ou adresses libres, modèles, variables {prenom}, {badge}…, test, envoi par paquets avec suivi, historique). Nécessite la mise à jour de api/index.js de la plateforme des résumés (action programmeMailBatch) ; à défaut, envoi un par un.
- v15 : lieu « Centre International de Conférences » remplacé par « Alger » partout (y compris dans les données déjà enregistrées).
- v14 : deux formules d'inscription (sans déjeuner / avec déjeuner J1 + J2), choix obligatoire dans le formulaire ; grille à deux colonnes ; compteur « avec déjeuner » et colonne « Formule » dans l'export CSV.

## v10 — Sessions posters
- Nouveau format « Session posters » (code P01, P02…), en parallèle des salles et de l'auditorium.
- Configuration > Salles : « + Ajouter l'espace posters » (ou une autre salle) ; une piste sans session peut être supprimée.
- Constructeur : cliquer dans la colonne « Espace posters » > Session posters. Coller les références (FAP10-0078, 0147…) puis « Importer ces posters », ou « Sessions posters du comité… » pour importer d'un coup une session poster de la plateforme des résumés (jusqu'à 150 posters). Titre, présentateur et référence sont remplis ; « Numéroter les panneaux » attribue P01-01, P01-02…
- Programme public, fiche de session et PDF : liste des posters avec panneau, référence, titre et présentateur.

## v11 — Import des posters par session, inscription
- Session posters : taper « SP01 » (numéro de session de la plateforme des résumés) ramène tous ses posters ; on peut combiner avec des références individuelles (« SP01 FAP10-0078 0147 »).
- Inscription : le participant coche d'abord sa catégorie (étudiant, membre FAP, communicant poster, communicant oral, non membre) ; téléphone et « WhatsApp sur ce numéro ? » obligatoires (autre numéro WhatsApp facultatif) ; la grille des tarifs est affichée en bas de page.
- Administration > Inscriptions : WhatsApp visible dans la liste, modifiable dans la fiche, et exporté (colonnes WhatsApp, Autre n° WhatsApp, Catégorie d'inscription).

## v12 — Aperçu public et programme PDF à la charte FAP
- Administration > « Aperçu & PDF » : aperçu public de tout le programme (programme publié, ou tout le programme y compris les sessions non encore publiées, signalées), avec les mêmes vues et filtres que le site public.
- « Générer le PDF » : document A4 à la charte FAP (page de garde bleu FAP avec logo et filet or, programme en bref, détail jour par jour, posters, index des intervenants, en-tête et pied de page FAP). Le PDF est enregistré sur la plateforme (Upstash).
- « Visible par le public » : le bouton « Programme PDF ⤓ » apparaît alors sur le programme public et ouvre le PDF enregistré (lien direct : /api?pdf=1). « Régénérer le PDF » remplace la version en ligne.
- Le générateur (pdfmake) est chargé depuis cdnjs, ou jsDelivr en secours.

## v13 — Structure du PDF
1. Page de garde FAP. 2. Le congrès en chiffres (journées, salles, sessions, communications orales, posters, intervenants ; par format, par journée, par thématique).
3. Synopsis : une page paysage par journée, salles en colonnes et heures en lignes, avec code et titre de chaque session (taille du texte réduite automatiquement si la journée est très chargée).
4. Communications orales et sessions scientifiques (jour par jour). 5. Sessions posters. 6. Liste des participants : Prénom NOM sans titre, ordre alphabétique du nom, établissement, rôles et sessions.
