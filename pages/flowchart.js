import { openFlowchart } from './flowchart-viewer.js';

const template = document.querySelector('#flowchart-template');
let mermaidModule;
let diagramId = 0;

function loadMermaid() {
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
  return mermaidModule;
}

export function flowchartSection(source) {
  const panel = template.content.firstElementChild.cloneNode(true);
  const canvas = panel.querySelector('.flowchart-canvas');
  const message = panel.querySelector('.flowchart-message');
  const expand = panel.querySelector('.flowchart-open');

  // The detail renderer attaches the panel before this microtask runs.
  const ready = Promise.resolve().then(async () => {
    if (!panel.isConnected) return;
    try {
      const mermaid = await loadMermaid();
      if (!panel.isConnected) return;
      const { svg } = await mermaid.render('recipe-diagram-' + ++diagramId, source);
      if (!panel.isConnected) return;
      canvas.innerHTML = svg;
      const diagram = canvas.querySelector('svg');
      expand.addEventListener('click', () => openFlowchart(diagram, expand));
      expand.hidden = false;
      message.remove();
    } catch {
      message.textContent = '流程图暂时无法显示。';
      const fallback = document.createElement('pre');
      fallback.textContent = source;
      canvas.append(fallback);
    }
  });
  panel.open = true;
  return { panel, ready };
}
