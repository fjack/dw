// app.jsx — 价格点位计算器

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "dark": false
}/*EDITMODE-END*/;

// ── 工具函数 ───────────────────────────────────────────────────
const fmt = (n) => {
  if (!isFinite(n)) return '—';
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
};
const fmtPct = (n) => (n > 0 ? '+' : '') + n.toFixed(0) + '%';
const todayStr = () => {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}-${day} ${hh}:${mm}`;
};

const HISTORY_KEY = 'price_calc_history_v1';
const loadHistory = () => {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
};
const saveHistory = (h) => {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); } catch {}
};

// ── 涨跌停规则 ───────────────────────────────────────────────────
const LIMIT_RULES = [
  { id: 'main',  label: '主板',     pct: 10, hint: '沪深主板 / 中小板' },
  { id: 'st',    label: 'ST 股',    pct: 5,  hint: 'ST、*ST' },
  { id: 'gem',   label: '创业板',   pct: 20, hint: '300开头' },
  { id: 'star',  label: '科创板',   pct: 20, hint: '688开头' },
  { id: 'bj',    label: '北交所',   pct: 30, hint: '8/4开头' },
];

// ── 主应用 ───────────────────────────────────────────────────
function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [input, setInput] = React.useState('');
  const [price, setPrice] = React.useState(null);
  const [history, setHistory] = React.useState(loadHistory);
  const [activeId, setActiveId] = React.useState(null);
  const [editingNoteId, setEditingNoteId] = React.useState(null);
  const [editingTagId, setEditingTagId] = React.useState(null);
  const inputRef = React.useRef(null);

  React.useEffect(() => {
    document.documentElement.dataset.theme = t.dark ? 'dark' : 'light';
  }, [t.dark]);

  React.useEffect(() => { saveHistory(history); }, [history]);

  React.useEffect(() => { inputRef.current?.focus(); }, []);

  // 计算并写入历史
  const submit = () => {
    const v = parseFloat(input);
    if (!isFinite(v) || v <= 0) return;
    setPrice(v);
    const entry = {
      id: Date.now() + ':' + Math.random().toString(36).slice(2, 7),
      price: v,
      ts: todayStr(),
      tag: '',
      note: '',
      pinned: false,
    };
    // 去重：相邻同价不重复入队
    setHistory((h) => {
      if (h[0] && h[0].price === v && !h[0].pinned) {
        return [{ ...h[0], ts: todayStr() }, ...h.slice(1)];
      }
      return [entry, ...h].slice(0, 200);
    });
    setActiveId(entry.id);
  };

  const onKey = (e) => {
    if (e.key === 'Enter') submit();
  };

  const useEntry = (e) => {
    setInput(String(e.price));
    setPrice(e.price);
    setActiveId(e.id);
    inputRef.current?.focus();
  };

  const togglePin = (id) => {
    setHistory((h) => h.map((e) => e.id === id ? { ...e, pinned: !e.pinned } : e));
  };
  const removeEntry = (id) => {
    setHistory((h) => h.filter((e) => e.id !== id));
    if (activeId === id) setActiveId(null);
  };
  const clearAll = () => {
    if (!confirm('确认清空所有历史记录？置顶项也会被删除。')) return;
    setHistory([]);
    setActiveId(null);
  };
  const clearUnpinned = () => {
    setHistory((h) => h.filter((e) => e.pinned));
  };
  const exportCsv = () => {
    if (!history.length) return;
    const rows = [['时间', '价格', '股票', '备注', '置顶'].join(',')];
    history.forEach((e) => {
      rows.push([e.ts, e.price, e.tag || '', (e.note || '').replace(/[,\n]/g, ' '), e.pinned ? 'Y' : ''].join(','));
    });
    const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `价格记录_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateField = (id, field, val) => {
    setHistory((h) => h.map((e) => e.id === id ? { ...e, [field]: val } : e));
  };

  // 排序：置顶在前，置顶内/非置顶内按原顺序
  const sortedHistory = React.useMemo(() => {
    const pinned = history.filter((e) => e.pinned);
    const rest = history.filter((e) => !e.pinned);
    return [...pinned, ...rest];
  }, [history]);

  return (
    <div className="page">
      <Header
        onClear={clearAll}
        onExport={exportCsv}
        hasHistory={history.length > 0}
        dark={t.dark}
        onToggleDark={() => setTweak('dark', !t.dark)}
      />
      <div className="layout">
        <main className="main">
          <Calculator
            input={input}
            setInput={setInput}
            onSubmit={submit}
            onKey={onKey}
            inputRef={inputRef}
            price={price}
          />
          {price != null && <Results price={price} />}
          {price == null && <EmptyState />}
        </main>
        <aside className="side">
          <HistoryPanel
            history={sortedHistory}
            activeId={activeId}
            onUse={useEntry}
            onPin={togglePin}
            onRemove={removeEntry}
            onClearUnpinned={clearUnpinned}
            onExport={exportCsv}
            updateField={updateField}
            editingNoteId={editingNoteId}
            setEditingNoteId={setEditingNoteId}
            editingTagId={editingTagId}
            setEditingTagId={setEditingTagId}
          />
        </aside>
      </div>


    </div>
  );
}

// ── 顶栏 ───────────────────────────────────────────────────
function Header({ onClear, onExport, hasHistory, dark, onToggleDark }) {
  return (
    <header className="hd">
      <div className="hd-l">
        <div className="hd-mark" aria-hidden="true">
          <span className="hd-mark-up">▲</span>
          <span className="hd-mark-dn">▼</span>
        </div>
        <div>
          <div className="hd-t">点位 <span className="hd-nick">@小新</span></div>
          <div className="hd-s">价格 ±N% 计算器</div>
        </div>
      </div>
      <div className="hd-r">
        <button
          className="hd-theme"
          onClick={onToggleDark}
          aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
          title={dark ? '切换到浅色模式' : '切换到深色模式'}
        >
          <span className={'hd-theme-track' + (dark ? ' is-dark' : '')}>
            <span className="hd-theme-icon hd-theme-sun" aria-hidden="true">☀</span>
            <span className="hd-theme-icon hd-theme-moon" aria-hidden="true">☾</span>
            <span className="hd-theme-thumb" />
          </span>
        </button>
        <button className="hd-btn" disabled={!hasHistory} onClick={onExport}>导出 CSV</button>
        <button className="hd-btn danger" disabled={!hasHistory} onClick={onClear}>清空</button>
      </div>
    </header>
  );
}

// ── 输入区 ───────────────────────────────────────────────────
function Calculator({ input, setInput, onSubmit, onKey, inputRef, price }) {
  return (
    <section className="calc">
      <div className="calc-row">
        <span className="calc-prefix">¥</span>
        <input
          ref={inputRef}
          className="calc-input"
          inputMode="decimal"
          placeholder="输入价格，回车计算"
          value={input}
          onChange={(e) => setInput(e.target.value.replace(/[^\d.]/g, ''))}
          onKeyDown={onKey}
          aria-label="基准价格"
        />
        <button className="calc-go" onClick={onSubmit} aria-label="计算">↵</button>
      </div>
      <div className="calc-hint">
        <span>提示</span>
        <kbd>Enter</kbd>
        <span>计算并保存到历史</span>
      </div>
    </section>
  );
}

// ── 空态 ───────────────────────────────────────────────────
function EmptyState() {
  return (
    <section className="empty">
      <div className="empty-grid">
        {Array.from({ length: 41 }, (_, i) => i - 20).map((n) => (
          <div key={n} className={'empty-cell' + (n === 0 ? ' is-zero' : '')}>
            <span className="empty-cell-pct">{n === 0 ? '0' : (n > 0 ? '+' : '') + n}</span>
          </div>
        ))}
      </div>
      <div className="empty-text">
        输入一个价格，立刻看到 <b>−20% ~ +20%</b> 每一档的对应值。
      </div>
    </section>
  );
}

// ── 结果区 ───────────────────────────────────────────────────
function Results({ price }) {
  return (
    <section className="results">
      <PriceLadder price={price} />
      <div className="results-grid">
        <LimitCard price={price} />
        <StopLossCard price={price} />
      </div>
    </section>
  );
}

// ── 价格阶梯 ───────────────────────────────────────────────────
function PriceLadder({ price }) {
  const upRows = [];
  const downRows = [];
  for (let i = 1; i <= 20; i++) {
    const u = price * (1 + i / 100);
    const d = price * (1 - i / 100);
    const cls = (i === 10) ? 'is-key' : (i % 5 === 0 ? 'is-half' : '');
    upRows.push({ pct: i, val: u, cls });
    downRows.push({ pct: i, val: d, cls });
  }

  return (
    <div className="ladder">
      <div className="ladder-mid">
        <div className="ladder-mid-pill">
          <span className="ladder-mid-lbl">基准</span>
          <span className="ladder-mid-val">¥{fmt(price)}</span>
        </div>
      </div>
      <div className="ladder-grid">
        <div className="ladder-col ladder-dn">
          <div className="ladder-h">
            <span className="ladder-h-l">下跌 ▼</span>
            <span className="ladder-h-r">价格</span>
          </div>
          <div className="ladder-rows">
            {downRows.map((r) => (
              <Row key={'d' + r.pct} dir="dn" pct={r.pct} val={r.val} cls={r.cls} />
            ))}
          </div>
        </div>
        <div className="ladder-col ladder-up">
          <div className="ladder-h">
            <span className="ladder-h-l">上涨 ▲</span>
            <span className="ladder-h-r">价格</span>
          </div>
          <div className="ladder-rows">
            {upRows.map((r) => (
              <Row key={'u' + r.pct} dir="up" pct={r.pct} val={r.val} cls={r.cls} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ dir, pct, val, cls }) {
  return (
    <div className={`row row-${dir} ${cls}`}>
      <span className="row-pct">{dir === 'up' ? '+' : '−'}{pct}%</span>
      <span className="row-val">¥{fmt(val)}</span>
    </div>
  );
}

// ── 涨跌停卡片 ───────────────────────────────────────────────────
function LimitCard({ price }) {
  return (
    <div className="card">
      <div className="card-h">
        <div className="card-t">涨跌停参考</div>
        <div className="card-s">按板块限制百分比</div>
      </div>
      <div className="limit-list">
        {LIMIT_RULES.map((r) => {
          const up = price * (1 + r.pct / 100);
          const dn = price * (1 - r.pct / 100);
          return (
            <div className="limit-row" key={r.id}>
              <div className="limit-meta">
                <div className="limit-name">{r.label}</div>
                <div className="limit-hint">{r.hint} · ±{r.pct}%</div>
              </div>
              <div className="limit-vals">
                <div className="limit-up">
                  <span className="limit-tag">涨停</span>
                  <span className="limit-num">¥{fmt(up)}</span>
                </div>
                <div className="limit-dn">
                  <span className="limit-tag">跌停</span>
                  <span className="limit-num">¥{fmt(dn)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── 止盈止损卡片 ───────────────────────────────────────────────────
function StopLossCard({ price }) {
  const items = [
    { label: '保守 ±3%', pct: 3, tone: 'soft' },
    { label: '常规 ±5%', pct: 5, tone: 'med' },
    { label: '激进 ±8%', pct: 8, tone: 'hard' },
  ];
  return (
    <div className="card">
      <div className="card-h">
        <div className="card-t">止盈 / 止损建议</div>
        <div className="card-s">按风险偏好分档</div>
      </div>
      <div className="sl-list">
        {items.map((it) => {
          const tp = price * (1 + it.pct / 100);
          const sl = price * (1 - it.pct / 100);
          return (
            <div className={'sl-row sl-' + it.tone} key={it.pct}>
              <div className="sl-label">{it.label}</div>
              <div className="sl-vals">
                <div className="sl-tp">
                  <div className="sl-cap">止盈</div>
                  <div className="sl-num">¥{fmt(tp)}</div>
                </div>
                <div className="sl-sep" />
                <div className="sl-sl">
                  <div className="sl-cap">止损</div>
                  <div className="sl-num">¥{fmt(sl)}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── 历史记录面板 ───────────────────────────────────────────────────
function HistoryPanel({ history, activeId, onUse, onPin, onRemove, onClearUnpinned,
  onExport, updateField, editingNoteId, setEditingNoteId, editingTagId, setEditingTagId }) {
  return (
    <div className="hist">
      <div className="hist-h">
        <div className="hist-t">历史记录</div>
        <div className="hist-cnt">{history.length}</div>
      </div>
      {history.length === 0 ? (
        <div className="hist-empty">
          <div className="hist-empty-mk">⌁</div>
          <div className="hist-empty-t">还没有记录</div>
          <div className="hist-empty-s">输入价格回车后会自动保存到这里</div>
        </div>
      ) : (
        <ul className="hist-list">
          {history.map((e) => (
            <HistoryItem
              key={e.id}
              entry={e}
              active={e.id === activeId}
              onUse={() => onUse(e)}
              onPin={() => onPin(e.id)}
              onRemove={() => onRemove(e.id)}
              updateField={updateField}
              editingNote={editingNoteId === e.id}
              setEditingNote={(v) => setEditingNoteId(v ? e.id : null)}
              editingTag={editingTagId === e.id}
              setEditingTag={(v) => setEditingTagId(v ? e.id : null)}
            />
          ))}
        </ul>
      )}
      {history.length > 0 && (
        <div className="hist-foot">
          <button className="hist-foot-b" onClick={onClearUnpinned}>清未置顶</button>
        </div>
      )}
    </div>
  );
}

function HistoryItem({ entry, active, onUse, onPin, onRemove, updateField,
  editingNote, setEditingNote, editingTag, setEditingTag }) {
  const e = entry;
  return (
    <li
      className={'hist-i' + (active ? ' is-active' : '') + (e.pinned ? ' is-pinned' : '')}
      onClick={onUse}
      role="button"
      tabIndex={0}
      onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onUse(); } }}
    >
      <div className="hist-i-top">
        <div className="hist-i-l">
          <button className="hist-pin"
            onClick={(ev) => { ev.stopPropagation(); onPin(); }}
            aria-label={e.pinned ? '取消置顶' : '置顶'}
            title={e.pinned ? '取消置顶' : '置顶'}>
            {e.pinned ? '★' : '☆'}
          </button>
          <div className="hist-i-price">¥{fmt(e.price)}</div>
        </div>
        <div className="hist-i-r">
          <span className="hist-i-ts">{e.ts}</span>
          <button className="hist-del"
            onClick={(ev) => { ev.stopPropagation(); onRemove(); }}
            aria-label="删除" title="删除">✕</button>
        </div>
      </div>
      <div className="hist-i-mid">
        <span className="hist-i-mini up">+10% ¥{fmt(e.price * 1.1)}</span>
        <span className="hist-i-mini dn">−10% ¥{fmt(e.price * 0.9)}</span>
      </div>
      <div className="hist-i-meta">
        {editingTag ? (
          <input
            className="hist-i-input"
            autoFocus
            placeholder="股票名称 / 代码"
            defaultValue={e.tag}
            onClick={(ev) => ev.stopPropagation()}
            onBlur={(ev) => { updateField(e.id, 'tag', ev.target.value.trim()); setEditingTag(false); }}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') { updateField(e.id, 'tag', ev.target.value.trim()); setEditingTag(false); }
              else if (ev.key === 'Escape') setEditingTag(false);
            }}
          />
        ) : (
          <button className={'hist-tag' + (e.tag ? ' has-val' : '')}
            onClick={(ev) => { ev.stopPropagation(); setEditingTag(true); }}>
            {e.tag || '+ 标签'}
          </button>
        )}
        {editingNote ? (
          <input
            className="hist-i-input"
            autoFocus
            placeholder="备注"
            defaultValue={e.note}
            onClick={(ev) => ev.stopPropagation()}
            onBlur={(ev) => { updateField(e.id, 'note', ev.target.value.trim()); setEditingNote(false); }}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') { updateField(e.id, 'note', ev.target.value.trim()); setEditingNote(false); }
              else if (ev.key === 'Escape') setEditingNote(false);
            }}
          />
        ) : (
          <button className={'hist-note' + (e.note ? ' has-val' : '')}
            onClick={(ev) => { ev.stopPropagation(); setEditingNote(true); }}>
            {e.note || '+ 备注'}
          </button>
        )}
      </div>
    </li>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
