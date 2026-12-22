import { useState, type ReactNode } from 'react';
import { fmtDate, fmtMonth, fmtNum } from '../format';

export interface Col<T> {
  key: keyof T & string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'month' | 'select';
  options?: [string, string][];
  num?: boolean;
  width?: number;
  /** megjelenítés olvasó módban */
  render?: (row: T) => ReactNode;
  placeholder?: string;
  hideOnMobile?: boolean;
  /** egyedi szerkesztő mező */
  editor?: (value: any, set: (v: any) => void, draft: T) => ReactNode;
}

export function EditableTable<T extends Record<string, any>>({
  rows,
  cols,
  onChange,
  makeNew,
  rowKey,
  addLabel = 'Új sor',
  empty = 'Nincs adat',
  footer,
  sortRows,
}: {
  rows: T[];
  cols: Col<T>[];
  onChange: (rows: T[]) => void;
  makeNew: () => T;
  rowKey: (r: T, i: number) => string;
  addLabel?: string;
  empty?: string;
  footer?: ReactNode;
  sortRows?: (a: T, b: T) => number;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<T | null>(null);
  const [isNew, setIsNew] = useState(false);

  const view = sortRows ? [...rows].sort(sortRows) : rows;
  const list: T[] = isNew && draft ? [draft, ...view] : view;

  const start = (r: T, k: string) => {
    setEditing(k);
    setDraft(structuredClone(r));
    setIsNew(false);
  };
  const add = () => {
    const n = makeNew();
    setDraft(n);
    setEditing(rowKey(n, -1));
    setIsNew(true);
  };
  const cancel = () => {
    setEditing(null);
    setDraft(null);
    setIsNew(false);
  };
  const commit = () => {
    if (!draft) return;
    if (isNew) onChange([...rows, draft]);
    else onChange(rows.map((r, i) => (rowKey(r, i) === editing ? draft : r)));
    cancel();
  };
  const remove = (k: string) => {
    if (!window.confirm('Biztosan törlöd ezt a sort?')) return;
    onChange(rows.filter((r, i) => rowKey(r, i) !== k));
  };

  const cell = (c: Col<T>, r: T) => {
    const v = r[c.key];
    if (c.render) return c.render(r);
    if (v == null || v === '') return <span className="muted">–</span>;
    if (c.type === 'select') return c.options?.find((o) => o[0] === v)?.[1] ?? String(v);
    if (c.type === 'date') return fmtDate(v);
    if (c.type === 'month') return fmtMonth(v);
    if (c.type === 'number') return fmtNum(v, 4);
    return String(v);
  };

  const input = (c: Col<T>) => {
    const v = draft![c.key];
    const set = (val: any) => setDraft((d) => (d ? { ...d, [c.key]: val } : d));
    if (c.editor) return c.editor(v, set, draft!);
    if (c.type === 'select')
      return (
        <select value={v ?? ''} onChange={(e) => set(e.target.value)}>
          {c.options?.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      );
    if (c.type === 'number')
      return (
        <input
          type="number"
          step="any"
          value={v ?? ''}
          placeholder={c.placeholder}
          onChange={(e) => set(e.target.value === '' ? null : Number(e.target.value))}
          style={{ textAlign: 'right' }}
        />
      );
    return (
      <input
        type={c.type === 'date' ? 'date' : c.type === 'month' ? 'month' : 'text'}
        value={v ?? ''}
        placeholder={c.placeholder}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    );
  };

  return (
    <div>
      <div className="row" style={{ marginBottom: 10 }}>
        <span className="spacer" />
        <button className="sm" onClick={add} disabled={!!editing}>
          + {addLabel}
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.key} className={c.num || c.type === 'number' ? 'num' : ''} style={{ width: c.width }}>
                  {c.label}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={cols.length + 1} className="empty">
                  {empty}
                </td>
              </tr>
            )}
            {list.map((r, i) => {
              const k = isNew && i === 0 && draft ? rowKey(draft, -1) : rowKey(r, i - (isNew ? 1 : 0));
              const ed = editing === k && draft;
              return (
                <tr key={k}>
                  {cols.map((c) => (
                    <td key={c.key} className={!ed && (c.num || c.type === 'number') ? 'num' : ''}>
                      {ed ? input(c) : cell(c, r)}
                    </td>
                  ))}
                  <td className="actions">
                    {ed ? (
                      <>
                        <button className="sm primary" onClick={commit}>
                          Mentés
                        </button>{' '}
                        <button className="sm ghost" onClick={cancel}>
                          Mégse
                        </button>
                      </>
                    ) : (
                      <>
                        <button className="sm ghost" onClick={() => start(r, k)} disabled={!!editing} title="Szerkesztés" aria-label="Szerkesztés">
                          ✎
                        </button>
                        <button className="sm ghost danger" onClick={() => remove(k)} disabled={!!editing} title="Törlés" aria-label="Törlés">
                          ✕
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>
    </div>
  );
}
