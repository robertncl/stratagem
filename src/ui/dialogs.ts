// Modal screens: main menu, research, diplomacy, empire, help, game over.

import { acceptsPeace } from '../core/ai/ai';
import { BUILDING_LIST } from '../core/data/buildings';
import { majorsOf } from '../core/data/nations';
import { formatYear, START_ERAS, StartEra } from '../core/era';
import { ERA_NAMES, TECH_LIST } from '../core/data/techs';
import { UNIT_LIST } from '../core/data/units';
import type { Game } from '../core/game';
import { buildCost, buildName, computeCityYields, effectiveProd } from '../core/rules/cities';
import type { Difficulty } from '../core/types';
import { AUTOSAVE, info, SLOTS } from './storage';
import { FLIGHT_TURNS, spaceStatus } from '../core/rules/space';
import { FALLOUT_TURNS, SHIELD_CHANCE, SHIELD_RANGE } from '../core/rules/nuclear';
import { DISASTER_GRACE_TURNS, DISASTER_LIST, DISASTER_SCALE } from '../core/data/disasters';
import { faithIcon } from './render/faith';
import { leaderPortrait } from './render/portraits';
import { TECHS } from '../core/data/techs';
import { DISSENT_PROD_PCT, HOLY_CITY, RELIGION_LIST, RELIGIONS } from '../core/data/religions';
import { music } from './music/player';
import { RESOURCES, ResourceId } from '../core/data/terrain';
import { LUXURY_CULTURE, LUXURY_GOLD_PCT, luxuryKinds } from '../core/rules/resources';
import { CULTURES, cultureOf } from './music/cultures';
import { sfx } from './sfx/synth';
import { act, touchUI } from './input-mode';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function $(id: string): HTMLElement {
  return document.getElementById(id)!;
}

export function dialog(id: string): HTMLDialogElement {
  return document.getElementById(id) as HTMLDialogElement;
}

export function openDialog(id: string) {
  const d = dialog(id);
  if (!d.open) d.showModal();
}

export function closeDialog(id: string) {
  const d = dialog(id);
  if (d.open) d.close();
}

// Light-dismiss fallback where <dialog closedby> is unsupported (Safari).
export function installDialogFallbacks() {
  for (const d of document.querySelectorAll<HTMLDialogElement>('dialog')) {
    d.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('[data-close]');
      if (btn) d.close();
    });
  }
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e: PointerEvent, d: HTMLDialogElement) => {
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const d of document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]')) {
    let pressedOutside = false;
    d.addEventListener('pointerdown', (e) => (pressedOutside = outside(e, d)));
    d.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, d)) d.close();
    });
  }
}

/** Promise-based confirmation using the shared confirm dialog. */
export function confirmDialog(title: string, text: string, yes = 'Confirm', danger = true): Promise<boolean> {
  const d = dialog('dlg-confirm');
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  const y = $('confirm-yes');
  y.textContent = yes;
  y.className = danger ? 'danger' : 'primary';
  d.returnValue = '';
  d.showModal();
  return new Promise((resolve) => {
    d.addEventListener(
      'close',
      () => {
        const v = d.returnValue === 'yes';
        d.returnValue = '';
        resolve(v);
      },
      { once: true },
    );
  });
}

// ----------------------------------------------------------------- menu

/** Why a save can fail, and what that means for the player. */
export const SAVE_REFUSED = 'The browser has no room left for this site, or is set not to let it store anything. Until that changes, closing the page loses everything since the last save.';

export interface MenuHandlers {
  newGame(nation: string, difficulty: Difficulty, seed: number | undefined, reveal: boolean, era: StartEra): void;
  tutorial(): void;
  /** false if the save is damaged */
  load(key: string): boolean;
  /** false if the browser would not store it */
  save(key: string): boolean;
  resume(): void;
  /** the audio settings changed */
  audio(): void;
}

export function showMainMenu(h: MenuHandlers, inGame: boolean) {
  const body = $('menu-body');
  const auto = info(AUTOSAVE);
  body.innerHTML = `
    <div class="menu-actions">
      ${inGame ? `<button class="primary" data-act="resume">Resume</button>` : ''}
      ${!inGame && auto ? `<button class="primary" data-act="continue">Continue — ${esc(auto.nation)}, ${formatYear(auto.year)}</button>` : ''}
      <button data-act="new" ${!inGame && !auto ? 'class="primary"' : ''}>New Game</button>
      <button data-act="tutorial">Tutorial <small class="muted">· learn to play as France</small></button>
      <button data-act="loadmenu">Load Game</button>
      ${inGame ? `<button data-act="savemenu">Save Game</button>` : ''}
      <button data-act="options">Options</button>
      <a class="menu-link" href="guide.html" target="_blank" rel="noopener">Game Guide ↗</a>
    </div>`;
  const startTutorial = () => {
    closeDialog('dlg-menu');
    h.tutorial();
  };
  body.onclick = (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'resume') {
      closeDialog('dlg-menu');
      h.resume();
    } else if (act === 'continue') {
      if (!h.load(AUTOSAVE)) showSlots(h, 'load', inGame, true);
    } else if (act === 'new') showNewGame(h, inGame);
    else if (act === 'tutorial') {
      if (inGame) void confirmDialog('Start the tutorial?', 'The current game will be left behind. Save it first if you want to come back to it.', 'Start tutorial', false).then((ok) => ok && startTutorial());
      else startTutorial();
    }
    else if (act === 'loadmenu') showSlots(h, 'load', inGame);
    else if (act === 'savemenu') showSlots(h, 'save', inGame);
    else if (act === 'options') showOptions(h, inGame);
  };
  openDialog('dlg-menu');
}

/** Audio options: music and sound effects, each with a switch and a volume. */
function showOptions(h: MenuHandlers, inGame: boolean) {
  const body = $('menu-body');
  const row = (id: string, label: string, on: boolean, vol: number, hint: string) => `
    <div class="opt-row">
      <label class="opt-switch"><input type="checkbox" id="${id}-on" ${on ? 'checked' : ''}> ${label}</label>
      <input type="range" id="${id}-vol" min="0" max="100" value="${Math.round(vol * 100)}" aria-label="${label} volume">
      <small class="muted">${hint}</small>
    </div>`;
  body.innerHTML = `
    <h2 class="menu-sub">Options</h2>
    <div class="opt-list">
      ${row('opt-music', 'Music', music.enabled, music.volume, 'An orchestral score written as you play, in the style of your era and the manner of your people; darker in wartime. <kbd>Shift</kbd>+<kbd>M</kbd>')}
      ${row('opt-sfx', 'Sound effects', sfx.enabled, sfx.volume, 'Units, battles and events. <kbd>M</kbd>')}
    </div>
    <div class="row-end"><button data-act="back">Back</button></div>`;
  const bind = (id: string, set: (on: boolean) => void, vol: (v: number) => void) => {
    (document.getElementById(`${id}-on`) as HTMLInputElement).onchange = (e) => {
      set((e.target as HTMLInputElement).checked);
      h.audio();
    };
    (document.getElementById(`${id}-vol`) as HTMLInputElement).oninput = (e) => vol(Number((e.target as HTMLInputElement).value) / 100);
  };
  bind('opt-music', (on) => music.setEnabled(on), (v) => music.setVolume(v));
  bind('opt-sfx', (on) => sfx.setEnabled(on), (v) => {
    sfx.setVolume(v);
    sfx.play('select');
  });
  body.onclick = (e) => {
    if ((e.target as HTMLElement).closest('[data-act="back"]')) showMainMenu(h, inGame);
  };
}

/** `failed`: the last try did not work. A toast would be hidden behind the menu, so say so here. */
function showSlots(h: MenuHandlers, mode: 'load' | 'save', inGame: boolean, failed = false) {
  const body = $('menu-body');
  const keys = mode === 'load' ? [AUTOSAVE, ...SLOTS] : SLOTS;
  body.innerHTML = `
    <h2 style="text-align:center;font:600 18px var(--serif)">${mode === 'load' ? 'Load Game' : 'Save Game'}</h2>
    <div class="slots">
      ${keys
        .map((k, i) => {
          const s = info(k);
          const label = k === AUTOSAVE ? 'Autosave' : `Slot ${i + (mode === 'load' ? 0 : 1)}`;
          const desc = s ? `${esc(s.nation)} — turn ${s.turn}, ${formatYear(s.year)} · ${new Date(s.savedAt).toLocaleString()}` : 'Empty';
          const disabled = mode === 'load' && !s ? 'disabled' : '';
          return `<div class="slot"><button data-slot="${k}" ${disabled}>${mode === 'load' ? 'Load' : 'Save'} ${label}</button><span>${desc}</span></div>`;
        })
        .join('')}
    </div>
    ${failed ? `<p class="slot-failed neg" role="alert">${mode === 'load' ? '<b>That save could not be loaded.</b> It is damaged, or from another version of the game.' : `<b>Not saved.</b> ${SAVE_REFUSED}`}</p>` : ''}
    <div class="row-end"><button data-act="back">Back</button></div>`;
  body.onclick = (e) => {
    const el = e.target as HTMLElement;
    const slot = el.closest<HTMLElement>('[data-slot]')?.dataset.slot;
    if (slot) {
      const done = mode === 'load' ? h.load(slot) : h.save(slot);
      // loading closes the menu
      if (mode === 'save' || !done) showSlots(h, mode, inGame, !done);
      return;
    }
    if (el.closest('[data-act="back"]')) showMainMenu(h, inGame);
  };
}

/** The realm first selected for each start era. */
export const DEFAULT_REALM: Record<StartEra, string> = { medieval: 'france', classical: 'rome' };

function showNewGame(h: MenuHandlers, inGame: boolean) {
  const body = $('menu-body');
  let era: StartEra = 'medieval';
  let chosen = DEFAULT_REALM[era];
  body.innerHTML = `
    <div class="era-pick" role="radiogroup" aria-label="Start era">
      ${(['medieval', 'classical'] as StartEra[])
        .map((id) => {
          const e = START_ERAS[id];
          return `<button class="era-opt ${id === era ? 'on' : ''}" data-era="${id}" role="radio" aria-checked="${id === era}">
            <b>${e.name} <span class="muted">· ${formatYear(e.startYear)}</span></b><small>${esc(e.blurb)}</small></button>`;
        })
        .join('')}
    </div>
    <p class="muted" style="text-align:center;margin:0">Choose a realm. The rest of Europe will be led by the computer.</p>
    <div class="realm-pick">
      <div class="nations" id="ng-nations" role="radiogroup" aria-label="Realm"></div>
      <aside class="realm-detail" id="ng-detail" aria-live="polite"></aside>
    </div>
    <div class="opts">
      <label>Difficulty <select id="ng-diff"><option value="easy">Easy</option><option value="normal" selected>Normal</option><option value="hard">Hard</option></select></label>
      <label>Map <select id="ng-reveal"><option value="1" selected>Known world</option><option value="0">Unexplored</option></select></label>
      <label>Seed <input id="ng-seed" type="number" placeholder="random" style="width:110px"></label>
    </div>
    <div class="row-end"><button data-act="back">Back</button><button class="primary" data-act="start">Begin the reign</button></div>`;
  const realms = () => {
    $('ng-nations').innerHTML = majorsOf(era)
      .map(
        (n) => `<button class="nation ${n.id === chosen ? 'on' : ''}" data-nation="${n.id}" role="radio" aria-checked="${n.id === chosen}" style="border-left-color:${n.color}">
          ${leaderPortrait(n.id, 46)}<span><b>${esc(n.name)}</b><small>${esc(n.leader.name)} · ${esc(n.capital.name)}</small></span></button>`,
      )
      .join('');
  };
  const detail = () => {
    const n = majorsOf(era).find((x) => x.id === chosen)!;
    const culture = cultureOf(n.id);
    $('ng-detail').innerHTML = `
      ${leaderPortrait(n.id, 150)}
      <h2>${esc(n.leader.name)}</h2>
      <div class="leader-title">${esc(n.leader.title)} · ${esc(n.leader.years)}</div>
      <p class="leader-bio">${esc(n.leader.bio)}</p>
      <dl>
        <dt>Realm</dt><dd><span class="swatch" style="background:${n.color}"></span> ${esc(n.name)}</dd>
        <dt>Capital</dt><dd>${esc(n.capital.name)}</dd>
        <dt>Trait</dt><dd>${esc(n.traitText.replace(/, starts with .*$/, '.'))}</dd>
        <dt>Starts with</dt><dd>${n.startTechs.map((t) => esc(TECHS[t].name)).join(', ')}</dd>
        ${culture ? `<dt>Music</dt><dd>${esc(CULTURES[culture].blurb)}</dd>` : ''}
      </dl>`;
    // out of a game, the menu plays the theme as the chosen realm would
    if (!inGame) music.setScene({ kind: 'menu', culture });
  };
  realms();
  detail();
  body.onclick = (e) => {
    const el = e.target as HTMLElement;
    const pick = el.closest<HTMLElement>('[data-era]');
    if (pick && pick.dataset.era !== era) {
      era = pick.dataset.era as StartEra;
      chosen = DEFAULT_REALM[era];
      body.querySelectorAll<HTMLElement>('.era-opt').forEach((b) => {
        b.classList.toggle('on', b.dataset.era === era);
        b.setAttribute('aria-checked', String(b.dataset.era === era));
      });
      realms();
      detail();
      return;
    }
    const n = el.closest<HTMLElement>('[data-nation]');
    if (n) {
      chosen = n.dataset.nation!;
      body.querySelectorAll<HTMLElement>('.nation').forEach((b) => {
        b.classList.toggle('on', b.dataset.nation === chosen);
        b.setAttribute('aria-checked', String(b.dataset.nation === chosen));
      });
      detail();
      return;
    }
    if (el.closest('[data-act="back"]')) {
      if (!inGame) music.setScene({ kind: 'menu' });
      showMainMenu(h, inGame);
    }
    if (el.closest('[data-act="start"]')) {
      const diff = (document.getElementById('ng-diff') as HTMLSelectElement).value as Difficulty;
      const seedRaw = (document.getElementById('ng-seed') as HTMLInputElement).value;
      const reveal = (document.getElementById('ng-reveal') as HTMLSelectElement).value === '1';
      closeDialog('dlg-menu');
      h.newGame(chosen, diff, seedRaw ? Number(seedRaw) : undefined, reveal, era);
    }
  };
}

// -------------------------------------------------------------- research

/** What a tech unlocks: in game `g` only what exists there, else everything. */
export function unlocksOf(tech: string, g?: Game): string[] {
  const out: string[] = [];
  const here = (d: { classical?: boolean }) => !g || g.inGame(d);
  for (const u of UNIT_LIST) if (u.tech === tech && here(u)) out.push(u.name);
  for (const b of BUILDING_LIST) if (b.tech === tech && here(b)) out.push(b.wonder ? `★ ${b.name}` : b.project ? `◆ ${b.name}` : b.name);
  return out;
}

export interface TechHandlers {
  /** study this tech now (clears any goal) */
  research(tech: string): void;
  /** work toward this tech step by step (null clears the goal) */
  goal(tech: string | null): void;
}

export function showTech(g: Game, h: TechHandlers) {
  const pid = g.humanId;
  const p = g.player(pid);
  const avail = new Set(g.availableTechs(pid));
  const techs = TECH_LIST.filter((t) => g.inGame(t));
  const eras = [...new Set(techs.map((t) => t.era))].sort((a, b) => a - b);
  const sci = g.citiesOf(pid).reduce((s, c) => s + computeCityYields(g, c).sci, 0);
  const goal = p.researchGoal ?? null;
  const path = goal ? g.techPath(pid, goal) : [];
  const turnsFor = (cost: number) => (sci > 0 ? Math.max(1, Math.ceil(cost / sci)) : '∞');
  const goalCost = path.reduce((s, t) => s + g.techCost(pid, t), 0) - (p.research && path.includes(p.research) ? p.researchProgress : 0);
  const name = (id: string) => TECH_LIST.find((x) => x.id === id)!.name;
  const banner = goal
    ? `<div class="tech-goal"><span>Goal: <b>${esc(name(goal))}</b> · ${path.length} tech${path.length === 1 ? '' : 's'} · about ${turnsFor(goalCost)} turns</span><button data-goal-clear>Clear goal</button></div>`
    : `<div class="tech-goal muted">${act('Click', 'Tap')} an available technology to study it, or a locked one to make it your goal: research then works toward it step by step.${act(' Hover a technology to see what it needs.', '')}</div>`;
  $('tech-body').innerHTML =
    banner +
    `<div class="tech-tree">${eras
      .map(
        (era) => `<section class="era"><h2>${ERA_NAMES[era]}</h2>
      ${techs
        .filter((t) => t.era === era)
        .map((t) => {
          const known = p.techs.includes(t.id);
          const current = p.research === t.id;
          const cls = known ? 'known' : current ? 'current' : avail.has(t.id) ? 'avail' : 'locked';
          const step = path.indexOf(t.id);
          const cost = g.techCost(pid, t.id);
          const note = g.startEra === 'classical' ? (t.classicalNote ?? t.note) : t.note;
          const unl = [...unlocksOf(t.id, g), ...(note ? [note] : [])].join(', ');
          const prog = current ? `<div class="pbar"><i style="width:${Math.min(100, (p.researchProgress / cost) * 100)}%"></i></div>` : '';
          const status = known ? 'Known' : `${cost} science · ${turnsFor(cost - (current ? p.researchProgress : 0))} turns`;
          return `<button class="tech ${cls}${step >= 0 ? ' onpath' : ''}${t.id === goal ? ' goal' : ''}" data-tech="${t.id}" ${known ? 'disabled' : ''}
            title="${known ? '' : cls === 'locked' ? 'Set as research goal' : 'Research now'}">
            ${step >= 0 ? `<span class="step">${step + 1}</span>` : ''}
            <b>${esc(t.name)}</b>
            <span class="muted">${status}</span>
            ${unl ? `<span class="unl">${esc(unl)}</span>` : ''}
            ${g.prereqsOf(t.id).length && !known ? `<span class="muted">Needs: ${g.prereqsOf(t.id).map(name).join(', ')}</span>` : ''}
            ${prog}
          </button>`;
        })
        .join('')}</section>`,
      )
      .join('')}</div>`;
  const body = $('tech-body');
  // hovering a tech lights up everything it still needs, and what it leads to
  const mark = (id: string | null) => {
    const need = new Set(id ? g.techPath(pid, id) : []);
    const leads = new Set(id ? techs.filter((t) => g.prereqsOf(t.id).includes(id)).map((t) => t.id) : []);
    body.querySelectorAll<HTMLElement>('[data-tech]').forEach((el) => {
      const t = el.dataset.tech!;
      el.classList.toggle('needs', !!id && t !== id && need.has(t));
      el.classList.toggle('leads', leads.has(t));
    });
    body.querySelector('.tech-tree')?.classList.toggle('hovering', !!id);
  };
  body.onmouseover = (e) => mark((e.target as HTMLElement).closest<HTMLElement>('[data-tech]')?.dataset.tech ?? null);
  body.onmouseleave = () => mark(null);
  body.onclick = (e) => {
    const el = e.target as HTMLElement;
    if (el.closest('[data-goal-clear]')) {
      h.goal(null);
      showTech(g, h);
      return;
    }
    const t = el.closest<HTMLElement>('[data-tech]')?.dataset.tech;
    if (!t || p.techs.includes(t)) return;
    if (avail.has(t)) h.research(t);
    else h.goal(t);
    closeDialog('dlg-tech');
  };
  openDialog('dlg-tech');
  // begin at what is being studied, or can be: by mid-game the first eras are all known, and fill the screen
  const tree = body.querySelector('.tech-tree')!;
  const now = (body.querySelector('.tech.current') ?? body.querySelector('.tech.avail'))?.closest('.era');
  if (now) tree.scrollLeft += now.getBoundingClientRect().left - tree.getBoundingClientRect().left;
}

// ------------------------------------------------------------- diplomacy

export interface DiploHandlers {
  declareWar(pid: number): void;
  proposePeace(pid: number): void;
}

export function showDiplomacy(g: Game, h: DiploHandlers) {
  const me = g.humanId;
  const row = (pid: number) => {
    const p = g.player(pid);
    const r = g.relation(me, pid);
    const isMe = pid === me;
    const status = isMe ? '—' : r.war ? '<span class="status-war">At war</span>' : '<span class="status-peace">Peace</span>';
    const treaty = !isMe && !r.war && !g.canDeclareWar(me, pid) ? `<span class="muted">treaty ${g.s.turn - r.since}/10</span>` : '';
    const action = isMe
      ? ''
      : r.war
        ? `<button data-peace="${pid}">Propose peace</button>`
        : `<button class="danger" data-war="${pid}" ${g.canDeclareWar(me, pid) ? '' : 'disabled'}>Declare war</button>`;
    return `<tr class="${isMe ? 'me' : ''}">
      <td><span class="realm-cell">${p.isMinor ? `<span class="swatch" style="background:${p.color}"></span>` : leaderPortrait(p.nation, 26)} <span>${esc(p.name)}${p.ruler ? ` <span class="muted">· ${esc(p.ruler)}</span>` : ''}</span></span></td>
      <td>${status} ${treaty}</td>
      <td>${p.religion ? `${faithIcon(p.religion, 14)} ${RELIGIONS[p.religion].adjective}` : ''}</td>
      <td class="num">${g.citiesOf(pid).length}</td>
      <td class="num">${p.projects?.includes('manhattanProject') ? '<span class="neg" title="Has developed the bomb">☢</span> ' : ''}${g.militaryStrength(pid)}</td>
      <td class="num">${g.score(pid)}</td>
      <td>${action}</td></tr>`;
  };
  const majors = g.majors().filter((p) => p.alive).map((p) => p.id);
  const minors = g.s.players.filter((p) => p.isMinor && p.alive).map((p) => p.id);
  const head = '<tr><th>Realm</th><th>Relation</th><th>Faith</th><th class="num">Cities</th><th class="num">Army</th><th class="num">Score</th><th></th></tr>';
  $('diplo-body').innerHTML = `
    <div class="scroll">
      <table class="grid">${head}${majors.map(row).join('')}</table>
      <div class="diplo-section"><h2 style="font:600 15px var(--serif);color:var(--gold)">Independent states</h2>
      <table class="grid">${head}${minors.map(row).join('')}</table></div>
    </div>`;
  $('diplo-body').onclick = (e) => {
    const el = e.target as HTMLElement;
    const war = el.closest<HTMLElement>('[data-war]')?.dataset.war;
    const peace = el.closest<HTMLElement>('[data-peace]')?.dataset.peace;
    if (war !== undefined) h.declareWar(Number(war));
    if (peace !== undefined) h.proposePeace(Number(peace));
  };
  openDialog('dlg-diplo');
}

export function peaceWouldBeAccepted(g: Game, ai: number): boolean {
  return acceptsPeace(g, ai, g.humanId);
}

// ---------------------------------------------------------------- empire

/** The luxuries a realm holds, what they bring, and what is still to find. */
export function luxuryLine(g: Game, pid: number): string {
  const held = luxuryKinds(g, pid);
  const all = (Object.keys(RESOURCES) as ResourceId[]).filter((r) => RESOURCES[r].kind === 'luxury');
  const missing = all.filter((r) => !held.includes(r)).map((r) => RESOURCES[r].name.toLowerCase());
  const per = `each kind adds +${Math.round(LUXURY_GOLD_PCT * 100)}% gold in every city and +${LUXURY_CULTURE} culture in the capital`;
  if (!held.length) return `<b>Luxuries:</b> none yet. ${missing.join(', ')}: ${per}.`;
  const bonus = `+${Math.round(held.length * LUXURY_GOLD_PCT * 100)}% gold, +${held.length * LUXURY_CULTURE} culture`;
  return `<b>Luxuries:</b> ${held.map((r) => esc(RESOURCES[r].name)).join(', ')} <span class="pos">(${bonus})</span>${missing.length ? ` <span class="muted">· still to find: ${missing.join(', ')}</span>` : ''}`;
}

export function showEmpire(g: Game, onCity: (id: number) => void) {
  const me = g.humanId;
  const cities = g.citiesOf(me).sort((a, b) => b.pop - a.pop);
  const rows = cities
    .map((c) => {
      const y = computeCityYields(g, c);
      const cost = c.build ? buildCost(c.build) : 0;
      const prod = effectiveProd(g, c, c.build, y.prod);
      const turns = c.build && c.build.kind !== 'wealth' && prod > 0 ? Math.max(1, Math.ceil((cost - c.prod) / prod)) : '';
      return `<tr data-city="${c.id}" style="cursor:pointer">
        <td>${c.isCapital ? '★ ' : ''}${esc(c.name)} ${faithIcon(c.religion, 12)}${y.dissent ? ' <span class="neg" title="Dissent: not of your state religion">dissent</span>' : ''}</td><td class="num">${c.pop}</td>
        <td class="num ${y.surplus >= 0 ? 'pos' : 'neg'}">${y.surplus >= 0 ? '+' : ''}${y.surplus}</td>
        <td class="num">${y.prod}</td><td class="num">${y.gold}</td><td class="num">${y.sci}</td>
        <td>${c.build ? esc(buildName(c.build)) : '<span class="neg">— choose —</span>'} <span class="muted">${turns ? `${turns}t` : ''}</span></td>
        <td class="num">${c.unrest > 0 ? `<span class="neg">unrest ${c.unrest}</span>` : ''}</td></tr>`;
    })
    .join('');
  const p = g.player(me);
  $('empire-body').innerHTML = `
    <p class="muted">${cities.length} cities · ${g.unitsOf(me).length} units · ${p.techs.length} techs · score ${g.score(me)}${spaceStatus(g, me) ? ` · <b class="space">${spaceStatus(g, me)}</b>` : ''}</p>
    <p class="luxuries">${luxuryLine(g, me)}</p>
    <div class="scroll"><table class="grid">
      <tr><th>City</th><th class="num">Pop</th><th class="num">Food</th><th class="num">Prod</th><th class="num">Gold</th><th class="num">Sci</th><th>Building</th><th></th></tr>
      ${rows}
    </table></div>`;
  $('empire-body').onclick = (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-city]')?.dataset.city;
    if (id) {
      closeDialog('dlg-empire');
      onCity(Number(id));
    }
  };
  openDialog('dlg-empire');
}

// ------------------------------------------------------------------ help

export function showHelp(g?: Game) {
  const classical = g?.startEra === 'classical';
  const faiths = RELIGION_LIST.filter((r) => !g || g.inGame(r));
  $('help-body').innerHTML = `
  <p class="help-guide">This is the short version. The <a href="guide.html" target="_blank" rel="noopener">full game guide ↗</a> covers every rule, unit, building and tech in detail.</p>
  <div class="help-cols">
    <div><h2>Controls</h2><ul>${
      touchUI()
        ? `
      <li><b>Tap</b> a unit or city to select it, and tap a city twice to open it.</li>
      <li>With a unit selected, <b>tap</b> a tile to see the path (numbers mark where each turn ends) or the odds of an attack, then <b>tap it again</b> to go.</li>
      <li><b>Hold</b> a tile to see what it holds and yields. With a unit selected, holding previews a move there, even onto your own units or into your city: tap again to go.</li>
      <li><b>Drag</b> to pan and <b>pinch</b> to zoom. Tap the minimap, a notification or a Chronicle entry to jump there.</li>
      <li>The buttons by the unit's portrait fortify, sleep, skip, found cities, preach and launch. The button in the corner ends the turn.</li>`
        : `
      <li><b>Left-click</b> a unit or city to select it.</li>
      <li><b>Right-click</b> (or left-click empty ground while a unit is selected) to move or attack. Hover to preview the path; numbers mark where each turn ends.</li>
      <li><b>Drag</b> to pan, <b>wheel</b> or <kbd>+</kbd>/<kbd>−</kbd> to zoom, arrow keys to scroll. On a touch screen, tap twice to move and pinch to zoom.</li>
      <li><kbd>Space</kbd>/<kbd>N</kbd> next unit · <kbd>F</kbd> fortify · <kbd>S</kbd> sleep · <kbd>B</kbd> found city · <kbd>P</kbd> preach · <kbd>L</kbd> launch · <kbd>C</kbd> centre · <kbd>Del</kbd> disband</li>
      <li>Click the minimap or a log entry to jump there.</li>
      <li><kbd>Enter</kbd> end turn · <kbd>T</kbd> research · <kbd>D</kbd> diplomacy · <kbd>E</kbd> empire · <kbd>M</kbd> sound on/off · <kbd>Shift</kbd>+<kbd>M</kbd> music on/off · <kbd>Esc</kbd> deselect / menu</li>`
    }
    </ul></div>
    <div><h2>Expand &amp; exploit</h2><ul>
      <li>Settlers found cities (3+ tiles apart, not in foreign land). New cities take the name of the nearest real town.</li>
      <li>Cities work their best tiles. Food grows population; production builds units, buildings and wonders; gold pays upkeep and can rush-buy.</li>
      <li>Culture pushes borders out to 2 and then 3 tiles. Rivers add gold and act as roads.</li>
      <li>Learn <b>Sailing</b> to embark onto coastal waters (a whole turn to embark/land), <b>Navigation</b> for the open sea.</li>
    </ul></div>
    <div><h2>Exterminate</h2><ul>
      <li>Attack odds depend on strength ratio, terrain, fortification, walls and veterancy — ${act('hover', 'tap')} an enemy to see the forecast.</li>
      <li>Archers and siege engines shoot two tiles without retaliation; siege is doubly effective against cities.</li>
      <li>Kill every defender, then march a melee or mounted unit in to capture a city.</li>
      <li>Peace treaties last at least 10 turns.</li>
    </ul></div>
    <div><h2>Faith</h2><ul>
      <li>Every city follows a faith, shown by the badge on its name: ${faiths.map((r) => `${faithIcon(r.id, 13)} <b>${r.name}</b> ${r.effectText}`).join(', ')}.</li>
      <li>Your <b>state religion</b> is your capital's. Cities of another faith are in dissent: −${Math.round(DISSENT_PROD_PCT * 100)}% production, and they resist longer when conquered.</li>
      <li>Cities press their faith on others within 6 tiles. Size, Temples and some wonders add pressure, and a city that is outweighed converts.</li>
      <li>Holy cities (${classical ? 'Cumae, Gadir, Cenabum and Uppsala at first' : 'Rome, Tunis'}) give +${HOLY_CITY.gold} gold and +${HOLY_CITY.culture} culture, send out +${HOLY_CITY.pressure} pressure and never convert. ${classical ? 'The first great power to learn <b>Monotheism</b> founds Catholicism in its capital, the first to learn <b>Theology</b> Islam, and the first to learn <b>Printing Press</b> starts the Reformation. Once a world faith exists the old gods wane, and a realm of the old gods that learns its founding tech converts.' : 'The first great power to learn <b>Printing Press</b> starts the Reformation in its capital.'}</li>
      <li>With <b>Theology</b>, cities train <b>Missionaries</b>. Next to or inside a city of another faith, ${act('press <kbd>P</kbd>', 'tap <b>Preach</b>')} to convert it at once.</li>
    </ul></div>
    <div><h2>Super weapons</h2><ul>
      <li>With <b>Nuclear Fission</b>, build the <b>Manhattan Project</b> to develop the bomb. Then cities can build <b>Atomic Bombs</b> (range 10, blast radius 1) and, with <b>Rocketry</b>, <b>Nuclear Missiles</b> (range 24, blast radius 2).</li>
      <li>${act('Select one and press <kbd>L</kbd>, then click a target.', 'Select one and tap <b>Launch</b>, then tap a target twice.')} The blast is previewed in red. Every unit in it dies, yours included, and cities in it lose most of their people and many buildings.</li>
      <li>Land in the blast yields nothing for ${FALLOUT_TURNS} turns. Striking a realm you are at peace with means war, and other powers will be readier to make war on you.</li>
      <li>A <b>Missile Shield</b> (Satellites) shoots down ${Math.round(SHIELD_CHANCE * 100)}% of strikes aimed within ${SHIELD_RANGE} tiles of its city.</li>
    </ul></div>
    <div><h2>Natural disasters</h2><ul>
      <li>From turn ${DISASTER_GRACE_TURNS}, ${DISASTER_LIST.map((d) => `${d.icon} ${d.name.toLowerCase()}`).join(', ')} can strike any realm. They never destroy a city.</li>
      <li>Aqueducts and Hospitals guard against plague, and Granaries and Supermarkets against famine.</li>
      <li>Flooded land (blue) grows no food, and ash (grey) yields nothing, for a few turns.</li>
      <li>${g ? `On ${g.s.difficulty[0].toUpperCase() + g.s.difficulty.slice(1)} difficulty, disasters come ${DISASTER_SCALE[g.s.difficulty].frequency}× as often as on Normal and strike ${DISASTER_SCALE[g.s.difficulty].severity}× as hard.` : 'Easy halves how often they come, and Hard makes them more frequent and more severe.'}</li>
    </ul></div>
    <div><h2>Victory</h2><ul>
      <li><b>Conquest</b>: be the last great power standing.</li>
      <li><b>Domination</b>: hold every great power's original capital.</li>
      <li><b>Space</b>: with <b>Space Flight</b>, build the Apollo Program, then a Spaceport and the three parts of a colony ship. The first ship to arrive, ${FLIGHT_TURNS} turns after launch, wins. If your capital falls during the flight, the ship is lost.</li>
      <li><b>Score</b>: highest score when turn ${g?.s.maxTurns ?? START_ERAS.medieval.maxTurns} ends (2050 AD).</li>
      <li>You are out of the game when your last city falls.</li>
    </ul></div>
  </div>`;
  openDialog('dlg-help');
}

// ------------------------------------------------------------- game over

export function showGameOver(g: Game, onNew: () => void, onContinue: () => void) {
  const w = g.s.winner!;
  const me = g.humanId;
  const won = w.player === me;
  const kinds = { conquest: 'Conquest', domination: 'Domination', enlightenment: 'Enlightenment', score: 'Score', space: 'Space' };
  $('over-title').textContent = won ? 'Victory' : 'Defeat';
  const winner = w.player >= 0 ? g.player(w.player) : null;
  const ranking = g
    .majors()
    .map((p) => ({ p, s: g.score(p.id) }))
    .sort((a, b) => b.s - a.s);
  $('over-body').innerHTML = `
    <p class="subtitle">${winner ? `${esc(winner.name)} — ${kinds[w.kind]} victory in ${formatYear(g.year())}` : 'Your realm has fallen.'}</p>
    <table class="grid">
      <tr><th>Realm</th><th class="num">Cities</th><th class="num">Techs</th><th class="num">Score</th></tr>
      ${ranking.map(({ p, s }) => `<tr class="${p.id === me ? 'me' : ''}"><td><span class="swatch" style="background:${p.color}"></span> ${esc(p.name)}${p.alive ? '' : ' <span class="muted">(destroyed)</span>'}</td><td class="num">${g.citiesOf(p.id).length}</td><td class="num">${p.techs.length}</td><td class="num">${s}</td></tr>`).join('')}
    </table>
    <div class="row-end"><button data-act="look">Look at the map</button><button class="primary" data-act="new">New game</button></div>`;
  $('over-body').onclick = (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'new') {
      closeDialog('dlg-over');
      onNew();
    } else if (act === 'look') {
      closeDialog('dlg-over');
      onContinue();
    }
  };
  openDialog('dlg-over');
}
