import {countOf} from '@site/src/data/tracks';
import {programmingColumns, subjectColumns} from '@site/src/data/columns.cjs';

function columnSummary(column) {
  const count = countOf(column.id);
  return `已上线 ${count} 篇${column.cardHint ? ` · ${column.cardHint}` : ''}`;
}

export default function ColumnStats() {
  return (
    <ul>
      <li>
        💻 <strong>编程</strong>：语言与客户端开发
        <ul>
          {programmingColumns.map((column) => (
            <li key={column.id}>
              {column.emoji} <strong>{column.name}</strong>：{columnSummary(column)}
            </li>
          ))}
        </ul>
      </li>
      {subjectColumns.map((column) => (
        <li key={column.id}>
          {column.emoji} <strong>{column.name}</strong>：{columnSummary(column)}
        </li>
      ))}
    </ul>
  );
}
