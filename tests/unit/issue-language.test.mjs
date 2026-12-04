import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  runInNewContext(code, { exports, Intl, Date, require: name => dependencies[name] ?? require(name) });
  return exports;
}
const messages = load('../../lib/i18n/messages.ts');
const board = load('../../app/dashboard/issue-board/board-model.ts');
const issue = { source: 'HRMS', reference_code: 'TKT/001', issue: 'Judul dari sumber', description: 'Deskripsi sumber', note: 'Catatan sumber', date: '2026-11-15', due_date: '2026-11-20', status: 'TODO', priority: 'HIGH', pic_id: 'EMP-1', pic_name: 'Nama PIC Asli' };

for (const language of ['id', 'en']) {
  test(`aging chart exposes interactive tooltip and translated bucket labels in ${language}`, () => {
    const t = text => messages.translateUi(text, language) ?? text;
    const charts = load('../../app/dashboard/issue-board/board-charts.tsx', {
      '@/components/language': { useUiText: () => t },
    });
    const segments = [
      { label: '0–7 Days', count: 3, color: '#60a5fa' },
      { label: 'More than 30 Days', count: 2, color: '#f87171' },
    ];
    const before = JSON.stringify(segments);
    const responsive = charts.AgingChart({ segments }).props.children;
    const chart = responsive.props.children;
    const { ResponsiveContainer, BarChart, Bar, Cell, Tooltip } = require('recharts');
    assert.equal(responsive.type, ResponsiveContainer);
    assert.equal(chart.type, BarChart);
    assert.equal(chart.props.accessibilityLayer, true);
    const children = React.Children.toArray(chart.props.children);
    const tooltip = children.find(child => child.type === Tooltip);
    assert.deepEqual(Array.from(tooltip.props.formatter(3)), ['3', t('Total Issues')]);
    assert.deepEqual(Array.from(chart.props.data, row => row.name), language === 'id' ? ['0–7 hari', '> 30 hari'] : ['0–7 days', '> 30 days']);
    const bar = children.find(child => child.type === Bar);
    assert.ok(bar.props.activeBar, 'hovering a bucket must highlight its bar');
    assert.deepEqual(React.Children.toArray(bar.props.children).filter(child => child.type === Cell).map(child => child.props.fill), segments.map(segment => segment.color));
    assert.equal(JSON.stringify(segments), before, 'chart rendering must not change source data');
  });
}

for (const language of ['id', 'en']) {
  test(`issue filters, headers, detail labels and chart tooltips follow ${language}`, () => {
    const t = text => messages.translateUi(text, language) ?? text;
    const ui = {
      useLanguage: () => language,
      useTranslatedText: () => text => text,
      useUiText: () => t,
      Text: ({ children }) => typeof children === 'string' ? t(children) : children,
      DateText: ({ value }) => value ?? '-',
      LanguageInput: 'input',
    };
    const charts = load('../../app/dashboard/issue-board/board-charts.tsx', { '@/components/language': ui });
    let state = 0;
    const { default: Page } = load('../../app/dashboard/issue-board/page.tsx', {
      react: { ...React, useEffect() {}, useState(initial) {
        const index = state++;
        const values = { 0: [issue,
          { ...issue, reference_code: 'MISSING-DATE', date: null, due_date: '2026-11-14', priority: 'Urgent' },
          { ...issue, reference_code: 'FUTURE-DATE', date: '2026-11-16', due_date: '2026-11-14' },
        ], 1: false, 9: true, 10: '2026-11-15', 11: issue };
        return [Object.hasOwn(values, index) ? values[index] : typeof initial === 'function' ? initial() : initial, () => {}];
      } },
      '@/components/language': ui,
      '@/components/filter-select': { default: ({ options }) => React.createElement('div', null, options.map(option => React.createElement('span', { key: option.value }, option.label))) },
      '@/components/page-content-skeleton': { default: () => null },
      '@/components/date-filter': { default: () => null },
      '@/components/page-size-select': { default: () => null },
      '@/components/history-pagination': { default: () => null },
      '../dashboard-shell': { default: ({ children }) => children },
      '../neon-preview-context': { NeonMidPreview: React.createContext(false) },
      '../fetch-mid-report': { fetchMidReport: () => {} },
      './scrollbar.module.css': { default: {} },
      './issue-data': { fetchUniversalIssues: () => {} },
      './board-model': board,
      './board-charts': charts,
    });
    const markup = renderToStaticMarkup(React.createElement(Page));
    const expected = language === 'id'
      ? ['Semua', 'Semua Status', 'Kode Referensi', 'Tanggal &amp; Waktu Diterima', 'Penanggung Jawab', 'Jatuh Tempo', 'Detail Issue', 'belum selesai']
      : ['All', 'All Status', 'Reference Code', 'Date &amp; Time Received', 'PIC', 'Due Date', 'Issue Details', 'not done'];
    for (const label of expected) assert.ok(markup.toLowerCase().includes(label.toLowerCase()), `${label} is missing`);
    const notes = language === 'id'
      ? ['terlambat tanpa tanggal diterima valid;', 'terlambat dengan tanggal diterima di masa depan.', 'issue memakai prioritas lain di luar kategori di atas.', 'Segera jatuh tempo: hari ini sampai 2 hari lagi.']
      : ['overdue issues without valid received dates;', 'overdue issues with future received dates.', 'issues have priorities outside the categories above.', 'Due Soon: today through the next 2 days.'];
    for (const note of notes) assert.ok(markup.includes(note), `${note} is missing`);
    if (language === 'en') {
      assert.doesNotMatch(markup, /tanpa tanggal|bertanggal diterima|hari ini|memakai priority/);
    }
    assert.ok(markup.includes('Nama PIC Asli'));
    assert.ok(markup.includes('TKT/001'));
    assert.ok(markup.includes('HRMS'));
    const dueChart = renderToStaticMarkup(React.createElement(charts.DueDateChart, { onTrack: 6, dueSoon: 1, overdue: 3 }));
    assert.ok(dueChart.includes(language === 'id' ? 'Sesuai Jadwal: 6 dari 10' : 'On Track: 6 of 10'));
  });
}

test('TODO source values use the existing To Do status and filter without changing records', () => {
  const before = JSON.stringify(issue);
  const filtered = board.filterBoard([issue], { source: '', status: 'TO DO', priority: '', start: '', end: '' });
  assert.equal(filtered.length, 1);
  assert.equal(board.statusStyle(issue.status).label, 'To Do');
  assert.equal(JSON.stringify(issue), before);
});

test('status cards keep totals stable and synchronize highlight, dropdown, table and pagination', () => {
  const rows = [
    { ...issue, reference_code: 'OPEN-1', status: 'Open' },
    { ...issue, reference_code: 'OPEN-2', status: 'Open' },
    { ...issue, reference_code: 'DONE-1', status: 'Done' },
    { ...issue, reference_code: 'CRM-1', source: 'CRM', status: 'Pending' },
  ];
  const state = [rows, false, '', 0, { source: '', status: '', priority: '', start: '', end: '' }, '', { column: 'date', ascending: false }, 4, 10, true, '2026-11-15', null];
  let index = 0;
  const { default: Page } = load('../../app/dashboard/issue-board/page.tsx', {
    react: { ...React, useContext: () => false, useEffect() {}, useRef: () => ({ current: null }), useMemo: fn => fn(), useState(initial) {
      const key = index++;
      return [key in state ? state[key] : initial, value => { state[key] = typeof value === 'function' ? value(state[key]) : value; }];
    } },
    '@/components/language': { useLanguage: () => 'en', useTranslatedText: () => text => text, useUiText: () => text => text, Text: ({ children }) => children, DateText: () => null, LanguageInput: 'input' },
    '@/components/filter-select': { default: () => null },
    '@/components/page-content-skeleton': { default: () => null },
    '@/components/date-filter': { default: () => null },
    '@/components/history-pagination': { default: () => null },
    '../dashboard-shell': { default: ({ children }) => children },
    '../neon-preview-context': { NeonMidPreview: React.createContext(false) },
    '../fetch-mid-report': { fetchMidReport: () => {} },
    './scrollbar.module.css': { default: {} }, './issue-data': {}, './board-model': board,
    './board-charts': Object.fromEntries(['AgingChart', 'DepartmentChart', 'DueDateChart', 'PriorityCharts'].map(key => [key, () => null])),
  });
  function find(node, predicate) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    for (const child of React.Children.toArray(node.props.children)) { const result = find(child, predicate); if (result) return result; }
    return null;
  }
  const render = () => { index = 0; return Page(); };
  const card = (tree, key) => find(tree, node => node.props['data-testid'] === `issue-status-${key}`);
  const number = node => find(node, child => child.type === 'strong').props.children;
  let tree = render();
  assert.equal(number(card(tree, 'total')), '4');
  assert.equal(card(tree, 'total').props['aria-pressed'], true);
  card(tree, 'open').props.onClick();
  assert.equal(state[4].status, 'OPEN');
  assert.equal(state[7], 1);
  tree = render();
  assert.equal(number(card(tree, 'total')), '4');
  assert.equal(number(card(tree, 'open')), '2');
  assert.equal(number(card(tree, 'done')), '1');
  assert.equal(card(tree, 'total').props['aria-pressed'], false);
  assert.equal(card(tree, 'open').props['aria-pressed'], true);
  assert.equal(card(tree, 'open').props.style.backgroundColor, '#2563eb');
  assert.ok(find(tree, node => node.type === 'tr' && node.props.onClick));
  const statusDropdown = find(tree, node => node.props.label === 'Filter status issue');
  assert.equal(statusDropdown.props.value, 'OPEN');
  statusDropdown.props.onChange('DONE');
  tree = render();
  assert.equal(card(tree, 'done').props['aria-pressed'], true);
  assert.equal(card(tree, 'open').props['aria-pressed'], false);
  assert.equal(number(card(tree, 'total')), '4');
  // A source filter still constrains every count, while the chosen status only constrains results.
  find(tree, node => node.type === 'button' && node.props.children === 'HRMS').props.onClick();
  tree = render();
  assert.equal(number(card(tree, 'total')), '3');
  assert.equal(number(card(tree, 'pending')), '0');
  card(tree, 'pending').props.onClick();
  tree = render();
  assert.equal(number(card(tree, 'total')), '3');
  assert.equal(card(tree, 'pending').props['aria-pressed'], true);
  assert.equal(find(tree, node => node.type === 'tr' && node.props.onClick), null);
  card(tree, 'total').props.onClick();
  tree = render();
  assert.equal(state[4].status, '');
  assert.equal(state[4].source, 'HRMS');
  assert.equal(card(tree, 'total').props['aria-pressed'], true);
  assert.equal(number(card(tree, 'total')), '3');
});
