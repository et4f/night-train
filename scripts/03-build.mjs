/**
 * 第三步：把 1000+ 份列车时刻表压成前端可直接查询的数据集
 * 输出：data/app.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const DATA = path.resolve(import.meta.dirname, '..', 'data');
const SCHED = path.join(DATA, 'schedules');

const toMin = (t) => {
  if (!t || !/^\d{1,2}:\d{2}$/.test(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** 把 "HH:MM" 序列换算成"自始发站当天 0 点起的绝对分钟数"，自动补跨天 */
function absolutize(stops) {
  let day = 0;
  let prev = -1;
  const out = [];
  for (const s of stops) {
    let arr = toMin(s.arr);
    let dep = toMin(s.dep);
    if (arr != null) {
      while (arr + day * 1440 < prev) day++;
      arr = arr + day * 1440;
      prev = arr;
    }
    if (dep != null) {
      while (dep + day * 1440 < prev) day++;
      dep = dep + day * 1440;
      prev = dep;
    }
    out.push([s.station, arr, dep]);
  }
  return out;
}

/** 这趟车有没有可能构成「傍晚发、次日早上到」的区间（用于过滤白天的动车） */
function couldBeOvernight(stops) {
  for (let i = 0; i < stops.length; i++) {
    const dep = stops[i][2];
    if (dep == null || dep % 1440 < 16 * 60) continue; // 16:00 之前发车的不看
    for (let j = i + 1; j < stops.length; j++) {
      const arr = stops[j][1];
      if (arr == null) continue;
      const dur = arr - dep;
      if (dur < 240 || dur > 20 * 60) continue;
      if (Math.floor(arr / 1440) <= Math.floor(dep / 1440)) continue; // 必须跨天
      if (arr % 1440 > 12 * 60) continue; // 到站晚于 12:00
      return true;
    }
  }
  return false;
}

async function main() {
  const stations = JSON.parse(await fs.readFile(path.join(DATA, 'stations.json'), 'utf8'));
  const nameToCode = {};
  for (const [code, s] of Object.entries(stations)) if (!nameToCode[s.name]) nameToCode[s.name] = code;
  const files = (await fs.readdir(SCHED)).filter((f) => f.endsWith('.json'));
  // 出行日历：daymask.json 每天记录「这天实际开行了哪些车次」，用最近十几天的观察反推
  // 每趟车周几开（按星期几而不是按日期，数据放旧了也能对上）。
  // 判定偏保守：某个星期几的**每一次**观察里都有这趟车，才算它那天开；
  // 缺观察/抓取有洞的车宁可按「每天都开」处理，也不要把车藏起来。
  const daysMap = new Map();
  let daysCount = 7;
  let baseDate = null;
  let daysReliable = false;
  try {
    const dm = JSON.parse(await fs.readFile(path.join(DATA, 'daymask.json'), 'utf8'));
    let dates = Object.keys(dm).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
    // 抓取偶尔会把「全部车次」当成某一天的清单（那一天比平时明显多），这类日子当天的
    // 车次集合不能用，否则会把只在其他日子开的车误判成那天也开。
    if (dates.length >= 7) {
      const sizes = dates.map((k) => dm[k].length).sort((a, b) => a - b);
      const med = sizes[Math.floor(sizes.length / 2)];
      dates = dates.filter((k) => dm[k].length <= med * 1.15);
      const wdOf = (k) => {
        const [y, m, d] = k.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=周日
      };
      const byWd = new Map(); // 星期几 -> [那天的车次集合]
      for (const k of dates) {
        const w = wdOf(k);
        if (!byWd.has(w)) byWd.set(w, []);
        byWd.get(w).push(new Set(dm[k]));
      }
      const allNos = new Set();
      for (const k of dates) for (const no of dm[k]) allNos.add(no);

      // 以北京时间的今天为基准日，7 天窗口里每一天是星期几
      const now = new Date(Date.now() + 8 * 3600e3);
      const Y = now.getUTCFullYear(), Mo = now.getUTCMonth(), Da = now.getUTCDate();
      const day0 = Date.UTC(Y, Mo, Da);
      const offWd = [];
      for (let i = 0; i < daysCount; i++) offWd.push(new Date(day0 + i * 864e5).getUTCDay());

      for (const no of allNos) {
        const runs = [];
        for (const [w, days] of byWd) if (days.every((set) => set.has(no))) runs.push(w);
        if (runs.length === 0 || runs.length === 7) continue; // 不限制 = 每天都开
        const offs = offWd.map((w, i) => (runs.includes(w) ? i : -1)).filter((i) => i >= 0);
        if (offs.length) daysMap.set(no, offs);
      }
      baseDate = `${Y}${String(Mo + 1).padStart(2, '0')}${String(Da).padStart(2, '0')}`;
      daysReliable = true;
    }
  } catch {}
  if (!daysReliable) daysMap.clear(); // 没有日历就当作每天都开，避免误杀车次

  const trains = [];   // 夜宿火车的视图：只保留可能夜行的区间
  const allTrains = []; // 全量视图：给车次罗盘用，不做夜行过滤
  let empty = 0;
  let dropped = 0;
  for (const f of files) {
    let s;
    try {
      s = JSON.parse(await fs.readFile(path.join(SCHED, f), 'utf8'));
    } catch {
      continue;
    }
    if (s.empty || !Array.isArray(s.stops) || s.stops.length < 2) {
      empty++;
      continue;
    }
    // 车站名 -> 电报码
    // 12306 的时刻表里有些站名带填充空格（「青  岛北」「哈  尔  滨」），
    // 不洗掉会查不到字典、整趟车被丢掉。
    const clean = (n) => String(n || '').replace(/[\s\u3000]+/g, '');
    const stops = [];
    let ok = true;
    for (const st of s.stops) {
      const name = clean(st.station);
      const code = name && nameToCode[name];
      if (!code) {
        ok = false;
        break;
      }
      stops.push({ station: name, code, arr: st.arr, dep: st.dep });
    }
    if (!ok) continue;
    const abs = absolutize(stops.map((x) => ({ station: x.code, arr: x.arr, dep: x.dep })));
    const type = (s.code || '').replace(/[^A-Za-z]/g, '').toUpperCase() || 'K';
    // 高速/动车/城际/市郊绝大多数是白天短途，只保留可能夜行的（动卧、夜间高铁）。
    // 普速 Z/N/V/Y 是长途主力，全部保留。
    const FAST = type === 'X' || type === 'G' || type === 'T' || type === 'K' || type === 'D' || type === 'C' || type === 'S';
    const rec = {
      n: s.trainNo,
      c: s.code,
      t: type,
      d: daysMap.get(s.trainNo) || Array.from({ length: daysCount }, (_, i) => i),
      s: abs,
    };
    allTrains.push(rec);
    if (FAST && !couldBeOvernight(abs)) {
      dropped++;
      continue;
    }
    trains.push(rec);
  }

  // 车站与城市字典（只保留真正出现在时刻表里的车站）
  const used = new Set();
  for (const t of trains) for (const st of t.s) used.add(st[0]);
  const st = {};
  const cities = {};
  for (const code of used) {
    const info = stations[code];
    if (!info) continue;
    st[code] = [info.name, info.city];
    (cities[info.city] ||= []).push(code);
  }
  // 同城车站按重要性排序（站名短的优先）
  for (const k of Object.keys(cities)) cities[k].sort((a, b) => st[a][0].length - st[b][0].length);

  // 城市经纬度（前端按标准地图的投影换算成像素）
  const geoRaw = JSON.parse(await fs.readFile(path.join(DATA, 'cities.json'), 'utf8'));
  const norm = (n) => String(n).replace(/(市辖区|市|地区|盟|特别行政区|自治州|自治县|林区|区|县)$/u, '');
  const geo = {};
  let geoMiss = 0;
  for (const city of Object.keys(cities)) {
    let hit = geoRaw[city] || geoRaw[norm(city)];
    if (!hit) {
      for (const suf of ['市', '区', '县', '地区', '盟', '自治州']) {
        if (geoRaw[norm(city) + suf]) { hit = geoRaw[norm(city) + suf]; break; }
        if (geoRaw[city + suf]) { hit = geoRaw[city + suf]; break; }
      }
    }
    if (!hit) {
      for (const k of Object.keys(geoRaw)) {
        if (k.length > city.length && k.startsWith(city) && k.length - city.length <= 8) { hit = geoRaw[k]; break; }
      }
    }
    if (hit) geo[city] = hit;
    else geoMiss++;
  }

  trains.sort((a, b) => a.n.localeCompare(b.n));

  const out = {
    meta: {
      generated: new Date().toISOString(),
      baseDate,
      daysReliable,
      days: daysCount,
      trainCount: trains.length,
      stationCount: Object.keys(st).length,
      cityCount: Object.keys(cities).length,
    },
    stations: st,
    cities,
    geo,
    trains,
  };
  await fs.writeFile(path.join(DATA, 'app.json'), JSON.stringify(out));
  console.log(
    `列车 ${trains.length} 趟（空表 ${empty}，跳过白天动车 ${dropped}），车站 ${out.meta.stationCount}，城市 ${out.meta.cityCount}，缺经纬度 ${geoMiss}`
  );
  const size = (await fs.stat(path.join(DATA, 'app.json'))).size;
  console.log('app.json', (size / 1024).toFixed(0), 'KB');

  // 全量视图：给「车次罗盘」用。同一份时刻表只抓一次，那边按自己的规则筛。
  allTrains.sort((a, b) => a.n.localeCompare(b.n));
  const usedAll = new Set();
  for (const t of allTrains) for (const st1 of t.s) usedAll.add(st1[0]);
  const stAll = {};
  const citiesAll = {};
  for (const code of usedAll) {
    const info = stations[code];
    if (!info) continue;
    stAll[code] = [info.name, info.city];
    (citiesAll[info.city] ||= []).push(code);
  }
  const full = {
    meta: {
      generated: out.meta.generated,
      baseDate,
      daysReliable,
      days: daysCount,
      trainCount: allTrains.length,
      stationCount: Object.keys(stAll).length,
      cityCount: Object.keys(citiesAll).length,
    },
    stations: stAll,
    cities: citiesAll,
    trains: allTrains,
  };
  await fs.writeFile(path.join(DATA, 'full.json'), JSON.stringify(full));
  const fsize = (await fs.stat(path.join(DATA, 'full.json'))).size;
  console.log(
    `full.json 全量 ${allTrains.length} 趟（车站 ${full.meta.stationCount}，城市 ${full.meta.cityCount}），${(fsize / 1024 / 1024).toFixed(2)} MB`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
