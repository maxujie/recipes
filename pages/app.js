import { parseRecipe } from './recipe.js';
import { openFlowchart } from './flowchart-viewer.js';

const catalog = document.querySelector('#catalog');
const detail = document.querySelector('#detail');
const search = document.querySelector('#search');
const filters = document.querySelector('#filters');
const grid = document.querySelector('#recipes');
const status = document.querySelector('#catalog-status');
const toolbar = document.querySelector('#toolbar');
const resultsCount = document.querySelector('#results-count');
const recipesFolder = new URL('../recipes/', import.meta.url);
const isRecipe = name => /^[^/\\]+\.md$/.test(name);
let recipes = [];
let activeTag = '';
let loaded = false;
let lastOpened = '';
let failedCount = 0;
let mermaidModule;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function icon(symbol, className) {
  const node = element('span', className, symbol);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function appendInline(node, text) {
  const pattern = /\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*/g;
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    node.append(text.slice(offset, match.index));
    const [, strong, code, emphasis] = match;
    node.append(element(strong ? 'strong' : code ? 'code' : 'em', '', strong || code || emphasis));
    offset = match.index + match[0].length;
  }
  node.append(text.slice(offset));
}

function renderTable({ headers, rows }) {
  const table = element('table', 'ingredient-table');
  const head = table.createTHead().insertRow();
  const iconIndex = headers.indexOf('图标');
  const nameIndex = headers.indexOf('食材');
  for (const [index, label] of headers.entries()) {
    if (index === iconIndex) continue;
    const heading = element('th', '', label);
    heading.scope = 'col';
    head.append(heading);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const [index] of headers.entries()) {
      if (index === iconIndex) continue;
      const cell = tr.insertCell();
      if (index === nameIndex && row[iconIndex]) {
        const label = element('span', 'ingredient-name');
        label.append(icon(row[iconIndex], 'ingredient-icon'));
        const name = element('span');
        appendInline(name, row[index] || '');
        label.append(name);
        cell.append(label);
      } else {
        appendInline(cell, row[index] || '');
      }
    }
  }
  return table;
}

function renderBlock(block) {
  if (block.type === 'table') return renderTable(block);
  const node = element(block.type, block.type === 'ol' ? 'steps' : '');
  if (block.items) {
    for (const text of block.items) {
      const item = element('li');
      const content = element('span');
      appendInline(content, text);
      item.append(content);
      node.append(item);
    }
  } else {
    appendInline(node, block.text);
  }
  return node;
}

function metadata(recipe) {
  const line = element('ul', 'metadata');
  for (const [label, value, symbol] of [['时间', recipe.time, '⏱️'], ['份量', recipe.servings, '👤']]) {
    if (!value) continue;
    const item = element('li');
    item.append(icon(symbol, 'metadata-icon'), element('span', 'sr-only', label + ' '), value);
    line.append(item);
  }
  return line;
}

function tagList(tags) {
  const list = element('ul', 'tags');
  for (const tag of tags) list.append(element('li', 'tag', tag));
  return list;
}

function recipeHash(file) {
  return '#' + encodeURIComponent(file.slice(0, -3));
}

function card(recipe) {
  const item = element('li');
  const link = element('a', 'card tone-' + recipe.tone);
  link.href = recipeHash(recipe.file);
  link.dataset.recipe = recipe.file;
  link.addEventListener('click', () => { lastOpened = recipe.file; });
  const cover = element('div', 'card-cover');
  cover.append(icon(recipe.icon, 'recipe-icon'));
  const body = element('div', 'card-body');
  const heading = element('div', 'card-heading');
  heading.append(element('h2', '', recipe.title), icon('↗', 'card-arrow'));
  body.append(heading, metadata(recipe), tagList(recipe.tags));
  if (recipe.nutrition.length) body.append(nutritionGroup(recipe.nutrition[0]));
  link.append(cover, body);
  item.append(link);
  return item;
}

function renderFilters() {
  const frequencies = new Map();
  for (const recipe of recipes) {
    for (const tag of new Set(recipe.tags)) frequencies.set(tag, (frequencies.get(tag) || 0) + 1);
  }
  const tags = [...frequencies].filter(([, count]) => count > 1)
    .sort((first, second) => second[1] - first[1] || first[0].localeCompare(second[0], 'zh-CN'))
    .slice(0, 6).map(([tag]) => tag);
  filters.replaceChildren();
  for (const tag of ['', ...tags]) {
    const button = element('button', 'filter', tag || '全部');
    button.type = 'button';
    button.dataset.tag = tag;
    button.setAttribute('aria-pressed', String(tag === activeTag));
    button.addEventListener('click', () => {
      activeTag = tag;
      for (const choice of filters.children) {
        choice.setAttribute('aria-pressed', String(choice.dataset.tag === activeTag));
      }
      renderCatalog();
    });
    filters.append(button);
  }
}

function renderCatalog() {
  const terms = search.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = recipes.filter(recipe => (!activeTag || recipe.tags.includes(activeTag))
    && terms.every(term => recipe.searchText.includes(term)));
  grid.replaceChildren(...matches.map(card));
  const summary = [];
  if (activeTag || terms.length) summary.push(matches.length + ' 道食谱');
  if (failedCount) summary.push(failedCount + ' 道读取失败');
  resultsCount.textContent = summary.join(' · ');
  status.hidden = matches.length > 0;
  status.textContent = '没有符合条件的食谱。';
}

async function drawFlowchart(canvas, source) {
  try {
    mermaidModule ??= import('https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.esm.min.mjs')
      .then(({ default: mermaid }) => {
        mermaid.initialize({
          startOnLoad: false,
          theme: 'base',
          fontFamily: getComputedStyle(document.documentElement).fontFamily,
          themeVariables: { lineColor: '#747d69', edgeLabelBackground: '#f8f7f3' },
          securityLevel: 'strict',
          suppressErrorRendering: true,
          flowchart: { useMaxWidth: false },
        });
        return mermaid;
      });
    const mermaid = await mermaidModule;
    if (!canvas.isConnected || !canvas.closest('details').open) return;
    await mermaid.run({ nodes: [canvas] });
    if (canvas.querySelector('svg')) canvas.closest('details').querySelector('.flowchart-open').hidden = false;
  } catch {
    canvas.textContent = source;
  }
}

function flowchartSection(title, source) {
  const panel = element('details', 'recipe-section recipe-flowchart');
  panel.open = true;
  const summary = element('summary', '', title);
  const viewport = element('div', 'flowchart-viewport');
  viewport.tabIndex = 0;
  viewport.setAttribute('role', 'region');
  viewport.setAttribute('aria-label', title);
  const canvas = element('pre', 'flowchart-canvas', source);
  const expand = element('button', 'flowchart-open', '全屏查看');
  expand.type = 'button';
  expand.hidden = true;
  expand.addEventListener('click', () => {
    const svg = canvas.querySelector('svg');
    if (svg) openFlowchart(svg, expand);
  });
  viewport.append(canvas);
  panel.append(summary, expand, viewport);
  panel.addEventListener('toggle', () => {
    if (panel.open && !canvas.hasAttribute('data-processed')) void drawFlowchart(canvas, source);
  });
  return panel;
}

function sectionContent(section) {
  const [block] = section.blocks;
  if (block?.type === 'mermaid') return flowchartSection(section.title, block.text);

  const node = element('section', 'recipe-section');
  if (section.title) node.append(element('h2', '', section.title));
  node.append(...section.blocks.map(renderBlock));
  return node;
}

function nutritionGroup({ basis, name, metrics }) {
  const block = element('div', 'nutrition-group');
  const label = name && name !== '整份' ? basis + ' · ' + name : basis;
  block.append(element('p', 'nutrition-basis', label));

  const list = element('dl', 'nutrition-metrics');
  for (const { name, amount, unit } of metrics) {
    const pair = element('div');
    const value = element('dd');
    value.append(element('strong', '', amount || '—'));
    if (amount) value.append(' ', element('span', '', unit));
    pair.append(element('dt', '', name), value);
    list.append(pair);
  }
  block.append(list);
  return block;
}

function renderNutrition(groups) {
  const section = element('section', 'recipe-section nutrition');
  section.append(element('h2', '', '营养成分'), ...groups.map(nutritionGroup));
  return section;
}

function renderDetail(recipe) {
  const back = element('a', 'back-link', '← 全部食谱');
  back.href = '#';
  const header = element('header', 'detail-header tone-' + recipe.tone);
  const title = element('h1', '', recipe.title);
  title.tabIndex = -1;
  const intro = element('div');
  intro.append(title, metadata(recipe), tagList(recipe.tags));
  header.append(intro, icon(recipe.icon, 'recipe-icon'));

  const layout = element('div', 'detail-layout');
  const ingredients = element('div', 'detail-ingredients');
  const instructions = element('div', 'detail-instructions');
  const afterSteps = [];
  for (const section of recipe.sections) {
    if (!section.blocks.length) continue;
    const content = sectionContent(section);
    if (section.title === '食材') ingredients.append(content);
    else if (section.title === '流程图' || afterSteps.length) afterSteps.push(content);
    else instructions.append(content);
  }
  if (recipe.nutrition.length) ingredients.append(renderNutrition(recipe.nutrition));
  layout.append(ingredients, instructions);

  const footer = element('footer', 'detail-footer');
  if (recipe.updated) footer.append(element('span', '', '更新于 ' + recipe.updated));
  const source = element('a', 'source-link', 'Markdown 原文 ↗');
  source.href = new URL(encodeURIComponent(recipe.file), recipesFolder).href;
  source.target = '_blank';
  source.rel = 'noopener';
  footer.append(source);

  detail.replaceChildren(back, header, layout, ...afterSteps, footer);
  for (const canvas of detail.querySelectorAll('.flowchart-canvas')) {
    void drawFlowchart(canvas, canvas.textContent);
  }
  document.title = recipe.title + ' · 周末食谱';
  return title;
}

function currentRecipe() {
  try {
    return decodeURIComponent(location.hash.slice(1)) + '.md';
  } catch {
    return '';
  }
}

function route(focus = false) {
  if (!loaded) return;
  document.querySelector('.flowchart-dialog[open]')?.close();
  const recipe = recipes.find(entry => entry.file === currentRecipe());
  catalog.hidden = Boolean(recipe);
  detail.hidden = !recipe;
  if (recipe) {
    const title = renderDetail(recipe);
    if (focus) {
      title.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    return;
  }

  document.title = '周末食谱';
  if (focus) {
    const previous = [...grid.querySelectorAll('a')].find(link => link.dataset.recipe === lastOpened);
    (previous || document.querySelector('#catalog-title')).focus();
  }
}

async function initialize() {
  try {
    const entries = document.querySelector('#recipe-files').content.querySelectorAll('[data-file]');
    const files = Array.from(entries, entry => entry.dataset.file).filter(isRecipe);
    const results = await Promise.allSettled(files.map(async file => {
      const response = await fetch(new URL(encodeURIComponent(file), recipesFolder));
      if (!response.ok) throw new Error(file + ' 读取失败');
      return parseRecipe(await response.text(), file);
    }));
    recipes = results.filter(result => result.status === 'fulfilled').map(result => result.value);
    failedCount = files.length - recipes.length;
    if (files.length && !recipes.length) throw new Error('没有成功读取任何食谱');

    recipes.sort((first, second) => second.updated.localeCompare(first.updated)
      || second.created.localeCompare(first.created) || first.title.localeCompare(second.title, 'zh-CN'));
    for (const [index, recipe] of recipes.entries()) {
      recipe.tone = index % 6;
      recipe.searchText = [recipe.title, ...recipe.tags, ...recipe.ingredients].join(' ').toLocaleLowerCase();
    }

    if (recipes.length) {
      const heroCount = document.querySelector('#hero-count');
      heroCount.textContent = recipes.length + ' 道食谱';
      heroCount.hidden = false;
      toolbar.hidden = false;
      renderFilters();
      renderCatalog();
    } else {
      status.textContent = '食谱目录还是空的。';
    }
    loaded = true;
    route();
  } catch {
    status.textContent = '暂时无法读取食谱。';
    const retry = element('button', 'retry', '重试');
    retry.type = 'button';
    retry.addEventListener('click', () => {
      status.textContent = '正在读取食谱…';
      initialize();
    });
    status.append(' ', retry);
  }
}

search.addEventListener('input', () => {
  if (loaded && recipes.length) renderCatalog();
});
window.addEventListener('hashchange', () => route(true));
initialize();
