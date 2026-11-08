import React from 'react';
import Link from '@docusaurus/Link';
import Heading from '@theme/Heading';
import Layout from '@theme/Layout';

import HistoryTimeline from '@site/src/components/HistoryTimeline';
import {ERAS} from '@site/src/data/history.cjs';
import styles from './history.module.css';

export default function HistoryPage() {
  return (
    <Layout
      title="中外历史对齐时间轴"
      description="中国 lane 与外国 lane 共用一条年份轴：同一年垂直对齐。六段代际可 zoom 展开事件标签，点事件跳分代对照文档。">
      <main className={styles.page}>
        <div className="container">
          <Heading as="h1" className={styles.title}>
            中外历史对齐时间轴
          </Heading>
          <p className={styles.kicker}>
            中国在上、外国在下，共用一条年份轴——同一年垂直对齐。
            点代际 zoom 展开标签，点事件跳分代对照正文。
          </p>

          <HistoryTimeline />

          <div className={styles.eraLinks}>
            {ERAS.map((e) => (
              <Link key={e.id} className={styles.eraLink} to={`/docs/history/${e.slug}`}>
                {e.label}
              </Link>
            ))}
          </div>

          <p className={styles.footnote}>
            纪年以公元为轴、公元前记作"前 N"；传说与约值在标签中注明，不做假精确。
            分代正文用"同年对照表"把中外大事逐年对齐；想看整条学习主线，去{' '}
            <Link to="/map">知识地图</Link>。
          </p>
        </div>
      </main>
    </Layout>
  );
}