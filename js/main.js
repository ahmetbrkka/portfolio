// Utility functions
const createElement = (tag, content = '', className = '') =>
  `<${tag}${className ? ` class="${className}"` : ''}>${content}</${tag}>`;

const createLink = (href, content, className = '', attrs = CONFIG.linkAttrs.external) =>
  `<a href="${href}" class="${className}" ${attrs}>${content}</a>`;

const joinArray = (arr, separator = ', ') => arr.join(separator);

const mapToHTML = (items, mapper) => items.map(mapper).join('');

// "August 2023 - September 2023" -> "2023", "2024–2025" -> "2024–2025"
const yearRange = period => joinArray([...new Set(period.match(/\d{4}/g) || [])], '–');

const renderLinks = (links = []) => links.length > 0
  ? createElement('div',
      mapToHTML(links, link => createLink(link.url, link.title, 'entry-link')),
      'entry-links'
    )
  : '';

// Maps each content list onto the shared entry layout
const LISTS = {
  experiences: {
    title: 'Experience',
    toEntry: exp => ({
      title: exp.company,
      sub: [exp.title, exp.location].filter(Boolean).join(' · '),
      current: exp.current,
      text: exp.description,
      links: exp.links
    })
  },
  work: {
    title: 'Selected work',
    toEntry: project => ({
      title: project.title,
      sub: project.metadata,
      version: project.version,
      text: [project.description],
      stack: project.stack,
      links: project.publications
    })
  }
};

// Page sections
function renderIntro() {
  const { name, statement } = content.hero;
  const { text, image } = content.about;
  return `
    <header class="intro">
      <div class="portrait">
        <img src="${image}" alt="${name}">
      </div>
      <div class="intro-text">
        ${createElement('div', statement, 'section-title')}
        ${createElement('h1', name)}
        ${createElement('p', joinArray(text, ' '), 'intro-bio')}
      </div>
      ${renderContact()}
    </header>
  `;
}

function renderEntry(key, item) {
  const { title, sub, current, version, text = [], stack = [], links } = LISTS[key].toEntry(item);
  const versionTag = version ? ` <span class="entry-version">${version}</span>` : '';
  const currentBadge = current ? ' <span class="entry-current">Now</span>' : '';
  return `
    <li class="entry">
      ${createElement('h3', `${title}${versionTag}${currentBadge}`, 'entry-title')}
      <div class="entry-meta">
        ${createElement('span', sub, 'entry-sub')}
        ${createElement('span', yearRange(item.period), 'entry-year')}
      </div>
      ${mapToHTML(text, paragraph => createElement('p', paragraph, 'entry-text'))}
      ${stack.length > 0 ? createElement('div', joinArray(stack), 'entry-stack') : ''}
      ${renderLinks(links)}
    </li>
  `;
}

function renderList(key) {
  return `
    <div class="list">
      ${createElement('h2', LISTS[key].title, 'section-title')}
      ${createElement('ul', mapToHTML(content[key], item => renderEntry(key, item)))}
    </div>
  `;
}

function renderContactIcon(platform) {
  const url = platform === 'email' ? `mailto:${content.contact.email}` : content.contact[platform];
  return createLink(
    url,
    CONFIG.svgIcons[platform],
    '',
    `${CONFIG.linkAttrs.external} aria-label="${CONFIG.ariaLabels[platform]}"`
  );
}

function renderContact() {
  const platforms = ['email', 'linkedin'];
  return createElement('div', mapToHTML(platforms, renderContactIcon), 'contact-links');
}

function renderPage() {
  document.querySelector('.page').innerHTML = `
    ${renderIntro()}
    <div class="lists">
      ${renderList('experiences')}
      ${renderList('work')}
    </div>
  `;
}

// On desktop, scale the page uniformly to the largest size that fits one screen.
// Zoom changes how text reflows, so the scale is found by binary search.
function fitToViewport() {
  const page = document.querySelector('.page');
  if (!matchMedia(CONFIG.singleScreenQuery).matches) {
    // Phones fire resize on every toolbar slide; avoid touching styles needlessly
    if (page.style.zoom) page.style.zoom = '';
    return;
  }
  page.style.zoom = '';

  const fits = zoom => {
    page.style.zoom = zoom;
    return page.getBoundingClientRect().height <= innerHeight;
  };
  const { minFitZoom, maxFitZoom, minLayoutWidth } = CONFIG;
  const widest = Math.max(minFitZoom, Math.min(maxFitZoom, innerWidth / minLayoutWidth));

  // Window too short to fit at a readable size: keep proportions and let it scroll
  if (!fits(minFitZoom)) {
    page.style.zoom = Math.min(1, widest);
    return;
  }
  if (fits(widest)) return;

  let lo = minFitZoom;
  let hi = widest;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  page.style.zoom = lo;
}

// Phones: group the content into screen-sized pages that snap one at a time.
// Blocks are measured in the normal layout, then packed greedily; each section starts a new page.
const outerHeight = el => {
  const style = getComputedStyle(el);
  return el.getBoundingClientRect().height + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
};

function screenCapacity(page) {
  const probe = document.createElement('section');
  probe.className = 'screen';
  page.append(probe);
  const style = getComputedStyle(probe);
  const capacity = probe.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  probe.remove();
  return capacity;
}

// Splits consecutive heights into groups of at most `limit` (an item taller than the limit gets its own group)
function groupByLimit(heights, limit) {
  const groups = [];
  let used = Infinity;
  heights.forEach((height, i) => {
    if (used + height > limit) {
      groups.push([]);
      used = 0;
    }
    groups[groups.length - 1].push(i);
    used += height;
  });
  return groups;
}

// Fewest pages that fit, with the content spread as evenly as possible across them
function balancedGroups(heights, capacity) {
  const count = groupByLimit(heights, capacity).length;
  let lo = 0;
  let hi = Math.max(capacity, ...heights);
  while (hi - lo > 1) {
    const mid = (lo + hi) / 2;
    if (groupByLimit(heights, mid).length <= count) hi = mid;
    else lo = mid;
  }
  return groupByLimit(heights, hi);
}

function paginate() {
  const paged = matchMedia(CONFIG.pagedQuery).matches;
  document.documentElement.classList.toggle('paged', paged);
  if (!paged) return;

  const page = document.querySelector('.page');
  const capacity = screenCapacity(page);
  const screens = [[page.querySelector('.intro')]];

  page.querySelectorAll('.list').forEach(list => {
    const title = list.querySelector('.section-title');
    const entries = [...list.querySelectorAll('.entry')];
    const groups = balancedGroups(entries.map(outerHeight), capacity - outerHeight(title));
    groups.forEach((indices, i) => {
      // Continuation pages repeat the section title for context
      const heading = i === 0 ? title : title.cloneNode(true);
      if (i > 0) heading.setAttribute('aria-hidden', 'true');
      const group = document.createElement('ul');
      group.append(...indices.map(index => entries[index]));
      screens.push([heading, group]);
    });
  });

  page.replaceChildren(...screens.map(nodes => {
    const screen = document.createElement('section');
    screen.className = 'screen';
    screen.append(...nodes);
    return screen;
  }));
}

// Re-render only when the width changes (rotation, window resize);
// height-only changes such as a mobile toolbar sliding away just refit.
let renderedWidth;
function layout(force = false) {
  if (force || innerWidth !== renderedWidth) {
    renderedWidth = innerWidth;
    renderPage();
    paginate();
  }
  fitToViewport();
}

function init() {
  layout(true);
  document.fonts.ready.then(() => layout(true));
  let frame;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => layout());
  });
}

document.addEventListener('DOMContentLoaded', init);
