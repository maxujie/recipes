export function closeFlowchart() {
  document.querySelector('.flowchart-dialog[open]')?.close();
}

export function openFlowchart(svg, trigger) {
  const inline = svg.parentElement;
  const { width, height } = svg.viewBox.baseVal;

  const dialog = document.createElement('dialog');
  dialog.className = 'flowchart-dialog';
  dialog.setAttribute('aria-label', '流程图全屏查看');

  const toolbar = document.createElement('div');
  toolbar.className = 'flowchart-toolbar';
  const viewport = document.createElement('div');
  viewport.className = 'flowchart-dialog-viewport';
  viewport.setAttribute('role', 'region');
  viewport.setAttribute('aria-label', '流程图');
  viewport.tabIndex = 0;
  const graph = document.createElement('div');
  graph.className = 'flowchart-dialog-graph';

  let scale;
  let fittedScale;
  let pinchDistance = 0;

  function setScale(next) {
    scale = Math.max(fittedScale, Math.min(next, 3));
    graph.style.setProperty('--chart-width', width * scale + 'px');
    graph.style.setProperty('--chart-height', height * scale + 'px');
    smaller.disabled = scale <= fittedScale;
    larger.disabled = scale >= 3;
  }

  function fit() {
    setScale(fittedScale);
    viewport.scrollTo(0, 0);
  }

  function resize() {
    const style = getComputedStyle(graph);
    const availableWidth = viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const availableHeight = viewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const wasFitted = scale === fittedScale;
    fittedScale = Math.min(availableWidth / width, availableHeight / height, 1);
    if (wasFitted) fit();
    else setScale(scale);
  }

  function zoom(factor, anchor) {
    const bounds = viewport.getBoundingClientRect();
    const point = anchor ?? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    const before = svg.getBoundingClientRect();
    const x = (point.x - before.x) / before.width;
    const y = (point.y - before.y) / before.height;

    setScale(scale * factor);

    const after = svg.getBoundingClientRect();
    viewport.scrollLeft += after.x + after.width * x - point.x;
    viewport.scrollTop += after.y + after.height * y - point.y;
  }

  function button(text, label, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = text;
    control.setAttribute('aria-label', label);
    control.addEventListener('click', action);
    toolbar.append(control);
    return control;
  }

  const smaller = button('−', '缩小', () => zoom(1 / 1.4));
  const larger = button('+', '放大', () => zoom(1.4));
  button('适屏', '适合屏幕', fit);
  const close = button('关闭', '关闭全屏', () => dialog.close());
  close.autofocus = true;

  // Single-finger movement uses native scrolling. Intercept only two-finger zoom.
  viewport.addEventListener('touchmove', event => {
    if (event.touches.length !== 2) return;
    const [first, second] = event.touches;
    const distance = Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
    if (!distance) return;
    if (event.cancelable) event.preventDefault();
    if (pinchDistance) {
      zoom(distance / pinchDistance, {
        x: (first.clientX + second.clientX) / 2,
        y: (first.clientY + second.clientY) / 2,
      });
    }
    pinchDistance = distance;
  }, { passive: false });
  for (const name of ['touchend', 'touchcancel']) {
    viewport.addEventListener(name, () => { pinchDistance = 0; });
  }

  graph.append(svg);
  viewport.append(graph);
  dialog.append(toolbar, viewport);
  document.body.append(dialog);
  dialog.showModal();
  resize();
  window.addEventListener('resize', resize);
  dialog.addEventListener('close', () => {
    window.removeEventListener('resize', resize);
    inline.append(svg);
    dialog.remove();
    if (trigger.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
}
