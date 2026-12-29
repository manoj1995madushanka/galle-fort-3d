import { LANDMARKS, type Landmark } from '../content/landmarks'
import type { Passport } from '../play/passport'
import type { Prefs } from '../play/prefs'
import { ICON } from './icons'
import { FILTERS, googleLink, mapSvg, type Filter, type Place } from './map'
import { esc, type Sheet } from './panel'
import { drawing, stampSvg } from './stamps'

const total = LANDMARKS.length
const google = (name: string) => `<a class="quiet" href="${googleLink(name)}" target="_blank" rel="noopener">Google Maps ${ICON.out}</a>`

export function storySheet(l: Landmark, o: { day?: string; fresh: boolean; here: boolean; next: Landmark | null }): Sheet {
  const stamp = o.day ? stampSvg(l, o.day).replace('class="stamp"', `class="stamp${o.fresh ? ' fresh' : ''}"`) : ''
  const site = new URL(l.source).hostname.replace(/^(www|en)\./, '')
  const lead = !o.here
    ? '<button class="go" type="button" data-act="walk">Walk there</button><button class="quiet" type="button" data-act="jump">Go straight there</button>'
    : o.next
      ? `<button class="go" type="button" data-act="next">Walk to ${o.next.name}</button>`
      : '<button class="go" type="button" data-act="passport">See your full passport</button>'
  return {
    title: l.name,
    sub: `${l.year}. ${l.line}`,
    body: `<div class="story"><div class="hero">${drawing(l.kind)}${stamp}</div>${l.story.map((p) => `<p>${p}</p>`).join('')}
      <div class="tip"><b>When you visit</b>${l.tip}</div>
      <p class="src">Read more at <a href="${l.source}" target="_blank" rel="noopener">${site}</a></p></div>`,
    foot: `<div class="actions">${lead}${google(l.name)}</div>`,
  }
}

export function passportSheet(passport: Passport, sure: boolean): Sheet {
  const n = LANDMARKS.filter((l) => passport.stamps[l.id]).length
  return {
    title: 'Your passport',
    sub: n === total ? 'Every stamp collected. Now go and walk it for real.' : n ? `${n} of ${total} stamps. Read a place’s story while standing there to stamp it.` : 'Read a place’s story while standing there to get its stamp.',
    tall: true,
    body: `<div class="stamps">${LANDMARKS.map((l) => `<button type="button" data-act="story" data-id="${l.id}">${stampSvg(l, passport.stamps[l.id])}<span>${l.name}</span></button>`).join('')}</div>
      ${n ? `<p style="margin-top:18px"><button class="link" type="button" data-act="${sure ? 'clear' : 'ask-clear'}">${sure ? 'Tap again to remove every stamp' : 'Start a new passport'}</button></p>` : ''}`,
    foot: n === total ? undefined : `<div class="actions"><button class="go" type="button" data-act="tour">${n ? 'Guide me to the next stop' : 'Start the guided walk'}</button></div>`,
  }
}

export function mapSheet(o: { art: string; filter: Filter; places: Place[]; selected: string | null; you: { x: number; z: number; yaw: number }; passport: Passport }): Sheet {
  const sights = o.filter === 'see'
  const done = (id: string) => !!o.passport.stamps[id]
  const far = (p: Place) => `${Math.round(Math.hypot(p.at[0] - o.you.x, p.at[1] - o.you.z) / 10) * 10} m`
  const pick = o.places.find((p) => p.id === o.selected)
  const rows = o.places
    .map((p, i) => ({ p, i, d: Math.hypot(p.at[0] - o.you.x, p.at[1] - o.you.z) }))
    .sort((a, b) => (sights ? a.i - b.i : a.d - b.d))
    .map(({ p, i }) => `<li><button type="button" data-place="${p.id}"${p.id === o.selected ? ' aria-current="true"' : ''}>${sights ? `<span class="n${done(p.id) ? ' done' : ''}">${i + 1}</span>` : '<span></span>'}<span><b>${esc(p.name)}</b><small>${esc(p.kind)}</small></span><em>${far(p)}</em></button></li>`)
    .join('')
  return {
    title: pick ? esc(pick.name) : 'Map',
    sub: pick ? `${esc(pick.kind)}, ${far(pick)} away` : 'Pick a place to walk there.',
    tall: true,
    flush: true,
    chips: `<div class="chips" role="group" aria-label="Show">${FILTERS.map(([id, name]) => `<button type="button" data-act="filter" data-id="${id}" aria-pressed="${id === o.filter}">${name}</button>`).join('')}</div>`,
    body: `${mapSvg(o.art, o.places, o.selected, o.you, sights, done)}<ul class="list">${rows}</ul>${sights ? '' : '<p class="note">Places come from OpenStreetMap and may have moved, closed or changed hours. Check before you go.</p>'}`,
    foot: pick
      ? `<div class="actions"><button class="go" type="button" data-act="walk">Walk there</button><button class="quiet" type="button" data-act="jump">Go straight there</button>${sights ? '<button class="quiet" type="button" data-act="story">Story</button>' : google(pick.name)}</div>`
      : undefined,
  }
}

const choice = (act: string, options: [string, string][], now: string) =>
  `<div class="choice" role="group">${options.map(([id, name]) => `<button type="button" data-act="${act}" data-id="${id}" aria-pressed="${id === now}">${name}</button>`).join('')}</div>`

export function settingsSheet(prefs: Prefs): Sheet {
  const touch = matchMedia('(pointer: coarse)').matches
  const keys: [string, string][] = touch
    ? [['Look', 'Drag anywhere on the view'], ['Move', 'Push the round stick'], ['Fly', 'Tap the bird, then use the up and down arrows'], ['Read', 'Tap a name in the view']]
    : [['Look', 'Drag the view'], ['Move', 'W A S D or the arrow keys'], ['Run', 'Hold Shift'], ['Fly', 'Press F, then E for up and Q for down'], ['Map', 'M'], ['Passport', 'P'], ['Time of day', 'T'], ['Stop or close', 'Esc']]
  return {
    title: 'Help and settings',
    body: `<div class="settings">
      <div><h3>Getting around</h3><dl>${keys.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>
      <div><h3>Names in the view</h3>${choice('names', [['on', 'Show'], ['off', 'Hide']], prefs.names ? 'on' : 'off')}</div>
      <div><h3>Picture quality</h3>${choice('quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], prefs.quality)}<p style="margin-top:8px">Changing this rebuilds the fort. You stay where you are.</p></div>
      <div><h3>How true is it?</h3><p>Streets, walls and house outlines come from OpenStreetMap. Many house heights, colours and windows are guesses, and the ground is shaped by hand. Use it to get your bearings, not to navigate.</p></div>
      <div><h3>Credits</h3><p>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, under the Open Database Licence. Each story links to its source.</p></div>
    </div>`,
  }
}

export function postcardSheet(url: string, canShare: boolean): Sheet {
  return {
    title: 'Your postcard',
    sub: 'Made from what you are looking at now.',
    body: `<img class="postcard" src="${url}" alt="Postcard of the current view, marked Greetings from Galle Fort" />`,
    foot: `<div class="actions"><a class="go" href="${url}" download="galle-fort-postcard.jpg">Save the picture</a>${canShare ? '<button class="quiet" type="button" data-act="share">Share</button>' : ''}<button class="quiet" type="button" data-act="again">Take another</button></div>`,
  }
}
