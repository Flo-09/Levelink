/* Rules shared by the UI and the dependency-free regression tests. */
const Journey = (() => {
  const validDay = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const time = Date.parse(value);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value;
  };
  const requireValid = value => { if (!value) throw new Error('Données Levelink non valides.'); };
  const integer = (n, min=0, max=100000000) => {
    requireValid(Number.isSafeInteger(n) && n >= min && n <= max);
    return n;
  };
  const cleanId = value => {
    requireValid(typeof value === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(value));
    return value;
  };
  const timestamp = iso => {
    requireValid(typeof iso === 'string' && Number.isFinite(Date.parse(iso)));
    return new Date(iso).toISOString();
  };
  function history(row) {
    const days = value => {
      if (!value) return '';
      requireValid(typeof value === 'string' && value.split(',').every(validDay));
      return [...new Set(value.split(','))].join(',');
    };
    const completed_dates = days(row.completed_dates);
    const result = { completed_dates, rest_days:days(row.rest_days) };
    if (row.created_at) result.created_at = timestamp(row.created_at);
    if (row.completed_timestamps) result.completed_timestamps = row.completed_timestamps.split(',').filter(Boolean).map(timestamp).join(',');
    if (row.resistance_log) result.resistance_log = row.resistance_log.split(',').map(value => {
      requireValid(Number.isFinite(+value) && +value >= 0 && +value <= 10);
      return String(+value);
    }).join(',');
    if (row.completion_log) {
      const completed = new Set(completed_dates.split(','));
      const seen = new Set();
      result.completion_log = row.completion_log.map(item => {
        requireValid(validDay(item.date) && completed.has(item.date) && !seen.has(item.date));
        seen.add(item.date);
        if (item.resistance != null) requireValid(Number.isFinite(item.resistance) && item.resistance >= 0 && item.resistance <= 10);
        return {
          date:item.date, completed_at:item.completed_at ? timestamp(item.completed_at) : null,
          ...(validDay(item.protected_day) && Date.parse(item.date)-Date.parse(item.protected_day)===86400000
            ? {protected_day:item.protected_day} : {}),
          resistance:item.resistance ?? null, xp:item.xp == null ? null : integer(item.xp),
          source:['manual','timer','light','light-timer','rest','task','legacy'].includes(item.source) ? item.source : 'legacy'
        };
      });
    }
    return result;
  }
  function player(row) {
    const result = { __id:cleanId(row.__id), total_xp:integer(row.total_xp),
      floor:integer(row.floor ?? 1,1), floor_title_idx:integer(row.floor_title_idx ?? 0,0,8),
      boss_queue:integer(row.boss_queue ?? 0), level:integer(row.level ?? 1,1) };
    if (row.next_urgent_xp != null) result.next_urgent_xp = integer(row.next_urgent_xp,1);
    if (row.floor_boss?.active) result.floor_boss = {
      id:cleanId(row.floor_boss.id), active:true, trigger_xp:integer(row.floor_boss.trigger_xp),
      reward_xp:250, floor:result.floor
    };
    const stats = row.build_stats;
    if (stats) result.build_stats = {
      shield_charges:integer(stats.shield_charges ?? 0,0,2),
      last_shield_day:validDay(stats.last_shield_day) ? stats.last_shield_day : '',
      last_shield_refresh:validDay(stats.last_shield_refresh) ? stats.last_shield_refresh : ''
    };
    const bet = row.active_bet;
    if (bet) {
      requireValid(validDay(bet.start_date));
      result.active_bet = { id:cleanId(bet.id), xp:integer(bet.xp), days:integer(bet.days,1,365),
        start_date:bet.start_date, active:bet.active === true, resolved:bet.resolved === true,
        won:bet.won == null ? null : !!bet.won };
      if (validDay(bet.resolved_date)) result.active_bet.resolved_date = bet.resolved_date;
    }
    return result;
  }
  // Imported JSON is untrusted. Reconstruct only fields used by the app.
  function parseBackup(text) {
    const data = JSON.parse(text);
    requireValid(data?.format === 'levelink' && data.version === 1 && Array.isArray(data.records));
    const ids = new Set();
    let players = 0;
    const records = data.records.map(row => {
      const id = cleanId(row.__id);
      requireValid(!ids.has(id));
      ids.add(id);
      if (row.total_xp != null) {
        requireValid(++players === 1 && row.name == null && row.text == null);
        return player(row);
      }
      const result = { __id:id, ...history(row) };
      if (row.name != null) {
        requireValid(typeof row.name === 'string' && row.name.trim() && row.name.length <= 100 && row.text == null);
        requireValid(typeof row.color === 'string' && /^#[a-f0-9]{6}$/i.test(row.color));
        requireValid(typeof row.icon === 'string' && row.icon.length <= 32 && !/[<>"'&]/.test(row.icon));
        Object.assign(result, { name:row.name, color:row.color, icon:row.icon,
          duration_minutes:integer(row.duration_minutes,1,120), sets:integer(row.sets ?? 1,1,20),
          rest_minutes:integer(row.rest_minutes ?? 1,1,30) });
        if (validDay(row.light_day) && row.light_duration_minutes) {
          result.light_day = row.light_day;
          result.light_duration_minutes = integer(row.light_duration_minutes,1,120);
          result.light_source_duration = result.duration_minutes;
        }
      } else {
        requireValid(typeof row.text === 'string' && row.text.trim() && row.text.length <= 200);
        result.text = row.text;
      }
      return result;
    });
    requireValid(players === 1);
    return { records, name:typeof data.name === 'string' ? data.name.slice(0,20) : 'Joueur', world:data.world === 'sao' ? 'sao' : 'sl' };
  }

  // Keep the last confirmed state available for rollback, including on quota errors.
  function commit(storage, pairs) {
    const saved = pairs.map(([key]) => [key,storage.getItem(key)]);
    let pos = 0;
    try {
      for (const [key,value] of pairs) {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key,value);
        pos++;
      }
    } catch (error) {
      for (const [key,value] of saved.slice(0,pos).reverse()) {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key,value);
      }
      throw error;
    }
  }

  // Use absolute times across background throttling, sleep and refresh. Each new
  // deadline starts at the end of the previous phase, even when a tick is late.
  function advance(state, now) {
    if (state.paused) return false;
    while (now >= state.end) {
      if (state.isRest) {
        state.isRest = false;
        state.end += state.setS * 1000;
      } else if (state.cur < state.totalSets) {
        state.cur++;
        state.isRest = true;
        state.end += state.restS * 1000;
      } else {
        state.tLeft = 0;
        return true;
      }
    }
    state.tLeft = Math.ceil((state.end - now)/1000);
    return false;
  }
  function completedChallenge(start, today, days, dayAt, met) {
    for (let i=0; i<days; i++) {
      const key = dayAt(start,i);
      if (key >= today) return null;
      if (!met(key)) return false;
    }
    return true;
  }
  return { parseBackup, commit, advance, completedChallenge, validDay };
})();
if (typeof module !== 'undefined') module.exports = Journey;
