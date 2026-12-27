// 글에 적은 ```sequence, ```bars, ```slots, ```flow, ```boxes, ```tree, ```steps, ```plan, ```drawio 블록을 빌드할 때 HTML 그림으로 바꾼다. 적는 방법은 README에 있다.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineMdastPlugin } from 'satteri';

const escape = (text) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
// 좁은 화면에서는 코드로 적은 이름을 밑줄 뒤에서 끊는다.
const inline = (text = '') => escape(text.trim()).replace(/`([^`]+)`/g, (_, code) => `<code>${code.replaceAll('_', '_<wbr>')}</code>`);
const unreadable = (line) => new Error(`읽을 수 없는 줄: ${line}`);
const spoken = (text) => `<span class="sr">${escape(text)} </span>`;
const figure = (kind, body, caption, style = '') =>
  `<figure class="${kind}"${style && ` style="${style}"`}>${body}${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>`;

/** 시간 순서. 참가자를 옆으로 늘어놓고 시간은 아래로 흐른다. */
function sequence(lines, caption) {
  const lanes = lines.shift().replace('lanes:', '').split('|').map((lane) => {
    const [id, name = id] = lane.split('=').map((part) => part.trim());
    return { id, name };
  });
  const find = (id) => {
    const index = lanes.findIndex((lane) => lane.id === id.trim());
    if (index < 0) throw new Error(`lanes에 없는 참가자: ${id}`);
    return index;
  };
  // 격자의 첫 칸은 시각이고, 참가자마다 두 칸씩 쓴다. 두 칸의 가운데 선이 생명선이다.
  const left = (lane) => 2 + lane * 2;
  const center = (lane) => 3 + lane * 2;
  const half = lanes.length / 2;

  const steps = [];
  const rails = []; // 생명선과 일하는 구간
  const alive = lanes.map(() => 2);
  const working = new Map();
  const rail = (kind, lane, from, to) =>
    from < to && rails.push(`<i class="${kind}" style="grid-area:${from}/${left(lane)}/${to}/${left(lane) + 2}"></i>`);
  const close = (row) => {
    lanes.forEach((lane, index) => rail(lane.dead ? 'life dead' : 'life', index, alive[index], row));
    working.forEach((work, lane) => rail(work.kind, lane, work.row, row));
    working.clear();
    lanes.forEach((lane) => (lane.dead = false));
  };

  for (const line of lines) {
    const row = steps.length + 2;
    const [, time, strong, rest] = line.match(/^(?:(\d\d:\d\d(?::\d\d)?)\s+)?(!\s*)?(.*)$/);
    const step = (kind, body) =>
      steps.push(
        `<li class="${kind}${strong ? ' strong' : ''}" style="grid-row:${row}">${time ? `<time>${time}</time>` : ''}${body}</li>`,
      );
    let found;
    if ((found = rest.match(/^--\s*(.*)$/))) {
      close(row);
      step('part', `<span>${inline(found[1])}</span>`);
      alive.fill(row + 1);
    } else if ((found = rest.match(/^(\S+) -([>x]) (\S+?): (.*?)(?: => (.*))?$/))) {
      const [from, to] = [find(found[1]), find(found[3])];
      const [first, last] = [Math.min(from, to), Math.max(from, to)];
      const middle = (first + last + 1) / 2;
      const side = middle < half ? 'start' : middle > half ? 'end' : 'center';
      const area = { start: `${center(first)}/-1`, end: `2/${center(last)}`, center: '2/-1' }[side];
      const say = spoken(`${lanes[from].name}에서 ${lanes[to].name}(으)로${found[2] === 'x' ? ' 보내지 못함' : ''}:`);
      const text = (kind, body) => `<span class="${kind} ${side}" style="grid-column:${area}">${body}</span>`;
      step(
        'send',
        text('label', say + inline(found[4])) +
          `<i class="arrow${from > to ? ' back' : ''}${found[2] === 'x' ? ' lost' : ''}" style="grid-column:${center(first)}/${center(last)}"></i>` +
          (found[5] ? text('result', spoken('결과:') + inline(found[5])) : ''),
      );
    } else if ((found = rest.match(/^(\S+) ([[\]])(!?)$/))) {
      const lane = find(found[1]);
      if (found[2] === '[') working.set(lane, { row, kind: found[3] ? 'work bad' : 'work' });
      else {
        rail(working.get(lane).kind, lane, working.get(lane).row, row);
        working.delete(lane);
      }
    } else if (/^\S+ = /.test(rest)) {
      step(
        'values',
        rest.split('|').map((part) => {
          const [id, value] = part.split(' = ');
          const lane = find(id);
          return `<span class="value" style="grid-column:${left(lane)}/${left(lane) + 2}">${spoken(`${lanes[lane].name}의 값:`)}${inline(value)}</span>`;
        }).join(''),
      );
    } else if ((found = rest.match(/^(\S+) ~ (\S+?): (.*)$/))) {
      const [first, last] = [find(found[1]), find(found[2])];
      step('between', `<span style="grid-column:${center(first)}/${center(last)}">${inline(found[3])}</span>`);
    } else if ((found = rest.match(/^(\S+?)(?::| ([xo])) (.*)$/))) {
      const lane = find(found[1]);
      const side = lane < half ? 'start' : 'end';
      const kind = { x: 'crash', o: 'restart' }[found[2]] ?? 'event';
      if (kind === 'crash') rail('life', lane, alive[lane], row);
      if (kind === 'restart') rail('life dead', lane, alive[lane], row);
      if (kind !== 'event') alive[lane] = row;
      step(
        kind,
        `<span class="${side}" style="grid-column:${side === 'start' ? `${center(lane)}/-1` : `2/${center(lane)}`}">${spoken(`${lanes[lane].name}:`)}${inline(found[3])}</span>`,
      );
      if (kind === 'crash') lanes[lane].dead = true;
      if (kind === 'restart') lanes[lane].dead = false;
    } else throw unreadable(line);
  }
  close(steps.length + 2);

  const heads = lanes.map((lane, index) => `<b style="grid-area:1/${left(index)}/2/${left(index) + 2}">${inline(lane.name)}</b>`);
  return figure('seq', `<div class="grid">${heads.join('')}${rails.join('')}<ol>${steps.join('')}</ol></div>`, caption, `--lanes:${lanes.length}`);
}

/** 같은 눈금 위의 구간. 시간표나, 순서대로 놓인 행에서 읽은 범위를 그린다. */
function bars(lines, caption) {
  const place = (text) => {
    const value = text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
    if (Number.isNaN(value)) throw new Error(`숫자나 시각이 아닌 위치: ${text}`);
    return value;
  };
  const marks = [];
  const rows = [];
  for (const line of lines) {
    if (line.startsWith('^')) {
      const [, where, text] = line.match(/^\^\s*(\S+)\s*(.*)$/);
      marks.push({ at: place(where), text });
    } else if (line.startsWith('--')) rows.push({ title: line.slice(2) });
    else {
      const [label, ...parts] = line.split('|');
      if (!parts.length) throw unreadable(line);
      let cursor;
      const cells = parts.map((part) => {
        const [, where, kind = '', text] = part.trim().match(/^(\S+)(?:\s+\.([\w.]+))?\s*(.*)$/);
        const range = where.split('-').map(place);
        const [from, to] = range.length === 2 ? range : [cursor ?? 0, (cursor ?? 0) + range[0]];
        cursor = to;
        return { from, to, kind: kind.replaceAll('.', ' '), text, time: where.includes(':') && where };
      });
      rows.push({ label, cells });
    }
  }
  const points = [...marks.map((mark) => mark.at), ...rows.flatMap((row) => row.cells ?? []).flatMap(({ from, to }) => [from, to])];
  const [start, end] = [Math.min(...points), Math.max(...points)];
  const percent = (value) => `${+(((value - start) / (end - start)) * 100).toFixed(3)}%`;

  const track = ({ label, cells }) => {
    const widths = [];
    const body = [];
    let cursor = start;
    for (const { from, to, kind, text, time } of cells) {
      if (from > cursor) widths.push(from - cursor);
      widths.push(to - from);
      const say = time ? spoken(time.replace('-', '부터 ') + '까지') : '';
      body.push(`<span class="${kind}" style="grid-column:${widths.length}">${say}${inline(text)}</span>`);
      cursor = to;
    }
    if (cursor < end) widths.push(end - cursor);
    const columns = widths.map((width) => `minmax(0,${width}fr)`).join(' ');
    return `<div class="row"><b>${inline(label)}</b><div class="track" style="grid-template-columns:${columns}">${body.join('')}</div></div>`;
  };
  const lines_ = marks.map(({ at }) => `<i style="left:${percent(at)}"></i>`).join('');
  const labels = marks.map(({ at, text }) => {
    // 휴대폰에서 글이 오른쪽으로 넘칠 만큼 길면 눈금의 왼쪽에 적는다. 한 글자는 폭의 약 3.6%다.
    const width = [...text].reduce((sum, char) => sum + (char < '\x7f' ? 0.6 : 1), 0) * 0.036;
    const far = (at - start) / (end - start) + width > 1;
    return `<span${far ? ' class="end"' : ''} style="${far ? `right:calc(100% - ${percent(at)})` : `left:${percent(at)}`}">${inline(text)}</span>`;
  });
  const head = marks.length ? `<div class="row marks"><b></b><div class="track">${labels.join('')}</div></div>` : '';
  const body = rows.map((row) => (row.title ? `<p>${inline(row.title)}</p>` : track(row))).join('');
  return figure('bars', `<div class="grid">${head}${body}<div class="lines" aria-hidden="true">${lines_}</div></div>`, caption);
}

/** 들어갈 것과 자리. 네모 하나가 작업이나 페이지 하나이고 `_`는 빈자리다. */
function slots(lines, caption) {
  const boxes = (kind, text = '') => {
    const tokens = text.trim().split(/\s+/).filter(Boolean).map((token) => {
      const found = token.match(/^(\w)(?:\*(\d+)|\((.+)\))?$/);
      if (!found) throw new Error(`읽을 수 없는 네모: ${token}`);
      const [, name, count = 1, wide] = found;
      return { name, count: Number(count), wide };
    });
    const say = tokens.map(({ name, count, wide }) => (name === '_' ? `빈자리 ${count}개` : `${name} ${wide ?? `${count}개`}`)).join(', ');
    const squares = tokens.map(({ name, count, wide }) =>
      name === '_' ? '<span></span>'.repeat(count) : `<span class="${name.toLowerCase()}">${wide ? `${name} ${wide}` : name}</span>`.repeat(count),
    );
    return `<div class="${kind}"${say && ` role="img" aria-label="${say}"`}>${squares.join('')}</div>`;
  };
  const rows = lines.map((line) => {
    if (line.startsWith('--')) return `<h4>${inline(line.slice(2))}</h4>`;
    if (line.startsWith('head:')) {
      const [waiting, running] = line.slice('head:'.length).split('->');
      return `<div class="row head"><b></b><span>${inline(waiting)}</span><i></i><span>${inline(running)}</span></div>`;
    }
    const [, strong, rest] = line.match(/^(!\s*)?(.*)$/);
    const [label, places, note] = rest.split('|');
    if (!places) throw unreadable(line);
    const [waiting, running] = places.split('->');
    return `<div class="row${strong ? ' strong' : ''}"><b>${inline(label)}</b>${boxes('wait', waiting)}<i></i><div class="run">${boxes('places', running)}${note ? `<p>${inline(note)}</p>` : ''}</div></div>`;
  });
  return figure('slots', rows.join(''), caption);
}

/** 단계가 이어지는 순서. 넓은 화면에서는 옆으로, 좁은 화면에서는 아래로 흐른다. */
function flow(lines, caption) {
  const rows = [[]];
  for (const line of lines) {
    let found;
    if ((found = line.match(/^--\s*(.*)$/))) {
      if (rows.at(-1).length) rows.push([]);
      rows.at(-1).title = found[1];
    } else if ((found = line.match(/^->\s*(.*)$/))) rows.at(-1).push(`<li class="link"><span>${inline(found[1])}</span></li>`);
    else if ((found = line.match(/^([!+])?\s*\[(.+?)\]\s*(.*)$/))) {
      const [, mark, name, rest] = found;
      const kind = { '!': ' strong', '+': ' key' }[mark] ?? '';
      const [about, note] = rest.split(/(?:^|\s)\|\s/);
      rows.at(-1).push(
        `<li class="stage${kind}"><div><b>${inline(name)}</b>${about ? `<span>${inline(about)}</span>` : ''}</div>${note ? note.split(' / ').map((line) => `<p>${inline(line)}</p>`).join('') : ''}</li>`,
      );
    } else throw unreadable(line);
  }
  return figure('flow', rows.map((row) => `${row.title ? `<h4>${inline(row.title)}</h4>` : ''}<ol>${row.join('')}</ol>`).join(''), caption);
}

/** 나란히 놓고 견주는 상자. */
function boxes(lines, caption) {
  const groups = [{ items: [] }];
  for (const line of lines) {
    let found;
    if ((found = line.match(/^--\s*(.*)$/))) {
      if (groups.at(-1).items.length) groups.push({ items: [] });
      groups.at(-1).title = found[1];
    } else if ((found = line.match(/^([!+])?\s*\[(.+?)\]\s*(.*)$/))) {
      const [, mark, name, about] = found;
      groups.at(-1).items.push({ kind: { '!': 'strong', '+': 'key' }[mark] ?? '', name, about, body: [] });
    } else if (groups.at(-1).items.length) {
      const [, mark, text] = line.match(/^([!+])?\s*(.*)$/);
      groups.at(-1).items.at(-1).body.push(`<p${mark ? ` class="${mark === '!' ? 'bad' : 'on'}"` : ''}>${inline(text)}</p>`);
    } else throw unreadable(line);
  }
  const body = groups.map(({ title, items }) => {
    const cells = items.map(({ kind, name, about, body }) =>
      `<li${kind && ` class="${kind}"`}><b>${inline(name)}</b>${about ? `<span>${inline(about)}</span>` : ''}${body.join('')}</li>`);
    return `${title ? `<h4>${inline(title)}</h4>` : ''}<ul>${cells.join('')}</ul>`;
  });
  return figure('boxes', body.join(''), caption);
}

/** 인덱스를 찾아 내려가는 길. 대괄호 하나가 블록 하나이고, 지나간 칸을 위에서 아래로 잇는다. */
function tree(lines, caption) {
  const trees = [{ levels: [] }];
  for (const line of lines) {
    let found;
    if ((found = line.match(/^--\s*(.*)$/))) {
      if (trees.at(-1).levels.length) trees.push({ levels: [] });
      trees.at(-1).title = found[1];
    } else if ((found = line.match(/^([^:[]+):\s*(\[.+\])$/))) {
      const [name, note = ''] = found[1].split(',');
      const blocks = [...found[2].matchAll(/\[(.+?)\]/g)].map(([, cells]) =>
        cells.split('|').map((cell) => {
          const [, from, bad, text] = cell.trim().match(/^([+>])?(!)?\s*(.+)$/);
          return { from, bad, text, size: text === '...' ? 1 : 2 };
        }),
      );
      trees.at(-1).levels.push({ name, note, blocks, cells: blocks.flat() });
    } else throw unreadable(line);
  }

  const sum = (cells) => cells.reduce((total, { size }) => total + size, 0);
  const draw = ({ title, levels }) => {
    const widest = Math.max(...levels.map(({ cells }) => sum(cells)));
    const rows = levels.map(({ name, note, blocks, cells }, depth) => {
      // 루트를 아래층보다 좁게 그려야 나무처럼 보인다.
      const width = 100 * Math.min(sum(cells) / widest, depth ? 1 : 0.8);
      let left = (100 - width) / 2;
      const side = `${+left.toFixed(2)}%`;
      for (const cell of cells) {
        const own = (width * cell.size) / sum(cells);
        cell.at = +(left + own / 2).toFixed(2);
        left += own;
      }
      const above = depth ? levels[depth - 1].cells.filter(({ from }) => from) : [];
      const reached = depth ? cells.filter(({ from }) => from === '+') : [];
      if (depth && above.length !== 1 && above.length !== reached.length) throw new Error(`위층과 이어지지 않는 층: ${name}`);
      const paths = reached.map(({ at }, index) => `<path d="M${above[above.length > 1 ? index : 0].at} 0L${at} 10"/>`);
      const heads = reached.map(({ at }) => `<i style="left:${at}%"></i>`);
      const links = depth
        ? `<div class="links" aria-hidden="true"><svg viewBox="0 0 100 10" preserveAspectRatio="none">${paths.join('')}</svg>${heads.join('')}</div>`
        : '';
      const cell = ({ from, bad, text, size }) => {
        const say = { '+': '내려간 칸:', '>': '옆으로 이어 읽은 칸:' }[from];
        const kind = [from && 'on', from === '>' && 'next', bad && 'bad'].filter(Boolean).join(' ');
        return `<span${kind && ` class="${kind}"`} style="flex-grow:${size}">${say ? spoken(say) : ''}${text.split(' / ').map(inline).join('<br>')}</span>`;
      };
      const columns = blocks.map((block) => `minmax(0,${sum(block)}fr)`).join(' ');
      const body = blocks.map((block) => `<div>${block.map(cell).join('')}</div>`).join('');
      return `<li><b>${inline(name)}${note && ` <small>${inline(note)}</small>`}</b><div>${links}<div class="blocks" style="grid-template-columns:${columns};margin-inline:${side}">${body}</div></div></li>`;
    });
    return `${title ? `<h4>${inline(title)}</h4>` : ''}<ol>${rows.join('')}</ol>`;
  };
  return figure('tree', trees.map(draw).join(''), caption);
}

/** 한 단계씩 올라가는 계단. 좁은 화면에서는 위에서 아래로 읽는다. */
function steps(lines, caption) {
  const items = lines.map((line, index) => {
    const [name, about] = line.split('|');
    if (!about) throw unreadable(line);
    return `<li style="--step:${index}"><b>${inline(name)}</b><p>${inline(about)}</p></li>`;
  });
  return figure('steps', `<ol>${items.join('')}</ol>`, caption, `--steps:${items.length}`);
}

/** 실행 계획. 왼쪽은 PostgreSQL이 출력한 줄이고 오른쪽은 풀어 쓴 말이다. */
function plan(lines, caption) {
  const rows = lines.map((line) => {
    const [, indent, strong, text, note] = line.match(/^(\s*)(!\s*)?(.*?)(?:\s\|\s(.*))?$/);
    return `<li${strong ? ' class="strong"' : ''} style="--depth:${indent.length / 2}"><code>${escape(text)}</code>${note ? `<span>${inline(note)}</span>` : ''}</li>`;
  });
  return figure('plan', `<ol>${rows.join('')}</ol>`, caption);
}

const DRAWIO = new URL('./src/drawio/', import.meta.url);

/** draw.io로 그린 그림. 넓은 화면용과 휴대폰용을 함께 넣고 화면 폭에 맞는 하나만 보여 준다. */
function drawio([name, alt = '', ...rest], caption) {
  if (!alt.startsWith('alt:') || rest.length) throw new Error(`이름 아래에 alt: 한 줄만 적는다: ${name}`);
  const say = escape(alt.slice('alt:'.length).trim());
  const page = (kind) => {
    const svg = readFileSync(new URL(`${name.trim()}.${kind}.svg`, DRAWIO), 'utf8');
    return `<div class="${kind}" role="img" aria-label="${say}">${svg.slice(svg.indexOf('<svg'))}</div>`;
  };
  return figure('drawio', page('wide') + page('narrow'), caption);
}

const kinds = { sequence, bars, slots, flow, boxes, tree, steps, plan, drawio };

// Astro는 글이 바뀌지 않으면 저장해 둔 HTML을 다시 쓴다. 이 파일이나 draw.io 그림이 바뀌면 이름도 바뀌게 해서 그림을 새로 그리게 한다.
const pictures = readdirSync(DRAWIO).filter((name) => name.endsWith('.svg')).sort();
const version = [import.meta.url, ...pictures]
  .reduce((hash, name) => hash.update(readFileSync(new URL(name, DRAWIO))), createHash('sha256')).digest('hex').slice(0, 8);

export const diagrams = defineMdastPlugin({
  name: `diagrams-${version}`,
  code(node, ctx) {
    const draw = kinds[node.lang];
    if (!draw) return;
    const lines = node.value.split('\n').filter((line) => line.trim());
    const caption = lines.findIndex((line) => line.startsWith('caption:'));
    const text = caption < 0 ? '' : lines.splice(caption, 1)[0].slice('caption:'.length);
    ctx.replaceNode(node, { type: 'html', value: draw(lines, text) });
  },
});
