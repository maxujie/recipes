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

const nutritionHeading = /^-\s+营养成分[（(]([^）)]+)[）)][：:]\s*$/;
const nutritionGroup = /^ {2}-\s+([^：:]+)[：:]\s*$/;
const nutritionField = /^ {4}-\s+([^：:]+)[：:]\s*((?:约\s*)?\d+(?:\.\d+)?)\s+(kcal|g)\s*$/;
const nutritionMetrics = [['热量', 'kcal'], ['蛋白质', 'g'], ['碳水化合物', 'g'], ['脂肪', 'g']];

function splitSections(lines) {
  const sections = [{ title: '', lines: [] }];
  let inFence = false;
  for (const line of lines) {
    if (inFence) {
      if (line.trim() === '```') inFence = false;
    } else {
      const heading = line.match(/^##\s+(.+)$/);
      if (heading) {
        sections.push({ title: heading[1].trim(), lines: [] });
        continue;
      }
      if (/^```(?!`)/.test(line.trim())) inFence = true;
    }
    sections.at(-1).lines.push(line);
  }
  return sections;
}

export function parseRecipe(markdown, file) {
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
  const titleIndex = lines.findIndex(line => /^#\s+\S/.test(line));
  if (titleIndex < 0) throw new Error('缺少菜名');

  const title = lines[titleIndex].replace(/^#\s+/, '').trim();
  const [preamble, ...sections] = splitSections(lines.slice(titleIndex + 1));
  const fields = new Map();
  const nutrition = [];
  let nutritionBasis;
  let currentNutrition;
  const introduction = [];
  for (const line of preamble.lines) {
    const basis = line.match(nutritionHeading);
    if (basis) {
      nutritionBasis = basis[1].trim();
      currentNutrition = undefined;
      continue;
    }

    if (nutritionBasis) {
      const group = line.match(nutritionGroup);
      if (group) {
        currentNutrition = { basis: nutritionBasis, name: group[1].trim(), values: new Map() };
        nutrition.push(currentNutrition);
        continue;
      }

      const field = line.match(nutritionField);
      if (field && currentNutrition) {
        const [, name, amount, unit] = field;
        currentNutrition.values.set(name.trim(), { amount, unit });
        continue;
      }
    }

    const metadata = !introduction.some(value => value.trim()) && line.match(metadataLine);
    if (metadata) {
      nutritionBasis = undefined;
      fields.set(metadata[1], metadata[2]);
    } else {
      introduction.push(line);
    }
  }

  const content = [{ title: '', blocks: parseBlocks(introduction) }];
  for (const { title, lines } of sections) {
    const diagram = title === '流程图' && lines.join('\n').trim().match(/^```mermaid[ \t]*\n([\s\S]+)\n```$/);
    content.push({ title, blocks: diagram ? [{ type: 'mermaid', text: diagram[1] }] : parseBlocks(lines) });
  }
  const ingredients = content.find(section => section.title === '食材');
  const table = ingredients?.blocks.find(block => block.type === 'table');
  if (!table || !table.headers.includes('食材') || !table.headers.includes('用量')) {
    throw new Error('缺少食材表');
  }

  const artwork = fields.get('成品插画')?.match(/^\[([^\]]+)\]\((\.\.\/images\/[a-z0-9-]+\.svg)\)$/);

  return {
    file,
    title,
    icon: fields.get('展示图标') || '🍽️',
    artwork: artwork ? { alt: artwork[1], path: artwork[2] } : undefined,
    servings: fields.get('份量'),
    time: fields.get('时间'),
    tags: (fields.get('标签') || '').split(/[,，]/).map(tag => tag.trim()).filter(Boolean),
    created: fields.get('创建日期') || '',
    updated: fields.get('最后修改时间') || '',
    ingredients: table.rows.map(row => row[table.headers.indexOf('食材')]).filter(Boolean),
    nutrition: nutrition.map(({ basis, name, values }) => ({
      basis,
      name,
      metrics: nutritionMetrics.map(([name, unit]) => {
        const value = values.get(name);
        return { name, unit, amount: value?.unit === unit ? value.amount : '' };
      }),
    })),
    sections: content,
  };
}
