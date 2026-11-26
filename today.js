/* Saarthi front end: Today, task actions, focus, routines, shutdown, capture. */
'use strict';
function planRow(id) { return (S.data.plan || []).find(p => p.task_id === id && p.outcome !== 'dropped' && p.outcome !== 'swapped'); }
function taskTags(t) {
  const out = [areaTag(t.area)];
  if (t.category_id) out.push(h('span', { class: 'tag', text: catName(t.category_id) }));
  if (t.est_min) out.push(h('span', { class: 'tag num', text: fmtMin(t.est_min) }));
  if (t.deadline) { const over = t.deadline < S.data.today; out.push(h('span', { class: 'tag ' + (over ? 'bad' : t.deadline_hard ? 'warn' : ''), text: (t.deadline_hard ? 'Hard date: ' : 'Due: ') + relDay(t.deadline) })); }
  if (t.chronic) out.push(h('span', { class: 'tag bad', text: 'Chronic' })); else if (t.postpone_count) out.push(h('span', { class: 'tag warn', text: 'Postponed ' + t.postpone_count + 'x' }));
  if (t.tag_fight) out.push(h('span', { class: 'tag warn', text: 'Fight' })); if (t.tag_notmine) out.push(h('span', { class: 'tag', text: 'Not mine' })); if (t.tag_private) out.push(h('span', { class: 'tag', text: 'Private' }));
  if (t.owner && t.owner !== 'me') out.push(h('span', { class: 'tag', text: 'With ' + personName(t.owner) }));
  if (t.logged_min) out.push(h('span', { class: 'tag num', text: fmtMin(t.logged_min) + ' logged' }));
  return out;
}
function taskCard(t, opt) {
  opt = opt || {};
  const p = planRow(t.id), done = t.status === 'Done', cls = 'task ' + (AREA_CLASS[t.area] || '') + (opt.compact ? ' compact' : '') + (done ? ' done' : '');
  if (t.locked) return h('div', { class: cls }, h('div', { class: 'row between' }, h('div', { class: 't-title muted', text: 'Private item' }), h('button', { class: 'btn sm soft', text: 'Unlock', onclick: unlockPrivate })), h('div', { class: 'meta' }, areaTag(t.area), t.est_min ? h('span', { class: 'tag', text: fmtMin(t.est_min) }) : null));
  const live = S.data.session && S.data.session.task_id === t.id;
  const acts = done ? h('div', { class: 'row' }, h('span', { class: 'tag ok', text: 'Done' }), h('button', { class: 'btn sm ghost', text: 'Undo', onclick: () => act('task.reopen', { id: t.id }) }))
    : t.status === 'Waiting' ? h('div', { class: 'row wrap' }, h('button', { class: 'btn sm soft', text: 'Open in Waiting-on', onclick: () => go('waiting') }))
    : h('div', { class: 'acts' },
      h('button', { class: 'btn ' + (opt.compact ? 'sm ' : '') + (live ? 'soft' : 'primary'), disabled: live, onclick: () => startFocus(t) }, icon('play'), live ? 'Running' : 'Start'),
      h('button', { class: 'btn ' + (opt.compact ? 'sm ' : '') + 'soft', onclick: (e) => markDone(t, e.currentTarget) }, icon('check'), 'Done'),
      p && !p.outcome ? h('button', { class: 'btn ' + (opt.compact ? 'sm ' : ''), text: 'Not today', onclick: () => notTodayFlow(t) }) : h('button', { class: 'btn ' + (opt.compact ? 'sm ' : ''), text: 'To today', onclick: () => toTodayFlow(t) }),
      h('button', { class: 'btn icon ' + (opt.compact ? 'sm ' : ''), 'aria-label': 'More actions for ' + t.title, onclick: () => taskMenu(t) }, icon('dots')));
  return h('div', { class: cls },
    h('div', { class: 't-title', text: t.title }),
    opt.why ? h('div', { class: 'why' }, h('span', { class: 'strong', text: 'Why today: ' }), opt.why) : null,
    !t.goal_id && !done && !opt.compact ? h('div', { class: 'why', text: t.no_goal_reason ? 'No goal linked. Your reason: ' + t.no_goal_reason : 'No goal linked. Why does this task exist?' }) : null,
    t.tag_fight && !(t.fight_result && t.fight_stake && t.fight_cap_min) && !done ? h('button', { class: 'banner warn', onclick: () => fightSheet(t) }, 'Fight task: answer the three questions before it can be scheduled.') : null,
    t.tag_fight && t.fight_cap_min && t.logged_min >= t.fight_cap_min ? h('div', { class: 'banner bad' }, 'Time cap reached: ' + fmtMin(t.logged_min) + ' logged against a cap of ' + fmtMin(t.fight_cap_min) + '.') : null,
    (t.sug_fight || t.sug_notmine) && !done ? h('div', { class: 'row wrap small' }, h('span', { class: 'muted', text: 'Coach suggests the tag:' }), t.sug_fight ? tagAsk(t, 'fight', 'Fight') : null, t.sug_notmine ? tagAsk(t, 'notmine', 'Not mine') : null) : null,
    h('div', { class: 'meta' }, taskTags(t)), acts);
}
function tagAsk(t, tag, label) { return h('span', { class: 'row' }, h('span', { class: 'tag warn', text: label }), h('button', { class: 'btn sm soft', text: 'Confirm', onclick: async () => { const r = await act('task.setTag', { id: t.id, tag, value: true }); if (r && tag === 'fight' && !r.fight_ready) fightSheet(r.task); } }), h('button', { class: 'btn sm ghost', text: 'Not true', onclick: () => act('task.setTag', { id: t.id, tag, value: false }) })); }
async function markDone(t, btn) { if (btn) { btn.disabled = true; btn.classList.add('pop'); } await act('task.done', { id: t.id }, { ok: 'Done: ' + t.title, undo: { run: () => act('task.reopen', { id: t.id }) } }); }
async function startFocus(t) { const r = await act('focus.start', { task_id: t.id, id: 's_' + rid() }, { onError: e => { if (e.code === 'FIGHT_QUESTIONS') { fightSheet(t); return true; } if (e.code === 'SESSION_OPEN') { toast('Another focus session is open. Stop it first.', null, true); return true; } } }); if (r && S.route !== 'today') go('today'); }
function toTodayFlow(t) { sheet('Add to today', s => { s.fill(h('p', { class: 'muted', text: 'Today holds at most 3 Must and 5 If-time tasks.' }), h('div', { class: 'strong', text: t.title })); const run = slot => async () => { s.close(); await act('task.toToday', { id: t.id, slot }, { ok: 'Added to today', onError: e => { if (e.code === 'FIGHT_QUESTIONS') { fightSheet(t); return true; } } }); }; s.setFoot(h('button', { class: 'btn', text: 'If time', onclick: run('iftime') }), h('button', { class: 'btn primary', text: 'Must', onclick: run('must') })); }); }
function fightSheet(t) {
  sheet('Fight task: three questions', s => {
    const a = h('textarea', { class: 'input', value: t.fight_result || '' }), b = h('input', { class: 'input', value: t.fight_stake || '' }), c = h('input', { class: 'input', type: 'number', min: 5, inputmode: 'numeric', value: t.fight_cap_min || '' }), err = h('div', { class: 'err' });
    s.fill(h('div', { class: 'strong', text: t.title }), field('What result do you want?', a), field('How much is at stake?', b, 'An amount, or what you lose if you drop it.'), field('What time cap do you accept? (minutes)', c, 'The app shows a warning when logged time reaches this.'), err);
    s.setFoot(h('button', { class: 'btn primary', text: 'Save answers', onclick: async () => { if (!a.value.trim() || !b.value.trim() || !(+c.value >= 5)) { err.textContent = 'All three answers are needed.'; return; } s.close(); await act('task.update', { id: t.id, fight_result: a.value, fight_stake: b.value, fight_cap_min: +c.value }, { ok: 'Saved. This task can now be scheduled.' }); } }));
  });
}
function taskMenu(t) {
  sheet(t.title, s => {
    const item = (label, fn, cls) => h('button', { class: 'rowitem' + (cls ? ' ' + cls : ''), onclick: () => { s.close(); fn(); } }, h('span', { class: 'grow', text: label }));
    const p = planRow(t.id);
    s.fill(h('div', { class: 'list' }, item('Edit', () => taskEditor(t)), item('Delegate', () => delegateFlow(t)), item('Break down', () => breakdownFlow(t)), p && !p.outcome ? item(p.slot === 'must' ? 'Move to If time' : 'Make it a Must', () => act('task.toToday', { id: t.id, slot: p.slot === 'must' ? 'iftime' : 'must' })) : null, p && !p.outcome ? item('Swap for another task', () => swapFlow(t)) : null,
      item('Log work on this by hand', () => manualLog(t)), item('History', () => historySheet(t)), !t.tag_fight ? item('Tag as Fight', async () => { const r = await act('task.setTag', { id: t.id, tag: 'fight', value: true }); if (r) fightSheet(r.task); }) : item('Remove Fight tag', () => act('task.setTag', { id: t.id, tag: 'fight', value: false })),
      item(t.tag_notmine ? 'Remove Not-mine tag' : 'Tag as Not mine', () => act('task.setTag', { id: t.id, tag: 'notmine', value: !t.tag_notmine })), item(t.tag_private ? 'Remove Private flag' : 'Flag as Private', () => act('task.setTag', { id: t.id, tag: 'private', value: !t.tag_private })),
      item('Kill this task', () => killFlow(t)), item('Delete (goes to the Recycle bin for 30 days)', async () => { await act('task.delete', { id: t.id }, { ok: 'Moved to the Recycle bin', undo: { run: () => act('bin.restore', { type: 'Tasks', id: t.id }) } }); })));
  });
}
function taskEditor(t, preset) {
  const isNew = !t; t = t || Object.assign({ area: 'Business', priority: 'Should', title: '' }, preset || {});
  sheet(isNew ? 'New task' : 'Edit task', s => {
    const f = {
      title: h('textarea', { class: 'input', rows: 2, value: t.title || '' }), category_id: h('span'), est_min: h('input', { class: 'input', type: 'number', min: 1, inputmode: 'numeric', value: t.est_min || '' }),
      energy: select([['', 'Not set'], ['deep', 'Deep'], ['light', 'Light']], t.energy), priority: select(['Must', 'Should', 'Could'], t.priority), deadline: h('input', { class: 'input', type: 'date', value: t.deadline || '' }), deadline_hard: h('input', { type: 'checkbox', checked: t.deadline_hard }),
      goal_id: h('span'), project_id: h('span'), first_step: h('input', { class: 'input', value: t.first_step || '' }), recurrence: select([['', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']], t.recurrence), notes: h('textarea', { class: 'input', value: t.notes || '' }), no_goal_reason: h('input', { class: 'input', value: t.no_goal_reason || '' })
    };
    let area = t.area;
    const fillArea = () => {
      const cats = S.data.categories.filter(c => c.area === area && !c.archived), goals = S.data.goals.filter(g => g.area === area && g.status !== 'Archived'), projs = S.data.projects.filter(p => p.area === area && p.status !== 'Done');
      const c = select([['', 'No category']].concat(cats.map(x => [x.id, x.name])), t.category_id), g = select([['', 'No goal']].concat(goals.map(x => [x.id, x.title])), t.goal_id), p = select([['', 'No project']].concat(projs.map(x => [x.id, x.title])), t.project_id);
      f.category_id.replaceWith(c); f.category_id = c; f.goal_id.replaceWith(g); f.goal_id = g; f.project_id.replaceWith(p); f.project_id = p;
    };
    const err = h('div', { class: 'err' });
    const areas = S.privacy ? ['Business'] : ['Business', 'Personal'];
    s.fill(field('Title', f.title), h('div', { class: 'field' }, h('span', { class: 'label', text: 'Area' }), seg(areas, area, v => { area = v; fillArea(); })), h('div', { class: 'grid2' }, field('Category', f.category_id), field('Priority type', f.priority)), h('div', { class: 'grid2' }, field('Estimate (minutes)', f.est_min), field('Energy', f.energy)),
      h('div', { class: 'grid2' }, field('Deadline', f.deadline), h('label', { class: 'switch' }, h('span', { text: 'Hard deadline' }), f.deadline_hard)), field('Goal', f.goal_id), field('If no goal: why does this task exist?', f.no_goal_reason), field('Project', f.project_id), field('First 10-minute step', f.first_step), field('Repeats', f.recurrence), field('Notes', f.notes), err);
    fillArea();
    s.setFoot(h('button', { class: 'btn', text: 'Cancel', onclick: () => s.close() }), h('button', { class: 'btn primary', text: isNew ? 'Add task' : 'Save', onclick: async () => {
      if (!f.title.value.trim()) { err.textContent = 'A task needs a title.'; return; }
      const a = { title: f.title.value, area, category_id: f.category_id.value, est_min: f.est_min.value ? +f.est_min.value : null, energy: f.energy.value, priority: f.priority.value, deadline: f.deadline.value, deadline_hard: f.deadline_hard.checked, goal_id: f.goal_id.value, project_id: f.project_id.value, first_step: f.first_step.value, recurrence: f.recurrence.value, notes: f.notes.value, no_goal_reason: f.no_goal_reason.value };
      s.close();
      if (isNew) { a.id = 't_' + rid(); const r = await act('task.create', a, { ok: 'Task added' }); if (r) notMineAsk(r.task); } else { a.id = t.id; await act('task.update', a, { ok: 'Saved' }); }
    } }));
  });
}
/* P4: every new task gets the question. Default suggestion: delegate, or drop. */
function notMineAsk(t) {
  sheet('Kya yeh tumhe hi karna hai?', s => {
    s.fill(h('div', { class: 'strong', text: t.title }), h('p', { class: 'muted small', text: 'Default: delegate it to the first person in your People list, or drop it. Keep it only if it is truly yours.' }));
    s.setFoot(h('button', { class: 'btn', text: 'Drop it', onclick: () => { s.close(); act('task.kill', { id: t.id, reason: 'Dropped at capture: not mine to do' }, { ok: 'Dropped' }); } }), h('button', { class: 'btn', text: 'Delegate', onclick: () => { s.close(); delegateFlow(t); } }), h('button', { class: 'btn primary', text: 'It is mine', onclick: () => s.close() }));
  });
}
function reasonChips(onPick, skip) { return chips([['no_time', 'No time'], ['low_energy', 'Low energy'], ['blocked', 'Blocked by someone'], ['unclear', 'Unclear'], ['dont_feel_like', "Don't feel like it"], ['not_important', 'Not important any more']].filter(c => !(skip || []).includes(c[0])), '', onPick); }
function factsList(f) { return h('dl', { class: 'kv' }, [['Delayed so far', f.postponed_times + (f.postponed_times === 1 ? ' time' : ' times')], f.first_postponed_on ? ['First delayed', fmtDay(f.first_postponed_on) + ' (' + f.days_since_first_postpone + ' days ago)'] : null, f.reasons.length ? ['Reasons given', f.reasons.map(r => CHIP_LABEL[r] || r).join(', ')] : null, f.deadline ? ['Deadline', fmtDay(f.deadline) + (f.deadline_hard ? ' (hard)' : '') + ', ' + (f.days_to_deadline < 0 ? Math.abs(f.days_to_deadline) + ' days over' : f.days_to_deadline + ' days left')] : null, f.goal ? ['Goal it serves', f.goal] : null, ['Task age', f.age_days + ' days']].filter(Boolean).map(x => [h('dt', { text: x[0] }), h('dd', { text: x[1] })])); }
function coachBlock(c) { if (!c) return null; if (!c.ai) return aiNote({ code: c.code, message: c.message }); return h('div', { class: 'coach' }, h('div', { class: 'xs muted', text: 'Coach' }), h('div', { class: 'say', text: c.message }), c.cost ? h('div', { class: 'small muted', text: c.cost }) : null); }
async function notTodayFlow(t) {
  const p = planRow(t.id), isMust = p && p.slot === 'must' && !p.outcome;
  const blocked = (s, base) => { const who = h('input', { class: 'input', placeholder: 'Who or what is blocking it?' }), dt = h('input', { class: 'input', type: 'date', value: addDays(S.data.today, 2), min: S.data.today }); s.fill(h('p', { class: 'muted', text: 'This moves to Waiting-on with a follow-up date. It does not count as a postpone.' }), field('Blocked by', who), field('Follow up on', dt)); s.setFoot(h('button', { class: 'btn primary', text: 'Move to Waiting-on', onclick: async () => { s.close(); await act('task.notToday', Object.assign({ id: t.id, chip: 'blocked', blocked_by: who.value, followup_date: dt.value }, base), { ok: 'Moved to Waiting-on' }); } })); };
  if (!isMust) { sheet('Not today', s => { s.fill(h('div', { class: 'strong', text: t.title }), h('p', { class: 'muted small', text: 'This leaves today and goes back to the backlog. Nothing is counted.' }), reasonChips(async chip => { if (chip === 'blocked') return blocked(s, {}); s.close(); await act('task.notToday', { id: t.id, chip }, { ok: 'Back in the backlog' }); })); }); return; }
  sheet('Not today', async s => {
    s.loading('Checking this task');
    let pb; try { pb = await api('task.pushback', { id: t.id }, { timeout: 90000 }); } catch (e) { s.fill(h('div', { class: 'banner bad' }, e.message)); return; }
    const f = pb.facts, step = pb.step, head = [h('div', { class: 'strong', text: t.title }), S.data.day.relief ? h('div', { class: 'banner ok' }, 'Lighter day is on: a delay today is not counted against you.') : null];
    if (step <= 1) { s.fill(head, h('p', { class: 'muted', text: 'First delay. Pick the reason. The task moves to tomorrow.' }), reasonChips(async chip => { if (chip === 'blocked') return blocked(s, {}); s.close(); await act('task.notToday', { id: t.id, choice: 'reschedule', chip }, { ok: 'Moved to tomorrow. Delay 1 is recorded.' }); })); return; }
    if (step === 2) {
      const why = h('textarea', { class: 'input', placeholder: 'Your reason (logged as an Override)' }), nt = h('input', { class: 'input', placeholder: 'Smaller version of the task' }), ne = h('input', { class: 'input', type: 'number', min: 1, inputmode: 'numeric', placeholder: 'New estimate in minutes' }), err = h('div', { class: 'err' });
      s.fill(head, h('div', { class: 'tag warn', text: 'Second delay' }), coachBlock(pb.coach), factsList(f), h('h3', { text: 'Three ways forward' }),
        h('button', { class: 'btn primary lg block', onclick: () => { s.close(); startFocus(t); } }, 'Do the 10-minute first step now'), f.first_step ? h('div', { class: 'small muted', text: 'First step: ' + f.first_step }) : null,
        h('button', { class: 'btn lg block', text: 'Delegate it', onclick: () => { s.close(); delegateFlow(t); } }),
        h('details', { class: 'acc' }, h('summary', { text: 'Shrink the task' }), h('div', { class: 'acc-body' }, nt, ne, h('button', { class: 'btn soft', text: 'Save the smaller task', onclick: async () => { if (!nt.value.trim() && !ne.value) { err.textContent = 'Give a smaller title or a smaller estimate.'; return; } s.close(); await act('task.notToday', { id: t.id, choice: 'shrink', new_title: nt.value, new_est_min: ne.value ? +ne.value : null }, { ok: 'Task shrunk. It stays in today.' }); } }))),
        h('details', { class: 'acc' }, h('summary', { text: 'Postpone anyway' }), h('div', { class: 'acc-body' }, h('p', { class: 'small muted', text: 'This is logged as an Override with your reason and reviewed on Sunday.' }), why, h('button', { class: 'btn danger', text: 'Postpone and log the Override', onclick: async () => { if (!why.value.trim()) { err.textContent = 'Type your reason.'; return; } s.close(); await act('task.notToday', { id: t.id, choice: 'override_postpone', text: why.value }, { ok: 'Postponed. Override logged.' }); } }))), err);
      return;
    }
    const why = h('textarea', { class: 'input', placeholder: 'Type your reason for delaying a third time' }), dt = h('input', { class: 'input', type: 'date', min: addDays(S.data.today, 1), value: addDays(S.data.today, 1) }), err = h('div', { class: 'err' });
    s.fill(head, h('div', { class: 'tag bad', text: 'Delay number ' + step + ': this task becomes Chronic' }), field('Your reason (required)', why), coachBlock(pb.coach), factsList(f), h('h3', { text: 'Should this task exist at all?' }),
      h('button', { class: 'btn primary lg block', text: 'Do it now', onclick: () => { s.close(); startFocus(t); } }), h('button', { class: 'btn lg block', text: 'Delegate it', onclick: () => { s.close(); delegateFlow(t); } }),
      h('button', { class: 'btn lg block danger', text: 'Kill it', onclick: async () => { if (!why.value.trim()) { err.textContent = 'Type your reason first.'; return; } s.close(); await act('task.kill', { id: t.id, reason: why.value }, { ok: 'Task killed' }); } }),
      h('div', { class: 'card' }, field('Schedule it with a hard date', dt), h('button', { class: 'btn soft', text: 'Set the hard date', onclick: async () => { if (!why.value.trim()) { err.textContent = 'Type your reason first.'; return; } s.close(); await act('task.notToday', { id: t.id, choice: 'hard_date', text: why.value, date: dt.value }, { ok: 'Hard date set. The task is marked Chronic.' }); } })), err);
  });
}
function killFlow(t) {
  const p = planRow(t.id), isMust = p && p.slot === 'must' && !p.outcome;
  sheet('Kill this task', async s => {
    const why = h('textarea', { class: 'input', placeholder: isMust ? 'Reason (required for a Must task)' : 'Reason (optional)' }), err = h('div', { class: 'err' });
    const draw = (coach) => { s.fill(h('div', { class: 'strong', text: t.title }), coach, field('Why kill it?', why), err); s.setFoot(h('button', { class: 'btn', text: 'Keep it', onclick: () => s.close() }), h('button', { class: 'btn danger', text: 'Kill', onclick: async () => { if (isMust && !why.value.trim()) { err.textContent = 'Killing a Must needs a reason.'; return; } s.close(); await act('task.kill', { id: t.id, reason: why.value }, { ok: 'Task killed', undo: { run: () => act('task.reopen', { id: t.id }) } }); } })); };
    if (!isMust) return draw(null);
    s.loading('Asking the coach'); let pb = null; try { pb = await api('task.pushback', { id: t.id, intent: 'kill' }, { timeout: 90000 }); } catch (e) {}
    draw(pb ? coachBlock(pb.coach) : null);
  });
}
function swapFlow(t) {
  sheet('Swap one task', s => {
    const cands = S.data.tasks.filter(x => !x.locked && x.id !== t.id && !planRow(x.id) && ['Backlog', 'Today'].includes(x.status) && (!x.owner || x.owner === 'me')), pick = select([['', 'Choose the task to bring in']].concat(cands.map(x => [x.id, x.title.slice(0, 70)])), ''), why = h('textarea', { class: 'input', placeholder: 'Why this swap?' }), err = h('div', { class: 'err' });
    s.fill(h('p', { class: 'muted small', text: 'One swap a day. "' + t.title + '" goes back to the backlog and is not counted as a postpone.' }), field('Bring in', pick), field('Reason (required)', why), err);
    s.setFoot(h('button', { class: 'btn primary', text: 'Swap', onclick: async () => { if (!pick.value || !why.value.trim()) { err.textContent = 'Choose a task and give the reason.'; return; } s.close(); await act('plan.swap', { out_id: t.id, in_id: pick.value, reason: why.value }, { ok: 'Swapped' }); } }));
  });
}
function delegateFlow(t, followup) {
  sheet(followup ? 'Follow up' : 'Delegate', s => {
    const ppl = S.data.people, def = followup ? t.owner : ((ppl[0] || {}).id || '');
    const who = select(ppl.map(p => [p.id, p.name + (p.via ? ' (via ' + p.via + ')' : '')]), def), msg = h('textarea', { class: 'input', rows: 7, placeholder: 'What, by when, and what "done" means' }), dt = h('input', { class: 'input', type: 'date', min: S.data.today, value: addDays(S.data.today, 2) }), note = h('div'), err = h('div', { class: 'err' });
    if (!followup && t.delegate_msg) msg.value = '';
    const draft = h('button', { class: 'btn soft', onclick: async () => { draft.disabled = true; draft.replaceChildren(h('span', { class: 'spin' }), ' Drafting'); try { const r = await api('delegate.draft', { id: t.id, person_id: who.value, followup: !!followup }, { write: true, timeout: 90000 }); if (r.ai_error) note.replaceChildren(aiNote(r.ai_error), h('div', { class: 'small muted', text: 'You can still write the message yourself below.' })); else { msg.value = r.message + (r.done_means ? '\n\nDone means: ' + r.done_means : ''); if (r.by_when && !followup) dt.value = r.by_when > S.data.today ? r.by_when : dt.value; note.replaceChildren(h('div', { class: 'xs muted', text: 'Drafted by the coach. Edit it before you send.' })); } } catch (e) { note.replaceChildren(h('div', { class: 'err', text: e.message })); } draft.disabled = false; draft.textContent = 'Draft with the coach'; } }, 'Draft with the coach');
    const wa = async () => { if (!msg.value.trim()) { err.textContent = 'Write or draft the message first.'; return; } try { const r = await api('delegate.link', { person_id: who.value, message: msg.value }); window.open(r.wa_link, '_blank', 'noopener'); } catch (e) { toast(e.message, null, true); } };
    s.fill(h('div', { class: 'strong', text: t.title }), followup ? null : field('Delegate to', who, 'Staff work goes through the person who runs operations.'), draft, note, field('Message (you send it yourself)', msg), h('div', { class: 'row' }, h('button', { class: 'btn grow', text: 'Copy', onclick: () => msg.value.trim() ? copyText(msg.value) : (err.textContent = 'Nothing to copy yet.') }), h('button', { class: 'btn grow', text: 'Open WhatsApp', onclick: wa })), field(followup ? 'Next follow-up on' : 'Follow up on', dt), h('p', { class: 'help', text: 'Saarthi never sends a message for you. It only prepares the text and the link.' }), err);
    s.setFoot(h('button', { class: 'btn primary', text: followup ? 'I have followed up' : 'I have sent it', onclick: async () => { if (!followup && !msg.value.trim()) { err.textContent = 'Write or draft the message first.'; return; } s.close(); if (followup) await act('delegate.close', { id: t.id, result: 'followup', followup_date: dt.value }, { ok: 'Next follow-up: ' + fmtDay(dt.value) }); else await act('delegate.send', { id: t.id, person_id: who.value, message: msg.value, followup_date: dt.value }, { ok: 'Moved to Waiting-on. Follow-up on ' + fmtDay(dt.value) }); } }));
  });
}
function breakdownFlow(t) {
  sheet('Break down', async s => {
    s.loading('Asking the coach'); let r; try { r = await api('task.breakdown', { id: t.id }, { write: true, timeout: 90000 }); } catch (e) { s.fill(h('div', { class: 'banner bad' }, e.message)); return; }
    if (r.ai_error) { const fs = h('input', { class: 'input', value: t.first_step || '' }); s.fill(aiNote(r.ai_error), field('Write the first 10-minute step yourself', fs)); s.setFoot(h('button', { class: 'btn primary', text: 'Save', onclick: async () => { s.close(); await act('task.update', { id: t.id, first_step: fs.value }, { ok: 'Saved' }); } })); return; }
    const fs = h('input', { class: 'input', value: r.first_step }), rows = r.steps.map(st => ({ on: true, title: h('input', { class: 'input', value: st.title }), est: h('input', { class: 'input', type: 'number', value: st.est_min, css: { maxWidth: '90px' } }) }));
    s.fill(h('div', { class: 'strong', text: t.title }), field('First 10-minute step', fs), h('h3', { text: 'Smaller tasks (untick any you do not want)' }), rows.map(r2 => { const cb = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Keep this step', onchange: e => { r2.on = e.target.checked; } }); return h('div', { class: 'row' }, cb, r2.title, r2.est); }));
    s.setFoot(h('button', { class: 'btn', text: 'Only save the first step', onclick: async () => { s.close(); await act('task.applyBreakdown', { id: t.id, first_step: fs.value, steps: [] }, { ok: 'Saved' }); } }), h('button', { class: 'btn primary', text: 'Add as tasks', onclick: async () => { s.close(); await act('task.applyBreakdown', { id: t.id, first_step: fs.value, steps: rows.filter(x => x.on && x.title.value.trim()).map(x => ({ title: x.title.value, est_min: +x.est.value || 15 })) }, { ok: 'Steps added to the backlog' }); } }));
  });
}
function manualLog(t) {
  sheet('Log work by hand', s => {
    const title = h('input', { class: 'input', value: t ? t.title : '', placeholder: 'What did you work on?' }), st = h('input', { class: 'input', type: 'time' }), en = h('input', { class: 'input', type: 'time' }), mins = h('input', { class: 'input', type: 'number', min: 1, inputmode: 'numeric', placeholder: 'or minutes' }), day = h('input', { class: 'input', type: 'date', value: S.data.today, max: S.data.today }), err = h('div', { class: 'err' });
    s.fill(field('Work', title), h('div', { class: 'grid2' }, field('From', st), field('To', en)), field('Or just the minutes', mins), field('App day', day, 'The app day runs 5:00 am to 4:59 am.'), err);
    s.setFoot(h('button', { class: 'btn primary', text: 'Log it', onclick: async () => { if (!(st.value && en.value) && !mins.value) { err.textContent = 'Give a start and end time, or the minutes.'; return; } s.close(); await act('focus.manual', { id: 's_' + rid(), task_id: t ? t.id : '', title: title.value, start: st.value, end: en.value, minutes: mins.value ? +mins.value : null, day: day.value }, { ok: 'Logged' }); } }));
  });
}
async function historySheet(t) {
  sheet('History', async s => {
    s.loading('Loading'); let r; try { r = await api('task.history', { id: t.id }); } catch (e) { s.fill(h('div', { class: 'banner bad' }, e.message)); return; }
    const L = { postpone: 'Postponed', done: 'Done', kill: 'Killed', delegate: 'Delegated to', blocked: 'Blocked', swap: 'Swapped out', shrink: 'Shrunk', reopen: 'Reopened', tag: 'Tag', skip: 'Left today', followup: 'Follow-up moved to', took_back: 'Taken back', reversal: 'Reverses a decision' };
    s.fill(h('div', { class: 'strong', text: t.title }), h('dl', { class: 'kv' }, [['Created', fmtDay(r.task.created_at.slice(0, 10))], ['Status', r.task.status], ['Logged', fmtMin(r.task.logged_min)], ['Postponed', (r.task.postpone_count || 0) + ' times']].map(x => [h('dt', { text: x[0] }), h('dd', { text: x[1] })])),
      r.events.length ? h('div', { class: 'timeline' }, r.events.map(e => h('div', { class: 'ev' }, h('div', { class: 'strong small', text: (L[e.type] || e.type) + (e.type === 'postpone' ? ' (delay ' + (e.step || '') + (e.counted ? '' : ', not counted') + ')' : '') }), h('div', { class: 'small muted wraptext', text: [fmtDay(e.day), CHIP_LABEL[e.chip] || '', e.text].filter(Boolean).join(' · ') })))) : h('div', { class: 'nodata', text: 'No changes recorded yet.' }),
      r.sessions.length ? [h('h3', { text: 'Logged sessions' }), r.sessions.map(x => h('div', { class: 'row between small' }, h('span', { text: fmtDay(x.day) + (x.start_at ? ' ' + fmtTime(x.start_at) : '') + ' · ' + x.source }), h('span', { class: 'num', text: x.needs_fix ? 'needs fixing' : fmtMin(x.minutes) })))] : null);
  });
}

/* ---------- focus ---------- */
function elapsedMs(s) { const now = Date.now(); let paused = s.paused_ms || 0; if (s.state === 'paused' && s.pause_started_at) paused += now - Date.parse(s.pause_started_at); return Math.max(0, now - Date.parse(s.start_at) - paused); }
function paintClock() { const s = S.data && S.data.session, el = document.getElementById('clock'); if (!s || !el) return; const sec = Math.floor(elapsedMs(s) / 1000), hh = Math.floor(sec / 3600), mm = Math.floor(sec % 3600 / 60), ss = sec % 60; el.textContent = (hh ? hh + ':' : '') + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0'); const t = task(s.task_id), ask = document.getElementById('overrun'); if (ask && t && t.est_min && sec / 60 > t.est_min * 1.5 && !s.overrun_asked && s.state === 'running') ask.classList.remove('hide'); }
function focusCard() {
  const s = S.data.session; if (!s) return null; const t = task(s.task_id) || { title: 'Focus session' };
  return h('section', { class: 'focus', 'aria-label': 'Focus session' }, h('div', { class: 'row between' }, h('span', { class: 'small', text: s.state === 'paused' ? 'Paused' : 'Focus session' }), t.est_min ? h('span', { class: 'small', text: 'Estimate ' + fmtMin(t.est_min) }) : null), h('div', { class: 'strong', text: t.title }), h('div', { class: 'clock', id: 'clock', 'aria-live': 'off', text: '00:00' }),
    h('div', { id: 'overrun', class: 'hide col' }, h('div', { class: 'strong', text: 'Abhi bhi isi pe ho?' }), h('div', { class: 'small', text: 'This session has passed 150% of its estimate.' }), h('button', { class: 'btn sm', text: 'Yes, still on it', onclick: () => act('focus.overrunAck', { id: s.id }, { quiet: false }) })),
    h('div', { class: 'row' }, s.state === 'paused' ? h('button', { class: 'btn grow solid', text: 'Resume', onclick: () => act('focus.resume', { id: s.id }) }) : h('button', { class: 'btn grow', text: 'Pause', onclick: () => act('focus.pause', { id: s.id }) }), h('button', { class: 'btn grow solid', text: 'Stop', onclick: () => stopFocus(s, t) })));
}
function stopFocus(s, t) {
  sheet('Stop the session', sh => {
    const why = h('textarea', { class: 'input hide', placeholder: 'What are you stuck on?' }), err = h('div', { class: 'err' }); let outcome = '';
    sh.fill(h('div', { class: 'strong', text: t.title }), h('p', { class: 'muted', text: 'How did it go?' }), chips([['done', 'Done'], ['partly', 'Partly'], ['stuck', 'Stuck']], '', v => { outcome = v; why.classList.toggle('hide', v !== 'stuck'); }), why, err);
    sh.setFoot(h('button', { class: 'btn', text: 'Keep going', onclick: () => sh.close() }), h('button', { class: 'btn primary', text: 'Stop and log', onclick: async () => { if (!outcome) { err.textContent = 'Pick one.'; return; } if (outcome === 'stuck' && !why.value.trim()) { err.textContent = 'Say what you are stuck on.'; return; } sh.close(); await act('focus.stop', { id: s.id, outcome, stuck_reason: why.value }, { ok: outcome === 'done' ? 'Done and logged' : 'Session logged' }); } }));
  });
}

/* ---------- routines ---------- */
function routineRow(r) {
  const el = h('button', { class: 'routine' + (r.done_today ? ' is-done' : ''), 'aria-pressed': String(!!r.done_today), onclick: async () => {
    const was = r.done_today; r.done_today = !was; el.classList.toggle('is-done', r.done_today); el.classList.add('pop'); el.setAttribute('aria-pressed', String(r.done_today));
    const res = await act('routine.log', { routine_id: r.id, status: was ? 'undo' : 'done' }, { quiet: true, ok: was ? 'Undone' : null }); if (!res) { r.done_today = was; el.classList.toggle('is-done', was); return; }
    if (!was && r.id === S.data.first_meal_routine) { const med = S.data.routines.find(x => x.trigger === 'after_first_meal' && !x.done_today); if (med) sheet(med.name + '?', s => { s.fill(h('p', { text: 'First meal is done. ' + med.name + ' now?' })); s.setFoot(h('button', { class: 'btn', text: 'Not yet', onclick: () => { s.close(); refresh(true); } }), h('button', { class: 'btn primary', text: 'Taken', onclick: async () => { s.close(); await act('routine.log', { routine_id: med.id, status: 'done' }, { ok: 'Logged' }); } })); }); else refresh(true); } else refresh(true);
  } }, h('span', { class: 'check' }, r.done_today ? icon('check') : null), h('span', { class: 'grow col', css: { gap: '2px' } }, h('span', { class: 'r-name strong', text: r.id === S.data.first_meal_routine ? 'First meal done' : r.name }), h('span', { class: 'xs muted', text: (r.cadence === 'daily' ? r.done14 + ' of the last ' + r.due14 + ' days' : r.done14 + ' of ' + r.due14 + ' due in the last 14 days') + (r.target_min ? ' · ' + r.target_min + ' min' + (r.streak >= 14 ? ' · 14 consistent days: you may raise the target' : '') : '') })), h('span', { class: 'dot ' + (AREA_CLASS[r.area] || '') }));
  return el;
}

/* ---------- Today ---------- */
VIEWS.today = () => {
  const d = S.data, day = d.day, b = day.brief, plan = d.plan.filter(p => p.outcome !== 'dropped' && p.outcome !== 'swapped');
  const must = plan.filter(p => p.slot === 'must'), ift = plan.filter(p => p.slot === 'iftime'), out = [];
  out.push(h('div', { class: 'row between' }, h('div', {}, h('h1', { text: fmtDay(d.today, true) }), h('div', { class: 'small muted', text: 'Time for work today: ' + fmtMin(day.time_available_min) + (day.relief ? ' · lighter day' : '') })), h('button', { class: 'btn sm soft', text: 'Change', onclick: timeSheet })));
  (d.captures_pending || []).forEach(c => { if (c.hidden) return; out.push(c.status === 'parsed' ? h('button', { class: 'banner info', onclick: () => confirmCapture(c.id, c.items) }, h('span', { class: 'grow', text: (c.items.items || []).length + ' captured item' + ((c.items.items || []).length === 1 ? '' : 's') + ' sorted and waiting for your confirmation.' }), h('span', { class: 'strong', text: 'Review' })) : h('button', { class: 'banner warn', onclick: () => queuedCapture(c) }, h('span', { class: 'grow', text: 'A capture is waiting for the AI: "' + c.text.slice(0, 60) + (c.text.length > 60 ? '…' : '') + '"' }), h('span', { class: 'strong', text: 'Open' }))); });
  if (S.drafts.length) out.push(h('div', { class: 'banner warn' }, S.drafts.length + ' draft' + (S.drafts.length === 1 ? '' : 's') + ' saved on this device, waiting for the internet.'));
  (d.needs_fix || []).forEach(s => out.push(h('button', { class: 'banner warn', onclick: () => fixSession(s) }, h('span', { class: 'grow', text: 'A focus session from ' + fmtDay(s.day) + ' was left open. Its time is not counted until you fix it.' }), h('span', { class: 'strong', text: 'Fix' }))));
  const left = [], right = [];
  if (d.session) left.push(focusCard());
  if (b) {
    left.push(h('section', { class: 'coach', 'aria-label': 'Day brief' }, h('div', { class: 'row between' }, h('span', { class: 'xs muted', text: b.hidden ? 'Day brief' : 'Coach · day brief' }), b.at ? h('span', { class: 'xs muted', text: fmtTime(b.at) }) : null), h('div', { class: 'say', text: b.greeting }), b.yesterday ? h('div', { class: 'muted', text: b.yesterday }) : null, b.question ? h('div', { class: 'strong', text: b.question }) : null, b.personal ? h('div', { class: 'small' }, h('span', { class: 'tag per', text: 'Personal' }), ' ', b.personal) : null,
      b.smaller_after_bad_day ? h('div', { class: 'small muted', text: 'Kept smaller on purpose after yesterday.' }) : null,
      h('div', { class: 'xs muted num', text: 'Planned ' + fmtMin(b.planned_min) + ' of a ' + fmtMin(b.budget_min) + ' limit (' + Math.round(100 * b.budget_min / b.avail_min) + '% of ' + fmtMin(b.avail_min) + ')' }),
      b.dropped && b.dropped.length ? h('details', { class: 'acc' }, h('summary', { text: 'Dropped from today (' + b.dropped.length + ')' }), h('div', { class: 'acc-body' }, b.dropped.map(x => h('div', { class: 'small' }, h('div', { class: 'strong', text: x.title }), h('div', { class: 'muted', text: x.reason + (x.by === 'app' ? ' (app rule)' : '') }))))) : null,
      h('div', { class: 'row wrap noprint' }, day.accepted_at ? h('span', { class: 'tag ok', text: 'Plan accepted' }) : h('button', { class: 'btn primary', text: 'Accept the plan', onclick: () => act('plan.accept', {}, { ok: 'Plan accepted' }) }), h('button', { class: 'btn soft', text: 'I have less time today', onclick: replanSheet }))));
  } else {
    left.push(h('section', { class: 'card' }, h('h2', { text: day.brief_state === 'queued' ? 'Your brief is queued' : 'Your brief for today' }), day.brief_state === 'queued' ? aiNote({ code: 'AI_LIMIT' }) : h('p', { class: 'muted', text: 'The coach builds today from your goals, deadlines and logged data: at most 3 Must tasks, each with a reason.' }),
      h('button', { class: 'btn primary lg', id: 'getbrief', onclick: getBrief }, day.brief_state === 'queued' ? 'Try again now' : "Get today's brief"), h('p', { class: 'help', text: 'You can also plan by hand: open a task and choose "To today".' })));
  }
  left.push(h('div', { class: 'section-head' }, h('h3', { text: 'Must (' + must.length + ' of 3)' })));
  if (must.length) left.push(h('div', { class: 'list' }, must.map(p => { const t = task(p.task_id); return t ? taskCard(t, { why: p.why }) : null; })));
  else left.push(h('div', { class: 'nodata', text: 'No Must tasks for today yet. Get the brief above, or add up to 3 from Business or Personal.' }));
  if (ift.length) { left.push(h('div', { class: 'section-head' }, h('h3', { text: 'If time (' + ift.length + ' of 5)' }))); left.push(h('div', { class: 'list' }, ift.map(p => { const t = task(p.task_id); return t ? taskCard(t, { compact: true }) : null; }))); }
  const due = d.routines.filter(r => r.due || r.done_today);
  right.push(h('div', { class: 'section-head' }, h('h3', { text: 'Routines' }), h('span', { class: 'xs muted', text: 'One tap each' })));
  right.push(due.length ? h('div', { class: 'routines' }, due.map(routineRow)) : h('div', { class: 'nodata', text: S.privacy ? 'Personal routines are hidden in Privacy mode.' : 'Nothing is due right now.' }));
  const logged = d.sessions_today.filter(s => s.state === 'ended' && !s.needs_fix).reduce((a, s) => a + (s.minutes || 0), 0);
  right.push(h('section', { class: 'card' }, h('div', { class: 'row between' }, h('h2', { text: 'End of day' }), h('span', { class: 'small muted num', text: fmtMin(logged) + ' logged today' })), day.shutdown_at ? h('div', { class: 'banner ok' }, 'Shutdown done at ' + fmtTime(day.shutdown_at) + '.') : h('p', { class: 'muted small', text: 'About 2 minutes: each Must, work outside the timer, mood and energy, night routine.' }),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn ' + (day.shutdown_at ? 'soft' : 'primary'), text: day.shutdown_at ? 'Redo shutdown' : 'Start shutdown', onclick: shutdownFlow }), h('button', { class: 'btn soft', text: 'Log work by hand', onclick: () => manualLog(null) }), h('button', { class: 'btn ghost', text: 'Timeline', onclick: () => go('timeline') }))));
  const last = (d.messages || []).filter(m => m.role === 'coach').slice(-1)[0];
  if (last && !S.privacy) right.push(h('button', { class: 'rowitem', onclick: () => go('coach') }, icon('chat'), h('span', { class: 'grow col', css: { gap: '2px' } }, h('span', { class: 'xs muted', text: 'Coach · ' + fmtTime(last.at) }), h('span', { class: 'clip', text: last.text }))));
  out.push(h('div', { class: 'cols2' }, h('div', {}, left), h('div', {}, right)));
  return out;
};
async function getBrief() { const btn = document.getElementById('getbrief'); if (btn) { btn.disabled = true; btn.replaceChildren(h('span', { class: 'spin' }), ' The coach is reading your data'); } try { const r = await api('plan.brief', { force: false }, { timeout: 120000 }); if (r.queued) toast('The brief is queued. Nothing was made up.', null, true); } catch (e) { toast(e.message, null, true); } refresh(); }
function timeSheet() { sheet('Time for work today', s => { const m = h('input', { class: 'input', type: 'number', min: 15, max: 960, inputmode: 'numeric', value: S.data.day.time_available_min }); const relief = h('input', { type: 'checkbox', checked: S.data.day.relief }); s.fill(field('Minutes you can give today', m, 'The plan stays within 80% of this.'), h('label', { class: 'switch' }, h('span', {}, h('div', { text: 'Lighter day' }), h('div', { class: 'help', text: 'For an overloaded or unwell day. Delays today are not counted.' })), relief)); s.setFoot(h('button', { class: 'btn primary', text: 'Save', onclick: async () => { s.close(); if (relief.checked !== !!S.data.day.relief) await act('plan.relief', { on: relief.checked }, { quiet: true }); await act('plan.setTime', { minutes: +m.value }, { ok: 'Saved' }); } })); }); }
function replanSheet() {
  sheet('I have less time today', s => {
    let mins = 120; const custom = h('input', { class: 'input', type: 'number', min: 15, inputmode: 'numeric', placeholder: 'Other: minutes' }), say = h('input', { class: 'input', placeholder: 'Anything the coach should know? (optional)' });
    s.fill(h('p', { class: 'muted', text: 'The coach shrinks the plan to fit and tells you what was dropped and why.' }), chips([[60, '1 hour'], [120, '2 hours'], [180, '3 hours']], 120, v => { mins = v; custom.value = ''; }), custom, say);
    s.setFoot(h('button', { class: 'btn primary', text: 'Re-plan', onclick: async () => { const m = custom.value ? +custom.value : mins; s.loading('The coach is re-planning'); try { const r = await api('plan.replan', { minutes: m, say: say.value }, { write: true, timeout: 120000 }); if (r.ai_error) { s.fill(aiNote(r.ai_error), h('p', { class: 'muted small', text: 'You can still move tasks out by hand with "Not today".' })); return; } s.close(); toast('Plan fits ' + fmtMin(m) + ' now. ' + (r.brief.dropped.length ? r.brief.dropped.length + ' dropped.' : '')); refresh(); } catch (e) { s.fill(h('div', { class: 'banner bad' }, e.message)); } } }));
  });
}
function fixSession(sn) { sheet('Fix an open session', s => { const m = h('input', { class: 'input', type: 'number', min: 0, max: 960, inputmode: 'numeric' }); s.fill(h('p', { class: 'muted', text: 'Started ' + fmtDay(sn.day) + ' at ' + fmtTime(sn.start_at) + '. The app does not guess how long you worked. How many minutes was it really?' }), field('Minutes actually worked', m)); s.setFoot(h('button', { class: 'btn', text: 'Delete it', onclick: async () => { s.close(); await act('focus.delete', { id: sn.id }, { ok: 'Session removed' }); } }), h('button', { class: 'btn primary', text: 'Save', onclick: async () => { if (m.value === '') return; s.close(); await act('focus.fix', { id: sn.id, minutes: +m.value }, { ok: 'Fixed' }); } })); }); }

/* ---------- shutdown ---------- */
function shutdownFlow() {
  const d = S.data, must = d.plan.filter(p => p.slot === 'must' && p.outcome !== 'dropped' && p.outcome !== 'swapped').map(p => ({ p, t: task(p.task_id) })).filter(x => x.t && !x.t.locked);
  sheet('Shutdown', s => {
    const rows = must.map(({ p, t }) => { const st = { task_id: t.id, done: t.status === 'Done' || p.outcome === 'done', chip: '', text: '' }, closed = !!p.outcome && p.outcome !== 'done';
      const why = h('textarea', { class: 'input', placeholder: (t.postpone_count >= 2 ? 'Type the reason (required: this would be delay ' + (t.postpone_count + 1) + ')' : 'More detail (optional)'), oninput: e => { st.text = e.target.value; } }), box = h('div', { class: 'col' + (st.done || closed ? ' hide' : '') }, h('span', { class: 'label', text: 'Why not?' }), reasonChips(v => { st.chip = v; }), why);
      return { st, closed, t, el: h('div', { class: 'card' }, h('div', { class: 'strong', text: t.title }), closed ? h('span', { class: 'tag', text: 'Already handled today: ' + p.outcome }) : seg([['yes', 'Done'], ['no', 'Not done']], st.done ? 'yes' : 'no', v => { st.done = v === 'yes'; box.classList.toggle('hide', st.done); }), box) }; });
    const open = d.sessions_today.filter(x => x.state !== 'ended'), fixes = open.map(x => ({ id: x.id, inp: h('input', { class: 'input', type: 'number', min: 0, inputmode: 'numeric', value: Math.round(elapsedMs(x) / 60000) }), t: task(x.task_id) }));
    const extra = [], extraBox = h('div', { class: 'col' }), addExtra = () => { const r = { title: h('input', { class: 'input', placeholder: 'What was it?' }), min: h('input', { class: 'input', type: 'number', min: 1, inputmode: 'numeric', placeholder: 'min', css: { maxWidth: '90px' } }) }; extra.push(r); extraBox.appendChild(h('div', { class: 'row' }, r.title, r.min)); };
    addExtra(); let mood = 0, energy = 0; const night = d.routines.filter(r => r.trigger === 'at_shutdown'), nightSt = {}; const err = h('div', { class: 'err' });
    s.fill(must.length ? h('h3', { text: "Today's Must tasks" }) : h('div', { class: 'nodata', text: 'No Must tasks were planned today.' }), rows.map(r => r.el),
      fixes.length ? [h('h3', { text: 'Session still open' }), fixes.map(f => field((f.t ? f.t.title : 'Session') + ': minutes worked', f.inp))] : null,
      h('h3', { text: 'Work done outside the timer today' }), h('p', { class: 'help', text: 'So untracked work is logged too. Leave empty if there was none.' }), extraBox, h('button', { class: 'btn sm soft', text: 'Add another', onclick: addExtra }),
      h('h3', { text: 'Mood' }), chips([1, 2, 3, 4, 5], 0, v => { mood = v; }), h('h3', { text: 'Energy' }), chips([1, 2, 3, 4, 5], 0, v => { energy = v; }),
      night.length ? [h('h3', { text: 'Night routine' }), night.map(r => h('label', { class: 'switch' }, h('span', { text: r.name }), h('input', { type: 'checkbox', checked: r.done_today, onchange: e => { nightSt[r.id] = e.target.checked; } })))] : null, err);
    s.setFoot(h('button', { class: 'btn primary lg', text: 'Finish shutdown', onclick: async () => {
      for (const r of rows) { if (r.closed || r.st.done) continue; if (!r.st.chip && !r.st.text.trim()) { err.textContent = 'Say why "' + r.t.title + '" was not done.'; return; } if (r.t.postpone_count >= 2 && r.st.chip !== 'blocked' && !r.st.text.trim()) { err.textContent = 'Type the reason for "' + r.t.title + '". It has been delayed twice already.'; return; } }
      const args = { musts: rows.filter(r => !r.closed).map(r => r.st), sessions_fix: fixes.map(f => ({ id: f.id, minutes: +f.inp.value || 0 })), untracked: extra.filter(x => x.title.value.trim() && +x.min.value > 0).map(x => ({ title: x.title.value, minutes: +x.min.value })), mood, energy, routines: Object.keys(nightSt).map(id => ({ routine_id: id, status: nightSt[id] ? 'done' : 'undo' })) };
      s.loading('Saving your day'); let res; try { res = await api('shutdown.submit', args, { write: true }); } catch (e) { s.fill(h('div', { class: 'banner bad' }, e.message), h('button', { class: 'btn', text: 'Back', onclick: () => { s.close(); shutdownFlow(); } })); return; }
      s.loading('Saved. The coach is drafting tomorrow'); let c; try { c = await api('shutdown.coach', {}, { write: true, timeout: 120000 }); } catch (e) { c = { ai_error: { code: e.code, message: e.message } }; }
      const doneN = res.results.filter(r => r.done).length;
      s.fill(h('div', { class: 'banner ok' }, 'Shutdown saved. ' + doneN + ' of ' + res.results.length + ' Must tasks done.'), res.results.filter(r => r.chronic).length ? h('div', { class: 'banner warn' }, 'A task has now been delayed 3 times or more and is marked Chronic. The coach will ask about it tomorrow.') : null,
        c.ai_error ? [aiNote(c.ai_error), h('p', { class: 'muted small', text: "Tomorrow's plan will be made with the morning brief." })] : [h('div', { class: 'coach' }, h('div', { class: 'xs muted', text: 'Coach' }), h('div', { class: 'say', text: c.message })), h('h3', { text: 'Draft for tomorrow' }), c.tomorrow.must.length ? c.tomorrow.must.map(m => { const t = task(m.task_id); return h('div', { class: 'card' }, h('div', { class: 'strong', text: t ? t.title : 'Task' }), h('div', { class: 'small muted', text: m.why })); }) : h('div', { class: 'nodata', text: 'No draft.' })]);
      s.setFoot(h('button', { class: 'btn primary', text: 'Close', onclick: () => { s.close(); refresh(); } }));
    } }));
  }, { noFocus: true });
}

/* ---------- capture ---------- */
async function submitCapture(text) {
  const id = 'c_' + rid();
  if (!navigator.onLine) { S.drafts.push({ id, text, at: Date.now() }); LS.set('sa_drafts', S.drafts); toast('No internet. Saved on this device; it will be sent when you are back online.'); paint(); return; }
  sheet('Sorting your capture', async s => {
    s.loading('The coach is sorting it');
    try { const r = await api('capture.parse', { id, text }, { timeout: 120000 }); s.close(); if (r.status === 'parsed') confirmCapture(id, r.result); else { queuedCapture({ id, text, error: r.ai_error && r.ai_error.code }); refresh(true); } }
    catch (e) { s.close(); if (e.code === 'OFFLINE' || e.code === 'TIMEOUT' || e.code === 'BAD_RESPONSE') { S.drafts.push({ id, text, at: Date.now() }); LS.set('sa_drafts', S.drafts); toast('Could not reach the server. Your text is saved on this device and will be sent again.', null, true); paint(); } else { LS.set('sa_draft_text', text); const c = document.getElementById('cap'); if (c) c.value = text; toast(e.message, null, true); } }
  }, { sticky: true });
}
function queuedCapture(c) {
  sheet('Waiting for the AI', s => {
    s.fill(aiNote({ code: c.error || 'AI_LIMIT' }), h('div', { class: 'card' }, h('div', { class: 'xs muted', text: 'Your text is saved' }), h('div', { class: 'wraptext', text: c.text })), h('p', { class: 'muted small', text: 'Leave it queued and it will be sorted automatically, or file it by hand now.' }));
    s.setFoot(h('button', { class: 'btn', text: 'Leave it queued', onclick: () => s.close() }), h('button', { class: 'btn primary', text: 'File by hand', onclick: () => { s.close(); confirmCapture(c.id, { items: c.text.split(/\n+/).map(x => x.trim()).filter(Boolean).map(x => ({ type: 'task', title: x, area: 'Business', category_id: '', goal_id: '', priority: 'Should', owner_suggestion: 'me' })), coach: '', manual: true }); } }));
  });
}
const TYPE_LABEL = { task: 'Task', idea: 'Idea', decision: 'Decision', note: 'Note', routine_log: 'Routine log', work_log: 'Work log' };
function confirmCapture(captureId, res) {
  const items = (res.items || []).map(x => Object.assign({ skip: false, owner_choice: x.owner_suggestion || 'me', tag_notmine: false, tag_fight: false }, x));
  sheet(res.manual ? 'File by hand' : 'Confirm ' + items.length + ' item' + (items.length === 1 ? '' : 's'), s => {
    const err = h('div', { class: 'err' });
    const card = (it, n) => {
      const box = h('div', { class: 'card ' + (AREA_CLASS[it.area] || '') });
      const draw = () => {
        const cats = S.data.categories.filter(c => c.area === it.area && !c.archived), goals = S.data.goals.filter(g => g.area === it.area && g.status !== 'Archived'), ppl = S.data.people;
        const title = h('textarea', { class: 'input', rows: 2, value: it.title, 'aria-label': 'Title', oninput: e => { it.title = e.target.value; } });
        const top = h('div', { class: 'row between' }, select(Object.keys(TYPE_LABEL).filter(k => (k !== 'routine_log' && k !== 'work_log') || it.type === k).map(k => [k, TYPE_LABEL[k]]), it.type, { 'aria-label': 'Type', css: { maxWidth: '150px' }, onchange: e => { it.type = e.target.value; draw(); } }), it.unsorted ? h('span', { class: 'tag warn', text: 'Unsorted: please check' }) : null, h('button', { class: 'btn sm ghost', text: it.skip ? 'Keep' : 'Remove', onclick: () => { it.skip = !it.skip; draw(); } }));
        if (it.skip) { box.replaceChildren(top, h('div', { class: 'muted', css: { textDecoration: 'line-through' }, text: it.title })); return; }
        const kids = [top, title, h('div', { class: 'row wrap' }, seg(S.privacy ? ['Business'] : ['Business', 'Personal'], it.area, v => { it.area = v; it.category_id = ''; it.goal_id = ''; box.className = 'card ' + AREA_CLASS[v]; draw(); }), it.type === 'task' || it.type === 'idea' || it.type === 'note' ? select([['', 'No category']].concat(cats.map(c => [c.id, c.name])), it.category_id, { 'aria-label': 'Category', css: { flex: '1', minWidth: '140px' }, onchange: e => { it.category_id = e.target.value; } }) : null)];
        if (it.type === 'idea') kids.push(h('div', { class: 'small muted', text: 'Goes to the Idea Inbox. Ideas never go straight into Today.' }));
        if (it.type === 'task') {
          kids.push(h('div', { class: 'grid2' }, field('Estimate (min)', h('input', { class: 'input', type: 'number', min: 1, inputmode: 'numeric', value: it.est_min || '', oninput: e => { it.est_min = e.target.value ? +e.target.value : null; } })), field('Deadline', h('input', { class: 'input', type: 'date', value: it.deadline || '', onchange: e => { it.deadline = e.target.value; } }))));
          kids.push(field('Goal', select([['', 'No goal']].concat(goals.map(g => [g.id, g.title])), it.goal_id, { onchange: e => { it.goal_id = e.target.value; draw(); } })));
          if (!it.goal_id) kids.push(field('No goal linked. Why does this task exist?', h('input', { class: 'input', value: it.no_goal_reason || '', oninput: e => { it.no_goal_reason = e.target.value; } })));
          kids.push(h('div', { class: 'field' }, h('span', { class: 'label', text: 'Kya yeh tumhe hi karna hai?' }), chips([['me', 'Mine']].concat(ppl.slice(0, 3).map(p => [p.id, 'Delegate: ' + p.name])).concat([['drop', 'Drop it']]), it.owner_choice, v => { it.owner_choice = v; })));
          if (it.sug_notmine) kids.push(h('label', { class: 'switch' }, h('span', {}, h('div', { text: 'Coach suggests the tag "Not mine"' }), h('div', { class: 'help', text: 'Confirm if you take it anyway. It is counted in your weekly number.' })), h('input', { type: 'checkbox', checked: it.tag_notmine, onchange: e => { it.tag_notmine = e.target.checked; } })));
          if (it.sug_fight) kids.push(h('label', { class: 'switch' }, h('span', {}, h('div', { text: 'Coach suggests the tag "Fight"' }), h('div', { class: 'help', text: 'If confirmed, three questions come before it can be scheduled.' })), h('input', { type: 'checkbox', checked: it.tag_fight, onchange: e => { it.tag_fight = e.target.checked; } })));
        }
        if (it.type === 'decision') kids.push(field('Reason', h('input', { class: 'input', value: it.reason || '', oninput: e => { it.reason = e.target.value; } })));
        if (it.type === 'work_log') kids.push(h('div', { class: 'small muted', text: 'Logs ' + (it.start && it.end ? it.start + ' to ' + it.end : fmtMin(it.minutes)) + ' of work for today.' }));
        if (it.reverses_decision_id && (it.type === 'task' || it.type === 'decision')) { const dec = byId(S.data.decisions, it.reverses_decision_id); kids.push(h('div', { class: 'banner bad' }, h('div', {}, h('div', { class: 'strong', text: 'This reverses a decision from ' + (dec ? fmtDay(dec.date) : 'the last 30 days') }), dec ? h('div', { text: dec.decision + (dec.reason ? ' (reason: ' + dec.reason + ')' : '') }) : null))); kids.push(field('What data has changed since then? (required)', h('textarea', { class: 'input', value: it.reversal_answer || '', oninput: e => { it.reversal_answer = e.target.value; } }))); }
        box.replaceChildren(); add(box, kids);
      };
      draw(); return box;
    };
    s.fill(res.coach ? h('div', { class: 'coach' }, h('div', { class: 'xs muted', text: 'Coach' }), h('div', { class: 'say', text: res.coach })) : null,
      res.overload ? h('div', { class: 'banner info' }, h('div', { class: 'grow' }, h('div', { class: 'strong', text: 'Thake lag rahe ho. List chhoti kar du?' }), h('button', { class: 'btn sm soft', text: 'Yes, make today lighter', onclick: async (e) => { e.target.disabled = true; await act('plan.relief', { on: true }, { ok: 'Lighter day is on. Delays today are not counted.', quiet: true }); } }))) : null,
      res.comparison_loop ? h('div', { class: 'banner warn' }, h('div', {}, h('div', { class: 'strong', text: 'This looks like checking to compare.' }), h('div', { text: 'Which decision will it change? If none, remove the item.' }))) : null,
      res.distress ? h('div', { class: 'banner info' }, 'This sounds heavy. Saarthi is not a doctor or a therapist. Please talk to your doctor or someone you trust.') : null,
      items.length ? items.map(card) : h('div', { class: 'nodata', text: 'Nothing was found in this capture.' }), err);
    s.setFoot(h('button', { class: 'btn', text: 'Later', onclick: () => s.close() }), h('button', { class: 'btn primary', text: 'Confirm', onclick: async () => {
      for (const it of items) { if (it.skip) continue; if (!String(it.title || '').trim()) { err.textContent = 'An item has no title.'; return; } if (it.reverses_decision_id && (it.type === 'task' || it.type === 'decision') && !String(it.reversal_answer || '').trim()) { err.textContent = 'Say what data has changed for the item that reverses a decision.'; return; } }
      s.loading('Saving');
      try { const r = await api('capture.commit', { capture_id: captureId, items }, { write: true }); s.close(); const n = r.made.filter(m => m.type !== 'dropped').length; toast(n + ' item' + (n === 1 ? '' : 's') + ' saved.'); await refresh(); const del = r.made.filter(m => m.delegate_to); if (del.length) { const t = task(del[0].id); if (t) delegateFlow(t); } const fight = r.made.map(m => task(m.id)).filter(t => t && t.tag_fight)[0]; if (fight && !del.length) fightSheet(fight); }
      catch (e) { s.close(); toast(e.message, null, true); confirmCapture(captureId, Object.assign({}, res, { items })); }
    } }));
  }, { noFocus: true });
}
