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

// Content is rendered once; after that only the desktop fit reacts to font load and resizes
function init() {
  renderPage();
  fitToViewport();
  document.fonts.ready.then(fitToViewport);
  let frame;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fitToViewport);
  });
}

document.addEventListener('DOMContentLoaded', init);
