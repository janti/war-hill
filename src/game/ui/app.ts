import type Phaser from 'phaser';
import { audio } from '../audio/audio.ts';
import { beginMission, fallen, fillSquad, finishMission, isOver, living, newCampaign, rankOf, recordDeath, recruitReplacements, soldier, toggleSquad, vacancies, type Campaign, type Debrief, type Soldier } from '../campaign.ts';
import { DIFFICULTIES, type DifficultyId } from '../data/difficulty.ts';
import { MISSIONS, unlockedWeapons } from '../data/missions.ts';
import { insignia, rankPerks, RANKS } from '../data/ranks.ts';
import { rating, REMARKS, SMALL_PRINT } from '../data/text.ts';
import { PRIMARIES, SPECIALS, WEAPONS } from '../data/weapons.ts';
import { CROSS_NAMES, crossTier, graveFrame } from '../graves.ts';
import { currentSlot, importCampaign, loadCampaign, loadSettings, MAX_IMPORT, peekSlot, saveCampaign, saveSettings, selectSlot, serialize, SLOTS, type Settings, type Slot } from '../save.ts';
import type { HillScene } from '../scenes/hill.ts';
import type { MissionData, MissionScene } from '../scenes/mission.ts';
import type { Unit, World } from '../sim/world.ts';

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const DESKTOP = navigator.userAgent.includes('Electron');
let atlas: Record<string, { frame: { x: number; y: number; w: number; h: number } }> = {};
/** An atlas sprite as plain HTML. */
export function sprite(f: string, k = 2): string {
  const r = atlas[f]?.frame;
  return r ? `<i class="spr" style="width:${r.w * k}px;height:${r.h * k}px;background-position:${-r.x * k}px ${-r.y * k}px;background-size:${1024 * k}px auto"></i>` : '';
}
const time = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Owns campaign, settings and menus; scenes ask it for data and report results. */
export class App {
  game!: Phaser.Game; campaign: Campaign | null = null; settings: Settings; freshGraves = new Set<number>(); private root!: HTMLElement; private run = 0; private runSquad = 0;
  constructor() { this.settings = loadSettings(localStorage); }

  start(game: Phaser.Game): void {
    this.game = game;
    atlas = (game.cache.json.get('atlasData') as { frames: typeof atlas }).frames;
    this.root = document.getElementById('ui')!;
    document.documentElement.style.setProperty('--atlas', `url("${new URL('assets/atlas.png', document.baseURI).href}")`);
    this.slot = currentSlot(localStorage);
    const r = loadCampaign(localStorage, this.slot);
    this.campaign = r.campaign;
    audio.apply(this.settings);
    const unlock = (): void => audio.unlock();
    if (DESKTOP) {
      const x = document.createElement('button');
      x.id = 'quitx'; x.textContent = '✕'; x.title = 'Quit (Ctrl+Q)'; x.dataset.a = 'askquit';
      this.root.append(x);
      window.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.code === 'KeyQ') { e.preventDefault(); this.askQuit(); } else if (e.code === 'Escape' && !e.repeat && !this.game.scene.isActive('mission')) { if (document.getElementById('panel')) this.act('close', ''); else this.askQuit(); }
      });
    }
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
    this.root.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (b && !(b as HTMLButtonElement).disabled) { audio.play('click'); this.act(b.dataset.a!, b.dataset.v ?? ''); } });
    this.root.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; if (i.dataset.s) this.setting(i.dataset.s as keyof Settings, i.type === 'checkbox' ? i.checked : Number(i.value)); });
    this.notice = r.notice;
    window.addEventListener('keydown', (e) => { if ((e.code === 'Enter' || e.code === 'Space') && this.game.scene.isActive('title') && !document.getElementById('panel')) { e.preventDefault(); this.act('enlist', ''); } });
    if (DESKTOP) audio.unlock(); // the shell allows sound without a click
  }
  private notice: string | null = null;
  // --- title -----------------------------------------------------------------------------------------
  titleMenu(): void {
    this.drop('panel', 'grave', 'menu');
    const print = SMALL_PRINT[Math.floor(Math.random() * SMALL_PRINT.length)]!;
    this.layer('title').innerHTML = `<h1>WAR HILL</h1><p class="ribbon">Welcome to the Rank and File</p><div class="enlist"><button data-a="enlist" class="hot">${this.campaign ? 'Report for duty' : 'Enlist today'}</button><button data-a="mute" aria-label="Sound on or off">${this.settings.mute ? 'Sound: off' : 'Sound: on'}</button><small>${print}</small></div>`;
  }
  private enlist(): void {
    this.drop('title');
    audio.track(false);
    this.game.scene.stop('title'); this.game.scene.start('hill');
    this.hillMenu();
    const r = { notice: this.notice };
    this.notice = null;
    if (r.notice) this.panel('notice', `<h2>About your save</h2><p>${esc(r.notice)}</p>${this.close()}`);
  }
  private slot: Slot = 1; /** Where a new or imported campaign goes. */ private target: Slot = 1; private incoming: Campaign | null = null;
  /** Switch to a slot and rebuild the station from its data. */
  private openSlot(n: Slot): void {
    this.slot = n; selectSlot(localStorage, n);
    const r = loadCampaign(localStorage, n);
    this.campaign = r.campaign; this.freshGraves.clear();
    this.drop('panel', 'grave');
    this.game.scene.stop('hill'); this.game.scene.start('hill');
    this.hillMenu();
    if (r.notice) this.panel('notice', `<h2>About your save</h2><p>${esc(r.notice)}</p>${this.close()}`);
  }
  private summary(c: Campaign): string { return `${DIFFICULTIES[c.difficulty].name}, ${c.mission >= MISSIONS.length ? 'won' : isOver(c) ? 'over' : `mission ${c.mission + 1} of ${MISSIONS.length}`}. ${living(c).length} active, ${fallen(c).length} fallen, ${c.recruits} waiting.`; }
  private slotsPanel(): void {
    this.panel('slots', `<h2>Campaigns</h2><p>Three hills, three sets of regrets. Everything saves by itself.</p><ul class="roster">${SLOTS.map((n) => {
      const c = n === this.slot ? this.campaign : peekSlot(localStorage, n), b = (a: string, t: string): string => `<button data-a="${a}" data-v="${n}">${t}</button>`;
      return `<li class="${n === this.slot ? 'on' : ''}" data-slot="${n}"><div><b>Slot ${n}${n === this.slot ? ' (in use)' : ''}</b><small>${c ? this.summary(c) : 'Empty. Suspiciously peaceful.'}</small></div>${c && n !== this.slot ? b('load', 'Play') : ''}${c ? b('export', 'Export') : b('newin', 'New')}${b('import', 'Import')}</li>`;
    }).join('')}</ul>${this.close()}`, true);
  }
  private exportSlot(n: Slot): void {
    const c = n === this.slot ? this.campaign : peekSlot(localStorage, n);
    if (!c) return;
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([serialize(c)], { type: 'application/json' }));
    a.href = url; a.download = `war-hill-slot${n}-mission${Math.min(c.mission + 1, MISSIONS.length)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  private chooseFile(n: Slot): void {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = '.json,application/json'; i.id = 'importfile'; i.hidden = true;
    document.getElementById('importfile')?.remove();
    this.root.append(i);
    i.onchange = async () => {
      const f = i.files?.[0];
      i.remove();
      if (!f) return;
      const c = f.size > MAX_IMPORT ? null : importCampaign(await f.text()), old = n === this.slot ? this.campaign : peekSlot(localStorage, n);
      if (!c) { this.panel('badimport', `<h2>That is not a campaign</h2><p>The file is damaged, or it belongs to something else. Nothing was changed.</p><footer><button data-a="slots">Back</button></footer>`); return; }
      this.target = n; this.incoming = c;
      if (!old) { this.act('doimport', ''); return; }
      this.panel('confirmimport', `<h2>Replace slot ${n}?</h2><p>Now: ${this.summary(old)}</p><p>File: ${this.summary(c)}</p><p class="warn">The campaign in slot ${n} will be gone for good. Export it first if you care.</p><footer><button data-a="slots">Cancel</button><button data-a="doimport" class="hot">Replace</button></footer>`);
    };
    i.click();
  }
  private save(): void { if (this.campaign && !saveCampaign(localStorage, this.campaign, this.slot)) console.warn('Saving failed'); }
  private hill(): HillScene { return this.game.scene.getScene('hill') as HillScene; }
  private mission(): MissionScene { return this.game.scene.getScene('mission') as MissionScene; }
  private next(): (typeof MISSIONS)[number] | undefined { return MISSIONS[this.campaign?.mission ?? 0]; }
  nameOf(id: number): string { return this.campaign ? soldier(this.campaign, id)?.name ?? '?' : '?'; }

  // --- DOM helpers -----------------------------------------------------------------------------
  private layer(id: string): HTMLElement { let e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; this.root.append(e); } return e; }
  private drop(...ids: string[]): void { for (const id of ids) document.getElementById(id)?.remove(); }
  private panel(id: string, html: string, wide = false): void { this.drop('panel'); const e = this.layer('panel'); e.innerHTML = `<section class="box${wide ? ' wide' : ''}" data-panel="${id}" role="dialog">${html}</section>`; e.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true }); }
  private close(label = 'Back'): string { return `<footer><button data-a="close">${label}</button></footer>`; }
  private badge(s: Soldier): string { const r = rankOf(s); return `<small>${RANKS[r]!.name} <u>${insignia(r)}</u></small>`; }

  // --- hill ----------------------------------------------------------------------------------------
  hillMenu(): void {
    this.drop('panel', 'grave');
    const c = this.campaign, n = this.next(), won = !!c && c.mission >= MISSIONS.length, over = !!c && isOver(c), gap = c && n && !c.active ? vacancies(c, n.squad) : 0, b = (a: string, t: string, cls = '', off = false): string => `<button data-a="${a}" class="${cls}"${off ? ' disabled' : ''}>${t}</button>`;
    this.layer('menu').innerHTML = `<header><h1>WAR HILL</h1><p>Small squads. Big trouble.</p></header><nav>
      ${c && !won && !over ? (gap ? b('recruit', `Recruit ${gap}`, 'hot') : b(c.active ? 'continue' : 'brief', c.active ? 'Continue' : c.mission || c.stats.attempts ? 'Next Mission' : 'First Mission', 'hot')) : ''}
      ${b('new', 'New Campaign', c && !over && !won ? '' : 'hot')}${b('slots', 'Campaigns')}${b('barracks', 'Barracks', '', !c || !living(c).length)}${b('memorial', 'Memorial', '', !c)}${b('settings', 'Settings')}${b('credits', 'Credits')}${DESKTOP ? b('askquit', 'Quit') : ''}</nav>
      ${c ? `<aside><dl><dt>Active soldiers</dt><dd>${living(c).length}</dd><dt>Veterans</dt><dd>${living(c).filter((s) => s.survived > 0).length}</dd><dt>Fallen</dt><dd>${fallen(c).length}</dd><dt>Recruits waiting</dt><dd data-recruits>${c.recruits}</dd><dt>Missions</dt><dd>${Math.min(c.mission, MISSIONS.length)} / ${MISSIONS.length}</dd></dl>
      <p>${won ? `You went home. ${fallen(c).length} did not.` : over ? 'Nobody left to send. The hill is full and the platform is empty.' : `${DIFFICULTIES[c.difficulty].name}. Next: ${esc(n!.name)}.`}</p></aside>` : '<aside><p>The terraces are empty and the next train is on time. Start a campaign.</p></aside>'}`;
  }
  showGrave(id: number): void {
    const s = soldier(this.campaign!, id);
    if (!s?.death) return;
    this.layer('grave').innerHTML = `<article>${sprite(graveFrame(s), 4)}<div><h3>${esc(s.name)}</h3>${this.badge(s)}<p>Missions survived ${s.survived}. Eliminations ${s.kills}.<br>Fell in ${esc(s.death.missionName)}.<br>${CROSS_NAMES[crossTier(s.survived)]}.</p><q>${esc(s.death.epitaph)}</q></div><button data-a="closeGrave" aria-label="Close">✕</button></article>`;
  }
  closeGrave(): void { this.drop('grave'); }

  private act(a: string, v: string): void {
    const c = this.campaign;
    switch (a) {
      case 'close': this.drop('panel'); if (this.game.scene.isActive('hill')) this.hillMenu(); else if (this.game.scene.isActive('title')) this.titleMenu(); else if (this.game.scene.isActive('mission')) this.showPause(true); break;
      case 'closeGrave': this.closeGrave(); break;
      case 'slots': this.slotsPanel(); break;
      case 'load': this.openSlot(Number(v) as Slot); break;
      case 'export': this.exportSlot(Number(v) as Slot); break;
      case 'import': this.chooseFile(Number(v) as Slot); break;
      case 'doimport': if (this.incoming) { saveCampaign(localStorage, this.incoming, this.target); this.incoming = null; this.openSlot(this.target); } break;
      case 'newin': case 'new': this.target = a === 'newin' ? (Number(v) as Slot) : this.slot; this.panel('new', `<h2>New campaign in slot ${this.target}</h2>${a === 'new' && c && !isOver(c) && c.mission < MISSIONS.length ? '<p class="warn">This ends your current campaign. Its soldiers and its hill are gone for good. <button data-a="slots">Use another slot</button></p>' : '<p>Pick how the paperwork should go.</p>'}<div class="picks">${Object.values(DIFFICULTIES).map((d) => `<button data-a="create" data-v="${d.id}"><b>${d.name}</b><small>${d.blurb}</small></button>`).join('')}</div>${this.close('Cancel')}`); break;
      case 'create':
        if (this.target !== this.slot) this.openSlot(this.target);
        this.campaign = newCampaign(v as DifficultyId, Math.floor(Math.random() * 1e9)); this.save(); if (!this.game.scene.isActive('hill')) { this.drop('panel'); this.hillMenu(); break; } this.hill().syncGraves(); this.hill().syncQueue(); this.drop('panel'); this.hillMenu(); break;
      case 'recruit': if (c) { recruitReplacements(c, this.next()!.squad); this.save(); this.hill().syncQueue(); this.hillMenu(); } break;
      case 'brief': case 'continue': this.briefing(); break;
      case 'launch': this.launch(); break;
      case 'barracks': this.barracks(); break;
      case 'toggle': if (c) { toggleSquad(c, Number(v), this.next()?.squad ?? 5); this.save(); this.barracks(); } break;
      case 'weapon': if (c) { const s = soldier(c, Number(v))!, list = unlockedWeapons(c.mission), all = PRIMARIES.filter((w) => list.includes(w)); s.weapon = all[(all.indexOf(s.weapon) + 1) % all.length]!; this.save(); if (document.querySelector('[data-panel=briefing]')) this.briefing(); else this.barracks(); } break;
      case 'memorial': this.memorial(); break;
      case 'settings': this.settingsPanel(); break;
      case 'credits': this.panel('credits', '<h2>Credits</h2><p>A love letter to small pixel soldiers of the early nineties. All art, music, maps and bad jokes are original and made of code.</p><p>No actual paperwork was harmed.</p><p><small>Return tickets are non-refundable. Also non-existent.</small></p><p><small>Title song: Welcome to the Rank and File.</small></p><p><small>Third-party licences: THIRD_PARTY_NOTICES.txt</small></p><footer><button data-a="title">Title screen</button><button data-a="close">Back</button></footer>'); break;
      case 'enlist': this.enlist(); break;
      case 'title': this.drop('panel', 'menu', 'grave'); this.game.scene.stop('hill'); this.game.scene.start('title'); break;
      case 'mute': this.setting('mute', !this.settings.mute); this.titleMenu(); break;
      case 'quit': window.close(); break;
      case 'askquit': this.askQuit(); break;
      case 'resume': this.mission().setPaused(false); break;
      case 'retreat': this.drop('panel'); this.mission().retreat(); break;
      case 'tohill': this.drop('panel', 'menu'); this.game.scene.stop('mission'); this.game.scene.start('hill'); this.hillMenu(); break;
    }
  }
  private barracks(): void {
    const c = this.campaign!, size = this.next()?.squad ?? 5, list = living(c).sort((a, b) => b.xp - a.xp || a.id - b.id);
    c.squad = c.squad.slice(0, size);
    this.panel('barracks', `<h2>Barracks</h2><p>Squad for the next mission: <b>${c.squad.length} of ${size}</b>${c.active ? ' (a mission is in progress; its squad is fixed)' : ''}</p><ul class="roster">${list.map((s) => { const on = c.squad.includes(s.id), nx = RANKS[rankOf(s) + 1]; return `<li class="${on ? 'on' : ''}">${sprite('player_0_0', 1.6)}<div><b>${esc(s.name)}</b>${this.badge(s)}<small>${s.survived} survived, ${s.kills} eliminations${nx ? `, ${nx.xp - s.xp} XP to ${nx.name}` : ''}</small><small class="perks">${rankPerks(rankOf(s))}</small></div><button data-a="weapon" data-v="${s.id}" title="${WEAPONS[s.weapon]!.blurb}">${WEAPONS[s.weapon]!.displayName}</button><button data-a="toggle" data-v="${s.id}"${c.active || (!on && c.squad.length >= size) ? ' disabled' : ''}>${on ? 'In squad' : 'Pick'}</button></li>`; }).join('')}</ul>${this.close()}`, true);
  }
  private memorial(): void {
    const c = this.campaign!, list = fallen(c).reverse();
    this.panel('memorial', `<h2>Memorial</h2>${list.length ? `<ul class="roster">${list.map((s) => `<li>${sprite(graveFrame(s), 2)}<div><b>${esc(s.name)}</b>${this.badge(s)}<small>${s.survived} survived, ${s.kills} eliminations. Fell in ${esc(s.death!.missionName)}.</small><q>${esc(s.death!.epitaph)}</q></div></li>`).join('')}</ul>` : '<p>Nobody yet. Enjoy the grass.</p>'}${this.close()}`, true);
  }
  private setting(k: keyof Settings, v: number | boolean): void { (this.settings as unknown as Record<string, number | boolean>)[k] = v; saveSettings(localStorage, this.settings); audio.apply(this.settings); }
  private settingsPanel(): void {
    const s = this.settings, r = (k: keyof Settings, t: string, max = 1): string => `<label>${t}<input type="range" min="0" max="${max}" step="0.05" value="${String(s[k])}" data-s="${k}"></label>`, x = (k: keyof Settings, t: string): string => `<label>${t}<input type="checkbox" data-s="${k}"${s[k] ? ' checked' : ''}></label>`;
    this.panel('settings', `<h2>Settings</h2><div class="form">${r('master', 'Master volume')}${r('music', 'Music')}${r('effects', 'Effects')}${x('mute', 'Mute everything')}${r('blood', 'Blood', 2)}${x('shake', 'Screen shake')}${x('modern', 'Dynamic light and shadows')}</div>${this.controls()}${this.close()}`);
  }
  private controls(): string { return '<details><summary>Controls</summary><table>' + [['Left mouse', 'Move'], ['Right mouse', 'Fire, hold to keep firing'], ['X', 'Rocket launcher'], ['G', 'Hand grenade'], ['C, V, B', 'Grenade launcher, smoke, mine'], ['Both buttons or Shift+right', 'Selected special (yellow frame)'], ['1-5, Q', 'Pick a soldier, whole squad'], ['T', 'Change the selected special'], ['E, R', 'Swap gun, reload'], ['F', 'Use or take'], ['WASD, Space, wheel', 'Camera, centre, zoom'], ['Esc', 'Pause'], ...(DESKTOP ? [['F11', 'Full screen or window'], ['Ctrl+Q', 'Quit']] : [])].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('') + '</table></details>'; }

  // --- mission lifecycle ------------------------------------------------------------------------------
  private briefing(): void {
    const c = this.campaign!, m = MISSIONS[c.active?.mission ?? c.mission]!;
    if (!c.active) fillSquad(c, m.squad);
    const ids = (c.active?.participants ?? c.squad).filter((id) => soldier(c, id)?.status === 'active');
    if (!ids.length) { c.active = null; this.save(); this.hillMenu(); return; }
    this.save();
    this.panel('briefing', `<p class="over">Operation ${c.mission + 1}</p><h2>${esc(m.name)}</h2><p class="goal">${esc(m.objective.text)}</p>${m.optional ? `<p><small>Bonus: ${esc(m.optional.text)}</small></p>` : ''}<p class="intel">${esc(m.briefing)}</p>${c.active ? '<p class="warn">This mission was interrupted. It restarts with the survivors.</p>' : ''}<ul class="roster">${ids.map((id) => soldier(c, id)!).map((s) => `<li>${sprite('player_0_0', 1.6)}<div><b>${esc(s.name)}</b>${this.badge(s)}</div><button data-a="weapon" data-v="${s.id}" title="${WEAPONS[s.weapon]!.blurb}">${WEAPONS[s.weapon]!.displayName}</button></li>`).join('')}</ul><p><small>Also packed: ${SPECIALS.filter((k) => m.specials[k as 'rocket']).map((k) => `${Math.ceil(m.specials[k as 'rocket']! * DIFFICULTIES[c.difficulty].heavy)} × ${WEAPONS[k]!.displayName.toLowerCase()}`).join(', ')}.</small></p><footer><button data-a="close">Back</button><button data-a="launch" class="hot">Start mission</button></footer>`, true);
  }
  private launch(): void {
    const c = this.campaign!, run = beginMission(c);
    if (!run) return this.hillMenu();
    this.save();
    this.run = run.runId; this.runSquad = run.participants.length;
    this.drop('panel', 'menu', 'grave');
    this.game.scene.stop('hill');
    const data: MissionData = { index: run.mission, seed: run.runId, squad: run.participants.map((id) => { const s = soldier(c, id)!; return { soldierId: id, weapon: s.weapon, rank: rankOf(s) }; }) };
    this.game.scene.start('mission', data);
  }
  /** Every way out of the desktop game ends here, so nobody leaves a mission by accident. */
  private askQuit(): void {
    const run = this.game.scene.isActive('mission');
    if (run) { const m = this.mission(); if (!m.paused) m.setPaused(true); }
    this.panel('quit', `<h2>Quit War Hill?</h2><p>${run ? 'Your campaign is saved. This mission restarts with the survivors next time.' : 'Your campaign is saved. The recruits will wait. They have no choice.'}</p><footer><button data-a="close">Keep playing</button><button data-a="quit" class="hot">Quit</button></footer>`);
  }
  /** Written to storage at once: a refresh cannot bring anybody back. */
  soldierDied(u: Unit, w: World): void { if (recordDeath(this.campaign!, u.soldierId, u.kills, w.def.id, w.def.name)) { this.freshGraves.add(u.soldierId); this.save(); } }
  showPause(on: boolean): void { if (on) this.panel('pause', `<h2>Paused</h2><p>The enemy has agreed to wait.</p><footer><button data-a="resume" class="hot">Resume</button><button data-a="settings">Settings</button><button data-a="retreat">Retreat</button>${DESKTOP ? '<button data-a="askquit">Quit game</button>' : ''}</footer>${this.controls()}`); else this.drop('panel'); }
  missionEnded(w: World): void {
    const c = this.campaign!, kills: Record<number, number> = {};
    for (const u of w.units) if (u.soldierId) kills[u.soldierId] = u.kills;
    const d = finishMission(c, this.run, { success: w.outcome === 'success', seconds: Math.round(w.time), kills, optional: !!w.optional?.done, complaints: w.complaints });
    this.save();
    if (d) this.debrief(d, w); else this.act('tohill', '');
  }
  private debrief(d: Debrief, w: World): void {
    const c = this.campaign!, row = (id: number, extra: string): string => { const s = soldier(c, id)!; return `<li>${sprite(s.status === 'dead' ? graveFrame(s) : 'player_0_0', 1.6)}<div><b>${esc(s.name)}</b>${this.badge(s)}${extra}</div></li>`; };
    if (d.promotions.length) window.setTimeout(() => audio.jingle('promotion'), 700);
    this.panel('debrief', `<p class="over">${esc(w.def.name)}</p><h2 class="${d.success ? 'good' : 'bad'}">${d.success ? 'Mission Complete' : 'Mission Failed'}</h2><p class="intel">${rating(d.success, d.casualties.length, this.runSquad, d.seconds)}${w.failReason ? `. ${esc(w.failReason)}` : ''}</p><ul class="roster">${d.survivors.map((id) => { const p = d.promotions.find((x) => x.id === id); return row(id, p ? `<small class="promo">Promoted to ${RANKS[p.to]!.name}! "${REMARKS.promoted[id % 3]}"</small><small class="perks">${rankPerks(p.to)}</small>` : ''); }).join('')}${d.casualties.map((id) => row(id, `<q>${esc(soldier(c, id)!.death!.epitaph)}</q>`)).join('')}</ul><dl><dt>Eliminations</dt><dd>${d.kills}</dd><dt>Duration</dt><dd>${time(d.seconds)}</dd>${w.optional ? `<dt>Bonus</dt><dd>${d.optional ? 'Done' : 'Missed'}</dd>` : ''}${w.wasted ? `<dt>Ammunition wasted on the dead</dt><dd>${w.wasted}, deducted from wages</dd>` : ''}${w.complaints ? `<dt>Complaints received</dt><dd>${w.complaints}</dd>` : ''}<dt>Recruits left</dt><dd>${d.recruits}</dd></dl><footer><button data-a="tohill" class="hot">Back to the hill</button></footer>`, true);
  }
}
export const app = new App();
