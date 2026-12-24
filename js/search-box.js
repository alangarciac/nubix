// Accessible autocomplete for the city search (ARIA 1.2 combobox pattern).

const DEBOUNCE_MS = 300;
const BLUR_CLOSE_MS = 150;

/**
 * @param {{input:HTMLInputElement, list:HTMLElement, search:(q:string,o:{signal:AbortSignal})=>Promise<object[]>,
 *          isSearchable:(q:string)=>boolean, onSelect:(place:object)=>void}} options
 */
export function createSearchBox({ input, list, search, isSearchable, onSelect }) {
  let results = [];
  let activeIndex = -1;
  let timer = null;
  let controller = null;

  function setOpen(open) {
    list.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    if (!open) input.removeAttribute('aria-activedescendant');
  }

  function showStatus(text) {
    list.replaceChildren();
    const item = document.createElement('li');
    item.className = 'search-status';
    item.setAttribute('role', 'presentation');
    item.textContent = text;
    list.appendChild(item);
    setOpen(true);
  }

  function setActive(index) {
    activeIndex = index;
    [...list.querySelectorAll('[role="option"]')].forEach((option, i) => {
      option.setAttribute('aria-selected', String(i === index));
      if (i === index) {
        input.setAttribute('aria-activedescendant', option.id);
        option.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function choose(index) {
    const place = results[index];
    if (!place) return;
    close();
    input.value = '';
    input.blur();
    onSelect(place);
  }

  function renderResults() {
    list.replaceChildren();
    results.forEach((place, i) => {
      const item = document.createElement('li');
      item.className = 'search-option';
      item.id = `place-option-${i}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');
      const title = document.createElement('span');
      title.textContent = place.name;
      const detail = document.createElement('small');
      detail.textContent = [place.admin1, place.country].filter(Boolean).join(', ');
      item.append(title, detail);
      // pointerdown fires before the input loses focus, so the list is still open.
      item.addEventListener('pointerdown', event => { event.preventDefault(); choose(i); });
      list.appendChild(item);
    });
    activeIndex = -1;
    setOpen(true);
  }

  async function runSearch(query) {
    if (controller) controller.abort();
    controller = new AbortController();
    showStatus('Buscando…');
    try {
      results = await search(query, { signal: controller.signal });
      if (input.value.trim() !== query) return;
      if (results.length === 0) showStatus(`Sin resultados para «${query}».`);
      else renderResults();
    } catch (error) {
      if (error.name === 'AbortError') return;
      results = [];
      showStatus(error.message || 'No se pudo buscar. Probá de nuevo.');
    }
  }

  function close() {
    clearTimeout(timer);
    if (controller) controller.abort();
    setOpen(false);
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (!isSearchable(query)) { close(); return; }
    timer = setTimeout(() => runSearch(query), DEBOUNCE_MS);
  });

  input.addEventListener('keydown', event => {
    const open = !list.hidden && results.length > 0;
    if (event.key === 'ArrowDown' && open) {
      event.preventDefault();
      setActive((activeIndex + 1) % results.length);
    } else if (event.key === 'ArrowUp' && open) {
      event.preventDefault();
      setActive((activeIndex - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (open) choose(activeIndex >= 0 ? activeIndex : 0);
    } else if (event.key === 'Escape') {
      close();
    }
  });

  input.addEventListener('blur', () => setTimeout(close, BLUR_CLOSE_MS));

  return { close };
}
