import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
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
const summary = load('../../app/dashboard/sales-performance/summary.ts');

for (const language of ['id', 'en']) {
  test(`every outstanding table header follows ${language}, with or without sorting`, () => {
    const t = text => messages.translateUi(text, language) ?? text;
    const { OutstandingPaymentsTable } = load('../../app/dashboard/outstanding-payments.tsx', {
      '@/lib/supabaseClient': { supabase: {} },
      '@/lib/mid-data-source': { useNeonMidReads: false },
      './fetch-mid-report': {},
      '@/components/language': {
        useLanguage: () => language,
        useUiText: () => t,
        Text: ({ children }) => typeof children === 'string' ? t(children) : children,
        DateText: () => null,
      },
    });
    const expected = language === 'id'
      ? ['Kategori', 'Pelanggan', 'Nomor Pekerjaan', 'Nominal', 'Jatuh Tempo', 'Status/Sumber']
      : ['Issue', 'Customer', 'Job Number', 'Amount', 'Due Date', 'Status/Source'];
    for (const onSort of [undefined, () => {}]) {
      const markup = renderToStaticMarkup(createElement(OutstandingPaymentsTable, {
        rows: [{ outstanding_row_id: '1', customer: 'PT CUSTOMER ASLI', job_number: 'JOB/001', outstanding_amount: 1234.5, due_date: null, status: 'OVERDUE', source: 'CCR' }],
        tableLoading: false, tableError: '', onSort,
      }));
      for (const header of expected) assert.ok(markup.includes(header), `${header} is missing`);
      assert.ok(markup.includes('PT CUSTOMER ASLI'));
      assert.ok(markup.includes('JOB/001'));
      assert.ok(markup.includes(language === 'id' ? '1.234,5' : '1,234.5'));
    }
  });
}

test('sales formula, pagination and aging labels translate both ways without a translation service', () => {
  for (const [id, en] of [
    ['Total laba ÷ total pendapatan × 100%', 'Total profit ÷ total revenue × 100%'],
    ['Halaman', 'Page'], ['per halaman', 'per page'], ['Belum jatuh tempo', 'Not yet due'],
    ['Nominal', 'Amount'], ['Jatuh Tempo', 'Due Date'],
  ]) {
    assert.equal(messages.translateUi(en, 'id'), id);
    assert.equal(messages.translateUi(id, 'en'), en);
  }
});

test('sales compact amounts and date search support both display languages', () => {
  assert.equal(summary.compactRupiah(1250000, 'id'), 'Rp 1,3 jt');
  assert.equal(summary.compactRupiah(1250000, 'en'), 'Rp 1.3 m');
  const row = { job_number: 'JOB/001', due_date: '2026-08-02' };
  assert.equal(summary.matchesOutstandingSearch(row, '02 Agu 2026'), true);
  assert.equal(summary.matchesOutstandingSearch(row, '02 Aug 2026'), true);
});
