const metadataLine = /^-\s+([^：:]+)[：:]\s*(.*)$/;
const stepLine = /^\d+\.\s+(.+)$/;
const bulletLine = /^[-*+]\s+(.+)$/;

function splitRow(line) {
  return line.trim().replace(/^\||(?<!\\)\|$/g, '')
    .split(/(?<!\\)\|/).map(cell => cell.trim().replaceAll('\\|', '|'));
}

function isTable(line, nextLine) {
  return line?.includes('|') && nextLine?.includes('|')
    && splitRow(nextLine).every(cell => /^:?-{3,}:?$/.test(cell));
}

function parseBlocks(lines) {
  const blocks = [];
  for (let index = 0; index < lines.length;) {
    if (!lines[index].trim()) {
      index++;
      continue;
    }

    if (isTable(lines[index], lines[index + 1])) {
      const headers = splitRow(lines[index]);
      const rows = [];
      index += 2;
      while (lines[index]?.trim().startsWith('|')) rows.push(splitRow(lines[index++]));
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    const list = stepLine.test(lines[index]) ? stepLine : bulletLine;
    if (list.test(lines[index])) {
      const items = [];
      while (index < lines.length) {
        const item = lines[index].match(list);
        if (!item) break;
        const parts = [item[1]];
        index++;
        while (/^ {2,}\S/.test(lines[index] ?? '')) parts.push(lines[index++].trim());
        items.push(parts.join(' '));
        if (!lines[index]?.trim() && list.test(lines[index + 1] ?? '')) index++;
      }
      blocks.push({ type: list === stepLine ? 'ol' : 'ul', items });
      continue;
    }

    const heading = lines[index].match(/^#{3,6}\s+(.+)$/);
    if (heading) {
      blocks.push({ type: 'h3', text: heading[1] });
      index++;
      continue;
    }

    const paragraph = [lines[index++].trim()];
    while (lines[index]?.trim() && !stepLine.test(lines[index]) && !bulletLine.test(lines[index])
      && !/^#{3,6}\s/.test(lines[index]) && !isTable(lines[index], lines[index + 1])) {
      paragraph.push(lines[index++].trim());
    }
    blocks.push({ type: 'p', text: paragraph.join(' ') });
  }
  return blocks;
}

const nutritionMetrics = [
  ['热量', /^(?:热量\s*)?((?:约\s*)?\d+(?:\.\d+)?)\s*kcal$/],
  ['蛋白质', /^蛋白质\s*((?:约\s*)?\d+(?:\.\d+)?)\s*g$/],
  ['碳水化合物', /^碳水化合物\s*((?:约\s*)?\d+(?:\.\d+)?)\s*g$/],
  ['脂肪', /^脂肪\s*((?:约\s*)?\d+(?:\.\d+)?)\s*g$/],
];

function nutritionGroups(entries) {
  return entries.flatMap(({ label, value, items }) => {
    const [, scope = '每人份'] = label.match(/^[^（(]+[（(](.+)[）)]$/) || [];
    const [basis, variant] = scope.split(/[，,]/).map(part => part.trim());
    const rows = value ? [[variant, value]] : items.map(item => {
      const [, name, description] = item.match(/^([^：:]+)[：:]\s*(.+)$/) || [];
      return [name, description || item];
    });
    return rows.map(([name, description]) => {
      const fields = description.split(/[，,]/).map(field => field.trim());
      const metrics = nutritionMetrics.map(([name, pattern]) => {
        const amount = fields.map(field => field.match(pattern)).find(Boolean)?.[1];
        return { name, amount, unit: name === '热量' ? 'kcal' : 'g' };
      });
      return { basis, name, metrics, description };
    });
  });
}

export function parseRecipe(markdown, file) {
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
  const titleIndex = lines.findIndex(line => /^#\s+\S/.test(line));
  if (titleIndex < 0) throw new Error('缺少菜名');

  const title = lines[titleIndex].replace(/^#\s+/, '').trim();
  const fields = new Map();
  const nutrition = [];
  const sections = [{ title: '', lines: [] }];
  for (const line of lines.slice(titleIndex + 1)) {
    const heading = line.match(/^##\s+(.+)$/);
    if (heading) {
      sections.push({ title: heading[1].trim(), lines: [] });
      continue;
    }

    const metadata = sections.length === 1 && !sections[0].lines.some(value => value.trim())
      && line.match(metadataLine);
    if (metadata) {
      const [, label, value] = metadata;
      if (label.startsWith('营养成分')) nutrition.push({ label, value, items: [] });
      else fields.set(label, value);
      continue;
    }

    const nutritionItem = sections.length === 1 && line.match(/^\s{2,}-\s+(.+)$/);
    if (nutritionItem && nutrition.length && !nutrition.at(-1).value) {
      nutrition.at(-1).items.push(nutritionItem[1]);
      continue;
    }
    sections.at(-1).lines.push(line);
  }

  const content = sections.map(section => ({ title: section.title, blocks: parseBlocks(section.lines) }));
  const ingredients = content.find(section => section.title === '食材');
  const table = ingredients?.blocks.find(block => block.type === 'table');
  if (!table || !table.headers.includes('食材') || !table.headers.includes('用量')) {
    throw new Error('缺少食材表');
  }

  return {
    file,
    title,
    icon: fields.get('展示图标') || '🍽️',
    servings: fields.get('份量'),
    time: fields.get('时间'),
    tags: (fields.get('标签') || '').split(/[,，]/).map(tag => tag.trim()).filter(Boolean),
    created: fields.get('创建日期') || '',
    updated: fields.get('最后修改时间') || '',
    ingredients: table.rows.map(row => row[table.headers.indexOf('食材')]).filter(Boolean),
    nutrition: nutritionGroups(nutrition),
    sections: content,
  };
}
