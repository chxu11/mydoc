import React, {useMemo, useState} from 'react';
import clsx from 'clsx';
import {useHistory} from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';

import {ERAS, EVENTS, eraOf} from '@site/src/data/history.cjs';
import styles from './styles.module.css';

const W = 1000;
const H = 360;
const PAD = 56;
const AXIS = 180;
const FULL = [-2100, 1950];

const fmtYear = (y) => (y < 0 ? `前${-y}` : `${y}`);

/** 取 1/2/5×10^k 的"好看"步长，让刻度落在整年上 */
function niceTicks(d0, d1) {
  const raw = (d1 - d0) / 6;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10) * mag;
  const out = [];
  for (let t = Math.ceil(d0 / step) * step; t <= d1; t += step) out.push(t);
  return out;
}

/**
 * 中外对齐时间轴：中国 lane 在轴上、外国 lane 在轴下，共用一条线性年份轴，
 * 因此"同一年"的中外事件在图上垂直对齐。全史视图只落点 + 代际色带；
 * 点代际（或上方 tab）zoom 到该段后才展开事件标签，避免全史标签互相压盖。
 * 点任一事件跳对应分代文档。
 */
export default function HistoryTimeline() {
  const history = useHistory();
  const base = useBaseUrl('/');
  const [eraId, setEraId] = useState('all');
  const era = ERAS.find((e) => e.id === eraId) ?? null;
  const [d0, d1] = era ? [era.start, era.end] : FULL;
  const x = (y) => PAD + ((y - d0) / (d1 - d0)) * (W - 2 * PAD);

  const shown = useMemo(
    () => EVENTS.filter((e) => e.y >= d0 && e.y <= d1).sort((a, b) => a.y - b.y),
    [d0, d1],
  );
  const cn = shown.filter((e) => e.side === 'cn');
  const world = shown.filter((e) => e.side === 'world');
  const ticks = niceTicks(d0, d1);
  // 事件是手写 SVG <g> 点击、不走 <Link>：history.push 不会自动补 baseUrl，
  // trailingSlash: true 下静态网关也不补尾斜杠，缺斜杠刷新即 404，故在此归一化（同 MetroMap）。
  const go = (y) => {
    const to = `/docs/history/${eraOf(y).slug}`;
    history.push(`${base}${to.replace(/^\//, '').replace(/\/$/, '')}/`);
  };

  const lane = (list, dir) =>
    list.map((e, i) => {
      const tier = i % 3;
      const px = x(e.y);
      const labelY = dir < 0 ? AXIS - 40 - tier * 30 : AXIS + 40 + tier * 30;
      const cls = e.side === 'cn' ? styles.cn : styles.world;
      return (
        <g
          key={`${e.side}-${e.y}-${e.t}`}
          className={clsx(styles.event, cls)}
          onClick={() => go(e.y)}
          role="button"
          tabIndex={0}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') go(e.y);
          }}>
          <title>{`${fmtYear(e.y)} · ${e.side === 'cn' ? '中国' : '外国'} · ${e.t}`}</title>
          <circle cx={px} cy={AXIS} r={3.5} />
          {era ? (
            <>
              <line x1={px} y1={AXIS} x2={px} y2={labelY} />
              <text x={px} y={dir < 0 ? labelY - 6 : labelY + 14} textAnchor="middle">
                {`${fmtYear(e.y)} ${e.t}`}
              </text>
            </>
          ) : (
            <line x1={px} y1={AXIS} x2={px} y2={AXIS + dir * 14} />
          )}
        </g>
      );
    });

  return (
    <section className={styles.wrap} aria-label="中外历史对齐时间轴">
      <div className={styles.tabs} role="group" aria-label="代际切换">
        <button
          type="button"
          className={clsx(styles.tab, !era && styles.tabOn)}
          aria-pressed={!era}
          onClick={() => setEraId('all')}>
          全史
        </button>
        {ERAS.map((e) => (
          <button
            key={e.id}
            type="button"
            className={clsx(styles.tab, era?.id === e.id && styles.tabOn)}
            aria-pressed={era?.id === e.id}
            onClick={() => setEraId(e.id)}>
            {e.short}
          </button>
        ))}
      </div>

      <svg
        className={styles.svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="中国在上、外国在下的对齐时间轴，同一年垂直对齐">
        {/* 代际色带：全史时六段并列可点选 zoom；单代时铺满 */}
        {(era ? [era] : ERAS).map((e, i) => (
          <g key={e.id} className={styles.band} onClick={() => setEraId(e.id)}>
            <rect
              className={i % 2 ? styles.bandAlt : undefined}
              x={x(e.start)}
              y={40}
              width={Math.max(0, x(e.end) - x(e.start))}
              height={H - 60}
            />
            <text x={(x(e.start) + x(e.end)) / 2} y={30} textAnchor="middle">
              {e.label}
            </text>
          </g>
        ))}

        {/* 共享年份轴 */}
        <line className={styles.axis} x1={PAD} y1={AXIS} x2={W - PAD} y2={AXIS} />
        {ticks.map((t) => (
          <g key={t} className={styles.tick}>
            <line x1={x(t)} y1={AXIS - 5} x2={x(t)} y2={AXIS + 5} />
            <text x={x(t)} y={AXIS + 20} textAnchor="middle">
              {fmtYear(t)}
            </text>
          </g>
        ))}

        {lane(cn, -1)}
        {lane(world, 1)}
      </svg>

      <p className={styles.legend}>
        <span className={styles.legendCn}>■ 中国（轴上）</span>
        <span className={styles.legendWorld}>■ 外国（轴下）</span>
        <span className={styles.legendNote}>
          {era
            ? '标签已展开；点事件跳分代文档。'
            : '全史只落点以免标签压盖；点色带或上方 tab  zoom 到某一代展开标签。'}
          同一年份的中外事件垂直对齐。
        </span>
      </p>
    </section>
  );
}