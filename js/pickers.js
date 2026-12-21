// Shared pickers used by cards and the editor: color, reminder, labels and image.
import { t, colorName, fmtWhen, weekOrder, dayName } from './i18n.js';
import { parseYouTube, watchUrl } from './youtube.js';
import { h, icon, popover, closePopover, toast } from './ui.js';
import { COLORS, labels, labelName, createLabel, findLabelByName } from './store.js';
import { compress, putImage } from './images.js';
import { uid } from './ui.js';

export function colorPicker(anchor, current, onPick) {
  const grid = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': t('color') },
    COLORS.map((c) => h('button', {
      type: 'button',
      role: 'radio',
      class: `swatch c-${c}`,
      title: colorName(c),
      'aria-label': colorName(c),
      'aria-checked': String(c === current),
      onClick: () => {
        onPick(c);
        closePopover();
      },
    }, c === current ? icon('check', 16) : c === 'default' ? icon('x', 14) : null)));
  grid.addEventListener('keydown', (e) => {
    const btns = [...grid.querySelectorAll('button')];
    const i = btns.indexOf(document.activeElement);
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[e.key];
    if (step == null || i < 0) return;
    e.preventDefault();
    const dir = document.documentElement.dir === 'rtl' && Math.abs(step) === 1 ? -step : step;
    btns[Math.max(0, Math.min(btns.length - 1, i + dir))].focus();
  });
  popover(anchor, grid, { label: t('color') });
}

function at(daysFromToday, hour) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}
const toLocalInput = (ts) => {
  const d = new Date(ts - new Date(ts).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

/** onPick(timestamp | null) */
export function reminderPicker(anchor, current, onPick) {
  const now = new Date();
  const options = [];
  if (now.getHours() < 18) options.push({ label: t('laterToday'), ts: at(0, 18) });
  options.push({ label: t('tomorrow'), ts: at(1, 9) });
  options.push({ label: t('nextWeek'), ts: at(7, 9) });

  const choose = (ts) => {
    closePopover();
    onPick(ts);
    if (ts) {
      toast(t('reminderSet', { when: fmtWhen(ts) }));
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    }
  };
  const input = h('input', { type: 'datetime-local', class: 'field', value: toLocalInput(current || at(1, 9)), 'aria-label': t('pickDateTime') });
  const box = h('div', { class: 'reminder-pop' },
    h('p', { class: 'pop-title' }, t('remind')),
    h('div', { class: 'menu' },
      options.map((o) => h('button', { type: 'button', class: 'menu-item', onClick: () => choose(o.ts) },
        h('span', {}, o.label), h('span', { class: 'menu-hint' }, fmtWhen(o.ts))))),
    h('div', { class: 'menu-sep' }),
    h('label', { class: 'pop-label' }, t('pickDateTime'), input),
    h('div', { class: 'pop-actions' },
      current ? h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => choose(null) }, t('removeReminder')) : null,
      h('button', {
        type: 'button',
        class: 'btn btn-primary',
        onClick: () => {
          const ts = new Date(input.value).getTime();
          if (Number.isFinite(ts)) choose(ts);
        },
      }, t('save'))));
  popover(anchor, box, { label: t('remind') });
}

/** Toggle labels on a note. selected: array of label ids; onChange(newIds). */
export function labelPicker(anchor, selected, onChange) {
  let ids = [...selected];
  const input = h('input', { type: 'text', class: 'field', placeholder: t('labelSearchPh'), 'aria-label': t('labelSearchPh'), maxlength: '40' });
  const list = h('div', { class: 'menu label-list' });
  const render = () => {
    const q = input.value.trim();
    const all = labels().filter((l) => !q || labelName(l).toLowerCase().includes(q.toLowerCase()));
    list.replaceChildren(
      ...all.map((l) => h('button', {
        type: 'button',
        class: 'menu-item',
        role: 'menuitemcheckbox',
        'aria-checked': String(ids.includes(l.id)),
        onClick: () => {
          ids = ids.includes(l.id) ? ids.filter((x) => x !== l.id) : [...ids, l.id];
          onChange(ids);
          render();
        },
      }, h('span', { class: `tick${ids.includes(l.id) ? ' on' : ''}` }, ids.includes(l.id) ? icon('check', 14) : null), h('span', {}, labelName(l)))),
      q && !findLabelByName(q)
        ? h('button', {
          type: 'button',
          class: 'menu-item create',
          onClick: () => {
            const l = createLabel(q);
            if (l && !ids.includes(l.id)) ids = [...ids, l.id];
            onChange(ids);
            input.value = '';
            render();
          },
        }, icon('plus', 18), h('span', {}, t('createLabel', { name: q })))
        : null,
      !all.length && !q ? h('p', { class: 'pop-empty' }, t('noLabels')) : null,
    );
  };
  input.addEventListener('input', render);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      list.querySelector('button')?.click();
    }
  });
  render();
  popover(anchor, h('div', { class: 'label-pop' }, h('p', { class: 'pop-title' }, t('labelsBtn')), input, list), { label: t('labelsBtn') });
}

/** Ask for a photo, shrink it and store it. Resolves {imageId, imageW, imageH} or null. */
export function pickImage() {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return resolve(null);
      try {
        const { blob, width, height } = await compress(file);
        const id = uid();
        await putImage(id, blob);
        resolve({ imageId: id, imageW: width, imageH: height });
      } catch {
        toast(t('imageFailed'));
        resolve(null);
      }
    });
    input.addEventListener('cancel', () => { input.remove(); resolve(null); });
    (document.querySelector('dialog[open]') || document.body).append(input);
    input.click();
  });
}

/** Add, change or remove a note's YouTube video. onPick({ id, start } | null). */
export function videoPicker(anchor, current, onPick) {
  const input = h('input', { type: 'url', class: 'field', dir: 'ltr', placeholder: t('videoPh'), 'aria-label': t('videoPh'), value: current?.video ? watchUrl(current.video, current.videoStart) : '' });
  const err = h('p', { class: 'pop-error', role: 'alert', hidden: true }, t('videoInvalid'));
  const submit = () => {
    const v = parseYouTube(input.value);
    if (!v) {
      err.hidden = false;
      input.focus();
      return;
    }
    closePopover();
    onPick(v);
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  });
  input.addEventListener('input', () => (err.hidden = true));
  const box = h('div', { class: 'video-pop' },
    h('p', { class: 'pop-title' }, t('video')),
    h('div', { class: 'pop-label' }, input, err),
    h('div', { class: 'pop-actions' },
      current?.video ? h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => { closePopover(); onPick(null); } }, t('removeVideo')) : null,
      h('button', { type: 'button', class: 'btn btn-primary', onClick: submit }, t('save'))));
  popover(anchor, box, { label: t('video') });
  input.focus();
  input.select();
}

/** Pick days of the week for a note. onChange(days) runs on every change. */
export function daysPicker(anchor, current, onChange) {
  let days = [...(current || [])];
  const chips = h('div', { class: 'day-chips', role: 'group', 'aria-label': t('daysTitle') });
  const set = (next) => {
    days = weekOrder().filter((d) => next.includes(d));
    onChange(days);
    render();
  };
  const render = () => {
    chips.replaceChildren(...weekOrder().map((d) => h('button', {
      type: 'button',
      class: 'day-chip',
      'aria-pressed': String(days.includes(d)),
      onClick: () => set(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]),
    }, dayName(d))));
    allBtn.setAttribute('aria-pressed', String(days.length === 7));
    clearBtn.hidden = !days.length;
  };
  const allBtn = h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => set(days.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6]) }, t('everyDay'));
  const clearBtn = h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => set([]) }, t('removeDays'));
  render();
  popover(anchor, h('div', { class: 'days-pop' },
    h('p', { class: 'pop-title' }, t('daysTitle')),
    chips,
    h('div', { class: 'pop-actions' }, clearBtn, allBtn)), { label: t('daysTitle') });
}
