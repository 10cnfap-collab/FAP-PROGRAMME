/**
 * FAP — Plateforme de gestion du programme scientifique
 * Noyau partagé (navigateur + serveur Vercel) : modèle, règles, conflits, publication.
 *
 * Le même code tourne :
 *   - dans le navigateur (mode démo, stockage local) via window.PROG ;
 *   - sur le serveur (api/index.js) via require('../lib/programme.js').
 * Les règles de publication et de conflit sont donc identiques partout,
 * et c'est toujours le serveur qui fait foi en production.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PROG = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ======================= Référentiels ======================= */
  const STATUS = {
    brouillon:      { label: 'Brouillon',                  order: 0 },
    en_preparation: { label: 'En préparation',             order: 1 },
    a_valider:      { label: 'À valider',                  order: 2 },
    valide:         { label: 'Validé',                     order: 3 },
    publie:         { label: 'Publié',                     order: 4 },
    modifie:        { label: 'Modifié après publication',  order: 5 },
    annule:         { label: 'Annulé',                     order: 6 },
    archive:        { label: 'Archivé',                    order: 7 }
  };
  const TYPES = {
    lectures:  { label: 'Session scientifique',  short: 'Conférences', color: '#2855A6' },
    panel:     { label: 'Panel scientifique',    short: 'Panel',       color: '#6B3FA0' },
    workshop:  { label: 'Atelier',               short: 'Atelier',     color: '#00A6A6' },
    symposium: { label: 'Symposium sponsorisé',  short: 'Symposium',   color: '#C9A45C' },
    break:     { label: 'Pause',                 short: 'Pause',       color: '#8A94A6' },
    ceremony:  { label: 'Cérémonie / événement', short: 'Cérémonie',   color: '#142B49' },
    posters:   { label: 'Session posters',       short: 'Posters',     color: '#2E7D4F' }
  };
  const CEREMONY_KINDS = ['Cérémonie officielle', 'Allocution d\'ouverture', 'Inauguration officielle', 'Allocutions institutionnelles',
    'Remise de distinctions', 'Prix scientifiques', 'Présentation institutionnelle', 'Séance plénière spéciale', 'Pause networking', 'Cérémonie de clôture'];
  const SPONSOR_STATUS = { disponible: 'Disponible', reserve: 'Réservé', attribue: 'Attribué' };
  const TITLES = ['Pr', 'Dr', 'M.', 'Mme'];
  const LIVE = ['publie', 'modifie'];
  const INACTIVE = ['annule', 'archive'];

  /* ======================= Temps ======================= */
  const toMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : NaN; };
  const fromMin = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  const dur = s => toMin(s.end) - toMin(s.start);
  const overlap = (a, b) => a.day === b.day && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);
  /** Date et heure actuelles dans le fuseau du congrès, indépendamment du fuseau de l'appareil. */
  function nowIn(tz) {
    const p = new Intl.DateTimeFormat('fr-CA', { timeZone: tz || 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).reduce((o, x) => (o[x.type] = x.value, o), {});
    return { day: `${p.year}-${p.month}-${p.day}`, min: (+p.hour) * 60 + (+p.minute) };
  }

  /* ======================= Configuration par défaut ======================= */
  const THEMES = ['Pharmacie clinique et hospitalière', 'Officine et soins pharmaceutiques', 'Industrie pharmaceutique et biotechnologies',
    'Réglementation et économie de la santé', 'Biologie clinique et toxicologie', 'Pharmacologie et pharmacovigilance',
    'Sciences pharmaceutiques', 'Santé publique et prévention', 'Dermopharmacie et cosmétologie', 'Santé numérique et intelligence artificielle'];
  const TEMPLATE = [
    { start: '09:00', end: '10:30', kind: 'session',   label: 'Session scientifique 1' },
    { start: '10:30', end: '10:50', kind: 'symposium', label: 'Symposium sponsor 1' },
    { start: '10:50', end: '11:20', kind: 'break',     label: 'Pause-café' },
    { start: '11:20', end: '12:50', kind: 'session',   label: 'Session scientifique 2' },
    { start: '12:50', end: '13:10', kind: 'symposium', label: 'Symposium sponsor 2' },
    { start: '13:10', end: '14:10', kind: 'break',     label: 'Déjeuner' },
    { start: '14:10', end: '15:40', kind: 'session',   label: 'Session scientifique 3' },
    { start: '15:40', end: '16:00', kind: 'symposium', label: 'Symposium sponsor 3' },
    { start: '16:00', end: '16:30', kind: 'break',     label: 'Pause-café' },
    { start: '16:30', end: '18:00', kind: 'session',   label: 'Session scientifique 4' },
    { start: '18:00', end: '18:20', kind: 'symposium', label: 'Symposium sponsor 4 (optionnel)' }
  ];
  function defaultCongress() {
    return {
      id: 'fap10', version: 1, lunchInfo: { show: true, from: '11:30', to: '14:30', pauseFrom: '12:30', pauseTo: '13:30' },
      name: '10e Congrès de la Fédération Algérienne de Pharmacie', short: '10e Congrès FAP',
      city: 'Alger', venue: 'Hôtel Sheraton Club des Pins', country: 'Algérie', timezone: 'Africa/Algiers', locale: 'fr',
      days: [{ date: '2026-12-22', label: 'Jour 1' }, { date: '2026-12-23', label: 'Jour 2' }],
      rooms: [
        { id: 'R1', name: 'Auditorium Djamila', main: true },
        { id: 'R2', name: 'Salle A' }, { id: 'R3', name: 'Salle B' }, { id: 'R4', name: 'Salle C' }, { id: 'R5', name: 'Salle D' }
      ],
      dayStart: '08:30', dayEnd: '20:30',
      blocks: [{ id: 'BL1', day: '2026-12-22', from: '16:30', to: '20:30', rooms: ['R2', 'R3', 'R4', 'R5'],
        label: 'Séquence plénière et cérémonie d\'ouverture — Auditorium Djamila' }],
      template: TEMPLATE.map(x => Object.assign({}, x)),
      themes: THEMES.slice(),
      proposalsOpen: true, sections: []
    };
  }

  /* ======================= Personnes et typographie ======================= */
  const PARTICLES = new Set(['de', 'du', 'des', 'd', 'la', 'le', 'les', 'et', 'en', 'à', 'au', 'aux', 'l']);
  const ACRONYMS = new Set(['CHU', 'EHS', 'EPH', 'EPSP', 'USTHB', 'USS', 'CNRS', 'INSP', 'IPA', 'LNCPP', 'ANPP', 'CAP', 'CNT', 'FAP', 'SATOX', 'ASCO', 'ASPEC', 'OMS', 'PCH', 'UFAS', 'UMMTO', 'UMBB', 'CRBT']);
  const ACCENTS = { UNIVERSITE: 'Université', FACULTE: 'Faculté', HOPITAL: 'Hôpital', SANTE: 'Santé', ECOLE: 'École', CENTRE: 'Centre',
    PHARMACIE: 'Pharmacie', MEDECINE: 'Médecine', SCIENCES: 'Sciences', LABORATOIRE: 'Laboratoire', INSTITUT: 'Institut', SERVICE: 'Service',
    TOXICOLOGIE: 'Toxicologie', SPECIALISE: 'spécialisé', ETABLISSEMENT: 'Établissement', PUBLIC: 'public', HOSPITALIER: 'hospitalier' };
  const cap = w => w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
  const capName = w => w.split('-').map(p => p.split('\'').map((q, i, arr) => (i < arr.length - 1 && q.length <= 2) ? q.toLowerCase() : cap(q)).join('\'')).join('-');
  /** Propose une forme normalisée d'un nom : « dr MOHAMED benali » → « Dr Mohamed Benali ». Ne modifie jamais sans confirmation. */
  function suggestName(raw) {
    let s = String(raw || '').replace(/\s+/g, ' ').replace(/\s*([,;])\s*/g, '$1 ').trim().replace(/[.,;]+$/, '');
    if (!s) return '';
    return s.split(' ').map((w, i) => {
      const l = w.toLowerCase().replace(/\.$/, '');
      if (i === 0 && ['dr', 'docteur'].includes(l)) return 'Dr';
      if (i === 0 && ['pr', 'prof', 'professeur'].includes(l)) return 'Pr';
      if (i > 0 && PARTICLES.has(l)) return l;
      return capName(w);
    }).join(' ');
  }
  /** Propose une forme normalisée d'un établissement, en préservant les sigles connus. */
  function suggestInstitution(raw) {
    let s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    s = s.replace(/\b([DL])\s+(?=[AEIOUYÉH])/gi, (m, l) => l + '\'');
    return s.split(' ').map((w, i) => {
      const bare = w.replace(/[(),.]/g, '');
      if (ACRONYMS.has(bare.toUpperCase()) && bare === bare.toUpperCase()) return w;
      if (/^[dl]'/i.test(w)) return w.charAt(0).toLowerCase() + '\'' + cap(w.slice(2));
      const up = bare.toUpperCase();
      if (ACCENTS[up]) return w.replace(bare, i === 0 ? cap(ACCENTS[up]) : ACCENTS[up]);
      if (i > 0 && PARTICLES.has(bare.toLowerCase())) return w.toLowerCase();
      if (bare === bare.toUpperCase() && bare.length <= 4 && /[A-Z]/.test(bare)) return w;
      return w === w.toUpperCase() || w === w.toLowerCase() ? capName(w) : w;
    }).join(' ');
  }
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
  const displayName = p => p ? [p.title, p.firstName, p.lastName].filter(Boolean).join(' ') : '';
  /** Doublons probables : même e-mail, ou même prénom + nom (insensible aux accents et à la casse). */
  function duplicates(persons) {
    const out = [], seen = {};
    persons.forEach(p => {
      const keys = [];
      if (p.email) keys.push('e:' + p.email.trim().toLowerCase());
      if (p.firstName && p.lastName) keys.push('n:' + norm(p.firstName) + '|' + norm(p.lastName));
      keys.forEach(k => { if (seen[k] && seen[k] !== p.id) out.push({ a: seen[k], b: p.id, reason: k[0] === 'e' ? 'Même adresse e-mail' : 'Même prénom et nom' }); else seen[k] = p.id; });
    });
    const uniq = {}; return out.filter(d => { const k = [d.a, d.b].sort().join('|'); return uniq[k] ? false : (uniq[k] = true); });
  }

  /* ======================= Sessions ======================= */
  const ROLE_FIELDS = { moderators: 'Modérateur', panelists: 'Panéliste', facilitators: 'Animateur', instructors: 'Formateur', speakers: 'Intervenant', evaluators: 'Évaluateur' };
  /** Toutes les personnes impliquées dans une session, avec leur rôle. */
  /* Symposium : plusieurs intervenants possibles (speakerIds) ; speakerId = premier, pour compatibilité */
  function symIds(sp) { const L = Array.isArray(sp && sp.speakerIds) ? sp.speakerIds : []; return [...new Set((L.length ? L : [sp && sp.speakerId]).filter(Boolean))]; }
  function peopleOf(s) {
    const out = [];
    Object.keys(ROLE_FIELDS).forEach(f => (s[f] || []).forEach(id => id && out.push({ id, role: ROLE_FIELDS[f] })));
    (s.lectures || []).forEach(l => l.speakerId && out.push({ id: l.speakerId, role: 'Orateur', lecture: l.title }));
    (s.posters || []).forEach(l => l.presenterId && out.push({ id: l.presenterId, role: 'Poster', lecture: l.title }));
    if (s.sponsor) symIds(s.sponsor).forEach(id => out.push({ id, role: 'Orateur (symposium)' }));
    return out;
  }
  function blankSession(type, day, roomId, start, end) {
    const s = { id: '', type, title: '', subtitle: '', description: '', theme: '', day, roomId: roomId || null, allRooms: false,
      start, end, status: 'brouillon', visible: true, moderators: [], notes: '', version: 0 };
    if (type === 'lectures') { s.lectures = [1, 2, 3].map(i => ({ id: 'L' + i, title: '', speakerId: '', duration: 20, abstractRef: '', visible: true })); s.discussion = 30; }
    if (type === 'panel') { s.panelists = []; }
    if (type === 'workshop') { s.facilitators = []; s.instructors = []; s.objectives = ''; s.audience = ''; s.capacity = ''; s.registration = false; s.logistics = ''; }
    if (type === 'symposium') { s.sponsor = { company: '', speakerId: '', presentationTitle: '', commercial: 'disponible', logo: '', detailsVisible: true }; }
    if (type === 'ceremony') { s.kind = 'Cérémonie officielle'; s.speakers = []; }
    if (type === 'break') { s.allRooms = true; s.roomId = null; }
    if (type === 'posters') { s.posters = []; }
    return s;
  }

  /* ======================= Analyse : conflits et complétude ======================= */
  /**
   * Retourne la liste des problèmes du programme.
   * level 'critique'  : bloque la publication ;
   * level 'alerte'    : à corriger, ne bloque pas.
   */
  function analyze(state) {
    const C = state.congress, P = {}; (state.persons || []).forEach(p => P[p.id] = p);
    const S = (state.sessions || []).filter(s => !INACTIVE.includes(s.status));
    const issues = [], push = (s, level, code, msg) => issues.push({ sessionId: s.id, level, code, message: msg });
    const roomName = id => ((C.rooms || []).find(r => r.id === id) || {}).name || id;
    const dayOk = d => (C.days || []).some(x => x.date === d);

    S.forEach(s => {
      const label = s.title || TYPES[s.type].label;
      if (!String(s.title || '').trim()) push(s, 'critique', 'titre', 'Titre obligatoire manquant.');
      if (!dayOk(s.day)) push(s, 'critique', 'jour', `La date ${s.day} ne fait pas partie du congrès.`);
      if (!(toMin(s.end) > toMin(s.start))) push(s, 'critique', 'horaire', 'Horaire invalide : la fin doit suivre le début.');
      if (!s.allRooms && !(C.rooms || []).some(r => r.id === s.roomId)) push(s, 'critique', 'salle', 'Salle non attribuée.');
      // Période bloquée (séquence plénière)
      (C.blocks || []).forEach(b => {
        if (s.type === 'break' || s.allRooms) return;
        if (b.day === s.day && (b.rooms || []).includes(s.roomId) && toMin(s.start) < toMin(b.to) && toMin(b.from) < toMin(s.end))
          push(s, 'critique', 'bloque', `${roomName(s.roomId)} est fermée de ${b.from} à ${b.to} (${b.label}).`);
      });
      // Durée et contenu par type
      const D = dur(s);
      if (s.type === 'posters') {
        const L = s.posters || [];
        if (!L.length) push(s, 'alerte', 'posters', 'Aucun poster dans la session.');
        const nt = L.filter(l => !String(l.title || '').trim()).length, np = L.filter(l => !l.presenterId).length;
        if (nt) push(s, 'alerte', 'conf', `${nt} poster(s) sans titre.`);
        if (np) push(s, 'alerte', 'orateur', `${np} poster(s) sans présentateur.`);
      }
      if (s.type === 'lectures') {
        const L = s.lectures || [];
        const used = L.reduce((t, l) => t + (+l.duration || 0), 0) + (+s.discussion || 0);
        if (used > D) push(s, 'alerte', 'duree', `Les conférences totalisent ${used} min pour un créneau de ${D} min : prolongez l'heure de fin si besoin.`);
        else if (used < D) push(s, 'alerte', 'duree', `${D - used} min non attribuées dans la session.`);
        if (!L.length) push(s, 'alerte', 'orateurs', 'Aucune conférence dans la session.');
        L.forEach((l, i) => {
          if (!String(l.title || '').trim()) push(s, 'alerte', 'conf', `Conférence ${i + 1} : titre manquant.`);
          if (!l.speakerId) push(s, 'alerte', 'orateur', `Conférence ${i + 1} : orateur non attribué.`);
        });
        if (!(s.moderators || []).length) push(s, 'alerte', 'moderateur', 'Aucun modérateur.');
        if ((s.moderators || []).length > 3) push(s, 'alerte', 'moderateur', 'Plus de trois modérateurs.');
      }
      if (s.type === 'panel') {
        if (!(s.panelists || []).length) push(s, 'alerte', 'panelistes', 'Aucun panéliste.');
        if (!(s.moderators || []).length) push(s, 'alerte', 'moderateur', 'Aucun modérateur.');
      }
      if (s.type === 'workshop' && !(s.facilitators || []).length) push(s, 'alerte', 'animateur', 'Aucun animateur d\'atelier.');
      if (s.type === 'symposium') {
        if (!s.sponsor || !s.sponsor.company) push(s, 'alerte', 'sponsor', 'En attente d\'attribution à un sponsor.');
        else if (!symIds(s.sponsor).length) push(s, 'alerte', 'orateur', 'Intervenant du symposium non désigné.');
      }
      (s.moderators || []).concat(s.panelists || [], s.facilitators || [], s.instructors || [], s.speakers || [], s.evaluators || []).forEach(id => {
        if (id && !P[id]) push(s, 'critique', 'personne', 'Une personne affectée n\'existe plus dans l\'annuaire.');
      });
      void label;
    });
    // Conflits entre sessions
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const a = S[i], b = S[j];
      if (!overlap(a, b)) continue;
      // Les sessions posters (espace d'exposition, présentations courtes) ne créent pas de conflit avec les autres activités.
      if (a.type === 'posters' || b.type === 'posters') continue;
      // Salle occupée deux fois
      if (!a.allRooms && !b.allRooms && a.roomId && a.roomId === b.roomId) {
        const lvl = 'critique', m = `Salle ${roomName(a.roomId)} réservée deux fois (${a.start}–${a.end} et ${b.start}–${b.end}).`;
        push(a, lvl, 'salle2', m); push(b, lvl, 'salle2', m);
      } else if (a.allRooms !== b.allRooms && (a.type === 'break' || b.type === 'break')) {
        const x = a.type === 'break' ? b : a, y = a.type === 'break' ? a : b;
        push(x, 'alerte', 'pause', `Chevauche « ${y.title || 'Pause'} » (${y.start}–${y.end}).`);
      }
      // Personne présente dans deux activités simultanées
      const pa = peopleOf(a), pb = peopleOf(b);
      pa.forEach(x => pb.forEach(y => {
        if (x.id !== y.id) return;
        const who = displayName(P[x.id]) || 'Une personne';
        push(a, 'critique', 'personne2', `${who} (${x.role.toLowerCase()}) est aussi ${y.role.toLowerCase()} dans « ${b.title || TYPES[b.type].label} » à la même heure.`);
        push(b, 'critique', 'personne2', `${who} (${y.role.toLowerCase()}) est aussi ${x.role.toLowerCase()} dans « ${a.title || TYPES[a.type].label} » à la même heure.`);
      }));
    }
    // Même personne deux fois dans une même session sur des rôles incompatibles : signalé seulement
    S.forEach(s => {
      const okPair = (a, b) => [a, b].includes('Modérateur') && [a, b].some(r => /Orateur|Intervenant|Panéliste/.test(r));
      const seen = {}; peopleOf(s).forEach(x => { if (seen[x.id] && x.role !== seen[x.id] && !okPair(x.role, seen[x.id])) push(s, 'alerte', 'double-role', `${displayName(P[x.id])} a deux rôles dans cette session (${seen[x.id].toLowerCase()} et ${x.role.toLowerCase()}).`); seen[x.id] = x.role; });
    });
    // Dédoublonnage des messages identiques
    const u = {}; return issues.filter(x => { const k = x.sessionId + '|' + x.message; return u[k] ? false : (u[k] = true); });
  }
  /** Indice de préparation d'une session (0–100), basé sur les champs requis selon son format. */
  function readiness(s) {
    const checks = [!!String(s.title || '').trim(), !!s.roomId || s.allRooms];
    if (s.type === 'lectures') { checks.push((s.moderators || []).length > 0); (s.lectures || []).forEach(l => checks.push(!!l.title, !!l.speakerId)); }
    if (s.type === 'panel') checks.push((s.moderators || []).length > 0, (s.panelists || []).length > 0, !!s.description);
    if (s.type === 'posters') { checks.push((s.posters || []).length > 0); (s.posters || []).forEach(l => checks.push(!!l.title, !!l.presenterId)); }
    if (s.type === 'workshop') checks.push((s.facilitators || []).length > 0, !!s.objectives, !!s.description);
    if (s.type === 'symposium') checks.push(!!(s.sponsor && s.sponsor.company), !!(s.sponsor && s.sponsor.speakerId), !!(s.sponsor && s.sponsor.presentationTitle));
    return Math.round(checks.filter(Boolean).length / checks.length * 100);
  }

  /* ======================= Numérotation des sessions ======================= */
  // S = sessions scientifiques (conférences, panels, ateliers) · SY = symposiums · C = cérémonies. Les pauses ne sont pas numérotées.
  const FAMILY = { lectures: 'S', panel: 'S', workshop: 'S', symposium: 'SY', ceremony: 'C', posters: 'P', break: '' };
  const familyOf = s => FAMILY[s.type] || '';
  const codeOf = s => (familyOf(s) && +s.num > 0) ? familyOf(s) + String(+s.num).padStart(2, '0') : '';
  function chronoSort(list, C) {
    const di = d => (C.days || []).findIndex(x => x.date === d), ri = r => (C.rooms || []).findIndex(x => x.id === r);
    return list.slice().sort((a, b) => di(a.day) - di(b.day) || toMin(a.start) - toMin(b.start) || ri(a.roomId) - ri(b.roomId));
  }
  /** Attribue un numéro aux sessions qui n'en ont pas (renumber = true : renumérote tout dans l'ordre chronologique). Retourne les sessions modifiées. */
  function assignNumbers(sessions, C, renumber) {
    const changed = [], active = sessions.filter(s => !INACTIVE.includes(s.status) && familyOf(s));
    ['S', 'SY', 'C'].forEach(f => {
      const fam = chronoSort(active.filter(s => familyOf(s) === f), C);
      if (renumber) fam.forEach((s, i) => { if (+s.num !== i + 1) { s.num = i + 1; changed.push(s); } });
      else { let max = Math.max(0, ...fam.map(s => +s.num || 0)); const seen = new Set();
        fam.forEach(s => { if (+s.num > 0 && !seen.has(+s.num)) { seen.add(+s.num); return; } s.num = ++max; changed.push(s); }); }
    });
    return changed;
  }
  /* ======================= Échange de contenu entre deux sessions ======================= */
  // Le créneau (jour, heure, salle, numéro) reste en place ; tout le reste (titre, format, intervenants, conférences…) est interverti.
  const SLOT_KEYS = ['id', 'num', 'day', 'start', 'end', 'roomId', 'allRooms', 'version', 'createdAt', 'createdBy', 'snapshot', 'publishedAt', 'publishedBy', 'updatedAt', 'updatedBy', 'status'];
  function swapContent(a, b) {
    const take = (slot, content) => {
      const o = {}; Object.keys(content).forEach(k => { if (!SLOT_KEYS.includes(k)) o[k] = JSON.parse(JSON.stringify(content[k])); });
      SLOT_KEYS.forEach(k => { if (k in slot) o[k] = slot[k]; });
      // Statut : un créneau déjà en ligne passe en « Modifié après publication » ; sinon le contenu garde son avancement (hors publication).
      o.status = slot.snapshot ? 'modifie' : (LIVE.includes(content.status) ? 'valide' : content.status);
      if (o.type === 'break') { o.allRooms = slot.allRooms; }
      return o;
    };
    return [take(a, b), take(b, a)];
  }
  /** Simule l'échange et compare les conflits avant / après. */
  function swapCheck(state, idA, idB) {
    const A = state.sessions.find(s => s.id === idA), B = state.sessions.find(s => s.id === idB);
    if (!A || !B) throw new Error('Session introuvable.');
    if (A.id === B.id) throw new Error('Choisissez deux sessions différentes.');
    if (A.type === 'break' || B.type === 'break') throw new Error('Les pauses ne peuvent pas être échangées.');
    if (INACTIVE.includes(A.status) || INACTIVE.includes(B.status)) throw new Error('Une session annulée ou archivée ne peut pas être échangée.');
    const [a2, b2] = swapContent(A, B);
    const after = Object.assign({}, state, { sessions: state.sessions.map(s => s.id === A.id ? a2 : s.id === B.id ? b2 : s) });
    const key = i => i.sessionId + '|' + i.message;
    const before = new Set(analyze(state).map(key));
    const touched = new Set([A.id, B.id]);
    const iss = analyze(after);
    // Conflits nouveaux concernant les deux créneaux, ou les sessions qui chevauchent avec eux
    const newCrit = iss.filter(i => i.level === 'critique' && !before.has(key(i)) && (touched.has(i.sessionId) || /même heure|réservée deux fois/.test(i.message)));
    const newWarn = iss.filter(i => i.level === 'alerte' && !before.has(key(i)) && touched.has(i.sessionId));
    const solved = analyze(state).filter(i => i.level === 'critique' && touched.has(i.sessionId) && !iss.some(j => key(j) === key(i)));
    return { a: a2, b: b2, newCrit, newWarn, solved };
  }

  /* ======================= Publication : instantané public ======================= */
  /**
   * Instantané public figé au moment de la publication.
   * Ne contient jamais : e-mail, téléphone, notes internes, statut commercial, éléments masqués.
   */
  function publicSnapshot(s, persons) {
    const P = {}; persons.forEach(p => P[p.id] = p);
    const pub = id => { const p = P[id]; if (!p) return null; if (p.visible === false) return { id: '', name: 'Intervenant à confirmer', institution: '', country: '' };
      return { id: p.id, name: displayName(p), title: p.title || '', institution: p.institution || '', country: p.country || '', specialties: p.specialties || '', bio: p.bioPublic ? (p.bio || '') : '' }; };
    const list = ids => (ids || []).map(pub).filter(Boolean);
    const o = { id: s.id, code: codeOf(s), type: s.type, title: s.title, subtitle: s.subtitle || '', description: s.description || '', theme: s.theme || '',
      day: s.day, start: s.start, end: s.end, roomId: s.roomId, allRooms: !!s.allRooms, moderators: list(s.moderators), publishedAt: new Date().toISOString() };
    if (s.type === 'lectures') { let t = toMin(s.start); o.lectures = (s.lectures || []).map(l => { const st = t; t += (+l.duration || 0); return l.visible === false ? null : { title: l.title, speaker: pub(l.speakerId), duration: +l.duration || 0, start: fromMin(st) }; }).filter(Boolean); o.discussion = +s.discussion || 0; }
    if (s.type === 'panel') o.panelists = list(s.panelists);
    if (s.type === 'posters') o.posters = (s.posters || []).filter(l => l.visible !== false).map(l => ({ ref: l.ref || '', board: l.board || '', title: l.title, presenter: pub(l.presenterId) }));
    if (s.type === 'workshop') Object.assign(o, { facilitators: list(s.facilitators), instructors: list(s.instructors), objectives: s.objectives || '', audience: s.audience || '', capacity: s.capacity || '', registration: !!s.registration });
    if (s.type === 'symposium') o.sponsor = s.sponsor && s.sponsor.company && s.sponsor.detailsVisible !== false
      ? { company: s.sponsor.company, presentationTitle: s.sponsor.presentationTitle || '', speaker: pub(s.sponsor.speakerId), speakers: list(symIds(s.sponsor)), logo: s.sponsor.logo || '' } : null;
    if (s.type === 'ceremony') Object.assign(o, { kind: s.kind || '', speakers: list(s.speakers) });
    return o;
  }

  /* ======================= Nettoyage des entrées ======================= */
  const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 500);
  const ids = v => Array.isArray(v) ? v.map(x => str(x, 40)).filter(Boolean).slice(0, 30) : [];
  const time = v => /^\d{2}:\d{2}$/.test(String(v)) && toMin(v) < 24 * 60 ? v : null;
  function cleanSession(i, C) {
    if (!TYPES[i.type]) throw new Error('Format de session inconnu.');
    const s = blankSession(i.type, str(i.day, 10), str(i.roomId, 10) || null, time(i.start), time(i.end));
    if (!s.start || !s.end) throw new Error('Horaire invalide (format HH:MM).');
    Object.assign(s, { id: str(i.id, 40), title: str(i.title, 250), subtitle: str(i.subtitle, 250), description: str(i.description, 4000), theme: str(i.theme, 200),
      status: STATUS[i.status] ? i.status : 'brouillon', visible: i.visible !== false, moderators: ids(i.moderators), notes: str(i.notes, 4000),
      version: +i.version || 0, allRooms: i.type === 'break' ? i.allRooms !== false : false, num: Math.max(0, Math.min(999, parseInt(i.num, 10) || 0)) });
    if (s.allRooms) s.roomId = null;
    if (s.type === 'lectures') { s.lectures = (Array.isArray(i.lectures) ? i.lectures : []).slice(0, 8).map((l, k) => ({ id: str(l.id, 20) || 'L' + (k + 1), title: str(l.title, 300), speakerId: str(l.speakerId, 40), duration: Math.max(0, Math.min(240, +l.duration || 0)), abstractRef: str(l.abstractRef, 40), visible: l.visible !== false })); s.discussion = Math.max(0, Math.min(240, +i.discussion || 0)); }
    if (s.type === 'panel') s.panelists = ids(i.panelists);
    if (s.type === 'posters') s.evaluators = ids(i.evaluators);
    if (s.type === 'posters') s.posters = (Array.isArray(i.posters) ? i.posters : []).slice(0, 150).map((l, k) => ({ id: str(l.id, 20) || 'PO' + (k + 1), ref: str(l.ref, 40).toUpperCase(), board: str(l.board, 10), title: str(l.title, 300), presenterId: str(l.presenterId, 40), visible: l.visible !== false }));
    if (s.type === 'workshop') Object.assign(s, { facilitators: ids(i.facilitators), instructors: ids(i.instructors), objectives: str(i.objectives, 3000), audience: str(i.audience, 500), capacity: str(i.capacity, 10), registration: !!i.registration, logistics: str(i.logistics, 3000) });
    if (s.type === 'symposium') { const p = i.sponsor || {}; const sids = symIds({ speakerIds: Array.isArray(p.speakerIds) ? p.speakerIds.map(x => str(x, 40)) : [], speakerId: str(p.speakerId, 40) }).slice(0, 8);
      s.sponsor = { company: str(p.company, 200), speakerId: sids[0] || '', speakerIds: sids, presentationTitle: str(p.presentationTitle, 300), commercial: SPONSOR_STATUS[p.commercial] ? p.commercial : 'disponible', logo: /^https:\/\//.test(p.logo || '') ? str(p.logo, 500) : '', detailsVisible: p.detailsVisible !== false }; }
    if (s.type === 'ceremony') { s.kind = str(i.kind, 100) || 'Cérémonie officielle'; s.speakers = ids(i.speakers); }
    if (C && !(C.days || []).some(d => d.date === s.day)) throw new Error('Jour hors des dates du congrès.');
    return s;
  }
  function cleanPerson(i) {
    const p = { id: str(i.id, 40), title: TITLES.includes(i.title) ? i.title : str(i.title, 20), firstName: str(i.firstName, 80), lastName: str(i.lastName, 80),
      displayAs: str(i.displayAs, 160), func: str(i.func, 160), institution: str(i.institution, 250), department: str(i.department, 250), affiliation: str(i.affiliation, 400),
      city: str(i.city, 80), country: str(i.country, 80) || 'Algérie', email: str(i.email, 160).toLowerCase(), phone: str(i.phone, 40), bio: str(i.bio, 3000), bioPublic: !!i.bioPublic,
      specialties: str(i.specialties, 300), visible: i.visible !== false, externalId: str(i.externalId, 60), version: +i.version || 0 };
    if (!p.firstName || !p.lastName) throw new Error('Prénom et nom obligatoires.');
    if (p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email)) throw new Error('Adresse e-mail non valide.');
    return p;
  }
  /* Livret PDF : patronage, mot du président, bureau / comités, sponsors par palier. Les images sont stockées à part (identifiants img_…). */
  const imgId = v => /^img_[a-z0-9]{6,40}$/.test(String(v || '')) ? String(v) : '';
  function cleanBooklet(b) {
    const o = b || {}, pr = o.president || {};
    const tiers = (Array.isArray(o.tiers) ? o.tiers : []).slice(0, 10).map((t, k) => ({ id: str(t.id, 12).replace(/[^a-z0-9_]/gi, '') || 'T' + (k + 1), name: str(t.name, 60) || 'Palier ' + (k + 1), size: Math.max(40, Math.min(240, Math.round(+t.size || 80))) }));
    return {
      patronageLabel: str(o.patronageLabel, 120),
      patronage: (Array.isArray(o.patronage) ? o.patronage : []).slice(0, 6).map(x => ({ name: str(x.name, 160), img: imgId(x.img) })).filter(x => x.name || x.img),
      president: { show: pr.show !== false, heading: str(pr.heading, 80), name: str(pr.name, 120), role: str(pr.role, 160), photo: imgId(pr.photo), text: String(pr.text || '').replace(/\r/g, '').slice(0, 9000) },
      groups: (Array.isArray(o.groups) ? o.groups : []).slice(0, 6).map(g => ({ title: str(g.title, 120), lines: String(g.lines || '').replace(/\r/g, '').split('\n').map(x => str(x, 200)).filter(Boolean).slice(0, 80).join('\n') })).filter(g => g.title || g.lines),
      tiers,
      sponsors: (Array.isArray(o.sponsors) ? o.sponsors : []).slice(0, 80).map(x => ({ name: str(x.name, 160), tier: str(x.tier, 12), img: imgId(x.img) })).filter(x => x.name || x.img),
      sponsorsTitle: str(o.sponsorsTitle, 120)
    };
  }
  /* ---- Évaluation des posters : chaque évaluateur (jury) note les posters des sessions auxquelles il est affecté ---- */
  function evalView(C, sessions, persons, pid) {
    const P = {}; (persons || []).forEach(p => P[p.id] = p);
    const me = P[pid]; if (!me) throw new Error('Lien d\'évaluation invalide.');
    const rn = id => ((C.rooms || []).find(r => r.id === id) || {}).name || '';
    const L = (sessions || []).filter(s => s.type === 'posters' && (s.evaluators || []).includes(pid)).sort((a, b) => a.day.localeCompare(b.day) || toMin(a.start) - toMin(b.start));
    return { evaluator: { id: pid, name: displayName(me) }, congress: { name: C.name, short: C.short }, open: C.posterEvalOpen !== false,
      sessions: L.map(s => ({ id: s.id, code: codeOf(s), title: s.title, day: s.day, start: s.start, end: s.end, room: rn(s.roomId) || 'Espace posters',
        posters: (s.posters || []).map(p => ({ id: p.id, ref: p.ref, board: p.board, title: p.title, presenter: P[p.presenterId] ? displayName(P[p.presenterId]) : '' })) })) };
  }
  /* Attestations : participation (inscrit), orateur, modérateur, communication affichée (poster) */
  const ATTEST = { participant: 'Attestation de participation', orateur: 'Attestation d\'orateur', moderateur: 'Attestation de modérateur', poster: 'Attestation de communication affichée' };
  const ATTEST_ROLES = { orateur: ['Orateur', 'Orateur (symposium)', 'Intervenant', 'Panéliste', 'Formateur', 'Animateur'], moderateur: ['Modérateur'], poster: ['Poster'] };
  /* Une attestation par communication : orateur → une par conférence (ou par session pour panel / atelier / symposium),
     poster → une par poster, modérateur → une par session modérée. Identifiant : personne_session_élément. */
  const cleanTitle = t => String(t || '').replace(/\b[A-Z]{2,6}\d{0,3}-\d{2,5}\b\s*[–—:-]?\s*/g, '').replace(/\s+/g, ' ').trim();
  const safeId = x => String(x || '').replace(/[^A-Za-z0-9-]/g, '');
  function attestUnits(kind, st) {
    const out = [], P = {}; (st.persons || []).forEach(p => P[p.id] = p);
    const rn = id => ((st.congress && st.congress.rooms) || []).find(r => r.id === id);
    const L = (st.sessions || []).filter(s => !INACTIVE.includes(s.status) && s.type !== 'break' && s.type !== 'ceremony').sort((a, b) => a.day.localeCompare(b.day) || toMin(a.start) - toMin(b.start));
    const add = (pid, s, cid, title, ref) => { const p = P[pid]; if (!p) return; out.push({ id: [safeId(pid), safeId(s.id), safeId(cid)].join('_'), pid, sid: s.id, cid: safeId(cid), ref: String(ref || '').toUpperCase(), last: p.lastName || '', first: p.firstName || '', name: [p.title, p.firstName, (p.lastName || '').toUpperCase()].filter(Boolean).join(' '), extra: title ? '« ' + title + ' »' : '', email: p.email || '',
      session: { code: codeOf(s), title: s.title || '', day: s.day, start: s.start, end: s.end, room: s.allRooms ? 'Toutes salles' : ((rn(s.roomId) || {}).name || '') } }); };
    L.forEach(s => {
      if (kind === 'orateur') {
        (s.lectures || []).forEach(l => l.speakerId && add(l.speakerId, s, l.id, cleanTitle(l.title), l.abstractRef));
        const seen = new Set((s.lectures || []).map(l => l.speakerId));
        peopleOf(s).filter(x => ['Orateur (symposium)', 'Intervenant', 'Panéliste', 'Formateur', 'Animateur'].includes(x.role) && !seen.has(x.id)).forEach(x => { seen.add(x.id); add(x.id, s, 'S', cleanTitle(s.title)); });
      }
      if (kind === 'poster') (s.posters || []).forEach(po => po.presenterId && add(po.presenterId, s, po.id, cleanTitle(po.title), po.ref));
      if (kind === 'moderateur') [...new Set(s.moderators || [])].forEach(pid => add(pid, s, 'M', cleanTitle(s.title)));
    });
    const seen = new Set(); return out.filter(u => !seen.has(u.id) && seen.add(u.id));
  }
  /* Co-auteurs (champ « Auteurs » du résumé, saisie libre) : on retire les indices d'affiliation et l'auteur présentateur */
  function coauthorLine(raw, last, first) {
    const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
    let t = String(raw || '').replace(/[\u00B9\u00B2\u00B3\u2070-\u2079*†‡]+/g, ',').replace(/\(\s*\d+(\s*,\s*\d+)*\s*\)/g, ',').replace(/(?<=[A-Za-zÀ-ÿ.])\d+(,\d+)*/g, ',');
    let L = t.split(/\s*[,;\/\n]+\s*|\s+et\s+|\s+and\s+/i).map(x => x.replace(/\s+/g, ' ').trim().replace(/^(et|and)\s+/i, '')).filter(x => x && /[A-Za-zÀ-ÿ]/.test(x));
    const ln = norm(last); if (ln) { const i = L.findIndex(x => norm(x).includes(ln)); if (i >= 0) L.splice(i, 1); }
    L = [...new Set(L)].slice(0, 12);
    return L.length ? 'Co-auteur' + (L.length > 1 ? 's' : '') + ' : ' + L.join(', ') : '';
  }
  function attestInfo(kind, id, st, reg) {
    if (!ATTEST[kind]) throw new Error('Type d\'attestation inconnu.');
    if (kind === 'participant') { if (!reg || reg.status === 'annulee') throw new Error('Inscription introuvable.'); return { kind, title: ATTEST[kind], name: [reg.title, reg.firstName, (reg.lastName || '').toUpperCase()].filter(Boolean).join(' '), extra: '', ref: reg.id }; }
    const u = attestUnits(kind, st);
    if (String(id).includes('_')) { const x = u.find(y => y.id === id); if (!x) throw new Error('Cette communication n\'est plus au programme sous ce nom : attestation non valable.'); return { kind, title: ATTEST[kind], name: x.name, extra: x.extra, session: x.session, sid: x.sid, ref: x.ref, last: x.last, first: x.first }; }
    // Anciens liens (une attestation par personne)
    const mine = u.filter(y => y.pid === id); if (!mine.length) throw new Error('Cette personne n\'a pas ce rôle dans le programme.');
    return { kind, title: ATTEST[kind], name: mine[0].name, extra: mine.slice(0, 2).map(y => y.extra).filter(Boolean).join(' ; '), session: mine[0].session, sid: mine[0].sid };
  }
  function cleanGrade(g) {
    g = g || {}; const present = g.present === true ? true : g.present === false ? false : null;
    let score = g.score === '' || g.score == null ? null : Math.round(Number(String(g.score).replace(',', '.')) * 4) / 4;
    if (score != null && !(score >= 0 && score <= 20)) throw new Error('La note doit être comprise entre 0 et 20.');
    if (present !== true) score = null;
    return { present, score, comment: str(g.comment, 600) };
  }
  function cleanCongress(i, prev) {
    const c = Object.assign(defaultCongress(), prev || {});
    ['name', 'short', 'city', 'venue', 'country'].forEach(k => { if (k in i) c[k] = k === 'venue' ? str(i[k], 200) : str(i[k], 200) || c[k]; });
    fixVenue(c);
    if (Array.isArray(i.days)) { const d = i.days.filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.date)).slice(0, 7).map(x => ({ date: x.date, label: str(x.label, 40) })); if (d.length) c.days = d; }
    if (Array.isArray(i.rooms)) { const r = i.rooms.slice(0, 12).map((x, k) => ({ id: str(x.id, 10) || 'R' + (k + 1), name: str(x.name, 80) || 'Salle ' + (k + 1), main: !!x.main })); if (r.length) c.rooms = r; }
    if (Array.isArray(i.blocks)) c.blocks = i.blocks.slice(0, 20).filter(b => time(b.from) && time(b.to)).map((b, k) => ({ id: str(b.id, 10) || 'BL' + (k + 1), day: str(b.day, 10), from: b.from, to: b.to, rooms: ids(b.rooms), label: str(b.label, 200) }));
    if (Array.isArray(i.template)) c.template = i.template.slice(0, 30).filter(t => time(t.start) && time(t.end)).map(t => ({ start: t.start, end: t.end, kind: ['session', 'symposium', 'break'].includes(t.kind) ? t.kind : 'session', label: str(t.label, 120) }));
    if (Array.isArray(i.themes)) c.themes = i.themes.map(t => str(t, 200)).filter(Boolean).slice(0, 40);
    if ('proposalsOpen' in i) c.proposalsOpen = !!i.proposalsOpen;
    if ('pdfPublic' in i) c.pdfPublic = !!i.pdfPublic;
    if (Array.isArray(i.sections)) c.sections = i.sections.map(t => str(t, 120)).filter(Boolean).slice(0, 80);
    if (time(i.dayStart)) c.dayStart = i.dayStart; if (time(i.dayEnd)) c.dayEnd = i.dayEnd;
    if (i.reg && typeof i.reg === 'object') c.reg = cleanRegConfig(i.reg);
    if (i.booklet && typeof i.booklet === 'object') c.booklet = cleanBooklet(i.booklet);
    if (i.attestSign && typeof i.attestSign === 'object') { const a = i.attestSign; c.attestSign = { on: a.on !== false, name: str(a.name, 120) || 'Pr Selka Mohammed Adil', role: str(a.role, 160) || 'Président de la Fédération Algérienne de Pharmacie' }; }
    if ('autoRepublish' in i) c.autoRepublish = i.autoRepublish !== false;
    if ('posterEvalOpen' in i) c.posterEvalOpen = i.posterEvalOpen !== false;
    if (i.lunchInfo && typeof i.lunchInfo === 'object') { const l = i.lunchInfo; c.lunchInfo = { show: l.show !== false, from: time(l.from) || '11:30', to: time(l.to) || '14:30', pauseFrom: time(l.pauseFrom) || '', pauseTo: time(l.pauseTo) || '' }; }
    c.version = (prev && prev.version || 0) + 1;
    return c;
  }


  /* ======================= Inscriptions au congrès ======================= */
  const REG_CATEGORIES = ['Pharmacien d\'officine', 'Pharmacien hospitalier', 'Enseignant-chercheur', 'Résident', 'Pharmacien de l\'industrie', 'Biologiste', 'Médecin', 'Autre professionnel de santé', 'Étudiant', 'Autre'];
  /** Tarifs : la personne paie le moins cher des tarifs auxquels elle a droit. */
  const REG_TARIFS = { standard: 'Non membre', membre: 'Membre FAP', poster: 'Communicant poster', oral: 'Communicant oral', etudiant: 'Étudiant', boursier: 'Boursier' };
  const REG_PAY_MODES = { especes: 'Espèces', virement: 'Virement', ccp: 'CCP', cheque: 'Chèque', gratuit: 'Gratuit' };
  function regConfig(c) { return cleanRegConfig((c && c.reg) || {}); }
  function cleanRegConfig(r) {
    /* Grille 2026 (v3) — deux formules : sans déjeuner / avec déjeuner J1 + J2.
       Étudiant, membre FAP, communicant poster : 2000 / 4000 DA ; non membre : 3000 / 5000 DA ; communicant oral et boursier : gratuit.
       Les réglages enregistrés avant la v3 sont remplacés par cette grille. */
    const d = { standard: 3000, membre: 2000, poster: 2000, oral: 0, etudiant: 2000, boursier: 0 },
      dl = { standard: 5000, membre: 4000, poster: 4000, oral: 0, etudiant: 4000, boursier: 0 }, f = {}, fl = {}, old = !(+r.feesV >= 3);
    const pick = (src, k, def) => { const v = old ? null : src && src[k]; return v === '' || v == null || !(+v >= 0) ? def : Math.round(+v); };
    Object.keys(d).forEach(k => { f[k] = pick(r.fees, k, d[k]); fl[k] = pick(r.feesLunch, k, dl[k]); });
    return { open: r.open !== false, fees: f, feesLunch: fl, feesV: 3, lunchLabel: str(r.lunchLabel, 60) || 'Déjeuner J1 + J2', currency: str(r.currency, 10) || 'DA',
      payInfo: str(r.payInfo, 600) || 'Le règlement se fait à l\'accueil du congrès (espèces), sur présentation de votre badge. Membres FAP et étudiants : présentez votre carte.' };
  }
  /** Calcule le tarif d'une inscription : { key, label, amount }. */
  /** Catégorie d'inscription cochée par le participant (détermine le tarif, avec la décision du résumé pour les communicants). */
  const REG_TYPES = { etudiant: 'Étudiant', membre: 'Membre FAP', poster: 'Communicant poster', oral: 'Communicant oral', standard: 'Non membre' };
  function regTarif(r, cfg) {
    const F = r.lunch ? cfg.feesLunch : cfg.fees, c = [['standard', F.standard]];
    if (r.category === 'Étudiant' || r.regType === 'etudiant') c.push(['etudiant', F.etudiant]);
    if (r.member || r.regType === 'membre') c.push(['membre', F.membre]);
    if (r.decision === 'poster') c.push(['poster', F.poster]);
    if (r.decision === 'orale') c.push(['oral', F.oral]);
    if (r.bourse) c.push(['boursier', F.boursier]);
    const order = ['boursier', 'etudiant', 'oral', 'poster', 'membre', 'standard'];
    c.sort((a, b) => a[1] - b[1] || order.indexOf(a[0]) - order.indexOf(b[0]));
    return { key: c[0][0], label: REG_TARIFS[c[0][0]] + (r.lunch ? ' · avec déjeuner' : ' · sans déjeuner'), amount: c[0][1], lunch: !!r.lunch };
  }
  function cleanRegInput(i) {
    i = i || {};
    const r = { title: TITLES.includes(i.title) ? i.title : '', firstName: suggestName(str(i.firstName, 80)), lastName: str(i.lastName, 80).toUpperCase(),
      email: str(i.email, 160).toLowerCase(), phone: str(i.phone, 40), category: REG_CATEGORIES.includes(i.category) ? i.category : '',
      institution: str(i.institution, 250), wilaya: str(i.wilaya, 80), member: !!i.member || i.regType === 'membre', memberNo: str(i.memberNo, 40), abstractRef: str(i.abstractRef, 40).toUpperCase(),
      regType: REG_TYPES[i.regType] ? i.regType : '', lunch: i.lunch === true || i.lunch === 'oui', lunchChoice: i.lunch === true || i.lunch === 'oui' ? 'oui' : i.lunch === false || i.lunch === 'non' ? 'non' : '', whatsapp: ['oui', 'non'].includes(i.whatsapp) ? i.whatsapp : '', whatsappNo: str(i.whatsappNo, 40) };
    if (r.whatsapp === 'oui') r.whatsappNo = '';
    if (!r.firstName || !r.lastName) throw new Error('Prénom et nom obligatoires.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(r.email)) throw new Error('Adresse e-mail invalide.');
    if (!r.category) throw new Error('Choisissez votre catégorie professionnelle.');
    if (!r.institution) throw new Error('Établissement obligatoire.');
    return r;
  }
  const regToken = () => { let t = ''; const g = typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.getRandomValues;
    if (g) { const b = new Uint8Array(12); globalThis.crypto.getRandomValues(b); b.forEach(x => t += x.toString(16).padStart(2, '0')); }
    else for (let k = 0; k < 24; k++) t += Math.floor(Math.random() * 16).toString(16);
    return t; };
  /** Ce que le participant voit sur son badge (aucune donnée de contact). */
  const badgeView = (r, C) => ({ code: r.id, token: r.token, title: r.title, firstName: r.firstName, lastName: r.lastName, category: r.category, institution: r.institution,
    tarif: r.tarifLabel, amount: r.amount, lunch: !!r.lunch, lunchLabel: regConfig(C).lunchLabel, currency: regConfig(C).currency, paid: !!r.paid, abstractRef: r.abstractRef, decision: r.decision, status: r.status,
    congress: { name: C.name, short: C.short, venue: C.venue, city: C.city, days: C.days }, payInfo: regConfig(C).payInfo });

  /* ======================= Propositions des présidents de section ======================= */
  const PROPOSAL_TYPES = ['lectures', 'panel', 'workshop'];
  const PROPOSAL_STATUS = { nouvelle: 'Nouvelle', importee: 'Importée au programme', refusee: 'Non retenue' };
  const okEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
  function cleanPersonInput(i, label, needEmail) {
    i = i || {};
    const p = { title: TITLES.includes(i.title) ? i.title : str(i.title, 20), firstName: str(i.firstName, 80), lastName: str(i.lastName, 80), func: str(i.func, 160),
      institution: str(i.institution, 250), city: str(i.city, 80), country: str(i.country, 80) || 'Algérie', email: str(i.email, 160).toLowerCase(), phone: str(i.phone, 40), whatsapp: i.whatsapp === 'Oui' ? 'Oui' : i.whatsapp === 'Non' ? 'Non' : '' };
    if (!p.firstName || !p.lastName) throw new Error(label + ' : prénom et nom obligatoires.');
    if (!p.institution) throw new Error(label + ' : établissement obligatoire.');
    if (needEmail && !p.email) throw new Error(label + ' : adresse e-mail obligatoire.');
    if (p.email && !okEmail(p.email)) throw new Error(label + ' : adresse e-mail non valide.');
    return p;
  }
  function cleanProposal(i, C) {
    i = i || {};
    if (!PROPOSAL_TYPES.includes(i.type)) throw new Error('Choisissez le format de la session.');
    const pr = { section: str(i.section, 120), president: cleanPersonInput(i.president, 'Président de section', true), type: i.type,
      title: str(i.title, 250), theme: str(i.theme, 200), description: str(i.description, 3000), preferredDay: str(i.preferredDay, 10),
      preferredPeriod: ['matin', 'apres-midi', ''].includes(i.preferredPeriod) ? i.preferredPeriod : '', comment: str(i.comment, 2000),
      moderators: [], lectures: [], discussion: 0, panelists: [], facilitators: [], instructors: [], objectives: '', audience: '', capacity: '' };
    if (!pr.section) throw new Error('Indiquez votre section.');
    if (!pr.title) throw new Error('Le titre de la session est obligatoire.');
    if (!pr.president.phone) throw new Error('Président de section : téléphone obligatoire.');
    const list = (arr, label, max) => (Array.isArray(arr) ? arr : []).slice(0, max).map((x, k) => cleanPersonInput(x, label + ' ' + (k + 1), false));
    if (pr.type !== 'workshop') { pr.moderators = list(i.moderators, 'Modérateur', 3); if (!pr.moderators.length) throw new Error('Indiquez au moins un modérateur.'); }
    if (pr.type === 'lectures') {
      pr.lectures = (Array.isArray(i.lectures) ? i.lectures : []).slice(0, 6).map((l, k) => ({ title: str(l.title, 300), duration: Math.max(5, Math.min(60, +l.duration || 20)), speaker: cleanPersonInput(l.speaker, 'Orateur ' + (k + 1), false) }));
      pr.lectures.forEach((l, k) => { if (!l.title) throw new Error('Conférence ' + (k + 1) + ' : titre obligatoire.'); });
      if (!pr.lectures.length) throw new Error('Indiquez au moins une conférence.');
      pr.discussion = Math.max(0, Math.min(60, +i.discussion || 0));
      const tot = pr.lectures.reduce((t, l) => t + l.duration, 0) + pr.discussion;
      void tot;
    }
    if (pr.type === 'panel') { pr.panelists = list(i.panelists, 'Panéliste', 8); if (!pr.panelists.length) throw new Error('Indiquez au moins un panéliste.'); }
    if (pr.type === 'workshop') {
      pr.facilitators = list(i.facilitators, 'Animateur', 4); pr.instructors = list(i.instructors, 'Formateur', 6);
      if (!pr.facilitators.length) throw new Error('Indiquez au moins un animateur.');
      Object.assign(pr, { objectives: str(i.objectives, 2000), audience: str(i.audience, 300), capacity: str(i.capacity, 10) });
    }
    if (C && pr.preferredDay && !(C.days || []).some(d => d.date === pr.preferredDay)) pr.preferredDay = '';
    return pr;
  }
  /** Créneaux vides du programme pouvant accueillir une proposition (aucun titre ni intervenant). */
  function emptySlots(st) {
    return chronoSort(st.sessions.filter(s => ['lectures', 'panel', 'workshop'].includes(s.type) && !INACTIVE.includes(s.status) && !s.snapshot
      && !String(s.title || '').trim() && !peopleOf(s).length), st.congress);
  }

  /* ======================= Trame et démonstration ======================= */
  /** Génère la trame vide d'un jour à partir du gabarit horaire, en respectant les salles fermées. */
  function templateSessions(C, day) {
    const out = [], blocked = (room, a, b) => (C.blocks || []).some(x => x.day === day && x.rooms.includes(room) && toMin(a) < toMin(x.to) && toMin(x.from) < toMin(b));
    C.template.forEach(t => {
      if (t.kind === 'break') { const s = blankSession('break', day, null, t.start, t.end); s.title = t.label; s.status = 'valide'; out.push(s); return; }
      C.rooms.forEach(r => {
        if (blocked(r.id, t.start, t.end)) return;
        const s = blankSession(t.kind === 'symposium' ? 'symposium' : 'lectures', day, r.id, t.start, t.end);
        s.title = t.kind === 'symposium' ? t.label + ' — En attente d\'attribution' : ''; out.push(s);
      });
    });
    return out;
  }
  function demoData() {
    const C = defaultCongress();
    const F = ['Amel', 'Karim', 'Nadia', 'Yacine', 'Leila', 'Sofiane', 'Meriem', 'Rachid', 'Samira', 'Hichem', 'Lynda', 'Walid', 'Imane', 'Farid', 'Nesrine', 'Mourad', 'Dalila', 'Anis', 'Houria', 'Bilal', 'Sabrina', 'Nabil', 'Kenza', 'Omar', 'Lamia', 'Redouane', 'Assia', 'Fethi', 'Yasmine', 'Djamel', 'Nawel', 'Tarek'];
    const L = ['Benali', 'Hamdi', 'Kaci', 'Mansouri', 'Saidi', 'Bouzid', 'Cherif', 'Haddad', 'Belkacem', 'Rahmani', 'Ziani', 'Ouali', 'Meziane', 'Brahimi', 'Toumi', 'Ferhat', 'Amrani', 'Lounis', 'Bensaid', 'Djebbar', 'Khelifi', 'Slimani', 'Larbi', 'Moussaoui', 'Guerfi', 'Hamel', 'Aouadi', 'Benyahia', 'Chaib', 'Derradji', 'Yahiaoui', 'Bouaziz'];
    const INST = ['Faculté de pharmacie (fictive), Alger', 'CHU de démonstration, Oran', 'Université de démonstration, Constantine', 'EHS fictif, Alger', 'Laboratoire de démonstration, Sétif', 'Faculté de pharmacie (fictive), Tlemcen', 'CHU de démonstration, Annaba', 'Université de démonstration, Ouargla'];
    const SPEC = ['Toxicologie', 'Pharmacie clinique', 'Pharmacologie', 'Galénique', 'Biologie clinique', 'Économie de la santé', 'Pharmacognosie', 'Santé publique'];
    const N = 300; // un grand annuaire fictif : chaque intervenant n'a qu'une ou deux interventions, comme dans un vrai congrès
    const persons = Array.from({ length: N }, (_, i) => [F[i % 32], L[(i + Math.floor(i / 32) * 5) % 32], i]).map(([f, l, i]) => ({ id: 'P' + String(i + 1).padStart(3, '0'), title: i % 3 === 0 ? 'Pr' : 'Dr', firstName: f, lastName: l, displayAs: '', func: i % 3 === 0 ? 'Professeur hospitalo-universitaire' : 'Maître-assistant',
      institution: INST[i % INST.length], department: '', affiliation: '', city: INST[i % INST.length].split(', ')[1], country: 'Algérie', email: `${f.toLowerCase()}.${l.toLowerCase()}${i >= 32 ? i : ''}@exemple.dz`, phone: '0555 00 0' + String(i).padStart(2, '0') + ' ' + String(10 + i),
      bio: '', bioPublic: false, specialties: SPEC[i % SPEC.length], visible: true, externalId: '', version: 1 }));
    persons.push({ id: 'P900', title: 'Dr', firstName: 'amel', lastName: 'BENALI', displayAs: '', func: '', institution: 'FACULTE DE PHARMACIE D ALGER', department: '', affiliation: '', city: 'Alger', country: 'Algérie', email: 'amel.benali@exemple.dz', phone: '', bio: '', bioPublic: false, specialties: '', visible: true, externalId: '', version: 1 });
    const pid = n => 'P' + String(n).padStart(3, '0');
    const sessions = [];
    C.days.forEach(d => templateSessions(C, d.date).forEach(s => sessions.push(s)));
    let k = 0; sessions.forEach(s => s.id = 'S' + String(++k).padStart(3, '0'));
    const sci = sessions.filter(s => s.type === 'lectures');
    const topics = [
      ['Pharmacie clinique à l\'hôpital : nouveaux rôles', 'Pharmacie clinique et hospitalière', ['Conciliation médicamenteuse aux urgences', 'Suivi thérapeutique pharmacologique des anti-infectieux', 'Pharmacien clinicien en oncologie']],
      ['Toxicologie analytique et urgences', 'Biologie clinique et toxicologie', ['Nouvelles substances psychoactives : défis analytiques', 'Intoxications médicamenteuses chez l\'enfant', 'Antidotes : disponibilité et gestion des stocks']],
      ['Officine : le pharmacien acteur de santé publique', 'Officine et soins pharmaceutiques', ['Vaccination en officine : retours d\'expérience', 'Entretiens pharmaceutiques et observance', 'Dépistage du diabète à l\'officine']],
      ['Industrie et accès au médicament', 'Industrie pharmaceutique et biotechnologies', ['Biosimilaires : enjeux réglementaires', 'Production locale et souveraineté sanitaire', 'Bonnes pratiques de fabrication : actualités']],
      ['Pharmacovigilance et bon usage', 'Pharmacologie et pharmacovigilance', ['Signal de pharmacovigilance : de la notification à la décision', 'Usage détourné des médicaments', 'Interactions médicamenteuses chez le sujet âgé']],
      ['Économie de la santé et régulation', 'Réglementation et économie de la santé', ['Évaluation médico-économique des innovations', 'Politique du générique', 'Prix et remboursement : comparaisons internationales']],
      ['Dermopharmacie et cosmétologie', 'Dermopharmacie et cosmétologie', ['Sécurité des produits cosmétiques', 'Photoprotection : formulation et conseil', 'Dermocosmétique et pathologies cutanées']],
      ['Santé numérique et intelligence artificielle', 'Santé numérique et intelligence artificielle', ['IA et validation pharmaceutique', 'Données de santé et protection', 'Télépharmacie : cadre et perspectives']]
    ];
    let pn = 1; const nextP = () => pid(((pn++ - 1) % N) + 1);
    sci.forEach((s, i) => {
      const t = topics[i % topics.length];
      if (i % 9 === 4) { Object.assign(s, blankSession('panel', s.day, s.roomId, s.start, s.end), { id: s.id, title: 'Panel — ' + t[0], theme: t[1], description: 'Table ronde interactive réunissant praticiens, enseignants et représentants institutionnels.', moderators: [nextP()], panelists: [nextP(), nextP(), nextP(), nextP()] }); }
      else if (i % 9 === 7) { Object.assign(s, blankSession('workshop', s.day, s.roomId, s.start, s.end), { id: s.id, title: 'Atelier — ' + t[2][0], theme: t[1], description: 'Atelier pratique en petits groupes.', facilitators: [nextP()], instructors: [nextP()], objectives: 'Maîtriser les étapes clés et les outils pratiques.', audience: 'Pharmaciens hospitaliers et d\'officine, résidents', capacity: '40', registration: true }); }
      else { s.title = t[0]; s.theme = t[1]; s.moderators = [nextP(), nextP()]; s.lectures.forEach((l, j) => { l.title = t[2][j]; l.speakerId = nextP(); }); }
      s.status = i % 4 === 0 ? 'en_preparation' : i % 5 === 0 ? 'a_valider' : 'publie';
    });
    // Conflit volontaire pour la démonstration : même orateur dans deux salles simultanées
    const d1 = sci.filter(s => s.day === '2026-12-22' && s.start === '11:20' && s.type === 'lectures');
    if (d1.length >= 2) d1[1].lectures[0].speakerId = d1[0].lectures[0].speakerId;
    // Symposiums : quelques-uns attribués
    sessions.filter(s => s.type === 'symposium').forEach((s, i) => {
      if (i % 3 === 0) { s.title = 'Symposium — Prise en charge de la douleur'; s.sponsor = { company: 'Laboratoire Démo ' + 'ABCDEFGH'[i % 8], speakerId: pid(((i * 7) % 32) + 1), presentationTitle: 'Actualités thérapeutiques (exemple)', commercial: 'attribue', logo: '', detailsVisible: true }; s.status = 'publie'; }
      else if (i % 3 === 1) { s.sponsor.commercial = 'reserve'; s.sponsor.company = 'Laboratoire Démo réservé'; s.title = s.title.replace(' — En attente d\'attribution', ' — Réservé'); }
    });
    // Jour 1 : séquence plénière et cérémonie dans l'auditorium
    const add = (type, start, end, extra) => { const s = Object.assign(blankSession(type, '2026-12-22', 'R1', start, end), extra); s.id = 'S' + String(++k).padStart(3, '0'); sessions.push(s); return s; };
    const r1last = sessions.find(s => s.day === '2026-12-22' && s.roomId === 'R1' && s.start === '16:30');
    if (r1last) { Object.assign(r1last, { title: 'Séance plénière — Le pharmacien dans le système de santé de demain', theme: 'Santé publique et prévention', status: 'valide' }); }
    add('ceremony', '18:20', '18:50', { title: 'Inauguration officielle du 10e Congrès', kind: 'Inauguration officielle', status: 'valide', speakers: [pid(1)] });
    add('ceremony', '18:50', '19:20', { title: 'Allocutions institutionnelles', kind: 'Allocutions institutionnelles', status: 'valide', speakers: [pid(4), pid(7)] });
    add('ceremony', '19:20', '20:00', { title: 'Remise des distinctions et prix scientifiques', kind: 'Remise de distinctions', status: 'brouillon', speakers: [] });
    sessions.forEach(s => { if (s.type === 'break') s.status = 'publie'; if (s.type === 'ceremony' && s.status === 'valide') s.status = 'publie'; });
    if (r1last) r1last.status = 'publie';
    sessions.forEach(s => { s.version = 1; s.createdBy = 'Démonstration'; s.createdAt = '2026-11-01T09:00:00.000Z'; s.updatedBy = 'Démonstration'; s.updatedAt = '2026-11-01T09:00:00.000Z'; });
    return { congress: C, persons, sessions };
  }

  /* ======================= Service (règles métier + audit) ======================= */
  /**
   * store : { getCongress, setCongress, sessions, getSession, putSession, delSession,
   *           persons, getPerson, putPerson, delPerson, audit(n), addAudit(e), nextId(kind) }
   */
  /** Lieu : « Centre International de Conférences » remplacé par « Alger » dans toutes les données (anciennes données comprises). */
  const OLD_VENUE = /centre\s+international\s+de(s)?\s+conf[ée]rences?|\bC\.?I\.?I?\.?C\b/i;
  const OLD_VENUE_TXT = /centre\s+international\s+de(s)?\s+conf[ée]rences?/i, OLD_VENUE_TXT_G = /centre\s+international\s+de(s)?\s+conf[ée]rences?/gi;
  function fixVenue(c) {
    if (!c || typeof c !== 'object') return c;
    if (!String(c.venue || '').trim() || OLD_VENUE.test(c.venue || '')) c.venue = 'Hôtel Sheraton Club des Pins';
    if (!c.city || OLD_VENUE.test(c.city)) c.city = 'Alger';
    ['name', 'short'].forEach(k => { if (typeof c[k] === 'string' && OLD_VENUE.test(c[k])) c[k] = c[k].replace(OLD_VENUE, 'Alger'); });
    return c;
  }
  function createService(store) {
    if (store && store.getCongress && !store.__venueFix) { const g = store.getCongress.bind(store); store.getCongress = async () => fixVenue(await g()); store.__venueFix = true;
      if (store.sessions) { const gs = store.sessions.bind(store); store.sessions = async () => { const L = await gs(); (L || []).forEach(x => ['title', 'subtitle', 'description', 'notes', 'theme'].forEach(k => { if (typeof x[k] === 'string' && OLD_VENUE_TXT.test(x[k])) x[k] = x[k].replace(/\bau\s+(?=centre\s+international)/gi, 'à ').replace(/\bdu\s+(?=centre\s+international)/gi, 'd\u2019').replace(OLD_VENUE_TXT_G, 'Alger'); })); return L; }; } }
    const now = () => new Date().toISOString();
    async function state() { const [congress, sessions, persons] = await Promise.all([store.getCongress(), store.sessions(), store.persons()]); return { congress: congress || defaultCongress(), sessions, persons }; }
    function diff(a, b) {
      const out = []; const keys = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
      ['version', 'updatedAt', 'updatedBy', 'createdAt', 'createdBy', 'snapshot', 'publishedAt', 'publishedBy'].forEach(k => keys.delete(k));
      keys.forEach(k => { const x = JSON.stringify((a || {})[k]), y = JSON.stringify((b || {})[k]); if (x !== y) out.push({ field: k, before: x === undefined ? '' : String(x).slice(0, 300), after: y === undefined ? '' : String(y).slice(0, 300) }); });
      return out;
    }
    const log = (actor, action, target, label, changes) => store.addAudit({ at: now(), by: actor, action, target, label: label || '', changes: changes || [] });
    function blocking(st, id) { return analyze(st).filter(x => x.sessionId === id && x.level === 'critique'); }

    async function publishOne(st, s, actor) {
      const crit = blocking(st, s.id);
      if (crit.length) return { ok: false, id: s.id, error: crit.map(c => c.message).join(' ') };
      if (!s.visible) return { ok: false, id: s.id, error: 'Élément masqué : activez « Visible au public » pour le publier.' };
      s.snapshot = publicSnapshot(s, st.persons); s.status = 'publie'; s.publishedAt = now(); s.publishedBy = actor;
      s.version = (s.version || 0) + 1; s.updatedAt = now(); s.updatedBy = actor;
      await store.putSession(s); await log(actor, 'Publication', s.id, s.title);
      return { ok: true, id: s.id, session: s };
    }

    const svc = {
      /** Programme public : uniquement les instantanés publiés et visibles. */
      async getPublic() {
        const st = await state(), C = st.congress;
        return { congress: { lunchInfo: C.lunchInfo || defaultCongress().lunchInfo, name: C.name, short: C.short, city: C.city, venue: C.venue, country: C.country, timezone: C.timezone, days: C.days, rooms: C.rooms, blocks: C.blocks, themes: C.themes, proposalsOpen: C.proposalsOpen !== false, pdfPublic: !!C.pdfPublic, sections: C.sections || [], reg: regConfig(C) },
          sessions: st.sessions.filter(s => s.snapshot && s.visible && !INACTIVE.includes(s.status)).map(s => s.snapshot), generatedAt: now() };
      },
      async getState(n) {
        const st = await state();
        st.proposals = store.proposals ? (await store.proposals()).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))) : [];
        const ch = assignNumbers(st.sessions, st.congress, false); // migration : numérote les sessions qui n'en ont pas
        for (const s of ch) { if (s.snapshot) s.snapshot.code = codeOf(s); await store.putSession(s); }
        st.registrations = store.registrations ? (await store.registrations()).sort((a, b) => String(a.id).localeCompare(String(b.id), 'fr', { numeric: true })) : [];
        st.audit = await store.audit(n || 300); return st;
      },
      async renumber(actor) {
        const st = await state(); const ch = assignNumbers(st.sessions, st.congress, true);
        for (const s of ch) { if (s.snapshot) s.snapshot.code = codeOf(s); s.version++; await store.putSession(s); }
        await log(actor, 'Renumérotation chronologique', 'programme', ch.length + ' session(s) renumérotée(s)'); return ch.length;
      },
      /** Intervertit le contenu de deux créneaux. Refuse si de nouveaux conflits critiques apparaissent, sauf confirmation explicite (force). */
      async swapSessions(actor, idA, idB, versions, force) {
        const st = await state(); const chk = swapCheck(st, idA, idB);
        const A = st.sessions.find(s => s.id === idA), B = st.sessions.find(s => s.id === idB);
        if (versions && (+versions[0] !== +A.version || +versions[1] !== +B.version)) throw new Error('Une des deux sessions a été modifiée entre-temps. Rechargez puis recommencez.');
        if (chk.newCrit.length && !force) return { ok: false, needConfirm: true, conflicts: chk.newCrit, warnings: chk.newWarn };
        for (const x of [chk.a, chk.b]) { x.version = (x.version || 0) + 1; x.updatedAt = now(); x.updatedBy = actor; await store.putSession(x); }
        await log(actor, 'Échange de contenu', A.id, `${codeOf(A) || A.id} ⇄ ${codeOf(B) || B.id}`, [
          { field: codeOf(A) || A.id, before: A.title, after: chk.a.title }, { field: codeOf(B) || B.id, before: B.title, after: chk.b.title }]);
        return { ok: true, a: chk.a, b: chk.b, conflicts: chk.newCrit, warnings: chk.newWarn };
      },
      async saveCongress(actor, input) {
        const prev = await store.getCongress(); const c = cleanCongress(input || {}, prev);
        await store.setCongress(c); await log(actor, 'Configuration du congrès', 'congress', c.short, diff(prev, c)); return c;
      },
      async saveSession(actor, input, expectedVersion) {
        const st = await state(); const s = cleanSession(input || {}, st.congress);
        const prev = s.id ? await store.getSession(s.id) : null;
        if (prev && expectedVersion != null && +expectedVersion !== +prev.version) throw new Error('Cette session a été modifiée entre-temps par un autre administrateur. Rechargez puis recommencez.');
        if (!prev) { s.id = await store.nextId('S'); s.createdAt = now(); s.createdBy = actor; s.version = 0; }
        if (!familyOf(s)) s.num = 0;
        else if (!(+s.num > 0)) { if (prev && familyOf(prev) === familyOf(s) && +prev.num > 0) s.num = prev.num; else { const tmp = st.sessions.filter(x => x.id !== s.id).concat([Object.assign({}, s, { num: 0 })]); assignNumbers(tmp, st.congress, false); s.num = tmp[tmp.length - 1].num; } }
        else if (st.sessions.some(x => x.id !== s.id && !INACTIVE.includes(x.status) && familyOf(x) === familyOf(s) && +x.num === +s.num)) throw new Error(`Le numéro ${codeOf(s)} est déjà utilisé par une autre session.`);
        else { s.createdAt = prev.createdAt; s.createdBy = prev.createdBy; s.snapshot = prev.snapshot; s.publishedAt = prev.publishedAt; s.publishedBy = prev.publishedBy; }
        // Le statut ne change que par setStatus ; une modification d'un élément publié le fait passer en « Modifié après publication ».
        s.status = prev ? prev.status : (s.status === 'publie' || s.status === 'modifie' ? 'brouillon' : s.status);
        const changes = diff(prev, s);
        if (prev && prev.status === 'publie' && changes.length) s.status = 'modifie';
        if (prev && !prev.visible !== !s.visible) { if (!s.visible) s.snapshot = null; }
        s.version = (prev ? prev.version : 0) + 1; s.updatedAt = now(); s.updatedBy = actor;
        await store.putSession(s);
        await log(actor, prev ? 'Modification' : 'Création', s.id, s.title || TYPES[s.type].label, changes);
        // Publication directe : une session déjà publiée est republiée aussitôt après enregistrement (pas d'étape de validation).
        if (s.status === 'modifie' && st.congress.autoRepublish !== false) {
          const st2 = await state(), s2 = st2.sessions.find(x => x.id === s.id), r = await publishOne(st2, s2, actor);
          if (r.ok) return Object.assign(r.session, { autoPublished: true });
          return Object.assign(s2 || s, { publishError: r.error });
        }
        return s;
      },
      async importSessions(actor, list) {
        const st = await state(), out = [];
        for (const i of (list || []).slice(0, 400)) { const s = cleanSession(i, st.congress); s.num = 0; s.id = await store.nextId('S'); s.createdAt = now(); s.createdBy = actor; s.updatedAt = now(); s.updatedBy = actor; s.version = 1; if (LIVE.includes(s.status)) s.status = 'brouillon'; out.push(s); }
        assignNumbers(st.sessions.concat(out), st.congress, false);
        for (const s of out) await store.putSession(s);
        await log(actor, 'Génération de la trame', 'programme', out.length + ' créneaux'); return out;
      },
      async deleteSession(actor, id) {
        const s = await store.getSession(id); if (!s) throw new Error('Session introuvable.');
        if (s.snapshot || LIVE.includes(s.status)) { s.status = 'archive'; s.snapshot = null; s.version++; s.updatedAt = now(); s.updatedBy = actor; await store.putSession(s); await log(actor, 'Archivage', id, s.title); return { archived: true, session: s }; }
        await store.delSession(id); await log(actor, 'Suppression', id, s.title); return { deleted: true };
      },
      async setStatus(actor, id, status) {
        if (!STATUS[status]) throw new Error('Statut inconnu.');
        const st = await state(); const s = st.sessions.find(x => x.id === id); if (!s) throw new Error('Session introuvable.');
        if (status === 'publie') return publishOne(st, s, actor);
        if (status === 'modifie') throw new Error('Ce statut est attribué automatiquement.');
        const before = s.status; s.status = status;
        if (INACTIVE.includes(status)) s.snapshot = null; // retrait immédiat du public
        s.version++; s.updatedAt = now(); s.updatedBy = actor; await store.putSession(s);
        await log(actor, 'Changement de statut', id, s.title, [{ field: 'status', before: STATUS[before].label, after: STATUS[status].label }]);
        return { ok: true, id, session: s };
      },
      async setVisible(actor, id, visible) {
        const st = await state(); const s = st.sessions.find(x => x.id === id); if (!s) throw new Error('Session introuvable.');
        s.visible = !!visible;
        if (!s.visible) s.snapshot = null; // masquage immédiat
        else if (s.status === 'publie' || s.status === 'modifie') { if (!blocking(st, id).length) s.snapshot = publicSnapshot(s, st.persons); }
        s.version++; s.updatedAt = now(); s.updatedBy = actor; await store.putSession(s);
        await log(actor, visible ? 'Rendu visible au public' : 'Masqué au public', id, s.title); return { ok: true, id, session: s };
      },
      async publishMany(actor, idsList) {
        const st = await state(), res = [];
        for (const id of (idsList || []).slice(0, 400)) { const s = st.sessions.find(x => x.id === id); if (!s) continue; res.push(await publishOne(st, s, actor)); }
        return res;
      },
      async savePerson(actor, input) {
        const p = cleanPerson(input || {}); const prev = p.id ? await store.getPerson(p.id) : null;
        if (prev && input.version != null && +input.version !== +prev.version) throw new Error('Cette fiche a été modifiée entre-temps. Rechargez puis recommencez.');
        if (!prev) p.id = await store.nextId('P');
        p.version = (prev ? prev.version : 0) + 1; p.updatedAt = now(); p.updatedBy = actor;
        await store.putPerson(p); await log(actor, prev ? 'Modification d\'une fiche' : 'Création d\'une fiche', p.id, displayName(p), diff(prev, p)); return p;
      },
      async deletePerson(actor, id) {
        const st = await state(); if (st.sessions.some(s => !INACTIVE.includes(s.status) && peopleOf(s).some(x => x.id === id))) throw new Error('Cette personne est affectée à au moins une session. Retirez-la des sessions ou fusionnez-la avec une autre fiche.');
        const p = await store.getPerson(id); await store.delPerson(id); await log(actor, 'Suppression d\'une fiche', id, displayName(p)); return true;
      },
      /** Fusionne deux fiches : toutes les affectations de dropId passent sur keepId. */
      async mergePersons(actor, keepId, dropId) {
        if (keepId === dropId) throw new Error('Choisissez deux fiches différentes.');
        const st = await state(); const keep = st.persons.find(p => p.id === keepId), drop = st.persons.find(p => p.id === dropId);
        if (!keep || !drop) throw new Error('Fiche introuvable.');
        const sw = a => (a || []).map(x => x === dropId ? keepId : x).filter((x, i, arr) => arr.indexOf(x) === i);
        let n = 0;
        for (const s of st.sessions) {
          const before = JSON.stringify(s);
          ['moderators', 'panelists', 'facilitators', 'instructors', 'speakers', 'evaluators'].forEach(f => { if (s[f]) s[f] = sw(s[f]); });
          (s.lectures || []).forEach(l => { if (l.speakerId === dropId) l.speakerId = keepId; });
          (s.posters || []).forEach(l => { if (l.presenterId === dropId) l.presenterId = keepId; });
          if (s.sponsor && s.sponsor.speakerId === dropId) s.sponsor.speakerId = keepId;
          if (s.sponsor && Array.isArray(s.sponsor.speakerIds)) s.sponsor.speakerIds = [...new Set(s.sponsor.speakerIds.map(x => x === dropId ? keepId : x))];
          if (JSON.stringify(s) !== before) { n++; s.version++; s.updatedAt = now(); s.updatedBy = actor; if (s.snapshot) s.snapshot = publicSnapshot(s, st.persons); await store.putSession(s); }
        }
        ['email', 'phone', 'institution', 'department', 'affiliation', 'city', 'bio', 'specialties', 'func', 'externalId'].forEach(k => { if (!keep[k] && drop[k]) keep[k] = drop[k]; });
        keep.version++; await store.putPerson(keep); await store.delPerson(dropId);
        await log(actor, 'Fusion de fiches', keepId, displayName(keep) + ' ← ' + displayName(drop), [{ field: 'sessions', before: '', after: n + ' session(s) mises à jour' }]);
        return keep;
      },
      async seedDemo(actor) {
        const cur = await store.sessions(); if (cur.length) throw new Error('Le programme contient déjà des sessions. Videz-le avant de charger la démonstration.');
        const d = demoData(); await store.setCongress(d.congress);
        for (const p of d.persons) await store.putPerson(p);
        const st = { congress: d.congress, persons: d.persons, sessions: d.sessions };
        assignNumbers(d.sessions, d.congress, true);
        const crit = new Set(analyze(st).filter(x => x.level === 'critique').map(x => x.sessionId));
        for (const s of d.sessions) { if (s.status === 'publie' && crit.has(s.id)) s.status = 'a_valider'; if (s.status === 'publie') { s.snapshot = publicSnapshot(s, d.persons); s.publishedAt = now(); s.publishedBy = actor; } await store.putSession(s); }
        await store.setSeq && await store.setSeq(d.sessions.length + 1, 1000);
        await log(actor, 'Chargement des données de démonstration', 'programme', d.sessions.length + ' sessions, ' + d.persons.length + ' personnes'); return true;
      },
      async clearProgramme(actor) {
        const ss = await store.sessions(); for (const s of ss) await store.delSession(s.id);
        const ps = await store.persons(); for (const p of ps) await store.delPerson(p.id);
        await log(actor, 'Programme vidé', 'programme', ss.length + ' sessions, ' + ps.length + ' personnes supprimées'); return true;
      },


      /* ----- Inscriptions ----- */
      /** absFn(ref, email) : interroge la plateforme des résumés (vérifie que l'e-mail est celui de l'auteur correspondant). */
      async regLookup(ref, email, absFn) {
        const C = (await store.getCongress()) || defaultCongress(), cfg = regConfig(C);
        if (!str(ref) || !str(email)) throw new Error('Indiquez la référence de votre résumé et votre adresse e-mail.');
        const a = await absFn(str(ref, 40), str(email, 160).toLowerCase());
        const all = await store.registrations();
        if (all.some(x => x.status !== 'annulee' && x.abstractRef === a.ref)) throw new Error('Une inscription existe déjà pour le résumé ' + a.ref + '. Retrouvez votre badge grâce au lien reçu par e-mail, ou adressez-vous à l\'accueil.');
        const t = regTarif({ decision: a.decision, bourse: a.bourse }, cfg);
        return { abstractRef: a.ref, abstractTitle: a.titre, decision: a.decision, bourse: !!a.bourse, firstName: suggestName(a.prenom), lastName: str(a.nom).toUpperCase(),
          email: str(a.email).toLowerCase(), phone: str(a.tel, 40), institution: suggestInstitution(a.etablissement), wilaya: str(a.wilaya, 80), tarif: t };
      },
      /** Inscription en ligne (source "en_ligne") ou sur place par l'accueil (source "sur_place", actor renseigné). */
      async register(input, absFn, actor) {
        const C = (await store.getCongress()) || defaultCongress(), cfg = regConfig(C);
        if (!actor && !cfg.open) throw new Error('Les inscriptions en ligne sont closes. Vous pouvez vous inscrire sur place, à l\'accueil du congrès.');
        const r = cleanRegInput(input);
        if (!actor) {
          if (!r.regType) throw new Error('Cochez votre catégorie d\'inscription (étudiant, membre, communicant poster, communicant oral ou non membre).');
          if (!r.phone) throw new Error('Numéro de téléphone obligatoire.');
          if (!r.whatsapp) throw new Error('Indiquez si votre numéro de téléphone est sur WhatsApp.');
          if (!r.lunchChoice) throw new Error('Choisissez votre formule : sans déjeuner ou avec déjeuner (J1 + J2).');
        }
        if ((r.regType === 'poster' || r.regType === 'oral') && !r.abstractRef) throw new Error('Communicant : indiquez la référence de votre résumé accepté et chargez votre dossier.');
        const all = await store.registrations(), act = all.filter(x => x.status !== 'annulee');
        if (r.abstractRef) {
          if (!absFn) throw new Error('Liaison avec la plateforme des résumés indisponible.');
          const a = await absFn(r.abstractRef, r.email);
          Object.assign(r, { abstractRef: a.ref, abstractTitle: str(a.titre, 300), decision: a.decision, bourse: !!a.bourse, regType: a.decision === 'orale' ? 'oral' : 'poster' });
          if (act.some(x => x.abstractRef === r.abstractRef)) throw new Error('Une inscription existe déjà pour le résumé ' + r.abstractRef + '.');
        } else { Object.assign(r, { abstractTitle: '', decision: '', bourse: false }); if (!r.regType) r.regType = r.category === 'Étudiant' ? 'etudiant' : r.member ? 'membre' : 'standard'; }
        const dup = act.find(x => x.email === r.email);
        if (dup) throw new Error('Une inscription existe déjà pour cette adresse e-mail (badge ' + dup.id + '). ' + (actor ? 'Retrouvez-la dans la liste.' : 'Retrouvez votre badge grâce au lien reçu par e-mail, ou adressez-vous à l\'accueil.'));
        const t = regTarif(r, cfg);
        Object.assign(r, { id: await store.nextId('I'), token: regToken(), tarif: t.key, tarifLabel: t.label, amount: t.amount, status: 'active',
          source: actor ? 'sur_place' : 'en_ligne', createdAt: now(), createdBy: actor || 'En ligne', paid: t.amount === 0, payMode: t.amount === 0 ? 'gratuit' : '', paidAt: '', paidBy: '',
          checkedIn: false, checkedAt: '', checkedBy: '', note: '', version: 1 });
        if (actor && input.payNow && r.amount > 0) Object.assign(r, { paid: true, payMode: REG_PAY_MODES[input.payMode] ? input.payMode : 'especes', paidAt: now(), paidBy: actor });
        if (actor && input.checkInNow) Object.assign(r, { checkedIn: true, checkedAt: now(), checkedBy: actor });
        await store.putReg(r);
        await log(actor || 'Inscription en ligne', 'Inscription au congrès', r.id, r.firstName + ' ' + r.lastName, [{ field: 'tarif', before: '', after: r.tarifLabel + ' · ' + r.amount + ' ' + cfg.currency }]);
        return { reg: r, badge: badgeView(r, C) };
      },
      async getBadge(token) {
        const t = str(token, 60); if (!/^[0-9a-f]{16,40}$/.test(t)) throw new Error('Lien de badge invalide.');
        const r = (await store.registrations()).find(x => x.token === t); if (!r) throw new Error('Badge introuvable.');
        const C = (await store.getCongress()) || defaultCongress(); return badgeView(r, C);
      },
      async findReg(key) {
        const k = str(key, 300), all = await store.registrations();
        const m = k.match(/badge\/([0-9a-f]{16,40})/i); const tok = m ? m[1].toLowerCase() : k.toLowerCase();
        return all.find(x => x.token === tok) || all.find(x => x.id.toLowerCase() === k.toLowerCase().replace(/\s+/g, '')) || null;
      },
      async updateReg(actor, id, input) {
        const prev = await store.getReg(id); if (!prev) throw new Error('Inscription introuvable.');
        const C = (await store.getCongress()) || defaultCongress(), cfg = regConfig(C);
        const r = Object.assign({}, prev, cleanRegInput(Object.assign({}, prev, input, { abstractRef: prev.abstractRef })));
        if ('note' in input) r.note = str(input.note, 1000);
        const all = await store.registrations();
        if (all.some(x => x.id !== id && x.status !== 'annulee' && x.email === r.email)) throw new Error('Cette adresse e-mail est déjà utilisée par une autre inscription.');
        const t = 'tarifOverride' in input && REG_TARIFS[input.tarifOverride] ? { key: input.tarifOverride, label: REG_TARIFS[input.tarifOverride] + (r.lunch ? ' · avec déjeuner' : ' · sans déjeuner'), amount: (r.lunch ? cfg.feesLunch : cfg.fees)[input.tarifOverride] } : regTarif(r, cfg);
        Object.assign(r, { tarif: t.key, tarifLabel: t.label, amount: t.amount, version: (prev.version || 0) + 1, updatedAt: now(), updatedBy: actor });
        if (r.amount === 0 && !r.paid) Object.assign(r, { paid: true, payMode: 'gratuit' });
        await store.putReg(r); await log(actor, 'Modification d\'une inscription', r.id, r.firstName + ' ' + r.lastName, diff(prev, r)); return r;
      },
      async setRegPayment(actor, id, paid, mode) {
        const r = await store.getReg(id); if (!r) throw new Error('Inscription introuvable.');
        if (paid) Object.assign(r, { paid: true, payMode: REG_PAY_MODES[mode] ? mode : 'especes', paidAt: now(), paidBy: actor });
        else Object.assign(r, { paid: false, payMode: '', paidAt: '', paidBy: '' });
        r.version = (r.version || 0) + 1; await store.putReg(r);
        await log(actor, paid ? 'Paiement enregistré' : 'Paiement annulé', r.id, r.firstName + ' ' + r.lastName, [{ field: 'paiement', before: '', after: paid ? r.amount + ' · ' + REG_PAY_MODES[r.payMode] : 'non payé' }]); return r;
      },
      async checkIn(actor, key, undo) {
        const r = await svc.findReg(key); if (!r) throw new Error('Aucune inscription ne correspond à « ' + str(key, 60) + ' ».');
        if (r.status === 'annulee') throw new Error('Inscription ' + r.id + ' annulée.');
        const already = r.checkedIn && !undo ? r.checkedAt : '';
        if (undo) Object.assign(r, { checkedIn: false, checkedAt: '', checkedBy: '' }); else if (!r.checkedIn) Object.assign(r, { checkedIn: true, checkedAt: now(), checkedBy: actor });
        r.version = (r.version || 0) + 1; await store.putReg(r);
        if (!already) await log(actor, undo ? 'Présence annulée' : 'Présence enregistrée', r.id, r.firstName + ' ' + r.lastName);
        return { reg: r, already };
      },
      async setRegStatus(actor, id, status) {
        const r = await store.getReg(id); if (!r) throw new Error('Inscription introuvable.');
        r.status = status === 'annulee' ? 'annulee' : 'active'; r.version = (r.version || 0) + 1; r.updatedAt = now(); r.updatedBy = actor;
        await store.putReg(r); await log(actor, r.status === 'annulee' ? 'Inscription annulée' : 'Inscription rétablie', r.id, r.firstName + ' ' + r.lastName); return r;
      },
      async deleteReg(actor, id) {
        const r = await store.getReg(id); if (!r) throw new Error('Inscription introuvable.');
        await store.delReg(id); await log(actor, 'Inscription supprimée', id, r.firstName + ' ' + r.lastName); return true;
      },

      /* ----- Propositions des présidents de section ----- */
      async submitProposal(input) {
        const C = (await store.getCongress()) || defaultCongress();
        if (C.proposalsOpen === false) throw new Error('Le dépôt des propositions de sessions est clos.');
        const pr = cleanProposal(input, C);
        pr.id = await store.nextId('PR'); pr.createdAt = now(); pr.status = 'nouvelle'; pr.sessionId = ''; pr.adminNote = '';
        await store.putProposal(pr);
        await log('Président de section · ' + displayName(pr.president), 'Proposition de session reçue', pr.id, pr.title);
        return { id: pr.id };
      },
      async setProposalStatus(actor, id, status, note) {
        if (!PROPOSAL_STATUS[status]) throw new Error('Statut inconnu.');
        const pr = await store.getProposal(id); if (!pr) throw new Error('Proposition introuvable.');
        pr.status = status; if (note != null) pr.adminNote = str(note, 2000); pr.updatedAt = now(); pr.updatedBy = actor;
        await store.putProposal(pr); await log(actor, 'Proposition : ' + PROPOSAL_STATUS[status], id, pr.title); return pr;
      },
      async deleteProposal(actor, id) {
        const pr = await store.getProposal(id); if (!pr) throw new Error('Proposition introuvable.');
        await store.delProposal(id); await log(actor, 'Suppression d\'une proposition', id, pr.title); return true;
      },
      /**
       * Importe une proposition dans le programme.
       * target : { slotId } pour remplir un créneau vide, ou { day, roomId, start } pour créer un créneau de 90 min.
       * Les personnes sont rapprochées de l'annuaire par e-mail, puis par prénom + nom ; sinon une fiche est créée.
       */
      /**
       * Rattache des résumés de la plateforme des résumés à l'annuaire : l'auteur présentateur de chaque résumé
       * est retrouvé (même e-mail, ou même prénom + nom) ou créé. Ne modifie aucune session : le constructeur
       * remplit ensuite les conférences avec le titre, l'orateur et la référence.
       */
      async linkAbstracts(actor, items) {
        const st = await state(), index = {};
        st.persons.forEach(p => { if (p.email) index['e:' + p.email.toLowerCase()] = p.id; index['n:' + norm(p.firstName) + '|' + norm(p.lastName)] = p.id; });
        let created = 0, matched = 0; const persons = [];
        const out = [];
        for (const it of (Array.isArray(items) ? items : []).slice(0, 150)) {
          if (!it || !it.found) { out.push({ ref: str(it && it.ref, 40), found: false }); continue; }
          const pr = it.presenter || {}, email = str(pr.email, 160).toLowerCase();
          const first = suggestName(pr.prenom), last = suggestName(pr.nom);
          const k1 = email ? 'e:' + email : '', k2 = 'n:' + norm(first) + '|' + norm(last);
          let id = (k1 && index[k1]) || index[k2], isNew = false;
          if (id) matched++;
          else if (first && last) {
            const p = cleanPerson({ firstName: first, lastName: last, email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : '', phone: str(pr.tel, 40),
              func: str(pr.statut_pro, 160), institution: suggestInstitution(pr.etablissement), city: str(pr.wilaya, 80), country: 'Algérie', visible: true });
            p.id = await store.nextId('P'); p.version = 1; p.updatedAt = now(); p.updatedBy = actor; p.externalId = str(it.ref, 60);
            await store.putPerson(p); persons.push(p); created++; isNew = true; id = p.id;
            if (p.email) index['e:' + p.email] = id; index[k2] = id;
          }
          out.push({ ref: str(it.ref, 40), found: true, title: str(it.titre, 300), theme: str(it.thematique, 200), authors: str(it.auteurs, 1000),
            decision: str(it.decision, 20), session: it.session || null, speakerId: id || '', newPerson: isNew });
        }
        if (created || matched) await log(actor, 'Import depuis la plateforme des résumés', '', out.filter(x => x.found).map(x => x.ref).join(', '), [{ field: 'personnes', before: '', after: `${matched} reconnue(s) dans l'annuaire, ${created} créée(s)` }]);
        return { items: out, persons, created, matched };
      },
      async importProposal(actor, id, target) {
        const pr = await store.getProposal(id); if (!pr) throw new Error('Proposition introuvable.');
        if (pr.status === 'importee' && pr.sessionId) { const ex = await store.getSession(pr.sessionId); if (ex) throw new Error('Cette proposition est déjà importée (session ' + (codeOf(ex) || ex.id) + ').'); }
        let st = await state(); target = target || {};
        const index = {}; st.persons.forEach(p => { if (p.email) index['e:' + p.email.toLowerCase()] = p.id; index['n:' + norm(p.firstName) + '|' + norm(p.lastName)] = p.id; });
        let created = 0, matched = 0;
        const resolve = async x => {
          if (!x) return '';
          const k1 = x.email ? 'e:' + x.email : '', k2 = 'n:' + norm(x.firstName) + '|' + norm(x.lastName);
          const hit = (k1 && index[k1]) || index[k2];
          if (hit) { matched++; return hit; }
          const p = cleanPerson(Object.assign({}, x, { firstName: suggestName(x.firstName), lastName: suggestName(x.lastName) }));
          p.id = await store.nextId('P'); p.version = 1; p.updatedAt = now(); p.updatedBy = actor; p.bio = ''; p.bioPublic = false; p.visible = true; p.specialties = ''; p.department = ''; p.affiliation = ''; p.displayAs = ''; p.externalId = pr.id;
          await store.putPerson(p); created++;
          if (p.email) index['e:' + p.email] = p.id; index[k2] = p.id; return p.id;
        };
        let base;
        if (target.slotId) {
          base = st.sessions.find(s => s.id === target.slotId);
          if (!base) throw new Error('Créneau introuvable.');
          if (!emptySlots(st).some(s => s.id === base.id)) throw new Error('Ce créneau n\'est plus vide : choisissez-en un autre.');
        } else {
          if (!target.day || !target.roomId || !/^\d{2}:\d{2}$/.test(target.start || '')) throw new Error('Choisissez un créneau vide, ou un jour, une salle et une heure de début.');
          base = blankSession(pr.type, target.day, target.roomId, target.start, fromMin(toMin(target.start) + 90));
        }
        const s = blankSession(pr.type, base.day, base.roomId, base.start, base.end);
        Object.assign(s, { id: base.id || '', num: base.num || 0, version: base.version || 0, title: pr.title, theme: pr.theme, description: pr.description,
          notes: `Proposée par la section ${pr.section} — ${displayName(pr.president)} (${pr.president.email}, ${pr.president.phone}). Réf. ${pr.id}.` + (pr.comment ? ' Commentaire : ' + pr.comment : '') });
        s.moderators = []; for (const m of pr.moderators || []) s.moderators.push(await resolve(m));
        if (pr.type === 'lectures') {
          s.lectures = []; for (const [k, l] of (pr.lectures || []).entries()) s.lectures.push({ id: 'L' + (k + 1), title: l.title, speakerId: await resolve(l.speaker), duration: l.duration, abstractRef: '', visible: true });
          s.discussion = pr.discussion;
        }
        if (pr.type === 'panel') { s.panelists = []; for (const m of pr.panelists) s.panelists.push(await resolve(m)); }
        if (pr.type === 'workshop') { s.facilitators = []; for (const m of pr.facilitators) s.facilitators.push(await resolve(m)); s.instructors = []; for (const m of pr.instructors) s.instructors.push(await resolve(m)); Object.assign(s, { objectives: pr.objectives, audience: pr.audience, capacity: pr.capacity }); }
        s.status = 'en_preparation';
        const saved = await svc.saveSession(actor, s, base.id ? base.version : null);
        if (saved.status === 'brouillon') { saved.status = 'en_preparation'; await store.putSession(saved); }
        pr.status = 'importee'; pr.sessionId = saved.id; pr.importedAt = now(); pr.importedBy = actor; await store.putProposal(pr);
        await log(actor, 'Import d\'une proposition', saved.id, `${pr.id} → ${codeOf(saved) || saved.id} · ${pr.title}`, [{ field: 'personnes', before: '', after: `${matched} reconnue(s) dans l'annuaire, ${created} créée(s)` }]);
        st = await state();
        return { session: saved, created, matched, issues: analyze(st).filter(x => x.sessionId === saved.id) };
      }
    };
    return svc;
  }

  return { REG_CATEGORIES, REG_TYPES, REG_TARIFS, REG_PAY_MODES, regConfig, regTarif, badgeView, PROPOSAL_TYPES, PROPOSAL_STATUS, cleanProposal, emptySlots, familyOf, codeOf, assignNumbers, chronoSort, swapContent, swapCheck, STATUS, TYPES, CEREMONY_KINDS, SPONSOR_STATUS, TITLES, LIVE, INACTIVE, THEMES, TEMPLATE, ROLE_FIELDS,
    toMin, fromMin, dur, overlap, nowIn, defaultCongress, fixVenue, cleanBooklet, symIds, evalView, cleanGrade, attestInfo, attestUnits, coauthorLine, ATTEST, suggestName, suggestInstitution, displayName, duplicates, peopleOf,
    blankSession, analyze, readiness, publicSnapshot, cleanSession, cleanPerson, cleanCongress, templateSessions, demoData, createService };
});
